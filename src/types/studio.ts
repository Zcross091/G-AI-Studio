export type TextModelId =
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon'
  | 'gemini-4-carbon'
  | 'gemini-3.5-flash-lite';

export type ImageSizeId = '1K' | '2K' | '4K';

export type AspectRatioId =
  | '1:1'
  | '16:9'
  | '4:3'
  | '3:4'
  | '9:16'
  | '21:9'
  | '3:2'
  | '2:3';

export type StudioViewMode = 'workbench' | 'image' | 'desktop';

export type WorkspaceServiceId =
  | 'drive'
  | 'docs'
  | 'sheets'
  | 'slides'
  | 'gmail'
  | 'calendar'
  | 'tasks'
  | 'keep'
  | 'forms'
  | 'chat'
  | 'meet'
  | 'contacts';

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface AttachedContextItem {
  id: string;
  service: WorkspaceServiceId;
  title: string;
  content: string;
  url?: string;
}

export interface PromptSession {
  id: number;
  title: string;
  mode: string;
  defaultModel: TextModelId;
  systemInstruction: string;
  isPinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PromptRun {
  id: number;
  sessionId: number;
  role: 'user' | 'model';
  content: string;
  thoughtSummary: string;
  model: string;
  thinkingLevel: string;
  searchGrounded: boolean;
  groundingSources: GroundingSource[];
  attachedContext: AttachedContextItem[];
  latencyMs: number;
  createdAt: string;
}

export interface GeneratedImageRecord {
  id: number;
  prompt: string;
  resolution: ImageSizeId;
  aspectRatio: AspectRatioId;
  searchGrounded: boolean;
  mimeType: string;
  imageDataUrl: string;
  createdAt: string;
}

export interface ShortcutProfile {
  summonShortcut: string;
  paletteShortcut: string;
  drawerShortcut: string;
  newPromptShortcut: string;
  thinkingShortcut: string;
  compactModeDefault: boolean;
  alwaysOnTop: boolean;
  launchAtLogin: boolean;
}

export interface PromptTemplate {
  id: string;
  ownerId: string;
  title: string;
  category: 'blender' | 'coding' | 'reasoning' | 'workspace' | 'general';
  model: TextModelId;
  systemInstruction: string;
  promptBody: string;
}

export interface WorkspacePin {
  id: string;
  ownerId: string;
  service: WorkspaceServiceId;
  externalId: string;
  title: string;
  snippet: string;
  url: string;
}

export interface KeepNote {
  id: string;
  ownerId: string;
  title: string;
  body: string;
  pinned: boolean;
}

export interface WorkspaceItem {
  id: string;
  service: WorkspaceServiceId;
  title: string;
  subtitle: string;
  snippet: string;
  url?: string;
  raw?: Record<string, unknown>;
}

export interface PendingMutationConfirmation {
  title: string;
  service: WorkspaceServiceId;
  summary: string;
  details: string[];
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}
