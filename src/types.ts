export type GeminiModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon'
  | 'gemini-4-carbon'
  | 'gemini-3.5-flash-lite';

export type ThinkingLevelOption =
  | 'AUTO'
  | 'MINIMAL'
  | 'LOW'
  | 'MEDIUM'
  | 'HIGH'
  | 'XHIGH';

export type WorkbenchAuthMode = 'apiKey' | 'oauth';
export type EmbeddedPool = 'aistudio' | 'gemini';
export type StudioMode = EmbeddedPool | 'workbench' | 'plugins';

export type McpPresetKind = 'roblox' | 'godot' | 'unity' | 'unreal' | 'custom';
export type McpTransport = 'http' | 'stdio';
export type ToolPolicyMode = 'auto_allow' | 'ask' | 'deny';
export type ToolCallStatus = 'running' | 'pending_approval' | 'completed' | 'denied' | 'error';
export type ToolApprovalDecision = 'allow_once' | 'always_allow' | 'deny';

export interface GeminiModelSpec {
  id: GeminiModelId;
  label: string;
  summary: string;
  supportedThinking: ThinkingLevelOption[];
}

export const GEMINI_MODELS: GeminiModelSpec[] = [
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen',
    summary: 'Fast general intelligence and everyday coding',
    supportedThinking: ['AUTO', 'LOW', 'MEDIUM', 'HIGH', 'XHIGH'],
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon',
    summary: 'Advanced reasoning, systems architecture, and STEM',
    supportedThinking: ['AUTO', 'LOW', 'MEDIUM', 'HIGH', 'XHIGH'],
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon',
    summary: 'Deep reasoning for root-cause debugging and audits',
    supportedThinking: ['AUTO', 'LOW', 'MEDIUM', 'HIGH'],
  },
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Gemini 3.5 Flash Lite',
    summary: 'Ultra-low-latency drafts and quick edits',
    supportedThinking: ['AUTO', 'MINIMAL', 'LOW', 'MEDIUM', 'HIGH'],
  },
];

export function getModelSpec(modelId: string): GeminiModelSpec {
  return GEMINI_MODELS.find((m) => m.id === modelId) ?? GEMINI_MODELS[0];
}

export interface ToolCallRecord {
  id: string;
  serverId: string;
  serverName: string;
  toolName: string;
  geminiName: string;
  args: Record<string, unknown>;
  status: ToolCallStatus;
  isReadOnly: boolean;
  output?: string;
  error?: string;
}

export interface MessageTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  thought?: string;
  model?: string;
  createdAt: number;
  error?: string;
  toolCalls?: ToolCallRecord[];
}

export interface Session {
  id: string;
  title: string;
  model: GeminiModelId;
  thinkingLevel?: ThinkingLevelOption;
  systemInstruction: string;
  createdAt: number;
  updatedAt: number;
  messages: MessageTurn[];
}

export interface OAuthProfile {
  email: string;
  name?: string;
  picture?: string;
}

export interface AppPreferences {
  summonShortcut: string;
  alwaysOnTop: boolean;
  launchAtLogin: boolean;
  minimizeToTray: boolean;
  defaultModel: GeminiModelId;
  sidebarCollapsed: boolean;
  authMode: WorkbenchAuthMode;
  oauthClientId: string;
  gcpProjectId: string;
  studioMode: StudioMode;
}

export const DEFAULT_PREFERENCES: AppPreferences = {
  summonShortcut: 'Ctrl+Shift+G',
  alwaysOnTop: false,
  launchAtLogin: false,
  minimizeToTray: true,
  defaultModel: 'gemini-4-hydrogen',
  sidebarCollapsed: false,
  authMode: 'apiKey',
  oauthClientId: '',
  gcpProjectId: '',
  studioMode: 'aistudio',
};

export interface McpToolInfo {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  classifiedReadOnly: boolean;
}

export interface McpServerConfig {
  id: string;
  name: string;
  presetKind: McpPresetKind;
  transport: McpTransport;
  enabled: boolean;
  url: string;
  headers: Record<string, string>;
  command: string;
  args: string[];
  env: Record<string, string>;
  cwd: string;
  toolPolicies: Record<string, ToolPolicyMode>;
  discoveredTools: McpToolInfo[];
  lastStatus: 'disconnected' | 'connected' | 'error';
  lastError?: string | null;
  lastLatencyMs?: number | null;
}

export const DEFAULT_MCP_PRESETS: McpServerConfig[] = [
  {
    id: 'preset-roblox',
    name: 'Roblox Studio',
    presetKind: 'roblox',
    transport: 'http',
    enabled: false,
    url: 'http://127.0.0.1:44755/mcp',
    headers: {},
    command: '',
    args: [],
    env: {},
    cwd: '',
    toolPolicies: {},
    discoveredTools: [],
    lastStatus: 'disconnected',
  },
  {
    id: 'preset-godot',
    name: 'Godot 4',
    presetKind: 'godot',
    transport: 'http',
    enabled: false,
    url: 'http://127.0.0.1:6505/mcp',
    headers: {},
    command: '',
    args: [],
    env: {},
    cwd: '',
    toolPolicies: {},
    discoveredTools: [],
    lastStatus: 'disconnected',
  },
  {
    id: 'preset-unity',
    name: 'Unity Editor',
    presetKind: 'unity',
    transport: 'http',
    enabled: false,
    url: 'http://127.0.0.1:6506/mcp',
    headers: {},
    command: '',
    args: [],
    env: {},
    cwd: '',
    toolPolicies: {},
    discoveredTools: [],
    lastStatus: 'disconnected',
  },
  {
    id: 'preset-unreal',
    name: 'Unreal Engine',
    presetKind: 'unreal',
    transport: 'http',
    enabled: false,
    url: 'http://127.0.0.1:6507/mcp',
    headers: {},
    command: '',
    args: [],
    env: {},
    cwd: '',
    toolPolicies: {},
    discoveredTools: [],
    lastStatus: 'disconnected',
  },
];

export interface McpTestResult {
  ok: boolean;
  latencyMs: number;
  serverInfo?: string | null;
  tools: McpToolInfo[];
  error?: string | null;
  stderrTail?: string | null;
}

export interface BridgeFile {
  relativePath: string;
  content: string;
}

export interface BridgeTemplate {
  presetKind: McpPresetKind;
  engineName: string;
  defaultPort: number;
  installHint: string;
  suggestedTargetDir: string;
  files: BridgeFile[];
}

export interface AppBootstrapState {
  hasApiKey: boolean;
  oauthProfile?: OAuthProfile | null;
  preferences: AppPreferences;
  sessions: Session[];
  mcpServers: McpServerConfig[];
  shortcutError?: string | null;
}

export interface GeminiStreamEvent {
  streamId: string;
  sessionId: string;
  turnId: string;
  kind: 'thought' | 'delta' | 'tool_call' | 'tool_approval' | 'tool_result' | 'done' | 'error' | 'aborted';
  text?: string;
  error?: string;
  toolCall?: ToolCallRecord;
}
