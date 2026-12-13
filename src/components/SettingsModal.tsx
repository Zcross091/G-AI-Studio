import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  Keyboard,
  LogOut,
  Package,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  downloadProgressPercent,
  formatBytes,
  type UpdaterState,
} from '../lib/updater';
import {
  GEMINI_MODELS,
  type AppPreferences,
  type GeminiModelId,
  type OAuthProfile,
  type WorkbenchAuthMode,
} from '../types';

interface SettingsModalProps {
  open: boolean;
  hasApiKey: boolean;
  oauthProfile: OAuthProfile | null;
  isDesktop: boolean;
  preferences: AppPreferences;
  shortcutError?: string | null;
  updaterState: UpdaterState;
  onClose: () => void;
  onSaveApiKey: (key: string) => Promise<void>;
  onClearApiKey: () => Promise<void>;
  onStartGoogleOAuth: (clientId: string, clientSecret?: string) => Promise<OAuthProfile>;
  onLogoutGoogleOAuth: () => Promise<void>;
  onClearEmbeddedSessions: () => Promise<void>;
  onSavePreferences: (prefs: AppPreferences) => Promise<void>;
  onCheckForUpdates: () => void;
  onInstallUpdate: () => void;
  onOpenReleases: () => void;
}

const PRESET_SHORTCUTS = ['Ctrl+Shift+G', 'Ctrl+Alt+G', 'Alt+Space', 'Ctrl+Shift+Space'];

function formatCapturedShortcut(e: React.KeyboardEvent<HTMLInputElement>): string | null {
  const parts: string[] = [];
  if (e.ctrlKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');
  if (e.metaKey) parts.push('Super');

  const rawKey = e.key;
  if (['Control', 'Alt', 'Shift', 'Meta'].includes(rawKey)) {
    return null;
  }

  let normalized = rawKey.length === 1 ? rawKey.toUpperCase() : rawKey;
  if (rawKey === ' ') normalized = 'Space';
  if (parts.length === 0) return null;

  parts.push(normalized);
  return parts.join('+');
}

const GoogleMark: React.FC = () => (
  <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
    <path
      fill="#EA4335"
      d="M12 5.04c1.77 0 3.35.61 4.6 1.8l3.43-3.43C17.95 1.48 15.24 0.5 12 0.5 7.31 0.5 3.26 3.19 1.28 7.11l4 3.1C6.22 7.36 8.87 5.04 12 5.04z"
    />
    <path
      fill="#4285F4"
      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.74-2.4 3.59l3.87 3c2.26-2.09 3.55-5.17 3.55-8.83z"
    />
    <path
      fill="#FBBC05"
      d="M5.28 14.29A6.97 6.97 0 0 1 4.9 12c0-.8.14-1.57.38-2.29l-4-3.1A11.46 11.46 0 0 0 .5 12c0 1.86.44 3.62 1.28 5.39l3.5-3.1z"
    />
    <path
      fill="#34A853"
      d="M12 23.5c3.24 0 5.96-1.07 7.94-2.9l-3.87-3c-1.08.72-2.45 1.15-4.07 1.15-3.13 0-5.78-2.11-6.72-4.96l-3.98 3.08C3.26 20.81 7.31 23.5 12 23.5z"
    />
  </svg>
);

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  hasApiKey,
  oauthProfile,
  isDesktop,
  preferences,
  shortcutError,
  onClose,
  onSaveApiKey,
  onClearApiKey,
  onStartGoogleOAuth,
  onLogoutGoogleOAuth,
  onClearEmbeddedSessions,
  onSavePreferences,
  updaterState,
  onCheckForUpdates,
  onInstallUpdate,
  onOpenReleases,
}) => {
  // Embedded WebView session state
  const [clearingWebSessions, setClearingWebSessions] = useState(false);
  const [webSessionStatus, setWebSessionStatus] = useState<string | null>(null);

  // OAuth PKCE state
  const [clientSecretInput, setClientSecretInput] = useState('');
  const [oauthRunning, setOauthRunning] = useState(false);
  const [oauthStatus, setOauthStatus] = useState<string | null>(null);
  const [oauthError, setOauthError] = useState<string | null>(null);

  // API Key state
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);

  // Preferences state
  const [draftPrefs, setDraftPrefs] = useState<AppPreferences>(preferences);
  const [recordingShortcut, setRecordingShortcut] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    if (open) {
      setDraftPrefs(preferences);
      setWebSessionStatus(null);
      setKeyStatus(null);
      setKeyError(null);
      setOauthStatus(null);
      setOauthError(null);
      setRecordingShortcut(false);
    }
  }, [open, preferences]);

  if (!open) return null;

  const handleStartOAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setOauthRunning(true);
    setOauthError(null);
    setOauthStatus(null);
    try {
      const profile = await onStartGoogleOAuth(draftPrefs.oauthClientId, clientSecretInput);
      setClientSecretInput('');
      setDraftPrefs((prev) => ({ ...prev, authMode: 'oauth' }));
      setOauthStatus(`Signed in as ${profile.email}.`);
    } catch (err) {
      setOauthError(err instanceof Error ? err.message : 'Google OAuth sign-in failed.');
    } finally {
      setOauthRunning(false);
    }
  };

  const handleLogoutOAuth = async () => {
    setOauthRunning(true);
    setOauthError(null);
    setOauthStatus(null);
    try {
      await onLogoutGoogleOAuth();
      setDraftPrefs((prev) => ({ ...prev, authMode: 'apiKey' }));
      setOauthStatus('Signed out from Google OAuth.');
    } catch (err) {
      setOauthError(err instanceof Error ? err.message : 'Failed to sign out.');
    } finally {
      setOauthRunning(false);
    }
  };

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim()) {
      setKeyError('Enter your personal Gemini API key.');
      return;
    }
    setSavingKey(true);
    setKeyError(null);
    setKeyStatus(null);
    try {
      await onSaveApiKey(apiKeyInput.trim());
      setApiKeyInput('');
      setDraftPrefs((prev) => ({ ...prev, authMode: 'apiKey' }));
      setKeyStatus('Saved securely to Windows Credential Manager.');
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : 'Failed to store API key.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleClearKey = async () => {
    setSavingKey(true);
    setKeyError(null);
    setKeyStatus(null);
    try {
      await onClearApiKey();
      setKeyStatus('Removed API key from Windows Credential Manager.');
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : 'Failed to remove API key.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleApplyPreferences = async () => {
    setSavingPrefs(true);
    try {
      await onSavePreferences(draftPrefs);
      onClose();
    } finally {
      setSavingPrefs(false);
    }
  };

  const updateBusy =
    updaterState.status === 'downloading' || updaterState.status === 'installing';
  const updateProgress = downloadProgressPercent(updaterState);
  const updateStatusText = (() => {
    switch (updaterState.status) {
      case 'checking':
        return 'Checking GitHub Releases for a signed build…';
      case 'downloading':
        return `Downloading v${updaterState.latestVersion ?? ''} — ${formatBytes(
          updaterState.downloadedBytes,
        )}${
          updaterState.totalBytes ? ` of ${formatBytes(updaterState.totalBytes)}` : ''
        }.`;
      case 'installing':
        return 'Installing now — G AI Studio will restart automatically.';
      case 'current':
        return `You are on the latest release (v${updaterState.currentVersion}).`;
      case 'available':
        return `v${updaterState.latestVersion} is available — you have v${updaterState.currentVersion}.`;
      case 'error':
        return updaterState.error ?? 'The last update attempt failed.';
      default:
        return 'Updates are signed and install in place — no uninstall or reinstall needed.';
    }
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl rounded-xl border border-[#232834] bg-[#12151B] text-[#F3F4F6] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#232834]">
          <h2 className="font-display text-sm font-semibold text-white">
            Settings — OAuth, API & Desktop
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="p-1 rounded text-[#9CA3AF] hover:text-white hover:bg-[#181C24] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5 max-h-[82vh] overflow-y-auto">
          {/* Embedded Google AI Studio & Gemini Pro WebView Sessions */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <GoogleMark />
                <span>In-App Google Sessions (AI Studio &amp; Gemini Pro)</span>
              </div>
            </div>

            <div className="rounded-lg border border-[#232834] bg-[#0B0D11] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Both <span className="text-white font-medium">AI Studio</span> and{' '}
                <span className="text-white font-medium">Gemini Pro</span> run inside this window
                with shared local WebView2 cookies so you can sign in once and switch quota pools.
              </p>
              <button
                type="button"
                disabled={clearingWebSessions || !isDesktop}
                onClick={() => {
                  setClearingWebSessions(true);
                  setWebSessionStatus(null);
                  void onClearEmbeddedSessions()
                    .then(() => {
                      setWebSessionStatus('Cleared embedded Google cookies. Sign in again in AI Studio or Gemini Pro.');
                    })
                    .finally(() => setClearingWebSessions(false));
                }}
                className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#181C24] hover:border-[#DC2626] text-xs text-[#E5E7EB] hover:text-[#FCA5A5] transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{clearingWebSessions ? 'Clearing...' : 'Clear Google Cookies'}</span>
              </button>
            </div>

            {webSessionStatus && (
              <div className="flex items-center gap-1.5 text-xs text-[#16A34A]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{webSessionStatus}</span>
              </div>
            )}
          </section>

          <div className="border-t border-[#232834]" />

          {/* Google OAuth 2.0 (PKCE) Section */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <UserCheck className="w-3.5 h-3.5 text-[#4F8BFF]" />
                <span>Google OAuth 2.0 (API Workbench)</span>
              </div>

              <select
                aria-label="Active Workbench Credential"
                value={draftPrefs.authMode}
                onChange={(e) =>
                  setDraftPrefs((prev) => ({
                    ...prev,
                    authMode: e.target.value as WorkbenchAuthMode,
                  }))
                }
                className="h-7 px-2 rounded-md bg-[#0B0D11] border border-[#232834] text-[11px] text-[#E5E7EB] focus:outline-none focus:border-[#4F8BFF]"
              >
                <option value="apiKey">Use API Key</option>
                <option value="oauth">Use Google OAuth Token</option>
              </select>
            </div>

            <div className="rounded-lg border border-[#232834] bg-[#0B0D11] p-3.5 space-y-3">
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Optional for <span className="text-[#F3F4F6] font-medium">API Workbench</span> mode
                if you use your own Google Cloud Desktop OAuth client. For Pro consumer quota without
                Cloud setup, use the <span className="text-[#F3F4F6] font-medium">AI Studio</span>{' '}
                and <span className="text-[#F3F4F6] font-medium">Gemini Pro</span> tabs directly.
              </p>

              {oauthProfile ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-[#232834] bg-[#12151B] p-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    {oauthProfile.picture ? (
                      <img
                        src={oauthProfile.picture}
                        alt={oauthProfile.name || oauthProfile.email}
                        className="w-8 h-8 rounded-full border border-[#232834] shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#181C24] border border-[#232834] flex items-center justify-center text-xs font-semibold text-[#4F8BFF] shrink-0">
                        {oauthProfile.email.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-white truncate">
                        {oauthProfile.name || oauthProfile.email}
                      </div>
                      <div className="text-[11px] font-mono text-[#9CA3AF] truncate">
                        {oauthProfile.email}
                      </div>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={oauthRunning}
                    onClick={() => void handleLogoutOAuth()}
                    className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#181C24] text-xs text-[#9CA3AF] hover:text-[#DC2626] shrink-0 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              ) : (
                <form onSubmit={handleStartOAuth} className="space-y-2.5">
                  <div className="space-y-1">
                    <label className="block text-[11px] text-[#9CA3AF]">
                      Google Desktop OAuth Client ID
                    </label>
                    <input
                      type="text"
                      value={draftPrefs.oauthClientId}
                      onChange={(e) =>
                        setDraftPrefs((prev) => ({ ...prev, oauthClientId: e.target.value }))
                      }
                      placeholder="1234567890-xxxx.apps.googleusercontent.com"
                      className="w-full h-8 px-2.5 rounded-md bg-[#12151B] border border-[#232834] font-mono text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#4F8BFF]"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="block text-[11px] text-[#9CA3AF]">
                        Client Secret (optional)
                      </label>
                      <input
                        type="password"
                        value={clientSecretInput}
                        onChange={(e) => setClientSecretInput(e.target.value)}
                        placeholder="Optional for Desktop clients"
                        className="w-full h-8 px-2.5 rounded-md bg-[#12151B] border border-[#232834] font-mono text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#4F8BFF]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="block text-[11px] text-[#9CA3AF]">
                        GCP Project ID (optional)
                      </label>
                      <input
                        type="text"
                        value={draftPrefs.gcpProjectId}
                        onChange={(e) =>
                          setDraftPrefs((prev) => ({ ...prev, gcpProjectId: e.target.value }))
                        }
                        placeholder="x-goog-user-project"
                        className="w-full h-8 px-2.5 rounded-md bg-[#12151B] border border-[#232834] font-mono text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#4F8BFF]"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={oauthRunning || !draftPrefs.oauthClientId.trim()}
                    className="h-9 px-4 inline-flex items-center gap-2.5 rounded-lg bg-white hover:bg-[#F3F4F6] disabled:opacity-50 text-xs font-semibold text-[#1F2937] transition-colors cursor-pointer"
                  >
                    <GoogleMark />
                    <span>
                      {oauthRunning ? 'Waiting for browser sign-in...' : 'Sign in with Google OAuth'}
                    </span>
                  </button>
                </form>
              )}

              {oauthStatus && (
                <div className="flex items-center gap-1.5 text-xs text-[#16A34A]">
                  <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                  <span>{oauthStatus}</span>
                </div>
              )}
              {oauthError && (
                <div className="flex items-start gap-1.5 text-xs text-[#DC2626]">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{oauthError}</span>
                </div>
              )}
            </div>
          </section>

          <div className="border-t border-[#232834]" />

          {/* Personal Gemini API Key */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 font-semibold text-white">
                <KeyRound className="w-3.5 h-3.5 text-[#4F8BFF]" />
                <span>Personal Gemini API Key</span>
              </div>
              <span className={`font-mono text-[11px] ${hasApiKey ? 'text-[#16A34A]' : 'text-[#6B7280]'}`}>
                {hasApiKey ? 'Stored in Credential Manager' : 'Not configured'}
              </span>
            </div>

            <form onSubmit={handleSaveKey} className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={
                    hasApiKey ? 'Enter new key to replace saved key...' : 'Paste AIza... Gemini API key'
                  }
                  className="w-full h-9 pl-3 pr-9 rounded-lg bg-[#0B0D11] border border-[#232834] text-xs font-mono text-white placeholder-[#6B7280] focus:outline-none focus:border-[#4F8BFF]"
                />
                <button
                  type="button"
                  onClick={() => setShowKey((s) => !s)}
                  aria-label={showKey ? 'Hide key' : 'Show key'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-white cursor-pointer"
                >
                  {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                </button>
              </div>
              <button
                type="submit"
                disabled={savingKey || !isDesktop}
                className="h-9 px-3.5 rounded-lg bg-[#4F8BFF] hover:bg-[#6BA0FF] disabled:opacity-45 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Save Key
              </button>
              {hasApiKey && (
                <button
                  type="button"
                  onClick={() => void handleClearKey()}
                  disabled={savingKey}
                  title="Remove saved API key"
                  aria-label="Remove saved API key"
                  className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-[#232834] bg-[#181C24] text-[#9CA3AF] hover:text-[#DC2626] transition-colors shrink-0 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </form>

            {keyStatus && (
              <div className="flex items-center gap-1.5 text-xs text-[#16A34A]">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>{keyStatus}</span>
              </div>
            )}
            {keyError && (
              <div className="flex items-center gap-1.5 text-xs text-[#DC2626]">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{keyError}</span>
              </div>
            )}
          </section>

          <div className="border-t border-[#232834]" />

          {/* Global Summon Shortcut */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-white">
              <Keyboard className="w-3.5 h-3.5 text-[#4F8BFF]" />
              <span>Global Summon Hotkey</span>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={recordingShortcut ? 'Press shortcut combination...' : draftPrefs.summonShortcut}
                onFocus={() => setRecordingShortcut(true)}
                onBlur={() => setRecordingShortcut(false)}
                onKeyDown={(e) => {
                  e.preventDefault();
                  const captured = formatCapturedShortcut(e);
                  if (captured) {
                    setDraftPrefs((prev) => ({ ...prev, summonShortcut: captured }));
                    setRecordingShortcut(false);
                  }
                }}
                className="flex-1 h-9 px-3 rounded-lg bg-[#0B0D11] border border-[#232834] font-mono text-xs text-white focus:outline-none focus:border-[#4F8BFF] cursor-pointer"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {PRESET_SHORTCUTS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setDraftPrefs((prev) => ({ ...prev, summonShortcut: preset }))}
                  className={`px-2 py-1 rounded border font-mono text-[11px] transition-colors cursor-pointer ${
                    draftPrefs.summonShortcut === preset
                      ? 'border-[#4F8BFF] bg-[#4F8BFF]/15 text-white'
                      : 'border-[#232834] bg-[#181C24] text-[#9CA3AF] hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            {shortcutError && (
              <div className="flex items-start gap-2 rounded-lg border border-[#D97706]/40 bg-[#D97706]/10 p-2.5 text-xs text-[#FBBF24]">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{shortcutError}</span>
              </div>
            )}
          </section>

          <div className="border-t border-[#232834]" />

          {/* Window Behavior & Default Model */}
          <section className="space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-white">Minimize to System Tray on Close</div>
                <div className="text-[11px] text-[#6B7280]">
                  Keep studio instant-ready in the Windows tray when closing the window
                </div>
              </div>
              <input
                type="checkbox"
                checked={draftPrefs.minimizeToTray}
                onChange={(e) =>
                  setDraftPrefs((prev) => ({ ...prev, minimizeToTray: e.target.checked }))
                }
                className="w-4 h-4 accent-[#4F8BFF] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-white">Always on Top</div>
                <div className="text-[11px] text-[#6B7280]">
                  Float window above editors, terminals, and creative suites
                </div>
              </div>
              <input
                type="checkbox"
                checked={draftPrefs.alwaysOnTop}
                onChange={(e) =>
                  setDraftPrefs((prev) => ({ ...prev, alwaysOnTop: e.target.checked }))
                }
                className="w-4 h-4 accent-[#4F8BFF] cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-white">Launch at Windows Login</div>
                <div className="text-[11px] text-[#6B7280]">
                  Start silently alongside Windows so your hotkey always works
                </div>
              </div>
              <input
                type="checkbox"
                checked={draftPrefs.launchAtLogin}
                onChange={(e) =>
                  setDraftPrefs((prev) => ({ ...prev, launchAtLogin: e.target.checked }))
                }
                className="w-4 h-4 accent-[#4F8BFF] cursor-pointer"
              />
            </label>

            <div className="pt-1 flex items-center justify-between gap-4">
              <div className="text-xs font-medium text-white">Default Model</div>
              <select
                value={draftPrefs.defaultModel}
                onChange={(e) =>
                  setDraftPrefs((prev) => ({
                    ...prev,
                    defaultModel: e.target.value as GeminiModelId,
                  }))
                }
                className="h-8 px-2.5 rounded-lg bg-[#0B0D11] border border-[#232834] text-xs text-white focus:outline-none focus:border-[#4F8BFF]"
              >
                {GEMINI_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <div className="border-t border-[#232834]" />

          {/* Application Updates */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <Package className="w-3.5 h-3.5 text-[#4F8BFF]" />
                <span>Application Updates</span>
              </div>
              <span className="text-[11px] font-mono text-[#9CA3AF]">
                v{updaterState.currentVersion || '—'}
              </span>
            </div>

            <div className="rounded-lg border border-[#232834] bg-[#0B0D11] p-3.5 space-y-2.5">
              <p
                className={`text-xs leading-relaxed ${
                  updaterState.status === 'error' ? 'text-[#FCA5A5]' : 'text-[#9CA3AF]'
                }`}
              >
                {updateStatusText}
              </p>

              {updateBusy && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#181C24]">
                  <div
                    className={`h-full rounded-full bg-[#4F8BFF] transition-[width] duration-200 ${
                      updaterState.status === 'installing' ? 'w-full animate-pulse' : ''
                    }`}
                    style={
                      updaterState.status === 'installing'
                        ? undefined
                        : { width: `${updateProgress ?? 12}%` }
                    }
                  />
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                {updaterState.status === 'available' && (
                  <button
                    type="button"
                    disabled={!isDesktop}
                    onClick={onInstallUpdate}
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-[#4F8BFF] hover:bg-[#6BA0FF] disabled:opacity-50 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                    <span>Install v{updaterState.latestVersion} &amp; restart</span>
                  </button>
                )}

                {updaterState.status === 'error' && (
                  <button
                    type="button"
                    disabled={!isDesktop}
                    onClick={onInstallUpdate}
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-[#4F8BFF] hover:bg-[#6BA0FF] disabled:opacity-50 text-xs font-semibold text-white transition-colors cursor-pointer"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                    <span>Retry install</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={!isDesktop || updateBusy || updaterState.status === 'checking'}
                  onClick={onCheckForUpdates}
                  className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#181C24] text-xs text-[#E5E7EB] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${
                      updaterState.status === 'checking' ? 'animate-spin' : ''
                    }`}
                  />
                  <span>
                    {updaterState.status === 'checking' ? 'Checking…' : 'Check for Updates'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!isDesktop}
                  onClick={onOpenReleases}
                  className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#181C24] text-xs text-[#9CA3AF] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-45"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Release Notes</span>
                </button>
              </div>

              {!isDesktop && (
                <p className="text-[11px] text-[#6B7280]">
                  In-app updates are available in the installed Windows desktop app.
                </p>
              )}
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#232834] bg-[#0E1117] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg border border-[#232834] text-xs text-[#9CA3AF] hover:text-white transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={savingPrefs}
            onClick={() => void handleApplyPreferences()}
            className="h-8 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-[#4F8BFF] hover:bg-[#6BA0FF] disabled:opacity-50 text-xs font-medium text-white transition-colors cursor-pointer"
          >
            <Check className="w-3.5 h-3.5" />
            <span>Save Preferences</span>
          </button>
        </div>
      </div>
    </div>
  );
};
