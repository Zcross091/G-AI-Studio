import React, { useState } from 'react';
import { Download, Monitor, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface InstallButtonProps {
  onOpenDesktopPackager?: () => void;
}

export const PWAInstallButton: React.FC<InstallButtonProps> = ({
  onOpenDesktopPackager,
}) => {
  const { isInstallable, isInstalled, isIOS, isSafariMac, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="inline-flex items-center gap-2 rounded-lg border border-[#2C3446] bg-[#181C24] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#4F8BFF] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5 text-[#4F8BFF]" />
        <span>Install App</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          if (isIOS || isSafariMac) {
            setShowGuide(true);
          } else if (onOpenDesktopPackager) {
            onOpenDesktopPackager();
          } else {
            setShowGuide(true);
          }
        }}
        className="inline-flex items-center gap-2 rounded-lg border border-[#232834] bg-[#12151B] px-3 py-1.5 text-xs font-medium text-[#CBD5E1] hover:border-[#3A4357] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Monitor className="w-3.5 h-3.5 text-[#4F8BFF]" />
        <span>{isIOS ? 'Install on iOS' : 'Install Desktop'}</span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Install G AI Studio"
        >
          <div className="w-full max-w-md rounded-xl border border-[#232834] bg-[#12151B] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-white">
                {isIOS ? 'Install on iPhone or iPad' : 'Install G AI Studio on macOS & Desktop'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1 text-[#94A3B8] hover:text-white rounded-md cursor-pointer"
                aria-label="Close install guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {isIOS ? (
              <ol className="space-y-2 text-sm text-[#CBD5E1] list-decimal list-inside">
                <li>Tap the Share icon in Safari.</li>
                <li>Scroll down and tap Add to Home Screen.</li>
                <li>Launch G AI Studio in standalone window mode.</li>
              </ol>
            ) : (
              <div className="space-y-3 text-sm text-[#CBD5E1]">
                <p>
                  Run G AI Studio outside a heavy browser tab using either macOS Dock installation or the native Tauri v2 wrapper:
                </p>
                <ol className="space-y-1.5 list-decimal list-inside text-[#94A3B8]">
                  <li>
                    <strong className="text-[#F1F5F9]">Safari on macOS:</strong> Choose{' '}
                    <span className="font-mono text-xs text-[#CBD5E1]">File → Add to Dock…</span>
                  </li>
                  <li>
                    <strong className="text-[#F1F5F9]">Chrome / Edge / Arc:</strong> Click the install icon in the address bar or{' '}
                    <span className="font-mono text-xs text-[#CBD5E1]">Save &amp; Share → Install G AI Studio</span>
                  </li>
                  <li>
                    <strong className="text-[#F1F5F9]">Native Tauri v2 (.app):</strong> Open Desktop &amp; Shortcuts to download the pre-configured macOS wrapper with OS-wide global hotkeys.
                  </li>
                </ol>
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              {onOpenDesktopPackager && !isIOS && (
                <button
                  type="button"
                  onClick={() => {
                    setShowGuide(false);
                    onOpenDesktopPackager();
                  }}
                  className="px-4 py-2 text-xs font-medium rounded-lg bg-[#4F8BFF] text-white hover:bg-[#6BA0FF] transition-colors cursor-pointer"
                >
                  Open macOS Wrapper
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-[#232834] bg-[#181C24] text-[#CBD5E1] hover:text-white transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-lg border border-amber-500/40 bg-[#1B160D] px-3.5 py-2 text-xs font-medium text-amber-200">
      <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
      <span>Offline Mode — Cached G AI Studio shell active; live Gemini &amp; Workspace calls paused.</span>
    </div>
  );
};
