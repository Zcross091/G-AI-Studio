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
export type StudioMode = EmbeddedPool | 'workbench';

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

export interface MessageTurn {
  id: string;
  role: 'user' | 'model';
  text: string;
  thought?: string;
  model?: string;
  createdAt: number;
  error?: string;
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

export interface AppBootstrapState {
  hasApiKey: boolean;
  oauthProfile?: OAuthProfile | null;
  preferences: AppPreferences;
  sessions: Session[];
  shortcutError?: string | null;
}

export interface GeminiStreamEvent {
  streamId: string;
  sessionId: string;
  turnId: string;
  kind: 'thought' | 'delta' | 'done' | 'error' | 'aborted';
  text?: string;
  error?: string;
}
