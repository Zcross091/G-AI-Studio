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

export type WorkbenchAuthMode = 'apiKey' | 'oauth' | 'serviceAccount' | 'freellmapi';
export type ThemeMode = 'system' | 'dark' | 'light';
export type EmbeddedPool = 'aistudio' | 'gemini';
export type StudioMode = EmbeddedPool | 'workbench' | 'plugins';
export type SessionExportFormat = 'markdown' | 'json' | 'text';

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
  model: string;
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

export interface ServiceAccountStatus {
  clientEmail: string;
  projectId?: string | null;
  tokenUri: string;
}

export interface QuotaUsageSnapshot {
  requestsLastMinute: number;
  tokensLastMinute: number;
  sessionPromptTokens: number;
  sessionOutputTokens: number;
  sessionThoughtTokens: number;
  totalRequests: number;
  rateLimitedCount: number;
  lastStatusCode?: number | null;
  lastError?: string | null;
  lastUpdatedAt: number;
}

export const DEFAULT_QUOTA_USAGE: QuotaUsageSnapshot = {
  requestsLastMinute: 0,
  tokensLastMinute: 0,
  sessionPromptTokens: 0,
  sessionOutputTokens: 0,
  sessionThoughtTokens: 0,
  totalRequests: 0,
  rateLimitedCount: 0,
  lastStatusCode: null,
  lastError: null,
  lastUpdatedAt: 0,
};

export interface CredentialHealthInfo {
  ok: boolean;
  authMode: string;
  summary: string;
  expiresAt?: number | null;
  scope?: string | null;
  accountLabel?: string | null;
}

export interface FreellmapiModelInfo {
  id: string;
  ownedBy?: string | null;
}

export interface ApiKeyEntry {
  id: string;
  name: string;
  key: string;
  createdAt: number;
}

export interface AppPreferences {
  summonShortcut: string;
  alwaysOnTop: boolean;
  launchAtLogin: boolean;
  minimizeToTray: boolean;
  defaultModel: GeminiModelId;
  sidebarCollapsed: boolean;
  autoNameSessions: boolean;
  theme: ThemeMode;
  authMode: WorkbenchAuthMode;
  oauthClientId: string;
  gcpProjectId: string;
  freellmapiBaseUrl: string;
  freellmapiModel: string;
  studioMode: StudioMode;
  keys: Record<string, ApiKeyEntry>;
}

export const DEFAULT_PREFERENCES: AppPreferences = {
  summonShortcut: 'Ctrl+Shift+G',
  alwaysOnTop: false,
  launchAtLogin: false,
  minimizeToTray: true,
  defaultModel: 'gemini-4-hydrogen',
  sidebarCollapsed: false,
  autoNameSessions: true,
  theme: 'system',
  authMode: 'apiKey',
  oauthClientId: '',
  gcpProjectId: '',
  freellmapiBaseUrl: 'http://localhost:3001/v1',
  freellmapiModel: 'auto',
  studioMode: 'aistudio',
  keys: {},
};

export interface McpToolInfo {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  readOnlyHint?: boolean;
  destructiveHint?: boolean;
  classifiedReadOnly: boolean;
}

export interface LatencySample {
  at: number;
  latencyMs: number;
  ok: boolean;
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
  latencyHistory: LatencySample[];
  discovering: boolean;
  timeoutSecs?: number;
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
    latencyHistory: [],
    discovering: false,
    timeoutSecs: 30,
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
    latencyHistory: [],
    discovering: false,
    timeoutSecs: 30,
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
    latencyHistory: [],
    discovering: false,
    timeoutSecs: 30,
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
    latencyHistory: [],
    discovering: false,
    timeoutSecs: 30,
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
  isOverridden?: boolean;
}

export interface BridgeTemplate {
  presetKind: McpPresetKind;
  engineName: string;
  defaultPort: number;
  installHint: string;
  suggestedTargetDir: string;
  hasOverrides?: boolean;
  files: BridgeFile[];
}

export interface BridgeValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface BridgeExportProgressEvent {
  presetKind: string;
  relativePath: string;
  index: number;
  total: number;
  status: 'validating' | 'writing' | 'done' | 'error';
  message?: string | null;
}

export interface BridgeExportResult {
  written: string[];
  validation: BridgeValidationResult;
  openedFolder: boolean;
}

export interface AppBootstrapState {
  hasApiKey: boolean;
  hasFreellmapiKey?: boolean;
  oauthProfile?: OAuthProfile | null;
  serviceAccount?: ServiceAccountStatus | null;
  quotaUsage?: QuotaUsageSnapshot;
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
