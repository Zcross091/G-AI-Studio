import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, Eye, EyeOff, KeyRound, Keyboard, ShieldCheck, Trash2, X } from 'lucide-react';
import { GEMINI_MODELS, type AppPreferences, type GeminiModelId } from '../types';

interface SettingsModalProps {
  open: boolean;
  hasApiKey: boolean;
  isDesktop: boolean;
  preferences: AppPreferences;
  shortcutError?: string | null;
  onClose: () => void;
  onSaveApiKey: (key: string) => Promise<void>;
  onClearApiKey: () => Promise<void>;
  onSavePreferences: (prefs: AppPreferences) => Promise<void>;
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

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  hasApiKey,
  isDesktop,
  preferences,
  shortcutError,
  onClose,
  onSaveApiKey,
  onClearApiKey,
  onSavePreferences,
}) => {
  const [apiKeyInput, setApiKeyInput] = useState('');
  const [showKey, setShowKey] = useState(false);
  const [savingKey, setSavingKey] = useState(false);
  const [keyStatus, setKeyStatus] = useState<string | null>(null);
  const [keyError, setKeyError] = useState<string | null>(null);

  const [draftPrefs, setDraftPrefs] = useState<AppPreferences>(preferences);
  const [recordingShortcut, setRecordingShortcut] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  useEffect(() => {
    if (open) {
      setDraftPrefs(preferences);
      setKeyStatus(null);
      setKeyError(null);
      setRecordingShortcut(false);
    }
  }, [open, preferences]);

  if (!open) return null;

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-xl border border-[#232834] bg-[#12151B] text-[#F3F4F6] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#232834]">
          <h2 className="font-display text-sm font-semibold text-white">
            Desktop & API Settings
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

        <div className="p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {/* Gemini API Key Section */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs font-semibold text-white">
                <KeyRound className="w-3.5 h-3.5 text-[#4F8BFF]" />
                <span>Personal Gemini API Key</span>
              </div>
              <span
                className={`text-[11px] font-mono ${
                  hasApiKey ? 'text-[#16A34A]' : 'text-[#D97706]'
                }`}
              >
                {hasApiKey ? 'Stored in Credential Manager' : 'Not configured'}
              </span>
            </div>

            <p className="text-xs text-[#9CA3AF] leading-relaxed">
              Your key stays locally inside Windows Credential Manager and authenticates directly
              with Google&apos;s Gemini API from your PC.
            </p>

            <form onSubmit={handleSaveKey} className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type={showKey ? 'text' : 'password'}
                  value={apiKeyInput}
                  onChange={(e) => setApiKeyInput(e.target.value)}
                  placeholder={hasApiKey ? 'Enter new key to replace saved key...' : 'Paste AIza... Gemini API key'}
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

            {!isDesktop && (
              <div className="text-[11px] text-[#9CA3AF]">
                Key storage activates inside the native Windows desktop binary.
              </div>
            )}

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
