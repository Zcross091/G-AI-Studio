import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Brain,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  KeyRound,
  PanelLeft,
  Plus,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Square,
} from 'lucide-react';
import {
  GEMINI_MODELS,
  getModelSpec,
  type GeminiModelId,
  type Session,
  type ThinkingLevelOption,
} from '../types';
import { BrandLogo } from './BrandLogo';
import { MarkdownRenderer } from './MarkdownRenderer';

interface WorkbenchProps {
  session: Session;
  sidebarCollapsed: boolean;
  isStreaming: boolean;
  hasApiKey: boolean;
  isDesktop: boolean;
  summonShortcut: string;
  onToggleSidebar: () => void;
  onNewSession: () => void;
  onOpenSettings: () => void;
  onChangeModel: (model: GeminiModelId) => void;
  onChangeThinkingLevel: (level: ThinkingLevelOption) => void;
  onChangeSystemInstruction: (text: string) => void;
  onRenameSession: (title: string) => void;
  onSendPrompt: (promptText: string) => void;
  onStopStreaming: () => void;
  onRetryTurn: (turnId: string) => void;
  composerRef: React.RefObject<HTMLTextAreaElement | null>;
}

const STARTER_PROMPTS = [
  'Find the root cause of an intermittent async race condition in TypeScript',
  'Write a concise Rust function to parse SSE chunks without extra allocations',
  'Review this architecture for bottlenecks and propose simpler trade-offs',
  'Draft a clean system instruction for strict senior code reviews',
];

export const Workbench: React.FC<WorkbenchProps> = ({
  session,
  sidebarCollapsed,
  isStreaming,
  hasApiKey,
  isDesktop,
  summonShortcut,
  onToggleSidebar,
  onNewSession,
  onOpenSettings,
  onChangeModel,
  onChangeThinkingLevel,
  onChangeSystemInstruction,
  onRenameSession,
  onSendPrompt,
  onStopStreaming,
  onRetryTurn,
  composerRef,
}) => {
  const [promptInput, setPromptInput] = useState('');
  const [systemOpen, setSystemOpen] = useState(() => session.systemInstruction.trim().length > 0);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);
  const [editingHeaderTitle, setEditingHeaderTitle] = useState(false);
  const [headerTitleDraft, setHeaderTitleDraft] = useState(session.title);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const modelSpec = getModelSpec(session.model);
  const activeThinking: ThinkingLevelOption =
    session.thinkingLevel && modelSpec.supportedThinking.includes(session.thinkingLevel)
      ? session.thinkingLevel
      : 'AUTO';

  useEffect(() => {
    setHeaderTitleDraft(session.title);
    setEditingHeaderTitle(false);
    setSystemOpen(session.systemInstruction.trim().length > 0);
  }, [session.id]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [session.messages.length, session.messages[session.messages.length - 1]?.text]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = promptInput.trim();
    if (!trimmed || isStreaming) return;
    setPromptInput('');
    onSendPrompt(trimmed);
  };

  const handleCopyTurn = (turnId: string, text: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedTurnId(turnId);
      window.setTimeout(() => setCopiedTurnId((curr) => (curr === turnId ? null : curr)), 1800);
    });
  };

  const toggleThought = (turnId: string) => {
    setExpandedThoughts((prev) => ({ ...prev, [turnId]: !prev[turnId] }));
  };

  const commitHeaderTitle = () => {
    const trimmed = headerTitleDraft.trim();
    if (trimmed && trimmed !== session.title) {
      onRenameSession(trimmed);
    } else {
      setHeaderTitleDraft(session.title);
    }
    setEditingHeaderTitle(false);
  };

  return (
    <div className="flex-1 min-w-0 h-full flex flex-col bg-[#0B0D11]">
      {/* Clean 3-Zone Top Bar */}
      <header className="h-12 shrink-0 px-3.5 border-b border-[#232834] bg-[#0E1117] flex items-center justify-between gap-3">
        {/* Left: Sidebar toggle + Session title */}
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onToggleSidebar}
            title={sidebarCollapsed ? 'Show History' : 'Hide History'}
            aria-label={sidebarCollapsed ? 'Show History' : 'Hide History'}
            className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-[#232834] bg-[#12151B] text-[#9CA3AF] hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <PanelLeft className="w-4 h-4" />
          </button>

          <BrandLogo className="w-5 h-5 shrink-0" />

          {editingHeaderTitle ? (
            <input
              type="text"
              autoFocus
              value={headerTitleDraft}
              onChange={(e) => setHeaderTitleDraft(e.target.value)}
              onBlur={commitHeaderTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitHeaderTitle();
                if (e.key === 'Escape') {
                  setHeaderTitleDraft(session.title);
                  setEditingHeaderTitle(false);
                }
              }}
              className="h-7 px-2 rounded bg-[#0B0D11] border border-[#4F8BFF] text-xs font-medium text-white focus:outline-none min-w-[140px]"
            />
          ) : (
            <button
              type="button"
              onClick={() => setEditingHeaderTitle(true)}
              title="Click to rename prompt"
              className="font-display text-xs font-semibold text-white truncate max-w-[220px] hover:text-[#93C5FD] transition-colors text-left cursor-pointer"
            >
              {session.title}
            </button>
          )}
        </div>

        {/* Center: Model & Thinking Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <select
            aria-label="Gemini Model"
            value={session.model}
            onChange={(e) => onChangeModel(e.target.value as GeminiModelId)}
            className="h-8 px-2.5 rounded-md bg-[#12151B] border border-[#232834] text-xs font-medium text-[#F3F4F6] focus:outline-none focus:border-[#4F8BFF] cursor-pointer"
          >
            {GEMINI_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Thinking Depth"
            value={activeThinking}
            onChange={(e) => onChangeThinkingLevel(e.target.value as ThinkingLevelOption)}
            className="h-8 px-2 rounded-md bg-[#12151B] border border-[#232834] font-mono text-[11px] text-[#9CA3AF] focus:outline-none focus:border-[#4F8BFF] cursor-pointer"
            title="Reasoning Depth"
          >
            {modelSpec.supportedThinking.map((lvl) => (
              <option key={lvl} value={lvl}>
                {lvl === 'AUTO' ? 'Thinking: Auto' : `Thinking: ${lvl}`}
              </option>
            ))}
          </select>
        </div>

        {/* Right: System Instructions toggle, Settings, New Prompt */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setSystemOpen((o) => !o)}
            className={`h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md border text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              systemOpen || session.systemInstruction.trim().length > 0
                ? 'border-[#4F8BFF]/60 bg-[#4F8BFF]/10 text-white'
                : 'border-[#232834] bg-[#12151B] text-[#9CA3AF] hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#4F8BFF]" />
            <span className="hidden md:inline">System Instructions</span>
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            title="Desktop & API Settings"
            aria-label="Desktop & API Settings"
            className="relative w-8 h-8 inline-flex items-center justify-center rounded-md border border-[#232834] bg-[#12151B] text-[#9CA3AF] hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <Settings className="w-4 h-4" />
            {isDesktop && !hasApiKey && (
              <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[#D97706]" />
            )}
          </button>

          <button
            type="button"
            onClick={onNewSession}
            className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md bg-[#181C24] hover:bg-[#232834] border border-[#2A3140] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#4F8BFF]" />
            <span className="hidden sm:inline">New</span>
          </button>
        </div>
      </header>

      {/* Collapsible Per-Session System Instructions */}
      {systemOpen && (
        <div className="shrink-0 border-b border-[#232834] bg-[#12151B] px-4 py-3">
          <div className="max-w-3xl mx-auto space-y-1.5">
            <div className="flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#9CA3AF]">
              <span>System Instructions</span>
              {session.systemInstruction.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => onChangeSystemInstruction('')}
                  className="text-[#6B7280] hover:text-white normal-case cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
            <textarea
              rows={2}
              value={session.systemInstruction}
              onChange={(e) => onChangeSystemInstruction(e.target.value)}
              placeholder="Define persona, coding conventions, tone, or output constraints for this session..."
              className="w-full rounded-lg bg-[#0B0D11] border border-[#232834] px-3 py-2 text-xs text-[#F3F4F6] placeholder-[#6B7280] resize-y focus:outline-none focus:border-[#4F8BFF]"
            />
          </div>
        </div>
      )}

      {/* Main Conversation Stream */}
      <div className="flex-1 overflow-y-auto px-4 py-6">
        <div className="max-w-3xl mx-auto space-y-6">
          {/* Missing API Key Setup Notice inside Windows Desktop */}
          {isDesktop && !hasApiKey && (
            <div className="rounded-xl border border-[#2A364F] bg-[#12151B] p-4 flex items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <KeyRound className="w-4 h-4 text-[#4F8BFF] mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-white">
                    Add your Gemini API key to start prompting
                  </div>
                  <p className="text-xs text-[#9CA3AF]">
                    Stored natively in Windows Credential Manager—requests go straight from your PC
                    to Google.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onOpenSettings}
                className="h-8 px-3 rounded-lg bg-[#4F8BFF] hover:bg-[#6BA0FF] text-xs font-medium text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Add API Key
              </button>
            </div>
          )}

          {session.messages.length === 0 ? (
            <div className="py-12 space-y-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <BrandLogo className="w-7 h-7" />
                  <h1 className="font-display text-xl font-semibold text-white tracking-tight">
                    G AI Studio
                  </h1>
                </div>
                <p className="text-sm text-[#9CA3AF] max-w-xl">
                  {modelSpec.summary}. Prompts, system instructions, and history stay local on your
                  PC.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    onClick={() => {
                      setPromptInput(starter);
                      composerRef.current?.focus();
                    }}
                    className="text-left p-3.5 rounded-lg border border-[#232834] bg-[#12151B] hover:border-[#344056] hover:bg-[#181C24] transition-colors text-xs text-[#D1D5DB] leading-relaxed cursor-pointer"
                  >
                    {starter}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-4 text-[11px] text-[#6B7280] font-mono">
                <span>Enter · Send</span>
                <span>Shift+Enter · New line</span>
                <span>{summonShortcut} · Summon / Hide</span>
              </div>
            </div>
          ) : (
            session.messages.map((turn, idx) => {
              const isLastTurn = idx === session.messages.length - 1;
              const isTurnStreaming = isStreaming && isLastTurn && turn.role === 'model';

              if (turn.role === 'user') {
                return (
                  <div key={turn.id} className="flex justify-end">
                    <div className="max-w-[85%] rounded-xl border border-[#263044] bg-[#181C24] px-4 py-3 text-[13.5px] leading-relaxed text-[#F3F4F6] whitespace-pre-wrap break-words">
                      {turn.text}
                    </div>
                  </div>
                );
              }

              const thoughtExpanded = expandedThoughts[turn.id] ?? isTurnStreaming;

              return (
                <div
                  key={turn.id}
                  className="rounded-xl border border-[#232834] bg-[#12151B] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-[11.5px] font-mono text-[#9CA3AF]">
                      <span className="font-semibold text-[#6BA0FF]">
                        {turn.model || session.model}
                      </span>
                      {isTurnStreaming && <span className="text-[#4F8BFF]">streaming</span>}
                    </div>

                    {turn.text && !isTurnStreaming && (
                      <button
                        type="button"
                        onClick={() => handleCopyTurn(turn.id, turn.text)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#6B7280] hover:text-white transition-colors cursor-pointer"
                      >
                        {copiedTurnId === turn.id ? (
                          <>
                            <Check className="w-3 h-3 text-[#16A34A]" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    )}
                  </div>

                  {/* Collapsible Reasoning Trace */}
                  {turn.thought && (
                    <div className="rounded-lg border border-[#232834] bg-[#0B0D11] overflow-hidden">
                      <button
                        type="button"
                        onClick={() => toggleThought(turn.id)}
                        className="w-full px-3 py-2 flex items-center justify-between text-[11.5px] text-[#9CA3AF] hover:text-white cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <Brain className="w-3.5 h-3.5 text-[#4F8BFF]" />
                          <span>Reasoning Trace</span>
                        </span>
                        {thoughtExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                      </button>
                      {thoughtExpanded && (
                        <div className="px-3 pb-3 pt-1 border-t border-[#232834] text-xs text-[#9CA3AF] whitespace-pre-wrap leading-relaxed font-mono">
                          {turn.thought}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Error Banner */}
                  {turn.error && (
                    <div className="rounded-lg border border-[#DC2626]/40 bg-[#DC2626]/10 p-3 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2 text-xs text-[#FCA5A5]">
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#DC2626]" />
                        <span>{turn.error}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => onRetryTurn(turn.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[#181C24] border border-[#232834] text-xs text-white hover:border-[#4F8BFF] shrink-0 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Retry</span>
                      </button>
                    </div>
                  )}

                  {/* Markdown Body */}
                  {turn.text ? (
                    <MarkdownRenderer content={turn.text} />
                  ) : (
                    isTurnStreaming && (
                      <div className="flex items-center gap-2 text-xs text-[#6B7280] py-1">
                        <span className="w-2 h-2 rounded-full bg-[#4F8BFF] animate-pulse" />
                        <span>Waiting for Gemini response...</span>
                      </div>
                    )
                  )}
                </div>
              );
            })
          )}
          <div ref={threadEndRef} />
        </div>
      </div>

      {/* Bottom Prompt Composer */}
      <div className="shrink-0 border-t border-[#232834] bg-[#0E1117] px-4 py-3">
        <form onSubmit={handleSubmit} className="max-w-3xl mx-auto">
          <div className="rounded-xl border border-[#232834] bg-[#12151B] focus-within:border-[#4F8BFF] transition-colors p-2.5">
            <textarea
              ref={composerRef}
              rows={3}
              value={promptInput}
              onChange={(e) => setPromptInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Ask Gemini... (Enter to send, Shift+Enter for new line)"
              className="w-full bg-transparent text-[13.5px] text-[#F3F4F6] placeholder-[#6B7280] resize-none focus:outline-none leading-relaxed"
            />

            <div className="pt-2 flex items-center justify-between gap-2 border-t border-[#232834]/70 mt-1">
              <div className="text-[11px] font-mono text-[#6B7280] truncate">
                {modelSpec.id}
                {session.systemInstruction.trim() ? ' · system instruction active' : ''}
              </div>

              {isStreaming ? (
                <button
                  type="button"
                  onClick={onStopStreaming}
                  className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#DC2626]/20 border border-[#DC2626]/50 text-xs font-medium text-[#FCA5A5] hover:bg-[#DC2626]/30 transition-colors cursor-pointer"
                >
                  <Square className="w-3 h-3 fill-current" />
                  <span>Stop</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!promptInput.trim()}
                  className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#4F8BFF] hover:bg-[#6BA0FF] disabled:opacity-40 text-xs font-medium text-white transition-colors cursor-pointer"
                >
                  <ArrowUp className="w-3.5 h-3.5" />
                  <span>Run</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
