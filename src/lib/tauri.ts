import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import {
  DEFAULT_MCP_PRESETS,
  DEFAULT_PREFERENCES,
  type AppBootstrapState,
  type AppPreferences,
  type BridgeTemplate,
  type EmbeddedPool,
  type GeminiStreamEvent,
  type McpPresetKind,
  type McpServerConfig,
  type McpTestResult,
  type OAuthProfile,
  type Session,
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

export async function getBridgeTemplates(): Promise<BridgeTemplate[]> {
  if (!isTauriDesktop()) {
    return PREVIEW_BRIDGE_TEMPLATES;
  }
  return invoke<BridgeTemplate[]>('get_bridge_templates');
}

export async function exportBridgeFiles(
  presetKind: McpPresetKind,
  targetDir: string,
): Promise<string[]> {
  if (!isTauriDesktop()) {
    throw new Error(
      'Writing companion plugin files to disk runs inside the compiled Windows desktop app.',
    );
  }
  return invoke<string[]>('export_bridge_files', { presetKind, targetDir });
}

export async function fetchEngineSnapshot(): Promise<string> {
  if (!isTauriDesktop()) {
    throw new Error(
      'Fetching live game engine scene snapshots runs inside the compiled Windows desktop app.',
    );
  }
  return invoke<string>('fetch_engine_snapshot');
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
