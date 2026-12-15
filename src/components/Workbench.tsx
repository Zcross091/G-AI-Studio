import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  FileText,
  Folder,
  Image,
  Loader2,
  Paperclip,
  Plug,
  RotateCcw,
  Server,
  ShieldAlert,
  SlidersHorizontal,
  Square,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  GEMINI_MODELS,
  getModelSpec,
  type FreellmapiModelInfo,
  type McpServerConfig,
  type OAuthProfile,
  type QuotaUsageSnapshot,
  type ServiceAccountStatus,
  type Session,
  type SessionExportFormat,
  type ThinkingLevelOption,
  type ToolApprovalDecision,
  type ToolCallRecord,
  type WorkbenchAuthMode,
} from '../types';
import { BrandLogo } from './BrandLogo';
import { MarkdownRenderer } from './MarkdownRenderer';

interface WorkbenchProps {
  session: Session;
  isStreaming: boolean;
  authMode: WorkbenchAuthMode;
  hasApiKey: boolean;
  hasFreellmapiKey: boolean;
  freellmapiBaseUrl: string;
  freellmapiModels: FreellmapiModelInfo[];
  oauthProfile: OAuthProfile | null;
  serviceAccount: ServiceAccountStatus | null;
  quotaUsage: QuotaUsageSnapshot;
  isDesktop: boolean;
  summonShortcut: string;
  mcpServers: McpServerConfig[];
  useMcpTools: boolean;
  onToggleUseMcpTools: () => void;
  onOpenPlugins: () => void;
  onResolveToolApproval: (approvalId: string, decision: ToolApprovalDecision) => void;
  onRerunToolCall: (turnId: string, toolCall: ToolCallRecord) => Promise<void>;
  onOpenSettings: () => void;
  onSwitchToEmbedded: (pool: 'aistudio' | 'gemini') => void;
  onChangeModel: (model: string) => void;
  onChangeThinkingLevel: (level: ThinkingLevelOption) => void;
  onChangeSystemInstruction: (text: string) => void;
  onSendPrompt: (promptText: string) => void;
  onStopStreaming: () => void;
  onRetryTurn: (turnId: string) => void;
  onExportSession: (format: SessionExportFormat) => void;
  composerRef: React.RefObject<HTMLTextAreaElement | null>;
}

const STARTER_PROMPTS = [
  'Find the root cause of an intermittent async race condition in TypeScript',
  'Write a concise Rust function to parse SSE chunks without extra allocations',
  'Review this architecture for bottlenecks and propose simpler trade-offs',
  'Draft a clean system instruction for strict senior code reviews',
];

function summarizeToolCallOutcome(tc: ToolCallRecord): string | null {
  const source = tc.error || tc.output;
  if (!source) return null;
  const lines = source.trim().split(/\r?\n/);
  const firstLine = (lines[0] ?? '').trim();
  const clipped = firstLine.length > 72 ? `${firstLine.slice(0, 72).trimEnd()}…` : firstLine;
  if (lines.length > 1) {
    return `${clipped} (${lines.length} lines)`;
  }
  return clipped;
}

interface AttachedFileItem {
  id: string;
  name: string;
  size: number;
  type: string;
  content?: string;
  dataUrl?: string;
  isFolder?: boolean;
}

export const Workbench: React.FC<WorkbenchProps> = ({
  session,
  isStreaming,
  authMode,
  hasApiKey,
  hasFreellmapiKey,
  freellmapiBaseUrl,
  freellmapiModels,
  oauthProfile,
  serviceAccount,
  quotaUsage,
  isDesktop,
  summonShortcut,
  mcpServers,
  useMcpTools,
  onToggleUseMcpTools,
  onOpenPlugins,
  onResolveToolApproval,
  onRerunToolCall,
  onOpenSettings,
  onSwitchToEmbedded,
  onChangeModel,
  onChangeThinkingLevel,
  onChangeSystemInstruction,
  onSendPrompt,
  onStopStreaming,
  onRetryTurn,
  onExportSession,
  composerRef,
}) => {
  const [promptInput, setPromptInput] = useState('');
  const [attachments, setAttachments] = useState<AttachedFileItem[]>([]);
  const [systemOpen, setSystemOpen] = useState(() => session.systemInstruction.trim().length > 0);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<string, boolean>>({});
  const [expandedToolCalls, setExpandedToolCalls] = useState<Record<string, boolean>>({});
  const [copiedTurnId, setCopiedTurnId] = useState<string | null>(null);
  const [copiedToolId, setCopiedToolId] = useState<string | null>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const folderInputRef = useRef<HTMLInputElement | null>(null);

  const threadEndRef = useRef<HTMLDivElement | null>(null);
  const isFreellmapi = authMode === 'freellmapi';
  const modelSpec = getModelSpec(session.model);
  const activeThinking: ThinkingLevelOption =
    session.thinkingLevel && modelSpec.supportedThinking.includes(session.thinkingLevel)
      ? session.thinkingLevel
      : 'AUTO';
  const hasWorkbenchCredential = isFreellmapi
    ? freellmapiBaseUrl.trim().length > 0 || hasFreellmapiKey
    : hasApiKey || oauthProfile !== null || serviceAccount !== null;
  const freellmapiSelectOptions: FreellmapiModelInfo[] = (() => {
    const map = new Map<string, FreellmapiModelInfo>();
    map.set('auto', { id: 'auto', ownedBy: 'FreeLLMAPI Smart Router' });
    for (const m of freellmapiModels) {
      if (!map.has(m.id)) map.set(m.id, m);
    }
    if (session.model && !map.has(session.model)) {
      map.set(session.model, { id: session.model, ownedBy: 'Custom' });
    }
    return Array.from(map.values());
  })();
  const freellmapiHost = (() => {
    try {
      return new URL(freellmapiBaseUrl).host;
    } catch {
      return freellmapiBaseUrl || 'localhost:3001';
    }
  })();

  useEffect(() => {
    setSystemOpen(session.systemInstruction.trim().length > 0);
  }, [session.id]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [session.messages.length, session.messages[session.messages.length - 1]?.text]);

  const handleFilesSelected = (files: FileList | File[], isFolder = false) => {
    Array.from(files).forEach((file) => {
      const reader = new FileReader();
      const isImage = file.type.startsWith('image/');
      const fileId = Math.random().toString(36).slice(2, 9);

      if (isImage) {
        reader.onload = (e) => {
          setAttachments((prev) => [
            ...prev,
            {
              id: fileId,
              name: file.webkitRelativePath || file.name,
              size: file.size,
              type: file.type,
              dataUrl: e.target?.result as string,
              isFolder,
            },
          ]);
        };
        reader.readAsDataURL(file);
      } else {
        reader.onload = (e) => {
          setAttachments((prev) => [
            ...prev,
            {
              id: fileId,
              name: file.webkitRelativePath || file.name,
              size: file.size,
              type: file.type || 'text/plain',
              content: e.target?.result as string,
              isFolder,
            },
          ]);
        };
        reader.readAsText(file);
      }
    });
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = promptInput.trim();
    if ((!trimmed && attachments.length === 0) || isStreaming) return;

    let finalPrompt = trimmed;
    if (attachments.length > 0) {
      const parts: string[] = [trimmed];
      parts.push('\n\n---');
      parts.push('**[Attached Files, Photos & Folders]**');
      for (const att of attachments) {
        if (att.content !== undefined) {
          parts.push(`\n### File: \`${att.name}\``);
          parts.push('```' + (att.name.split('.').pop() || '') + '\n' + att.content + '\n```');
        } else if (att.dataUrl) {
          parts.push(`\n### Image: \`${att.name}\``);
          parts.push(`![${att.name}](${att.dataUrl})`);
        }
      }
      finalPrompt = parts.join('\n');
    }

    setPromptInput('');
    setAttachments([]);
    onSendPrompt(finalPrompt);
  };

  const handleCopyTurn = (turnId: string, text: string) => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedTurnId(turnId);
      window.setTimeout(() => setCopiedTurnId((curr) => (curr === turnId ? null : curr)), 1800);
    });
  };

  const handleCopyToolOutcome = (tc: ToolCallRecord) => {
    const payload =
      tc.output ??
      tc.error ??
      JSON.stringify({ tool: tc.toolName, args: tc.args ?? {} }, null, 2);
    void navigator.clipboard.writeText(payload).then(() => {
      setCopiedToolId(tc.id);
      window.setTimeout(() => setCopiedToolId((curr) => (curr === tc.id ? null : curr)), 1800);
    });
  };

  const enabledServers = mcpServers.filter((s) => s.enabled);
  const enabledToolCount = enabledServers.reduce((acc, s) => acc + s.discoveredTools.length, 0);

  const toggleThought = (turnId: string) => {
    setExpandedThoughts((prev) => ({ ...prev, [turnId]: !prev[turnId] }));
  };

  const toggleToolCall = (callId: string) => {
    setExpandedToolCalls((prev) => ({ ...prev, [callId]: !prev[callId] }));
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0B0D11]">
      {/* Workbench Model, Thinking & System Instruction Strip */}
      <div className="h-11 shrink-0 px-3.5 border-b border-[#232834] bg-[#12151B] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          {isFreellmapi ? (
            <>
              <select
                aria-label="FreeLLMAPI Model"
                value={session.model || 'auto'}
                onChange={(e) => onChangeModel(e.target.value)}
                className="h-7 px-2.5 max-w-[240px] rounded-md bg-[#0B0D11] border border-[#232834] font-mono text-xs font-medium text-[#F3F4F6] focus:outline-none focus:border-[#4F8BFF] cursor-pointer"
              >
                {freellmapiSelectOptions.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id === 'auto' ? 'auto · Smart Router' : m.id}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onOpenSettings}
                title={`FreeLLMAPI gateway at ${freellmapiBaseUrl} — click to configure`}
                className="h-7 px-2 inline-flex items-center gap-1.5 rounded-md bg-[#0B0D11] border border-[#232834] hover:border-[#4F8BFF] font-mono text-[11px] text-[#9CA3AF] hover:text-white whitespace-nowrap cursor-pointer"
              >
                <Server className="w-3 h-3 text-[#16A34A]" />
                <span className="hidden sm:inline">FreeLLMAPI · {freellmapiHost}</span>
              </button>
            </>
          ) : (
            <>
              <select
                aria-label="Gemini Model"
                value={modelSpec.id}
                onChange={(e) => onChangeModel(e.target.value)}
                className="h-7 px-2.5 rounded-md bg-[#0B0D11] border border-[#232834] text-xs font-medium text-[#F3F4F6] focus:outline-none focus:border-[#4F8BFF] cursor-pointer"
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
                className="h-7 px-2 rounded-md bg-[#0B0D11] border border-[#232834] font-mono text-[11px] text-[#9CA3AF] focus:outline-none focus:border-[#4F8BFF] cursor-pointer"
                title="Reasoning Depth"
              >
                {modelSpec.supportedThinking.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl === 'AUTO' ? 'Thinking: Auto' : `Thinking: ${lvl}`}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {enabledServers.length > 0 ? (
            <button
              type="button"
              onClick={onToggleUseMcpTools}
              title={
                useMcpTools
                  ? 'Engine & MCP tools enabled for Gemini function calls'
                  : 'Engine & MCP tools paused for this prompt'
              }
              className={`h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border text-xs transition-colors whitespace-nowrap cursor-pointer tabular-nums ${
                useMcpTools
                  ? 'border-[#16A34A]/60 bg-[#16A34A]/10 text-[#DCFCE7]'
                  : 'border-[#232834] bg-[#0B0D11] text-[#9CA3AF] hover:text-white'
              }`}
            >
              <Plug
                className={`w-3.5 h-3.5 ${useMcpTools ? 'text-[#16A34A]' : 'text-[#6B7280]'}`}
              />
              <span className="hidden md:inline">
                {useMcpTools
                  ? `MCP Tools · ${enabledServers.length} active${enabledToolCount > 0 ? ` (${enabledToolCount})` : ''}`
                  : 'MCP Tools · Off'}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenPlugins}
              title="Connect Roblox, Godot, Unity, Unreal Engine, or custom MCP servers"
              className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#0B0D11] text-xs text-[#9CA3AF] hover:text-white hover:border-[#4F8BFF]/60 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plug className="w-3.5 h-3.5 text-[#4F8BFF]" />
              <span className="hidden md:inline">Connect Engine / MCP</span>
            </button>
          )}

          <div className="relative">
            <button
              type="button"
              onClick={() => setExportMenuOpen((o) => !o)}
              disabled={session.messages.length === 0}
              title="Export session as Markdown, JSON, or Plain Text"
              className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#0B0D11] text-xs text-[#9CA3AF] hover:text-white hover:border-[#4F8BFF]/60 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#4F8BFF]" />
              <span className="hidden sm:inline">Export</span>
            </button>
            {exportMenuOpen && (
              <div className="absolute right-0 top-8 z-30 w-40 rounded-lg border border-[#232834] bg-[#12151B] shadow-xl p-1">
                {(
                  [
                    ['markdown', 'Markdown (.md)'],
                    ['json', 'JSON (.json)'],
                    ['text', 'Plain Text (.txt)'],
                  ] as const
                ).map(([fmt, label]) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onExportSession(fmt);
                    }}
                    className="w-full px-2.5 py-1.5 rounded text-xs text-[#E5E7EB] hover:bg-[#181C24] hover:text-white text-left cursor-pointer"
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSystemOpen((o) => !o)}
            className={`h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              systemOpen || session.systemInstruction.trim().length > 0
                ? 'border-[#4F8BFF]/60 bg-[#4F8BFF]/10 text-white'
                : 'border-[#232834] bg-[#0B0D11] text-[#9CA3AF] hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#4F8BFF]" />
            <span>System Instructions</span>
          </button>
        </div>
      </div>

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
          {/* Account / Key Setup Prompt inside Windows Desktop */}
          {isDesktop && !hasWorkbenchCredential && (
            <div className="rounded-xl border border-[#2A364F] bg-[#12151B] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <UserCheck className="w-4 h-4 text-[#4F8BFF] mt-0.5 shrink-0" />
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-white">
                    Direct API Workbench requires an API Key or Google OAuth Client
                  </div>
                  <p className="text-xs text-[#9CA3AF]">
                    Want your Google Pro plan quota without API billing? Use the embedded{' '}
                    <span className="text-white font-medium">AI Studio</span> or{' '}
                    <span className="text-white font-medium">Gemini Pro</span> tabs instead.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onSwitchToEmbedded('aistudio')}
                  className="h-8 px-3 rounded-lg border border-[#232834] bg-[#181C24] hover:border-[#4F8BFF] text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                >
                  Use AI Studio Pool
                </button>
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="h-8 px-3 rounded-lg bg-[#4F8BFF] hover:bg-[#6BA0FF] text-xs font-medium text-white whitespace-nowrap cursor-pointer"
                >
                  API / OAuth Settings
                </button>
              </div>
            </div>
          )}

          {session.messages.length === 0 ? (
            <div className="py-12 space-y-6">
              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <BrandLogo className="w-7 h-7" />
                  <h1 className="font-display text-xl font-semibold text-white tracking-tight">
                    API Workbench
                  </h1>
                </div>
                <p className="text-sm text-[#9CA3AF] max-w-xl">
                  {isFreellmapi
                    ? `Streaming through FreeLLMAPI (${freellmapiHost}) with automatic multi-provider failover and MCP tool support. Prompts and history stay local on your PC.`
                    : `${modelSpec.summary}. Prompts, system instructions, and history stay local on your PC.`}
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

                  {/* Tool Calls & Inline Approval Cards */}
                  {turn.toolCalls && turn.toolCalls.length > 0 && (
                    <div className="space-y-2">
                      {turn.toolCalls.map((tc: ToolCallRecord) => {
                        const isPending = tc.status === 'pending_approval';
                        const isExpanded = expandedToolCalls[tc.id] ?? isPending;
                        const summaryPreview = summarizeToolCallOutcome(tc);
                        const canRerun =
                          isDesktop && !isStreaming && tc.status !== 'running' && tc.status !== 'pending_approval';
                        const statusColor =
                          tc.status === 'completed'
                            ? 'text-[#16A34A]'
                            : tc.status === 'pending_approval'
                              ? 'text-[#FBBF24]'
                              : tc.status === 'running'
                                ? 'text-[#4F8BFF]'
                                : 'text-[#FCA5A5]';

                        return (
                          <div
                            key={tc.id}
                            className={`rounded-lg border overflow-hidden ${
                              isPending
                                ? 'border-[#D97706]/60 bg-[#D97706]/10'
                                : 'border-[#232834] bg-[#0B0D11]'
                            }`}
                          >
                            <div className="px-3 py-2 flex items-center justify-between gap-2 hover:bg-[#181C24]/50">
                              <button
                                type="button"
                                onClick={() => toggleToolCall(tc.id)}
                                className="flex-1 min-w-0 flex items-start gap-2 text-left cursor-pointer"
                              >
                                <div className="mt-0.5 shrink-0">
                                  {tc.status === 'running' ? (
                                    <Loader2 className="w-3.5 h-3.5 text-[#4F8BFF] animate-spin" />
                                  ) : tc.status === 'pending_approval' ? (
                                    <ShieldAlert className="w-3.5 h-3.5 text-[#FBBF24]" />
                                  ) : tc.status === 'completed' ? (
                                    <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A]" />
                                  ) : (
                                    <XCircle className="w-3.5 h-3.5 text-[#DC2626]" />
                                  )}
                                </div>
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-[11.5px] font-medium text-[#D1D5DB] truncate">
                                      {tc.serverName}
                                    </span>
                                    <span className="text-[#6B7280]">·</span>
                                    <span className="font-mono text-[11.5px] text-white truncate">
                                      {tc.toolName}
                                    </span>
                                  </div>
                                  {!isExpanded && summaryPreview && (
                                    <div className="mt-0.5 font-mono text-[10.5px] text-[#9CA3AF] truncate">
                                      {summaryPreview}
                                    </div>
                                  )}
                                </div>
                              </button>

                              <div className="flex items-center gap-1.5 shrink-0">
                                {(tc.output || tc.error) && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopyToolOutcome(tc)}
                                    title="Copy tool result"
                                    aria-label="Copy tool result"
                                    className="h-6 px-1.5 inline-flex items-center gap-1 rounded border border-[#232834] bg-[#12151B] text-[10.5px] text-[#9CA3AF] hover:text-white cursor-pointer"
                                  >
                                    {copiedToolId === tc.id ? (
                                      <>
                                        <Check className="w-3 h-3 text-[#16A34A]" />
                                        <span>Copied</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        <span className="hidden sm:inline">Copy</span>
                                      </>
                                    )}
                                  </button>
                                )}
                                {canRerun && (
                                  <button
                                    type="button"
                                    onClick={() => void onRerunToolCall(turn.id, tc)}
                                    title="Re-run this MCP tool with the same arguments"
                                    aria-label="Re-run MCP tool"
                                    className="h-6 px-1.5 inline-flex items-center gap-1 rounded border border-[#232834] bg-[#12151B] text-[10.5px] text-[#9CA3AF] hover:text-white hover:border-[#4F8BFF]/60 cursor-pointer"
                                  >
                                    <RotateCcw className="w-3 h-3" />
                                    <span className="hidden sm:inline">Re-run</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => toggleToolCall(tc.id)}
                                  aria-label={isExpanded ? 'Collapse tool details' : 'Expand tool details'}
                                  className="inline-flex items-center gap-1.5 cursor-pointer pl-1"
                                >
                                  <span className={`font-mono text-[11px] ${statusColor}`}>
                                    {tc.status === 'pending_approval'
                                      ? 'Approval Required'
                                      : tc.status === 'running'
                                        ? 'Running'
                                        : tc.status === 'completed'
                                          ? 'Done'
                                          : tc.status === 'denied'
                                            ? 'Denied'
                                            : 'Error'}
                                  </span>
                                  {isExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-[#6B7280]" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-[#6B7280]" />
                                  )}
                                </button>
                              </div>
                            </div>

                            {isExpanded && (
                              <div className="px-3 pb-3 pt-2 border-t border-[#232834]/80 space-y-2.5 text-xs">
                                <div className="space-y-1">
                                  <div className="text-[10.5px] font-mono uppercase tracking-wider text-[#6B7280]">
                                    Arguments
                                  </div>
                                  <pre className="p-2 rounded bg-[#0B0D11] border border-[#232834] font-mono text-[11px] text-[#D1D5DB] overflow-x-auto whitespace-pre-wrap">
                                    {JSON.stringify(tc.args ?? {}, null, 2)}
                                  </pre>
                                </div>

                                {isPending && (
                                  <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11.5px] text-[#FDE68A]">
                                      This edit action modifies project state. Allow execution?
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => onResolveToolApproval(tc.id, 'allow_once')}
                                        className="h-7 px-2.5 rounded-md bg-[#4F8BFF] hover:bg-[#6BA0FF] text-[11.5px] font-medium text-white cursor-pointer"
                                      >
                                        Allow Once
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onResolveToolApproval(tc.id, 'always_allow')}
                                        className="h-7 px-2.5 rounded-md border border-[#2A364F] bg-[#181C24] hover:border-[#4F8BFF] text-[11.5px] font-medium text-white cursor-pointer"
                                      >
                                        Always Allow Tool
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onResolveToolApproval(tc.id, 'deny')}
                                        className="h-7 px-2.5 rounded-md border border-[#DC2626]/50 bg-[#DC2626]/20 hover:bg-[#DC2626]/30 text-[11.5px] font-medium text-[#FCA5A5] cursor-pointer"
                                      >
                                        Deny
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {tc.output && (
                                  <div className="space-y-1">
                                    <div className="text-[10.5px] font-mono uppercase tracking-wider text-[#6B7280]">
                                      Result
                                    </div>
                                    <pre className="p-2 max-h-48 overflow-auto rounded bg-[#0B0D11] border border-[#232834] font-mono text-[11px] text-[#BBF7D0] whitespace-pre-wrap">
                                      {tc.output}
                                    </pre>
                                  </div>
                                )}

                                {tc.error && (
                                  <div className="space-y-1">
                                    <div className="text-[10.5px] font-mono uppercase tracking-wider text-[#FCA5A5]">
                                      Error
                                    </div>
                                    <pre className="p-2 rounded bg-[#0B0D11] border border-[#DC2626]/40 font-mono text-[11px] text-[#FCA5A5] whitespace-pre-wrap">
                                      {tc.error}
                                    </pre>
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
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
          {attachments.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mb-2 p-2 rounded-lg bg-[#0B0D11] border border-[#232834]">
              {attachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#181C24] border border-[#232834] text-xs text-[#E5E7EB]"
                >
                  {att.dataUrl ? (
                    <img src={att.dataUrl} alt={att.name} className="w-5 h-5 object-cover rounded" />
                  ) : att.isFolder ? (
                    <Folder className="w-3.5 h-3.5 text-[#4F8BFF]" />
                  ) : (
                    <FileText className="w-3.5 h-3.5 text-[#4F8BFF]" />
                  )}
                  <span className="max-w-[140px] truncate font-mono text-[11px]">{att.name}</span>
                  <button
                    type="button"
                    onClick={() => setAttachments((prev) => prev.filter((a) => a.id !== att.id))}
                    className="text-[#9CA3AF] hover:text-[#FCA5A5] p-0.5 cursor-pointer"
                    title="Remove attachment"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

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
              placeholder={
                isFreellmapi
                  ? 'Ask via FreeLLMAPI... (Enter to send, Shift+Enter for new line)'
                  : 'Ask Gemini... (Enter to send, Shift+Enter for new line)'
              }
              className="w-full bg-transparent text-[13.5px] text-[#F3F4F6] placeholder-[#6B7280] resize-none focus:outline-none leading-relaxed"
            />

            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={folderInputRef}
              type="file"
              multiple
              webkitdirectory=""
              className="hidden"
              onChange={(e) => {
                if (e.target.files) handleFilesSelected(e.target.files, true);
                e.target.value = '';
              }}
            />

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-[#232834]/70 mt-1">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => imageInputRef.current?.click()}
                  title="Attach photos / images"
                  className="h-7 px-2 rounded-md border border-[#232834] bg-[#0B0D11] hover:border-[#4F8BFF] text-[11px] text-[#9CA3AF] hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Image className="w-3 h-3 text-[#4F8BFF]" />
                  <span>Photos</span>
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  title="Attach files / code"
                  className="h-7 px-2 rounded-md border border-[#232834] bg-[#0B0D11] hover:border-[#4F8BFF] text-[11px] text-[#9CA3AF] hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Paperclip className="w-3 h-3 text-[#4F8BFF]" />
                  <span>Files</span>
                </button>
                <button
                  type="button"
                  onClick={() => folderInputRef.current?.click()}
                  title="Attach an entire folder"
                  className="h-7 px-2 rounded-md border border-[#232834] bg-[#0B0D11] hover:border-[#4F8BFF] text-[11px] text-[#9CA3AF] hover:text-white inline-flex items-center gap-1 transition-colors cursor-pointer"
                >
                  <Folder className="w-3 h-3 text-[#4F8BFF]" />
                  <span>Folder</span>
                </button>
              </div>

              <div className="text-[11px] font-mono text-[#6B7280] truncate tabular-nums hidden sm:block">
                {isFreellmapi
                  ? `${session.model || 'auto'} · FreeLLMAPI (${freellmapiHost})`
                  : modelSpec.id}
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
                  disabled={!promptInput.trim() && attachments.length === 0}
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
