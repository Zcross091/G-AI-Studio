import React, { useEffect, useState } from 'react';
import { AlertTriangle, ArrowDownToLine, CheckCircle2, ExternalLink, X } from 'lucide-react';
import {
  downloadProgressPercent,
  formatBytes,
  type UpdaterState,
} from '../lib/updater';

interface UpdateNoticeProps {
  state: UpdaterState;
  onInstall: () => void;
  onOpenReleases: () => void;
}

/**
 * Floating, non-blocking update card.
 *
 * Shows the offered version, streams download progress, and keeps install
 * failures on screen with a retry plus a manual download fallback — no native
 * confirm dialog, and never a silent failure.
 */
export const UpdateNotice: React.FC<UpdateNoticeProps> = ({
  state,
  onInstall,
  onOpenReleases,
}) => {
  const [dismissed, setDismissed] = useState(false);
  const [showUpToDate, setShowUpToDate] = useState(false);

  // A new offer, or a download that is already running, always re-opens the card.
  useEffect(() => {
    setDismissed(false);
  }, [state.latestVersion, state.status === 'downloading' ? 'downloading' : '']);

  // The "you're up to date" confirmation is transient.
  useEffect(() => {
    if (state.status !== 'current' || !state.manual) {
      setShowUpToDate(false);
      return;
    }
    setShowUpToDate(true);
    const timer = window.setTimeout(() => setShowUpToDate(false), 5000);
    return () => window.clearTimeout(timer);
  }, [state.status, state.manual, state.lastCheckedAt]);

  const isBusy = state.status === 'downloading' || state.status === 'installing';
  const visible =
    !dismissed &&
    (state.status === 'available' ||
      isBusy ||
      (state.status === 'error' && state.manual) ||
      showUpToDate);

  if (!visible) return null;

  const percent = downloadProgressPercent(state);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-40 w-[21.5rem] rounded-xl border border-[#2A3140] bg-[#0E1117] shadow-[0_18px_45px_rgba(0,0,0,0.55)] text-[#F3F4F6]"
    >
      <div className="flex items-start gap-2.5 p-3.5">
        <span
          className={`mt-0.5 w-7 h-7 shrink-0 rounded-lg border flex items-center justify-center ${
            state.status === 'error'
              ? 'border-[#DC2626]/40 bg-[#DC2626]/10 text-[#FCA5A5]'
              : state.status === 'current'
                ? 'border-[#16A34A]/40 bg-[#16A34A]/10 text-[#86EFAC]'
                : 'border-[#4F8BFF]/40 bg-[#4F8BFF]/10 text-[#93C5FD]'
          }`}
        >
          {state.status === 'error' ? (
            <AlertTriangle className="w-4 h-4" />
          ) : state.status === 'current' ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <ArrowDownToLine className="w-4 h-4" />
          )}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h3 className="text-xs font-semibold text-white leading-5">
              {state.status === 'error'
                ? 'Update failed'
                : state.status === 'current'
                  ? 'You are up to date'
                  : state.status === 'installing'
                    ? 'Installing update'
                    : state.status === 'downloading'
                      ? 'Downloading update'
                      : `Update available — v${state.latestVersion ?? ''}`}
            </h3>
            {!isBusy && (
              <button
                type="button"
                onClick={() => setDismissed(true)}
                aria-label="Dismiss update notice"
                className="p-0.5 -mt-0.5 -mr-1 rounded text-[#9CA3AF] hover:text-white hover:bg-[#181C24] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {state.status === 'available' && (
            <>
              <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                Installed v{state.currentVersion} · signed build from GitHub Releases
              </p>
              {state.notes && (
                <p className="mt-1.5 text-[11px] leading-relaxed text-[#6B7280] line-clamp-3">
                  {state.notes}
                </p>
              )}
              <div className="mt-2.5 flex items-center gap-2">
                <button
                  type="button"
                  onClick={onInstall}
                  className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-[#4F8BFF] hover:bg-[#6BA0FF] text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>Install &amp; restart</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDismissed(true)}
                  className="h-8 px-2.5 rounded-md border border-[#232834] text-xs text-[#9CA3AF] hover:text-white transition-colors cursor-pointer"
                >
                  Later
                </button>
              </div>
            </>
          )}

          {isBusy && (
            <>
              <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
                {state.status === 'installing'
                  ? 'Handing off to the Windows installer — G AI Studio will restart.'
                  : `v${state.latestVersion ?? ''} · ${formatBytes(state.downloadedBytes)}${
                      state.totalBytes ? ` of ${formatBytes(state.totalBytes)}` : ''
                    }`}
              </p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#181C24]">
                <div
                  className={`h-full rounded-full bg-[#4F8BFF] transition-[width] duration-200 ${
                    state.status === 'installing' ? 'w-full animate-pulse' : ''
                  }`}
                  style={
                    state.status === 'installing'
                      ? undefined
                      : { width: `${percent ?? 12}%` }
                  }
                />
              </div>
            </>
          )}

          {state.status === 'error' && (
            <>
              <p className="mt-1 text-[11px] leading-relaxed text-[#FCA5A5]">{state.error}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onInstall}
                  className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-[#4F8BFF] hover:bg-[#6BA0FF] text-xs font-semibold text-white transition-colors cursor-pointer"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenReleases}
                  className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#181C24] text-xs text-[#E5E7EB] hover:text-white transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Download manually</span>
                </button>
              </div>
            </>
          )}

          {state.status === 'current' && (
            <p className="mt-0.5 text-[11px] text-[#9CA3AF]">
              v{state.currentVersion} is the latest release.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
