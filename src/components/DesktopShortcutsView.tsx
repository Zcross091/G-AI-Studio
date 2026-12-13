import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Keyboard,
  Laptop,
  Play,
  RotateCcw,
  Save,
} from 'lucide-react';
import {
  captureShortcutFromEvent,
  DEFAULT_SHORTCUT_PROFILE,
  formatShortcutLabel,
} from '../lib/shortcuts';
import {
  buildMacAppleScript,
  buildTauriLibRs,
  downloadTauriMacPackage,
} from '../lib/tauri-export';
import type { ShortcutProfile } from '../types/studio';

type ShortcutKeyField =
  | 'summonShortcut'
  | 'paletteShortcut'
  | 'drawerShortcut'
  | 'newPromptShortcut'
  | 'thinkingShortcut';

const SHORTCUT_FIELDS: Array<{
  field: ShortcutKeyField;
  label: string;
  description: string;
}> = [
  {
    field: 'summonShortcut',
    label: 'Global Summon / Hide Window',
    description: 'OS-wide hotkey in Tauri macOS wrapper & Spotlight toggle in PWA',
  },
  {
    field: 'paletteShortcut',
    label: 'Command Palette',
    description: 'Jump to models, Workspace apps, or render studio',
  },
  {
    field: 'drawerShortcut',
    label: 'Toggle Google Workspace Drawer',
    description: 'Slide open or collapse the 12-app Workspace context panel',
  },
  {
    field: 'newPromptShortcut',
    label: 'New Prompt Session',
    description: 'Start a clean workbench thread without leaving keyboard',
  },
  {
    field: 'thinkingShortcut',
    label: 'Toggle High Thinking (Carbon)',
    description: 'Engage gemini-4-carbon ThinkingLevel.HIGH instantly',
  },
];

interface DesktopShortcutsViewProps {
  profile: ShortcutProfile;
  onSaveProfile: (next: ShortcutProfile) => Promise<void>;
  saving: boolean;
  onTestSummonToggle: () => void;
  isSignedIn: boolean;
}

export const DesktopShortcutsView: React.FC<DesktopShortcutsViewProps> = ({
  profile,
  onSaveProfile,
  saving,
  onTestSummonToggle,
  isSignedIn,
}) => {
  const [draft, setDraft] = useState<ShortcutProfile>(profile);
  const [recordingField, setRecordingField] = useState<ShortcutKeyField | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(profile);
  }, [profile]);

  useEffect(() => {
    if (!recordingField) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') {
        setRecordingField(null);
        return;
      }
      const captured = captureShortcutFromEvent(e);
      if (captured) {
        setDraft((prev) => ({ ...prev, [recordingField]: captured }));
        setRecordingField(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown, { capture: true });
    return () => window.removeEventListener('keydown', handleKeyDown, { capture: true });
  }, [recordingField]);

  const currentAppUrl =
    typeof window !== 'undefined' ? window.location.origin : 'http://localhost:3000';

  const handleSave = async () => {
    await onSaveProfile(draft);
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2000);
  };

  const handleDownloadTauri = async () => {
    setDownloading(true);
    try {
      await downloadTauriMacPackage(currentAppUrl, draft);
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyAppleScript = async () => {
    await navigator.clipboard.writeText(buildMacAppleScript('G AI Studio'));
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 1800);
  };

  return (
    <div className="h-full overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#232834] pb-4">
          <div>
            <h2 className="font-display text-xl font-semibold text-white">
              Global Shortcuts &amp; macOS Desktop Wrapper
            </h2>
            <p className="text-xs text-[#94A3B8] mt-1">
              Summon or hide G AI Studio instantly over Blender, Xcode, or VS Code with a lightweight native WebKit footprint.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onTestSummonToggle}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#232834] bg-[#181C24] px-3 py-2 text-xs font-medium text-[#F1F5F9] hover:border-[#4F8BFF] transition-colors cursor-pointer"
            >
              <Play className="w-3.5 h-3.5 text-[#4F8BFF]" />
              <span>Test Summon HUD</span>
            </button>
            <button
              type="button"
              onClick={handleDownloadTauri}
              disabled={downloading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F8BFF] px-4 py-2 text-xs font-medium text-white hover:bg-[#6BA0FF] transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{downloading ? 'Packaging…' : 'Download macOS Tauri v2 (.zip)'}</span>
            </button>
          </div>
        </div>

        <figure className="overflow-hidden rounded-xl border border-[#232834]">
          <img
            src="images/feature-desktop.jpg"
            alt="G AI Studio summoned above a desktop workspace with a code editor and 3D viewport"
            className="w-full"
          />
        </figure>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Interactive Keybinding Recorder */}
          <section className="rounded-xl border border-[#232834] bg-[#12151B] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Keyboard className="w-4 h-4 text-[#4F8BFF]" />
                <h3 className="font-display text-sm font-semibold text-white">
                  Global &amp; Workbench Keybindings
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setDraft(DEFAULT_SHORTCUT_PROFILE)}
                className="inline-flex items-center gap-1 text-xs text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Reset</span>
              </button>
            </div>

            <div className="divide-y divide-[#1E232E]">
              {SHORTCUT_FIELDS.map(({ field, label, description }) => {
                const isRecording = recordingField === field;
                return (
                  <div
                    key={field}
                    className="py-3 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#F1F5F9]">{label}</p>
                      <p className="text-[11px] text-[#64748B] mt-0.5">{description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setRecordingField(isRecording ? null : field)}
                      className={`px-3 py-1.5 rounded-lg border font-mono text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isRecording
                          ? 'border-[#4F8BFF] bg-[#4F8BFF]/20 text-white'
                          : 'border-[#232834] bg-[#0B0D11] text-[#CBD5E1] hover:border-[#3A455B]'
                      }`}
                    >
                      {isRecording
                        ? 'Press chord… (Esc)'
                        : formatShortcutLabel(draft[field])}
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="pt-2 border-t border-[#1E232E] space-y-2.5">
              <label className="flex items-center justify-between text-xs text-[#CBD5E1] cursor-pointer">
                <span>Float above Blender &amp; IDEs (Always on Top)</span>
                <input
                  type="checkbox"
                  checked={draft.alwaysOnTop}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, alwaysOnTop: e.target.checked }))
                  }
                  className="accent-[#4F8BFF] w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between text-xs text-[#CBD5E1] cursor-pointer">
                <span>Launch in Compact Low-RAM HUD Mode</span>
                <input
                  type="checkbox"
                  checked={draft.compactModeDefault}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, compactModeDefault: e.target.checked }))
                  }
                  className="accent-[#4F8BFF] w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between text-xs text-[#CBD5E1] cursor-pointer">
                <span>Start G AI Studio in macOS menu bar at login</span>
                <input
                  type="checkbox"
                  checked={draft.launchAtLogin}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, launchAtLogin: e.target.checked }))
                  }
                  className="accent-[#4F8BFF] w-4 h-4"
                />
              </label>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-[11px] text-[#64748B]">
                {savedNotice
                  ? 'Saved to profile.'
                  : isSignedIn
                    ? 'Synced to Cloud SQL profile'
                    : 'Saved locally (sign in to sync)'}
              </span>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F8BFF] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#6BA0FF] transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Saving…' : 'Save Keybindings'}</span>
              </button>
            </div>
          </section>

          {/* Native Tauri v2 & macOS PWA Dock Integration */}
          <section className="space-y-4">
            <div className="rounded-xl border border-[#232834] bg-[#12151B] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Laptop className="w-4 h-4 text-[#4F8BFF]" />
                  <h3 className="font-display text-sm font-semibold text-white">
                    Generated Tauri v2 Global Shortcut Handler (Rust)
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-[#64748B]">
                  {draft.summonShortcut}
                </span>
              </div>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                Uses macOS native WKWebView instead of bundling Chromium—cutting memory usage drastically while registering <span className="font-mono text-[#CBD5E1]">{formatShortcutLabel(draft.summonShortcut)}</span> globally so you can summon or hide G AI Studio from Blender or any IDE.
              </p>
              <pre className="rounded-lg border border-[#232834] bg-[#0B0D11] p-3 text-[11px] font-mono text-[#94A3B8] overflow-x-auto max-h-56">
                {buildTauriLibRs(draft)}
              </pre>
            </div>

            <div className="rounded-xl border border-[#232834] bg-[#12151B] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-semibold text-white">
                  Safari / Chrome macOS Dock PWA Shortcut
                </h3>
                <button
                  type="button"
                  onClick={handleCopyAppleScript}
                  className="inline-flex items-center gap-1 text-xs text-[#6BA0FF] hover:text-[#93C5FD] cursor-pointer"
                >
                  {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedScript ? 'Copied AppleScript' : 'Copy AppleScript'}</span>
                </button>
              </div>
              <p className="text-xs text-[#94A3B8] leading-relaxed">
                If you install G AI Studio via Safari&apos;s <span className="font-mono text-[#CBD5E1]">Add to Dock</span>, paste this AppleScript into macOS Shortcuts and bind <span className="font-mono text-[#CBD5E1]">{formatShortcutLabel(draft.summonShortcut)}</span> to summon/hide the Dock app without compiling Rust.
              </p>
              <pre className="rounded-lg border border-[#232834] bg-[#0B0D11] p-3 text-[11px] font-mono text-[#94A3B8] overflow-x-auto max-h-36">
                {buildMacAppleScript('G AI Studio')}
              </pre>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
