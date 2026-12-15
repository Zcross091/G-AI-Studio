import React, { useEffect, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownToLine,
  Check,
  ExternalLink,
  Eye,
  EyeOff,
  FileKey2,
  KeyRound,
  Keyboard,
  LogOut,
  Package,
  RefreshCw,
  Server,
  ShieldCheck,
  Trash2,
  Upload,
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
  type ApiKeyEntry,
  type AppPreferences,
  type CredentialHealthInfo,
  type FreellmapiModelInfo,
  type GeminiModelId,
  type OAuthProfile,
  type QuotaUsageSnapshot,
  type ServiceAccountStatus,
  type ThemeMode,
  type WorkbenchAuthMode,
} from '../types';
import { listApiKeys } from '../lib/tauri';

interface SettingsModalProps {
  open: boolean;
  hasApiKey: boolean;
  hasFreellmapiKey: boolean;
  freellmapiModels: FreellmapiModelInfo[];
  apiKeys: ApiKeyEntry[];
  oauthProfile: OAuthProfile | null;
  serviceAccount: ServiceAccountStatus | null;
  quotaUsage: QuotaUsageSnapshot;
  isDesktop: boolean;
  preferences: AppPreferences;
  shortcutError?: string | null;
  updaterState: UpdaterState;
  onClose: () => void;
  onSaveApiKey: (id: string, name: string, key: string) => Promise<void>;
  onDeleteApiKey: (id: string) => Promise<void>;
  onGetApiKey: (id: string) => Promise<string>;
  onClearApiKey?: () => Promise<void>;
  onSaveFreellmapiKey: (apiKey: string) => Promise<void>;
  onClearFreellmapiKey: () => Promise<void>;
  onFetchFreellmapiModels: (baseUrl: string) => Promise<FreellmapiModelInfo[]>;
  onStartGoogleOAuth: (clientId: string, clientSecret?: string) => Promise<OAuthProfile>;
  onLogoutGoogleOAuth: () => Promise<void>;
  onConnectServiceAccount: (jsonContent: string) => Promise<ServiceAccountStatus>;
  onDisconnectServiceAccount: () => Promise<void>;
  onCheckCredentialHealth: () => Promise<CredentialHealthInfo>;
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
  hasApiKey: _hasApiKey,
  hasFreellmapiKey,
  freellmapiModels,
  apiKeys,
  oauthProfile,
  serviceAccount,
  quotaUsage,
  isDesktop,
  preferences,
  shortcutError,
  onClose,
  onSaveApiKey,
  onDeleteApiKey,
  onGetApiKey,
  onClearApiKey: _onClearApiKey,
  onSaveFreellmapiKey,
  onClearFreellmapiKey,
  onFetchFreellmapiModels,
  onStartGoogleOAuth,
  onLogoutGoogleOAuth,
  onConnectServiceAccount,
  onDisconnectServiceAccount,
  onCheckCredentialHealth,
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

  // OAuth PKCE, Service Account & FreeLLMAPI state
  const [oauthTab, setOauthTab] = useState<'pkce' | 'serviceAccount' | 'freellmapi'>('pkce');
  const [clientSecretInput, setClientSecretInput] = useState('');
  const [oauthRunning, setOauthRunning] = useState(false);
  const [oauthStatus, setOauthStatus] = useState<string | null>(null);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [serviceAccountJsonInput, setServiceAccountJsonInput] = useState('');
  const [saRunning, setSaRunning] = useState(false);
  const [freellmapiKeyInput, setFreellmapiKeyInput] = useState('');
  const [showFreellmapiKey, setShowFreellmapiKey] = useState(false);
  const [freellmapiSavingKey, setFreellmapiSavingKey] = useState(false);
  const [freellmapiFetching, setFreellmapiFetching] = useState(false);
  const [checkingHealth, setCheckingHealth] = useState(false);
  const [healthInfo, setHealthInfo] = useState<CredentialHealthInfo | null>(null);

  // API Key state
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [apiKeyNameInput, setApiKeyNameInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);
  const [editingKeyId, setEditingKeyId] = useState<string | null>(null);
  const [savedKeys, setSavedKeys] = useState<ApiKeyEntry[]>([]);

  // Load saved keys on open
  useEffect(() => {
    if (open) {
      setSavedKeys(apiKeys);
    }
  }, [open, apiKeys]);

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
      setHealthInfo(null);
      setFreellmapiKeyInput('');
      setOauthTab(
        preferences.authMode === 'freellmapi'
          ? 'freellmapi'
          : preferences.authMode === 'serviceAccount'
            ? 'serviceAccount'
            : 'pkce',
      );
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

  const handleConnectServiceAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceAccountJsonInput.trim()) return;
    setSaRunning(true);
    setOauthError(null);
    setOauthStatus(null);
    try {
      const status = await onConnectServiceAccount(serviceAccountJsonInput);
      setServiceAccountJsonInput('');
      setDraftPrefs((prev) => ({
        ...prev,
        authMode: 'serviceAccount',
        gcpProjectId: prev.gcpProjectId.trim() || status.projectId || '',
      }));
      setOauthStatus(`Connected service account ${status.clientEmail}.`);
    } catch (err) {
      setOauthError(err instanceof Error ? err.message : 'Service account verification failed.');
    } finally {
      setSaRunning(false);
    }
  };

  const handleDisconnectServiceAccount = async () => {
    setSaRunning(true);
    setOauthError(null);
    setOauthStatus(null);
    try {
      await onDisconnectServiceAccount();
      setDraftPrefs((prev) => ({
        ...prev,
        authMode: prev.authMode === 'serviceAccount' ? 'apiKey' : prev.authMode,
      }));
      setOauthStatus('Removed service account credentials.');
    } catch (err) {
      setOauthError(err instanceof Error ? err.message : 'Failed to disconnect service account.');
    } finally {
      setSaRunning(false);
    }
  };

  const handleUploadServiceAccountFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setServiceAccountJsonInput(reader.result);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCheckHealth = async () => {
    setCheckingHealth(true);
    try {
      const info = await onCheckCredentialHealth();
      setHealthInfo(info);
    } catch (err) {
      setHealthInfo({
        ok: false,
        authMode: draftPrefs.authMode,
        summary: err instanceof Error ? err.message : 'Credential check failed.',
      });
    } finally {
      setCheckingHealth(false);
    }
  };

  const handleSaveFreellmapiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!freellmapiKeyInput.trim()) return;
    setFreellmapiSavingKey(true);
    setOauthError(null);
    setOauthStatus(null);
    try {
      await onSaveFreellmapiKey(freellmapiKeyInput.trim());
      setFreellmapiKeyInput('');
      setOauthStatus('Saved FreeLLMAPI bearer key to Windows Credential Manager.');
    } catch (err) {
      setOauthError(err instanceof Error ? err.message : 'Failed to save FreeLLMAPI key.');
    } finally {
      setFreellmapiSavingKey(false);
    }
  };

  const handleClearFreellmapiKey = async () => {
    setFreellmapiSavingKey(true);
    setOauthError(null);
    setOauthStatus(null);
    try {
      await onClearFreellmapiKey();
      setOauthStatus('Cleared FreeLLMAPI bearer key from Windows Credential Manager.');
    } catch (err) {
      setOauthError(err instanceof Error ? err.message : 'Failed to clear FreeLLMAPI key.');
    } finally {
      setFreellmapiSavingKey(false);
    }
  };

  const handleFetchFreellmapiModels = async () => {
    setFreellmapiFetching(true);
    setOauthError(null);
    setOauthStatus(null);
    try {
      const models = await onFetchFreellmapiModels(draftPrefs.freellmapiBaseUrl);
      setOauthStatus(
        `Connected to FreeLLMAPI gateway (${models.length} model${models.length === 1 ? '' : 's'} discovered).`,
      );
    } catch (err) {
      setOauthError(err instanceof Error ? err.message : 'Failed to fetch FreeLLMAPI models.');
    } finally {
      setFreellmapiFetching(false);
    }
  };

  const handleSaveKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apiKeyInput.trim()) {
      setKeyError('Enter your personal Gemini API key.');
      return;
    }
    if (!apiKeyNameInput.trim()) {
      setKeyError('Enter a name for this API key.');
      return;
    }
    setSavingKey(true);
    setKeyError(null);
    setKeyStatus(null);
    try {
      const id = editingKeyId ?? `key-${Date.now()}`;
      await onSaveApiKey(id, apiKeyNameInput.trim(), apiKeyInput.trim());
      setApiKeyInput('');
      setApiKeyNameInput('');
      setEditingKeyId(null);
      setSavedKeys(await listApiKeys());
      setDraftPrefs((prev) => ({ ...prev, authMode: 'apiKey' }));
      setKeyStatus(editingKeyId ? 'Updated API key.' : 'Saved API key to Credential Manager.');
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : 'Failed to store API key.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleEditKey = async (key: ApiKeyEntry) => {
    try {
      const fullKey = await onGetApiKey(key.id);
      setApiKeyInput(fullKey);
      setApiKeyNameInput(key.name);
      setEditingKeyId(key.id);
      setKeyStatus(`Editing "${key.name}" — modify and save to update.`);
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : 'Failed to load API key.');
    }
  };

  const handleDeleteKey = async (id: string) => {
    setSavingKey(true);
    setKeyError(null);
    setKeyStatus(null);
    try {
      await onDeleteApiKey(id);
      setSavedKeys(await listApiKeys());
      setKeyStatus('Removed API key from Credential Manager.');
    } catch (err) {
      setKeyError(err instanceof Error ? err.message : 'Failed to remove API key.');
    } finally {
      setSavingKey(false);
    }
  };

  const handleNewKey = () => {
    setApiKeyInput('');
    setApiKeyNameInput('');
    setEditingKeyId(null);
    setKeyStatus(null);
    setKeyError(null);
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

          {/* Google OAuth 2.0 (PKCE), Service Account & Quota Section */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <UserCheck className="w-3.5 h-3.5 text-[#4F8BFF]" />
                <span>Workbench Providers — OAuth, Service Account &amp; FreeLLMAPI</span>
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
                <option value="serviceAccount">Use Service Account</option>
                <option value="freellmapi">Use FreeLLMAPI Gateway</option>
              </select>
            </div>

            <div className="rounded-lg border border-[#232834] bg-[#0B0D11] p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-md border border-[#232834] bg-[#12151B] p-0.5">
                  <button
                    type="button"
                    onClick={() => setOauthTab('pkce')}
                    className={`h-7 px-2.5 rounded text-[11px] font-medium cursor-pointer ${
                      oauthTab === 'pkce'
                        ? 'bg-[#181C24] text-white'
                        : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    OAuth 2.0 (PKCE)
                  </button>
                  <button
                    type="button"
                    onClick={() => setOauthTab('serviceAccount')}
                    className={`h-7 px-2.5 rounded text-[11px] font-medium cursor-pointer inline-flex items-center gap-1.5 ${
                      oauthTab === 'serviceAccount'
                        ? 'bg-[#181C24] text-white'
                        : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    <FileKey2 className="w-3 h-3" />
                    <span>Service Account JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOauthTab('freellmapi')}
                    className={`h-7 px-2.5 rounded text-[11px] font-medium cursor-pointer inline-flex items-center gap-1.5 ${
                      oauthTab === 'freellmapi'
                        ? 'bg-[#181C24] text-white'
                        : 'text-[#9CA3AF] hover:text-white'
                    }`}
                  >
                    <Server className="w-3 h-3" />
                    <span>FreeLLMAPI</span>
                  </button>
                </div>

                <span className="text-[11px] font-mono text-[#6B7280]">
                  Active: {draftPrefs.authMode}
                </span>
              </div>

              {oauthTab === 'pkce' ? (
                <>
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
                </>
              ) : oauthTab === 'serviceAccount' ? (
                <div className="space-y-2.5">
                  <p className="text-xs text-[#9CA3AF] leading-relaxed">
                    Sign RS256 OAuth assertions locally using a Google Cloud Service Account JSON key
                    stored in Windows Credential Manager.
                  </p>

                  {serviceAccount ? (
                    <div className="flex items-center justify-between gap-3 rounded-lg border border-[#232834] bg-[#12151B] p-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="text-xs font-semibold text-white truncate">
                          {serviceAccount.clientEmail}
                        </div>
                        <div className="text-[11px] font-mono text-[#9CA3AF] truncate">
                          {serviceAccount.projectId
                            ? `Project: ${serviceAccount.projectId}`
                            : serviceAccount.tokenUri}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={saRunning}
                        onClick={() => void handleDisconnectServiceAccount()}
                        className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#181C24] text-xs text-[#9CA3AF] hover:text-[#DC2626] shrink-0 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>
                  ) : (
                    <form onSubmit={handleConnectServiceAccount} className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="text-[11px] text-[#9CA3AF]">
                          Service Account JSON Key
                        </label>
                        <label className="inline-flex items-center gap-1 text-[11px] text-[#4F8BFF] hover:text-[#6BA0FF] cursor-pointer">
                          <Upload className="w-3 h-3" />
                          <span>Load .json file</span>
                          <input
                            type="file"
                            accept=".json,application/json"
                            onChange={handleUploadServiceAccountFile}
                            className="hidden"
                          />
                        </label>
                      </div>
                      <textarea
                        rows={4}
                        value={serviceAccountJsonInput}
                        onChange={(e) => setServiceAccountJsonInput(e.target.value)}
                        placeholder='{"type": "service_account", "project_id": "...", "client_email": "...", "private_key": "-----BEGIN PRIVATE KEY-----..."}'
                        className="w-full p-2.5 rounded-md bg-[#12151B] border border-[#232834] font-mono text-[11px] text-white placeholder-[#6B7280] focus:outline-none focus:border-[#4F8BFF] resize-y"
                      />
                      <button
                        type="submit"
                        disabled={saRunning || !isDesktop || !serviceAccountJsonInput.trim()}
                        className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#4F8BFF] hover:bg-[#6BA0FF] disabled:opacity-45 text-xs font-medium text-white cursor-pointer"
                      >
                        <FileKey2 className="w-3.5 h-3.5" />
                        <span>
                          {saRunning ? 'Verifying JWT & Token...' : 'Verify & Save Service Account'}
                        </span>
                      </button>
                    </form>
                  )}
                </div>
              ) : oauthTab === 'freellmapi' ? (
                <div className="space-y-3">
                  <p className="text-xs text-[#9CA3AF] leading-relaxed">
                    Route API Workbench requests through a running{' '}
                    <span className="text-[#F3F4F6] font-medium">FreeLLMAPI</span> OpenAI-compatible
                    gateway that handles multi-provider free-tier failover (Groq, Cerebras,
                    OpenRouter, Gemini, Mistral, DeepSeek, and more), with full streaming, retries
                    on <span className="font-mono text-[#D1D5DB]">auto</span>, and MCP tool calling.
                  </p>

                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="text-[11px] text-[#9CA3AF]">
                        Gateway Base URL (OpenAI v1)
                      </label>
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setDraftPrefs((prev) => ({
                              ...prev,
                              freellmapiBaseUrl: 'http://localhost:3001/v1',
                            }))
                          }
                          className="h-6 px-2 rounded border border-[#232834] bg-[#12151B] hover:border-[#4F8BFF] font-mono text-[10.5px] text-[#9CA3AF] hover:text-white cursor-pointer"
                        >
                          Server :3001
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftPrefs((prev) => ({
                              ...prev,
                              freellmapiBaseUrl: 'http://localhost:31415/v1',
                            }))
                          }
                          className="h-6 px-2 rounded border border-[#232834] bg-[#12151B] hover:border-[#4F8BFF] font-mono text-[10.5px] text-[#9CA3AF] hover:text-white cursor-pointer"
                        >
                          Desktop :31415
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={draftPrefs.freellmapiBaseUrl}
                        onChange={(e) =>
                          setDraftPrefs((prev) => ({
                            ...prev,
                            freellmapiBaseUrl: e.target.value,
                          }))
                        }
                        placeholder="http://localhost:3001/v1"
                        className="flex-1 h-8 px-2.5 rounded-md bg-[#12151B] border border-[#232834] font-mono text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#4F8BFF]"
                      />
                      <button
                        type="button"
                        disabled={freellmapiFetching || !isDesktop || !draftPrefs.freellmapiBaseUrl.trim()}
                        onClick={() => void handleFetchFreellmapiModels()}
                        className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#181C24] hover:border-[#4F8BFF] disabled:opacity-45 text-xs text-[#E5E7EB] whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${freellmapiFetching ? 'animate-spin' : ''}`} />
                        <span>{freellmapiFetching ? 'Fetching...' : 'Fetch Models'}</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="block text-[11px] text-[#9CA3AF]">
                      Default FreeLLMAPI Model
                    </label>
                    <select
                      aria-label="Default FreeLLMAPI Model"
                      value={draftPrefs.freellmapiModel || 'auto'}
                      onChange={(e) =>
                        setDraftPrefs((prev) => ({
                          ...prev,
                          freellmapiModel: e.target.value,
                        }))
                      }
                      className="w-full h-8 px-2.5 rounded-md bg-[#12151B] border border-[#232834] font-mono text-xs text-white focus:outline-none focus:border-[#4F8BFF]"
                    >
                      {!freellmapiModels.some((m) => m.id === 'auto') && (
                        <option value="auto">auto — FreeLLMAPI Smart Router</option>
                      )}
                      {freellmapiModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.id}
                          {m.ownedBy ? ` (${m.ownedBy})` : ''}
                        </option>
                      ))}
                      {draftPrefs.freellmapiModel &&
                        draftPrefs.freellmapiModel !== 'auto' &&
                        !freellmapiModels.some((m) => m.id === draftPrefs.freellmapiModel) && (
                          <option value={draftPrefs.freellmapiModel}>
                            {draftPrefs.freellmapiModel}
                          </option>
                        )}
                    </select>
                  </div>

                  <form onSubmit={handleSaveFreellmapiKey} className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] text-[#9CA3AF]">
                        Bearer API Key (optional for localhost gateways)
                      </label>
                      <span
                        className={`text-[10.5px] font-mono ${
                          hasFreellmapiKey ? 'text-[#16A34A]' : 'text-[#6B7280]'
                        }`}
                      >
                        {hasFreellmapiKey ? 'Saved in Credential Manager' : 'Not set'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <input
                          type={showFreellmapiKey ? 'text' : 'password'}
                          value={freellmapiKeyInput}
                          onChange={(e) => setFreellmapiKeyInput(e.target.value)}
                          placeholder={
                            hasFreellmapiKey
                              ? 'Stored in Windows Credential Manager — enter to replace'
                              : 'fll_... (optional if local auth is disabled)'
                          }
                          className="w-full h-8 pl-2.5 pr-8 rounded-md bg-[#12151B] border border-[#232834] font-mono text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#4F8BFF]"
                        />
                        <button
                          type="button"
                          onClick={() => setShowFreellmapiKey((s) => !s)}
                          aria-label={showFreellmapiKey ? 'Hide FreeLLMAPI key' : 'Show FreeLLMAPI key'}
                          className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-white cursor-pointer"
                        >
                          {showFreellmapiKey ? (
                            <EyeOff className="w-3.5 h-3.5" />
                          ) : (
                            <Eye className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                      <button
                        type="submit"
                        disabled={freellmapiSavingKey || !isDesktop || !freellmapiKeyInput.trim()}
                        className="h-8 px-3 rounded-md bg-[#4F8BFF] hover:bg-[#6BA0FF] disabled:opacity-45 text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Save Key
                      </button>
                      {hasFreellmapiKey && (
                        <button
                          type="button"
                          disabled={freellmapiSavingKey || !isDesktop}
                          onClick={() => void handleClearFreellmapiKey()}
                          className="h-8 px-2.5 rounded-md border border-[#232834] bg-[#181C24] text-xs text-[#9CA3AF] hover:text-[#DC2626] hover:border-[#DC2626] whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </form>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-[#6B7280]">
                      Click Save Settings below to persist gateway URL &amp; model changes.
                    </span>
                    {draftPrefs.authMode !== 'freellmapi' && (
                      <button
                        type="button"
                        onClick={() =>
                          setDraftPrefs((prev) => ({ ...prev, authMode: 'freellmapi' }))
                        }
                        className="h-7 px-2.5 rounded-md border border-[#4F8BFF]/60 bg-[#4F8BFF]/15 text-[11px] font-medium text-white hover:bg-[#4F8BFF]/25 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Set as Active Provider
                      </button>
                    )}
                  </div>
                </div>
              ) : null}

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

              {/* Quota Usage & Credential Health */}
              <div className="pt-2.5 border-t border-[#232834] space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-white">
                    <Activity className="w-3.5 h-3.5 text-[#4F8BFF]" />
                    <span>API Quota &amp; Credential Status</span>
                  </div>
                  <button
                    type="button"
                    disabled={checkingHealth || !isDesktop}
                    onClick={() => void handleCheckHealth()}
                    className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#12151B] hover:border-[#4F8BFF] disabled:opacity-45 text-[11px] text-[#E5E7EB] cursor-pointer"
                  >
                    <RefreshCw className={`w-3 h-3 ${checkingHealth ? 'animate-spin' : ''}`} />
                    <span>{checkingHealth ? 'Checking...' : 'Verify Credential'}</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] font-mono tabular-nums">
                  <div className="rounded bg-[#12151B] border border-[#232834] px-2.5 py-1.5">
                    <div className="text-[10px] text-[#6B7280] uppercase">RPM (60s)</div>
                    <div className="text-xs font-semibold text-white">
                      {quotaUsage.requestsLastMinute} req
                    </div>
                  </div>
                  <div className="rounded bg-[#12151B] border border-[#232834] px-2.5 py-1.5">
                    <div className="text-[10px] text-[#6B7280] uppercase">TPM (60s)</div>
                    <div className="text-xs font-semibold text-white">
                      {quotaUsage.tokensLastMinute.toLocaleString()} tok
                    </div>
                  </div>
                  <div className="rounded bg-[#12151B] border border-[#232834] px-2.5 py-1.5">
                    <div className="text-[10px] text-[#6B7280] uppercase">Session Tokens</div>
                    <div className="text-xs font-semibold text-white">
                      {(
                        quotaUsage.sessionPromptTokens +
                        quotaUsage.sessionOutputTokens +
                        quotaUsage.sessionThoughtTokens
                      ).toLocaleString()}
                    </div>
                  </div>
                  <div className="rounded bg-[#12151B] border border-[#232834] px-2.5 py-1.5">
                    <div className="text-[10px] text-[#6B7280] uppercase">429 Rate Limits</div>
                    <div
                      className={`text-xs font-semibold ${
                        quotaUsage.rateLimitedCount > 0 ? 'text-[#FBBF24]' : 'text-[#16A34A]'
                      }`}
                    >
                      {quotaUsage.rateLimitedCount}
                    </div>
                  </div>
                </div>

                {quotaUsage.totalRequests > 0 && (
                  <div className="text-[10.5px] font-mono text-[#6B7280] tabular-nums">
                    Prompt: {quotaUsage.sessionPromptTokens.toLocaleString()} · Output:{' '}
                    {quotaUsage.sessionOutputTokens.toLocaleString()} · Thought:{' '}
                    {quotaUsage.sessionThoughtTokens.toLocaleString()} · Total requests:{' '}
                    {quotaUsage.totalRequests}
                  </div>
                )}

                {healthInfo && (
                  <div
                    className={`rounded-md border px-2.5 py-2 text-[11px] space-y-0.5 ${
                      healthInfo.ok
                        ? 'border-[#16A34A]/40 bg-[#16A34A]/10 text-[#BBF7D0]'
                        : 'border-[#DC2626]/40 bg-[#DC2626]/10 text-[#FCA5A5]'
                    }`}
                  >
                    <div className="font-semibold">{healthInfo.summary}</div>
                    {healthInfo.accountLabel && (
                      <div className="font-mono text-[10.5px]">Account: {healthInfo.accountLabel}</div>
                    )}
                    {healthInfo.expiresAt && (
                      <div className="font-mono text-[10.5px]">
                        Token expires: {new Date(healthInfo.expiresAt * 1000).toLocaleTimeString()}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>

          <div className="border-t border-[#232834]" />

          {/* Personal Gemini API Keys */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 font-semibold text-white">
                <KeyRound className="w-3.5 h-3.5 text-[#4F8BFF]" />
                <span>Personal Gemini API Keys</span>
              </div>
              <button
                type="button"
                onClick={handleNewKey}
                className="h-7 px-2 inline-flex items-center gap-1.5 rounded-md bg-[#4F8BFF] hover:bg-[#6BA0FF] text-[11px] font-medium text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                <span>+ Add Key</span>
              </button>
            </div>

            {savedKeys.length > 0 && (
              <div className="space-y-2">
                {savedKeys.map((key) => (
                  <div
                    key={key.id}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg border border-[#232834] bg-[#0B0D11]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-[#181C24] border border-[#232834] flex items-center justify-center shrink-0">
                        <KeyRound className="w-4 h-4 text-[#4F8BFF]" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-white truncate">{key.name}</div>
                        <div className="text-[11px] font-mono text-[#6B7280] truncate">
                          {key.key.slice(0, 8)}... • {new Date(key.createdAt * 1000).toLocaleDateString()}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditKey(key)}
                        className="h-7 px-2 rounded-md border border-[#232834] bg-[#181C24] hover:border-[#4F8BFF] text-xs text-[#E5E7EB] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteKey(key.id)}
                        disabled={savingKey}
                        title="Delete API key"
                        className="h-7 px-2 rounded-md border border-[#232834] bg-[#181C24] text-[#9CA3AF] hover:text-[#DC2626] hover:border-[#DC2626] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-lg border border-dashed border-[#232834] bg-[#0B0D11] p-3 space-y-2">
              <form onSubmit={handleSaveKey} className="space-y-2">
                <div>
                  <label className="block text-[11px] text-[#9CA3AF] mb-1">Key Name</label>
                  <input
                    type="text"
                    value={apiKeyNameInput}
                    onChange={(e) => setApiKeyNameInput(e.target.value)}
                    placeholder="e.g. Personal, Work, Testing..."
                    className="w-full h-8 px-2.5 rounded-md bg-[#12151B] border border-[#232834] text-xs text-white placeholder-[#6B7280] focus:outline-none focus:border-[#4F8BFF]"
                  />
                </div>
                <div className="relative">
                  <label className="block text-[11px] text-[#9CA3AF] mb-1">API Key</label>
                  <input
                    type={showKey ? 'text' : 'password'}
                    value={apiKeyInput}
                    onChange={(e) => setApiKeyInput(e.target.value)}
                    placeholder={editingKeyId ? 'Leave blank to keep current key...' : 'Paste AIza... Gemini API key'}
                    className="w-full h-8 pl-3 pr-9 rounded-md bg-[#12151B] border border-[#232834] text-xs font-mono text-white placeholder-[#6B7280] focus:outline-none focus:border-[#4F8BFF]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    aria-label={showKey ? 'Hide key' : 'Show key'}
                    className="absolute right-2.5 top-[35px] -translate-y-1/2 text-[#6B7280] hover:text-white cursor-pointer"
                  >
                    {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="submit"
                    disabled={savingKey || !isDesktop || (!apiKeyInput.trim() && !editingKeyId)}
                    className="h-8 px-3 rounded-lg bg-[#4F8BFF] hover:bg-[#6BA0FF] disabled:opacity-45 text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {editingKeyId ? 'Update Key' : 'Save Key'}
                  </button>
                  {editingKeyId && (
                    <button
                      type="button"
                      onClick={handleNewKey}
                      disabled={savingKey}
                      className="h-8 px-3 rounded-lg border border-[#232834] bg-[#181C24] text-xs text-[#9CA3AF] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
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
            </div>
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

            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <div>
                <div className="text-xs font-medium text-white">Auto-name Sessions from First Prompt</div>
                <div className="text-[11px] text-[#6B7280]">
                  Automatically title new untitled sessions and show a toast confirmation
                </div>
              </div>
              <input
                type="checkbox"
                checked={draftPrefs.autoNameSessions}
                onChange={(e) =>
                  setDraftPrefs((prev) => ({ ...prev, autoNameSessions: e.target.checked }))
                }
                className="w-4 h-4 accent-[#4F8BFF] cursor-pointer"
              />
            </label>

            <div className="pt-1 flex items-center justify-between gap-4">
              <div>
                <div className="text-xs font-medium text-white">Appearance Theme</div>
                <div className="text-[11px] text-[#6B7280]">
                  Follow OS preference via prefers-color-scheme or force Dark / Light mode
                </div>
              </div>
              <select
                aria-label="Appearance Theme"
                value={draftPrefs.theme}
                onChange={(e) =>
                  setDraftPrefs((prev) => ({
                    ...prev,
                    theme: e.target.value as ThemeMode,
                  }))
                }
                className="h-8 px-2.5 rounded-lg bg-[#0B0D11] border border-[#232834] text-xs text-white focus:outline-none focus:border-[#4F8BFF]"
              >
                <option value="system">System (Auto)</option>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </div>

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
