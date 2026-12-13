import { invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import {
  DEFAULT_PREFERENCES,
  type AppBootstrapState,
  type AppPreferences,
  type EmbeddedPool,
  type GeminiStreamEvent,
  type OAuthProfile,
  type Session,
  type StudioMode,
} from '../types';

const PREVIEW_SESSIONS_KEY = 'g_ai_studio_sessions_v2';
const PREVIEW_PREFS_KEY = 'g_ai_studio_prefs_v2';

export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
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

export async function getBootstrapState(): Promise<AppBootstrapState> {
  if (!isTauriDesktop()) {
    return {
      hasApiKey: false,
      oauthProfile: null,
      preferences: loadPreviewPreferences(),
      sessions: loadPreviewSessions(),
      shortcutError: null,
    };
  }
  return invoke<AppBootstrapState>('get_bootstrap_state');
}

export async function saveSessions(sessions: Session[]): Promise<void> {
  if (!isTauriDesktop()) {
    localStorage.setItem(PREVIEW_SESSIONS_KEY, JSON.stringify(sessions));
    return;
  }
  await invoke('save_sessions', { sessions });
}

export async function savePreferences(preferences: AppPreferences): Promise<string | null> {
  if (!isTauriDesktop()) {
    localStorage.setItem(PREVIEW_PREFS_KEY, JSON.stringify(preferences));
    return null;
  }
  return invoke<string | null>('save_preferences', { preferences });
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
  await invoke('sync_embedded_view', {
    activePool,
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
  });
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

export async function onGeminiStreamEvent(
  handler: (event: GeminiStreamEvent) => void,
): Promise<UnlistenFn> {
  if (!isTauriDesktop()) {
    return () => {};
  }
  return listen<GeminiStreamEvent>('gemini:stream', (evt) => handler(evt.payload));
}

export async function onTrayNewPrompt(handler: () => void): Promise<UnlistenFn> {
  if (!isTauriDesktop()) {
    return () => {};
  }
  return listen('tray:new-prompt', () => handler());
}

export async function onTraySwitchMode(
  handler: (mode: StudioMode) => void,
): Promise<UnlistenFn> {
  if (!isTauriDesktop()) {
    return () => {};
  }
  return listen<StudioMode>('tray:switch-mode', (evt) => handler(evt.payload));
}
