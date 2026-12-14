import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import {
  DEFAULT_MCP_PRESETS,
  DEFAULT_PREFERENCES,
  DEFAULT_QUOTA_USAGE,
  type ApiKeyEntry,
  type AppBootstrapState,
  type AppPreferences,
  type BridgeExportProgressEvent,
  type BridgeExportResult,
  type BridgeFile,
  type BridgeTemplate,
  type BridgeValidationResult,
  type CredentialHealthInfo,
  type EmbeddedPool,
  type FreellmapiModelInfo,
  type GeminiStreamEvent,
  type McpPresetKind,
  type McpServerConfig,
  type McpTestResult,
  type OAuthProfile,
  type QuotaUsageSnapshot,
  type ServiceAccountStatus,
  type Session,
  type SessionExportFormat,
  type StudioMode,
  type ToolApprovalDecision,
} from '../types';

const PREVIEW_SESSIONS_KEY = 'g_ai_studio_sessions_v2';
const PREVIEW_PREFS_KEY = 'g_ai_studio_prefs_v2';
const PREVIEW_MCP_KEY = 'g_ai_studio_mcp_v1';

let tauriIpcBlocked = false;

interface TauriInternalsLike {
  metadata?: {
    currentWebview?: {
      label?: string;
    };
  };
}

function isAclError(err: unknown): boolean {
  const text =
    typeof err === 'string' ? err : err instanceof Error ? err.message : String(err ?? '');
  return text.toLowerCase().includes('not allowed by acl');
}

export function isTauriDesktop(): boolean {
  if (tauriIpcBlocked || typeof window === 'undefined' || !('__TAURI_INTERNALS__' in window)) {
    return false;
  }

  try {
    if (window.self !== window.top) {
      return false;
    }
  } catch {
    return false;
  }

  const { protocol, hostname } = window.location;
  const isLocalTauriOrigin =
    protocol === 'tauri:' ||
    hostname === 'tauri.localhost' ||
    hostname === 'localhost' ||
    hostname === '127.0.0.1';

  if (!isLocalTauriOrigin) {
    return false;
  }

  const internals = (window as unknown as { __TAURI_INTERNALS__?: TauriInternalsLike })
    .__TAURI_INTERNALS__;
  const webviewLabel = internals?.metadata?.currentWebview?.label;
  if (webviewLabel && webviewLabel !== 'main') {
    return false;
  }

  return true;
}

function loadPreviewSessions(): Session[] {
  try {
    const raw = localStorage.getItem(PREVIEW_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadPreviewPreferences(): AppPreferences {
  try {
    const raw = localStorage.getItem(PREVIEW_PREFS_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

function loadPreviewMcpServers(): McpServerConfig[] {
  try {
    const raw = localStorage.getItem(PREVIEW_MCP_KEY);
    if (!raw) return DEFAULT_MCP_PRESETS;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_MCP_PRESETS;
  } catch {
    return DEFAULT_MCP_PRESETS;
  }
}

function getPreviewBootstrapState(): AppBootstrapState {
  return {
    hasApiKey: false,
    hasFreellmapiKey: false,
    oauthProfile: null,
    preferences: loadPreviewPreferences(),
    sessions: loadPreviewSessions(),
    mcpServers: loadPreviewMcpServers(),
    shortcutError: null,
  };
}

export async function getBootstrapState(): Promise<AppBootstrapState> {
  if (!isTauriDesktop()) {
    return getPreviewBootstrapState();
  }
  try {
    return await invoke<AppBootstrapState>('get_bootstrap_state');
  } catch (err) {
    if (isAclError(err)) {
      tauriIpcBlocked = true;
      return getPreviewBootstrapState();
    }
    throw err;
  }
}

export async function saveSessions(sessions: Session[]): Promise<void> {
  if (!isTauriDesktop()) {
    localStorage.setItem(PREVIEW_SESSIONS_KEY, JSON.stringify(sessions));
    return;
  }
  try {
    await invoke('save_sessions', { sessions });
  } catch (err) {
    if (isAclError(err)) {
      tauriIpcBlocked = true;
      localStorage.setItem(PREVIEW_SESSIONS_KEY, JSON.stringify(sessions));
      return;
    }
    throw err;
  }
}

function formatSessionPreviewExport(
  session: Session,
  format: SessionExportFormat,
): { ext: string; mime: string; content: string } {
  if (format === 'json') {
    return { ext: 'json', mime: 'application/json', content: JSON.stringify(session, null, 2) };
  }
  if (format === 'markdown') {
    const lines: string[] = [
      `# ${session.title}`,
      '',
      `- **Model**: \`${session.model}\``,
      `- **Messages**: ${session.messages.length}`,
      '',
    ];
    if (session.systemInstruction.trim()) {
      lines.push('## System Instructions', '', session.systemInstruction.trim(), '');
    }
    lines.push('## Conversation', '');
    for (const turn of session.messages) {
      const speaker = turn.role === 'user' ? 'You' : `Assistant (${turn.model || session.model})`;
      lines.push(`### ${speaker}`, '');
      if (turn.thought?.trim()) {
        lines.push('<details>', '<summary>Reasoning Trace</summary>', '', '```text', turn.thought.trim(), '```', '', '</details>', '');
      }
      if (turn.error) {
        lines.push(`> **Error:** ${turn.error}`, '');
      }
      if (turn.text.trim()) {
        lines.push(turn.text.trim(), '');
      }
    }
    return { ext: 'md', mime: 'text/markdown', content: lines.join('\n') };
  }
  const lines: string[] = [
    session.title,
    '='.repeat(Math.max(12, session.title.length)),
    `Model: ${session.model}`,
    '',
  ];
  if (session.systemInstruction.trim()) {
    lines.push('[System Instructions]', session.systemInstruction.trim(), '');
  }
  for (const turn of session.messages) {
    lines.push(turn.role === 'user' ? '[YOU]' : '[ASSISTANT]');
    if (turn.error) lines.push(`Error: ${turn.error}`);
    if (turn.text.trim()) lines.push(turn.text.trim());
    lines.push('');
  }
  return { ext: 'txt', mime: 'text/plain', content: lines.join('\n') };
}

export async function exportSession(
  session: Session,
  format: SessionExportFormat,
): Promise<string | null> {
  if (!isTauriDesktop()) {
    const { ext, mime, content } = formatSessionPreviewExport(session, format);
    const safeTitle =
      session.title
        .trim()
        .replace(/[<>:"/\\|?*]+/g, '-')
        .replace(/\s+/g, '-')
        .slice(0, 64) || 'session';
    const fileName = `${safeTitle}.${ext}`;
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    return fileName;
  }
  return invoke<string | null>('export_session', {
    session,
    format,
    targetPath: null,
  });
}

export async function savePreferences(preferences: AppPreferences): Promise<string | null> {
  if (!isTauriDesktop()) {
    localStorage.setItem(PREVIEW_PREFS_KEY, JSON.stringify(preferences));
    return null;
  }
  try {
    return await invoke<string | null>('save_preferences', { preferences });
  } catch (err) {
    if (isAclError(err)) {
      tauriIpcBlocked = true;
      localStorage.setItem(PREVIEW_PREFS_KEY, JSON.stringify(preferences));
      return null;
    }
    throw err;
  }
}

export async function saveMcpServers(servers: McpServerConfig[]): Promise<void> {
  if (!isTauriDesktop()) {
    localStorage.setItem(PREVIEW_MCP_KEY, JSON.stringify(servers));
    return;
  }
  await invoke('save_mcp_servers', { servers });
}

export async function testMcpServer(server: McpServerConfig): Promise<McpTestResult> {
  if (!isTauriDesktop()) {
    return {
      ok: false,
      latencyMs: 0,
      tools: [],
      error:
        'Live MCP stdio & localhost game engine probes run inside the compiled Windows desktop app.',
    };
  }
  return invoke<McpTestResult>('test_mcp_server', { server });
}

const PREVIEW_BRIDGE_TEMPLATES: BridgeTemplate[] = [
  {
    presetKind: 'roblox',
    engineName: 'Roblox Studio',
    defaultPort: 44755,
    installHint:
      'Export into %LOCALAPPDATA%\\Roblox\\Plugins\\GAIStudioMCP.server.lua, enable HTTP Requests in Studio, and toggle Roblox Studio on in Plugins & MCP.',
    suggestedTargetDir: '%LOCALAPPDATA%\\Roblox\\Plugins',
    files: [
      {
        relativePath: 'GAIStudioMCP.server.lua',
        content:
          '-- Full Luau companion plugin exports directly from the Windows .exe build.\n-- Polls http://127.0.0.1:44755/plugin/poll for Studio MCP tools.',
      },
    ],
  },
  {
    presetKind: 'godot',
    engineName: 'Godot 4',
    defaultPort: 6505,
    installHint:
      'Export into your Godot 4 project root (creates addons/g_ai_studio_mcp/), then enable "G AI Studio MCP" under Project -> Project Settings -> Plugins.',
    suggestedTargetDir: '',
    files: [
      {
        relativePath: 'addons/g_ai_studio_mcp/plugin.cfg',
        content: '[plugin]\nname="G AI Studio MCP"\nscript="plugin.gd"',
      },
      {
        relativePath: 'addons/g_ai_studio_mcp/plugin.gd',
        content:
          '# Full Godot 4 EditorPlugin exports directly from the Windows .exe build.\n# Listens on http://127.0.0.1:6505/mcp.',
      },
    ],
  },
  {
    presetKind: 'unity',
    engineName: 'Unity Editor',
    defaultPort: 6506,
    installHint:
      'Export into your Unity project root (creates Assets/Editor/GAIStudioMcpBridge.cs). Unity compiles and starts the bridge automatically on port 6506.',
    suggestedTargetDir: '',
    files: [
      {
        relativePath: 'Assets/Editor/GAIStudioMcpBridge.cs',
        content:
          '// Full Unity Editor C# bridge exports directly from the Windows .exe build.\n// Listens on http://127.0.0.1:6506/mcp.',
      },
    ],
  },
  {
    presetKind: 'unreal',
    engineName: 'Unreal Engine 5',
    defaultPort: 6507,
    installHint:
      'Export into your Unreal project root (creates Content/Python/init_unreal.py), enable "Python Editor Script Plugin", and restart Unreal Editor.',
    suggestedTargetDir: '',
    files: [
      {
        relativePath: 'Content/Python/init_unreal.py',
        content:
          '# Full Unreal Engine Python bridge exports directly from the Windows .exe build.\n# Listens on http://127.0.0.1:6507/mcp.',
      },
    ],
  },
];

const PREVIEW_BRIDGE_OVERRIDES_KEY = 'g_ai_studio_bridge_overrides_v1';

function loadPreviewBridgeOverrides(): Record<string, Record<string, string>> {
  try {
    const raw = localStorage.getItem(PREVIEW_BRIDGE_OVERRIDES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, Record<string, string>>) : {};
  } catch {
    return {};
  }
}

export async function getBridgeTemplates(): Promise<BridgeTemplate[]> {
  if (!isTauriDesktop()) {
    const overrides = loadPreviewBridgeOverrides();
    return PREVIEW_BRIDGE_TEMPLATES.map((tpl) => {
      const ov = overrides[tpl.presetKind] ?? {};
      let hasOverrides = false;
      const files = tpl.files.map((f) => {
        const custom = ov[f.relativePath];
        if (typeof custom === 'string') {
          hasOverrides = true;
          return { ...f, content: custom, isOverridden: true };
        }
        return { ...f, isOverridden: false };
      });
      return { ...tpl, hasOverrides, files };
    });
  }
  return invoke<BridgeTemplate[]>('get_bridge_templates');
}

export async function saveBridgeTemplateOverride(
  presetKind: McpPresetKind,
  relativePath: string,
  content: string,
): Promise<BridgeTemplate> {
  if (!isTauriDesktop()) {
    const overrides = loadPreviewBridgeOverrides();
    overrides[presetKind] = { ...(overrides[presetKind] ?? {}), [relativePath]: content };
    localStorage.setItem(PREVIEW_BRIDGE_OVERRIDES_KEY, JSON.stringify(overrides));
    const list = await getBridgeTemplates();
    const found = list.find((t) => t.presetKind === presetKind);
    if (!found) throw new Error(`Unknown preset ${presetKind}`);
    return found;
  }
  return invoke<BridgeTemplate>('save_bridge_template_override', {
    presetKind,
    relativePath,
    content,
  });
}

export async function resetBridgeTemplateOverride(
  presetKind: McpPresetKind,
  relativePath?: string,
): Promise<BridgeTemplate> {
  if (!isTauriDesktop()) {
    const overrides = loadPreviewBridgeOverrides();
    if (relativePath) {
      if (overrides[presetKind]) {
        delete overrides[presetKind][relativePath];
      }
    } else {
      delete overrides[presetKind];
    }
    localStorage.setItem(PREVIEW_BRIDGE_OVERRIDES_KEY, JSON.stringify(overrides));
    const list = await getBridgeTemplates();
    const found = list.find((t) => t.presetKind === presetKind);
    if (!found) throw new Error(`Unknown preset ${presetKind}`);
    return found;
  }
  return invoke<BridgeTemplate>('reset_bridge_template_override', {
    presetKind,
    relativePath: relativePath ?? null,
  });
}

export async function validateBridgeTemplate(
  files: BridgeFile[],
): Promise<BridgeValidationResult> {
  if (!isTauriDesktop()) {
    const errors = files
      .filter((f) => !f.content.trim())
      .map((f) => `${f.relativePath}: file content cannot be empty.`);
    return { valid: errors.length === 0, errors, warnings: [] };
  }
  return invoke<BridgeValidationResult>('validate_bridge_template', { files });
}

export async function exportBridgeFiles(
  presetKind: McpPresetKind,
  targetDir: string,
  openFolder = false,
): Promise<BridgeExportResult> {
  if (!isTauriDesktop()) {
    throw new Error(
      'Writing companion plugin files to disk runs inside the compiled Windows desktop app.',
    );
  }
  return invoke<BridgeExportResult>('export_bridge_files', {
    presetKind,
    targetDir,
    openFolder,
  });
}

export async function fetchEngineSnapshot(): Promise<string> {
  if (!isTauriDesktop()) {
    throw new Error(
      'Fetching live game engine scene snapshots runs inside the compiled Windows desktop app.',
    );
  }
  return invoke<string>('fetch_engine_snapshot');
}

export async function rerunMcpTool(
  serverId: string,
  toolName: string,
  args: Record<string, unknown>,
): Promise<string> {
  if (!isTauriDesktop()) {
    throw new Error(
      'Executing MCP tools runs inside the compiled Windows desktop app.',
    );
  }
  return invoke<string>('rerun_mcp_tool', {
    serverId,
    toolName,
    arguments: args,
  });
}

export async function resolveToolApproval(
  approvalId: string,
  decision: ToolApprovalDecision,
): Promise<void> {
  if (!isTauriDesktop()) return;
  await invoke('resolve_tool_approval', { approvalId, decision });
}

export async function setApiKey(apiKey: string): Promise<void> {
  if (!isTauriDesktop()) {
    throw new Error(
      'Windows Credential Manager is only available inside the compiled Windows desktop app.',
    );
  }
  await invoke('set_api_key', { apiKey });
}

export async function clearApiKey(): Promise<void> {
  if (!isTauriDesktop()) return;
  await invoke('clear_api_key');
}

export async function listApiKeys(): Promise<ApiKeyEntry[]> {
  if (!isTauriDesktop()) return [];
  return invoke<ApiKeyEntry[]>('list_api_keys');
}

export async function saveApiKeyWithId(id: string, name: string, apiKey: string): Promise<void> {
  if (!isTauriDesktop()) {
    throw new Error('Windows Credential Manager is only available inside the compiled Windows desktop app.');
  }
  await invoke('save_api_key_with_id', { id, name, apiKey });
}

export async function deleteApiKey(id: string): Promise<void> {
  if (!isTauriDesktop()) return;
  await invoke('delete_api_key', { id });
}

export async function getApiKey(id: string): Promise<string> {
  if (!isTauriDesktop()) {
    throw new Error('Windows Credential Manager is only available inside the compiled Windows desktop app.');
  }
  return invoke<string>('get_api_key', { id });
}

export async function setFreellmapiKey(apiKey: string): Promise<void> {
  if (!isTauriDesktop()) {
    throw new Error(
      'Windows Credential Manager is only available inside the compiled Windows desktop app.',
    );
  }
  await invoke('set_freellmapi_key', { apiKey });
}

export async function clearFreellmapiKey(): Promise<void> {
  if (!isTauriDesktop()) return;
  await invoke('clear_freellmapi_key');
}

export async function fetchFreellmapiModels(baseUrl: string): Promise<FreellmapiModelInfo[]> {
  if (!isTauriDesktop()) {
    throw new Error(
      'Probing local or remote FreeLLMAPI gateways runs inside the compiled Windows desktop app.',
    );
  }
  return invoke<FreellmapiModelInfo[]>('fetch_freellmapi_models', { baseUrl });
}

export async function startGoogleOAuth(
  clientId: string,
  clientSecret?: string,
): Promise<OAuthProfile> {
  if (!isTauriDesktop()) {
    throw new Error(
      'Native Google OAuth 2.0 loopback authentication runs inside the compiled Windows desktop app.',
    );
  }
  return invoke<OAuthProfile>('start_google_oauth', {
    clientId,
    clientSecret: clientSecret?.trim() ? clientSecret.trim() : null,
  });
}

export async function logoutGoogleOAuth(): Promise<void> {
  if (!isTauriDesktop()) return;
  await invoke('logout_google_oauth');
}

export async function connectServiceAccount(jsonContent: string): Promise<ServiceAccountStatus> {
  if (!isTauriDesktop()) {
    throw new Error(
      'Service account JWT authentication runs inside the compiled Windows desktop app.',
    );
  }
  return invoke<ServiceAccountStatus>('connect_service_account', { jsonContent });
}

export async function disconnectServiceAccount(): Promise<void> {
  if (!isTauriDesktop()) return;
  await invoke('disconnect_service_account');
}

export async function getQuotaUsage(): Promise<QuotaUsageSnapshot> {
  if (!isTauriDesktop()) return DEFAULT_QUOTA_USAGE;
  return invoke<QuotaUsageSnapshot>('get_quota_usage');
}

export async function checkCredentialHealth(): Promise<CredentialHealthInfo> {
  if (!isTauriDesktop()) {
    return {
      ok: false,
      authMode: 'apiKey',
      summary: 'Credential verification runs inside the compiled Windows desktop app.',
    };
  }
  return invoke<CredentialHealthInfo>('check_credential_health');
}

export interface EmbeddedBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export async function syncEmbeddedView(
  activePool: EmbeddedPool | null,
  bounds: EmbeddedBounds,
): Promise<void> {
  if (!isTauriDesktop()) return;
  try {
    await invoke('sync_embedded_view', {
      activePool,
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    });
  } catch (err) {
    if (isAclError(err)) {
      tauriIpcBlocked = true;
      return;
    }
    throw err;
  }
}

export async function reloadEmbeddedView(pool: EmbeddedPool): Promise<void> {
  if (!isTauriDesktop()) return;
  await invoke('reload_embedded_view', { pool });
}

export async function navigateEmbeddedHome(pool: EmbeddedPool): Promise<void> {
  if (!isTauriDesktop()) return;
  await invoke('navigate_embedded_home', { pool });
}

export async function clearEmbeddedSessions(): Promise<void> {
  if (!isTauriDesktop()) return;
  await invoke('clear_embedded_sessions');
}

export interface StartGeminiStreamParams {
  streamId: string;
  sessionId: string;
  turnId: string;
  model: string;
  systemInstruction: string;
  thinkingLevel?: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  useMcpTools: boolean;
}

export async function startGeminiStream(request: StartGeminiStreamParams): Promise<void> {
  if (!isTauriDesktop()) {
    throw new Error(
      'Direct Gemini API streaming runs from the native Windows desktop runtime. Launch the Tauri Windows app to connect directly.',
    );
  }
  await invoke('start_gemini_stream', { request });
}

export async function abortGeminiStream(): Promise<void> {
  if (!isTauriDesktop()) return;
  await invoke('abort_gemini_stream');
}

async function safeListen<T>(
  eventName: string,
  handler: (payload: T) => void,
): Promise<UnlistenFn> {
  if (!isTauriDesktop()) {
    return () => {};
  }
  try {
    return await listen<T>(eventName, (evt) => handler(evt.payload));
  } catch (err) {
    if (isAclError(err)) {
      tauriIpcBlocked = true;
      return () => {};
    }
    throw err;
  }
}

export async function onGeminiStreamEvent(
  handler: (event: GeminiStreamEvent) => void,
): Promise<UnlistenFn> {
  return safeListen<GeminiStreamEvent>('gemini:stream', handler);
}

export async function onTrayNewPrompt(handler: () => void): Promise<UnlistenFn> {
  return safeListen('tray:new-prompt', () => handler());
}

export async function onTraySwitchMode(
  handler: (mode: StudioMode) => void,
): Promise<UnlistenFn> {
  return safeListen<StudioMode>('tray:switch-mode', handler);
}

export async function onMcpDiscovery(
  handler: (serverId: string) => void,
): Promise<UnlistenFn> {
  return safeListen<string>('mcp:discovery', handler);
}

export async function onBridgeExportProgress(
  handler: (event: BridgeExportProgressEvent) => void,
): Promise<UnlistenFn> {
  return safeListen<BridgeExportProgressEvent>('bridge:export-progress', handler);
}

export async function onQuotaUsage(
  handler: (snapshot: QuotaUsageSnapshot) => void,
): Promise<UnlistenFn> {
  return safeListen<QuotaUsageSnapshot>('gemini:quota', handler);
}
