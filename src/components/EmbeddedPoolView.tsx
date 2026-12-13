import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  ClipboardCopy,
  Home,
  Loader2,
  LogOut,
  Plug,
  RotateCw,
  ShieldCheck,
  Terminal,
  X,
} from 'lucide-react';
import { syncEmbeddedView } from '../lib/tauri';
import type { EmbeddedPool, Session } from '../types';

interface EmbeddedPoolViewProps {
  pool: EmbeddedPool;
  obscured: boolean;
  isDesktop: boolean;
  activeSession: Session;
  handoffNotice: string | null;
  enabledEngineCount: number;
  onDismissNotice: () => void;
  onSwitchPool: (nextPool: EmbeddedPool, copyContext: boolean) => void;
  onCopyProjectContext: () => void;
  onCopyEngineSnapshot: () => Promise<void>;
  onOpenWorkbench: () => void;
  onReload: () => void;
  onNavigateHome: () => void;
  onClearCookies: () => Promise<void>;
}

const POOL_META: Record<
  EmbeddedPool,
  {
    poolLabel: string;
    title: string;
    domain: string;
    switchTarget: EmbeddedPool;
    switchLabel: string;
    summary: string;
  }
> = {
  aistudio: {
    poolLabel: 'Pool 1 · Google AI Studio',
    title: 'Google AI Studio',
    domain: 'aistudio.google.com',
    switchTarget: 'gemini',
    switchLabel: 'Quota Used? Switch to Gemini Pro (Fresh Pool)',
    summary:
      'Sign in directly inside this app to run Gemini 4 Neon, Hydrogen, Carbon, and System Instructions using your AI Studio quota pool.',
  },
  gemini: {
    poolLabel: 'Pool 2 · Gemini Pro App',
    title: 'Gemini Pro App',
    domain: 'gemini.google.com',
    switchTarget: 'aistudio',
    switchLabel: 'Switch Back to Google AI Studio Pool',
    summary:
      'Continue your active project inside the app on your Google AI Pro consumer quota pool using the same Google account session.',
  },
};

export const EmbeddedPoolView: React.FC<EmbeddedPoolViewProps> = ({
  pool,
  obscured,
  isDesktop,
  activeSession,
  handoffNotice,
  enabledEngineCount,
  onDismissNotice,
  onSwitchPool,
  onCopyProjectContext,
  onCopyEngineSnapshot,
  onOpenWorkbench,
  onReload,
  onNavigateHome,
  onClearCookies,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [fetchingSnapshot, setFetchingSnapshot] = useState(false);
  const [copiedSnapshot, setCopiedSnapshot] = useState(false);

  const meta = POOL_META[pool];

  useEffect(() => {
    setConfirmClear(false);
  }, [pool]);

  useEffect(() => {
    if (!isDesktop) return;

    const syncBounds = () => {
      const el = viewportRef.current;
      if (!el || obscured) {
        void syncEmbeddedView(null, { x: 0, y: 0, width: 0, height: 0 });
        return;
      }
      const rect = el.getBoundingClientRect();
      if (rect.width < 40 || rect.height < 40) {
        void syncEmbeddedView(null, { x: 0, y: 0, width: 0, height: 0 });
        return;
      }
      void syncEmbeddedView(pool, {
        x: Math.round(rect.left),
        y: Math.round(rect.top),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      });
    };

    syncBounds();

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => syncBounds()) : null;
    if (observer && viewportRef.current) {
      observer.observe(viewportRef.current);
    }
    window.addEventListener('resize', syncBounds);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', syncBounds);
      void syncEmbeddedView(null, { x: 0, y: 0, width: 0, height: 0 });
    };
  }, [isDesktop, pool, obscured, handoffNotice]);

  const handleCopyBriefClick = () => {
    onCopyProjectContext();
    setCopiedBrief(true);
    window.setTimeout(() => setCopiedBrief(false), 1800);
  };

  const handleCopySnapshotClick = async () => {
    setFetchingSnapshot(true);
    try {
      await onCopyEngineSnapshot();
      setCopiedSnapshot(true);
      window.setTimeout(() => setCopiedSnapshot(false), 2000);
    } finally {
      setFetchingSnapshot(false);
    }
  };

  const handleConfirmClearCookies = async () => {
    setClearing(true);
    try {
      await onClearCookies();
      setConfirmClear(false);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0B0D11]">
      {/* Contextual Pool Handoff & WebView Controls Bar */}
      <div className="h-11 shrink-0 px-3.5 border-b border-[#232834] bg-[#12151B] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-[#16A34A] shrink-0" />
          <span className="text-xs font-semibold text-white truncate">{meta.poolLabel}</span>
          <span className="hidden md:inline font-mono text-[11px] text-[#6B7280] truncate">
            {meta.domain}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopyBriefClick}
            title="Copy active local session prompt & system instructions for pasting across pools"
            className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#0B0D11] hover:border-[#4F8BFF] text-[11.5px] font-medium text-[#D1D5DB] hover:text-white transition-colors cursor-pointer"
          >
            {copiedBrief ? (
              <Check className="w-3.5 h-3.5 text-[#16A34A]" />
            ) : (
              <ClipboardCopy className="w-3.5 h-3.5 text-[#4F8BFF]" />
            )}
            <span className="hidden xl:inline">{copiedBrief ? 'Brief Copied' : 'Copy Brief'}</span>
          </button>

          {enabledEngineCount > 0 && (
            <button
              type="button"
              onClick={() => void handleCopySnapshotClick()}
              disabled={fetchingSnapshot}
              title="Fetch live scene & tool snapshot from connected game engines and copy to clipboard"
              className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#0B0D11] hover:border-[#16A34A] disabled:opacity-50 text-[11.5px] font-medium text-[#D1D5DB] hover:text-white transition-colors cursor-pointer"
            >
              {fetchingSnapshot ? (
                <Loader2 className="w-3.5 h-3.5 text-[#4F8BFF] animate-spin" />
              ) : copiedSnapshot ? (
                <Check className="w-3.5 h-3.5 text-[#16A34A]" />
              ) : (
                <Plug className="w-3.5 h-3.5 text-[#16A34A]" />
              )}
              <span className="hidden xl:inline">
                {copiedSnapshot ? 'Engine Copied' : 'Engine Context'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => onSwitchPool(meta.switchTarget, true)}
            title="Copy current project brief and switch directly to the other Google quota pool inside the app"
            className="h-7 px-3 inline-flex items-center gap-1.5 rounded-md bg-[#4F8BFF] hover:bg-[#6BA0FF] text-[11.5px] font-medium text-white transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />
            <span>{meta.switchLabel}</span>
          </button>

          <div className="h-4 w-px bg-[#232834] mx-0.5" />

          <button
            type="button"
            onClick={onReload}
            title={`Reload ${meta.title}`}
            aria-label={`Reload ${meta.title}`}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-[#232834] bg-[#0B0D11] text-[#9CA3AF] hover:text-white transition-colors cursor-pointer"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onNavigateHome}
            title={`Return to ${meta.domain} home`}
            aria-label={`Return to ${meta.domain} home`}
            className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-[#232834] bg-[#0B0D11] text-[#9CA3AF] hover:text-white transition-colors cursor-pointer"
          >
            <Home className="w-3.5 h-3.5" />
          </button>

          {confirmClear ? (
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                disabled={clearing}
                onClick={() => void handleConfirmClearCookies()}
                className="h-7 px-2 rounded-md bg-[#DC2626] hover:bg-[#EF4444] text-[11px] font-medium text-white cursor-pointer"
              >
                {clearing ? 'Clearing...' : 'Confirm Sign Out'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="w-7 h-7 inline-flex items-center justify-center rounded-md border border-[#232834] bg-[#0B0D11] text-[#9CA3AF] hover:text-white cursor-pointer"
                aria-label="Cancel sign out"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmClear(true)}
              title="Clear Google cookies to switch Google accounts"
              aria-label="Clear Google cookies"
              className="h-7 px-2 inline-flex items-center gap-1 rounded-md border border-[#232834] bg-[#0B0D11] text-[11px] text-[#9CA3AF] hover:text-[#FCA5A5] transition-colors cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Switch Account</span>
            </button>
          )}
        </div>
      </div>

      {/* Non-blocking Project Handoff Toast Banner */}
      {handoffNotice && (
        <div className="shrink-0 px-4 py-2 border-b border-[#2A3B5E] bg-[#131C2E] flex items-center justify-between gap-3 text-xs text-[#DBEAFE]">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="w-4 h-4 text-[#4F8BFF] shrink-0" />
            <span className="truncate">{handoffNotice}</span>
          </div>
          <button
            type="button"
            onClick={onDismissNotice}
            aria-label="Dismiss notice"
            className="text-[#93C5FD] hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Native Embedded Edge WebView2 Viewport Host */}
      <div ref={viewportRef} className="flex-1 min-h-0 relative bg-[#0B0D11]">
        {isDesktop ? (
          <div className="h-full w-full flex flex-col items-center justify-center p-6 text-center select-none pointer-events-none">
            <p className="font-display text-sm font-semibold text-[#D1D5DB]">
              {obscured ? `${meta.title} paused while overlay is open` : `Loading ${meta.title}...`}
            </p>
            <p className="mt-1 text-xs font-mono text-[#6B7280]">{meta.domain}</p>
          </div>
        ) : (
          <div className="h-full w-full flex items-center justify-center p-6">
            <div className="w-full max-w-2xl rounded-xl border border-[#232834] bg-[#12151B] p-6 space-y-5">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="font-mono text-[11px] uppercase tracking-wider text-[#4F8BFF]">
                    {meta.poolLabel} · {meta.domain}
                  </div>
                  <h2 className="font-display text-lg font-semibold text-white">
                    Embedded In-App {meta.title}
                  </h2>
                  <p className="text-xs text-[#9CA3AF] leading-relaxed">{meta.summary}</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => onSwitchPool('aistudio', false)}
                  className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    pool === 'aistudio'
                      ? 'border-[#4F8BFF] bg-[#4F8BFF]/10'
                      : 'border-[#232834] bg-[#0B0D11] hover:border-[#344056]'
                  }`}
                >
                  <div className="text-xs font-semibold text-white">1. Google AI Studio</div>
                  <div className="mt-0.5 text-[11px] font-mono text-[#9CA3AF]">
                    aistudio.google.com
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#9CA3AF]">
                    Use AI Studio Pro models, system prompts, and studio workspace inside the app.
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => onSwitchPool('gemini', false)}
                  className={`p-3.5 rounded-lg border text-left transition-colors cursor-pointer ${
                    pool === 'gemini'
                      ? 'border-[#4F8BFF] bg-[#4F8BFF]/10'
                      : 'border-[#232834] bg-[#0B0D11] hover:border-[#344056]'
                  }`}
                >
                  <div className="text-xs font-semibold text-white">2. Gemini Pro App</div>
                  <div className="mt-0.5 text-[11px] font-mono text-[#9CA3AF]">
                    gemini.google.com
                  </div>
                  <p className="mt-1.5 text-[11px] text-[#9CA3AF]">
                    Switch instantly to Gemini Pro&apos;s fresh quota pool when AI Studio hits a
                    limit.
                  </p>
                </button>
              </div>

              <div className="rounded-lg border border-[#232834] bg-[#0B0D11] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <div className="text-xs font-medium text-white">
                    Active Project Scratchpad: {activeSession.title}
                  </div>
                  <div className="text-[11px] text-[#6B7280]">
                    In the Windows `.exe` build, {meta.domain} mounts live directly inside this
                    viewport using Windows Edge WebView2 cookies — no external browser opens.
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSwitchPool(meta.switchTarget, true)}
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md bg-[#4F8BFF] hover:bg-[#6BA0FF] text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    <span>Handoff to {pool === 'aistudio' ? 'Gemini Pro' : 'AI Studio'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenWorkbench}
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#181C24] hover:border-[#4F8BFF] text-xs text-[#E5E7EB] cursor-pointer whitespace-nowrap"
                  >
                    <Terminal className="w-3.5 h-3.5 text-[#4F8BFF]" />
                    <span>API Workbench</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
