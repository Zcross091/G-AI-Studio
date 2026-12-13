import React, { useRef, useState } from 'react';
import {
  BookmarkPlus,
  Brain,
  ChevronDown,
  ChevronRight,
  Copy,
  Check,
  ExternalLink,
  FilePlus2,
  Globe,
  ImagePlus,
  ListTodo,
  Mail,
  Paperclip,
  Send,
  SlidersHorizontal,
  Wand2,
  X,
} from 'lucide-react';
import type {
  AttachedContextItem,
  PromptRun,
  TextModelId,
} from '../types/studio';

export const MODEL_OPTIONS: Array<{
  id: TextModelId;
  label: string;
  role: string;
}> = [
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen', role: 'General & Search Grounding' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon', role: 'Complex Interactive & Code' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon', role: 'Deep Reasoning & High Thinking' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash Lite', role: 'Fast Edits & Summaries' },
];

const STARTER_PROMPTS = [
  {
    title: 'Blender Python Geometry Nodes',
    prompt:
      'Write a clean Blender 4.x Python script that generates a procedural beveled obsidian studio pedestal with an HDRI three-point lighting rig and camera framing.',
    model: 'gemini-4-hydrogen' as TextModelId,
  },
  {
    title: 'Live Web Docs Lookup',
    prompt:
      'Search for the latest Tauri v2 global shortcut plugin setup on macOS Sequoia and summarize the exact Cargo.toml and capability entries required.',
    model: 'gemini-4-hydrogen' as TextModelId,
    search: true,
  },
  {
    title: 'Deep Architecture Review',
    prompt:
      'Compare low-RAM desktop IPC patterns between a local Blender Python addon and a companion AI studio window, covering deadlock avoidance and memory ceilings.',
    model: 'gemini-4-carbon' as TextModelId,
    thinking: true,
  },
];

interface WorkbenchViewProps {
  runs: PromptRun[];
  loadingRuns: boolean;
  streaming: boolean;
  streamedText: string;
  streamedThought: string;
  error: string | null;
  model: TextModelId;
  onModelChange: (model: TextModelId) => void;
  highThinking: boolean;
  onToggleHighThinking: () => void;
  searchGrounding: boolean;
  onToggleSearchGrounding: () => void;
  systemInstruction: string;
  onSystemInstructionChange: (val: string) => void;
  prompt: string;
  onPromptChange: (val: string) => void;
  attachedContexts: AttachedContextItem[];
  onRemoveContext: (id: string) => void;
  onOpenWorkspaceDrawer: () => void;
  onSend: (inlineImage?: { data: string; mimeType: string; name: string }) => void;
  onQuickRefine: () => Promise<void>;
  refining: boolean;
  onSaveTemplate: () => void;
  onExportToDoc: (content: string) => void;
  onCreateTaskFromOutput: (content: string) => void;
  onDraftGmailFromOutput: (content: string) => void;
  compactMode: boolean;
}

export const WorkbenchView: React.FC<WorkbenchViewProps> = ({
  runs,
  loadingRuns,
  streaming,
  streamedText,
  streamedThought,
  error,
  model,
  onModelChange,
  highThinking,
  onToggleHighThinking,
  searchGrounding,
  onToggleSearchGrounding,
  systemInstruction,
  onSystemInstructionChange,
  prompt,
  onPromptChange,
  attachedContexts,
  onRemoveContext,
  onOpenWorkspaceDrawer,
  onSend,
  onQuickRefine,
  refining,
  onSaveTemplate,
  onExportToDoc,
  onCreateTaskFromOutput,
  onDraftGmailFromOutput,
  compactMode,
}) => {
  const [showSystem, setShowSystem] = useState(false);
  const [expandedThoughts, setExpandedThoughts] = useState<Record<number, boolean>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [inlineImage, setInlineImage] = useState<{
    data: string;
    mimeType: string;
    name: string;
    preview: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImagePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        setInlineImage({
          mimeType: match[1],
          data: match[2],
          name: file.name,
          preview: dataUrl,
        });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSubmit = () => {
    if (streaming || (!prompt.trim() && !inlineImage)) return;
    onSend(
      inlineImage
        ? { data: inlineImage.data, mimeType: inlineImage.mimeType, name: inlineImage.name }
        : undefined,
    );
    setInlineImage(null);
  };

  const handleCopy = async (id: number, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1600);
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Compact Run Controls Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-[#232834] bg-[#0E1117]">
        <div className="flex flex-wrap items-center gap-2.5">
          <label className="sr-only" htmlFor="model-select">
            Gemini Model
          </label>
          <select
            id="model-select"
            value={highThinking ? 'gemini-4-carbon' : searchGrounding ? 'gemini-4-hydrogen' : model}
            onChange={(e) => onModelChange(e.target.value as TextModelId)}
            className="rounded-lg border border-[#232834] bg-[#12151B] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] focus:border-[#4F8BFF] focus:outline-none cursor-pointer"
          >
            {MODEL_OPTIONS.map((m) => (
              <option key={m.id} value={m.id} className="bg-[#12151B] text-[#F1F5F9]">
                {m.label} — {m.role}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={onToggleHighThinking}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              highThinking
                ? 'border-[#4F8BFF] bg-[#4F8BFF]/15 text-[#93C5FD]'
                : 'border-[#232834] bg-[#12151B] text-[#94A3B8] hover:text-white'
            }`}
            title="Uses gemini-4-carbon with ThinkingLevel.HIGH and no output cap"
          >
            <Brain className="w-3.5 h-3.5" />
            <span>High Thinking</span>
          </button>

          <button
            type="button"
            onClick={onToggleSearchGrounding}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              searchGrounding && !highThinking
                ? 'border-[#4F8BFF] bg-[#4F8BFF]/15 text-[#93C5FD]'
                : 'border-[#232834] bg-[#12151B] text-[#94A3B8] hover:text-white'
            }`}
            title="Uses gemini-4-hydrogen with live Google Search Grounding"
          >
            <Globe className="w-3.5 h-3.5" />
            <span>Search Grounding</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowSystem((s) => !s)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showSystem || systemInstruction.trim()
                ? 'border-[#334155] bg-[#181C24] text-[#F1F5F9]'
                : 'border-[#232834] bg-[#12151B] text-[#94A3B8] hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>System Instructions</span>
          </button>

          {!compactMode && (
            <button
              type="button"
              onClick={onSaveTemplate}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#232834] bg-[#12151B] px-3 py-1.5 text-xs font-medium text-[#94A3B8] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              <span>Save Template</span>
            </button>
          )}
        </div>
      </div>

      {/* Collapsible System Instructions */}
      {showSystem && (
        <div className="px-5 py-3 border-b border-[#232834] bg-[#12151B]">
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="sys-inst" className="text-xs font-medium text-[#CBD5E1]">
              System Instructions
            </label>
            <span className="text-xs text-[#64748B] font-mono tabular-nums">
              {systemInstruction.length} / 4000 chars
            </span>
          </div>
          <textarea
            id="sys-inst"
            rows={2}
            value={systemInstruction}
            onChange={(e) => onSystemInstructionChange(e.target.value)}
            placeholder="e.g., You are a senior Blender technical artist and TypeScript systems engineer. Prefer concise, copy-ready code."
            className="w-full rounded-lg border border-[#232834] bg-[#0B0D11] px-3 py-2 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-[#4F8BFF] focus:outline-none resize-none"
          />
        </div>
      )}

      {/* Conversation Viewport */}
      <div className="flex-1 overflow-y-auto px-5 py-6">
        <div className="max-w-3xl mx-auto space-y-6">
          {loadingRuns ? (
            <div className="space-y-4">
              {[1, 2, 3].map((k) => (
                <div
                  key={k}
                  className="h-20 rounded-xl border border-[#232834] bg-[#12151B] animate-pulse"
                />
              ))}
            </div>
          ) : runs.length === 0 && !streaming ? (
            <div className="py-10 space-y-8">
              <div className="space-y-2">
                <h2 className="font-display text-2xl font-semibold text-white tracking-tight">
                  Prompt &amp; Code Workbench
                </h2>
                <p className="text-sm text-[#94A3B8] max-w-2xl leading-relaxed">
                  Built to run cleanly beside Blender, Xcode, and VS Code. Switch between Gemini 4 models, enable High Thinking on Carbon, ground answers in live Google Search, or attach context straight from your Google Workspace drawer.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {STARTER_PROMPTS.map((starter) => (
                  <button
                    key={starter.title}
                    type="button"
                    onClick={() => {
                      onModelChange(starter.model);
                      if (starter.thinking && !highThinking) onToggleHighThinking();
                      if (starter.search && !searchGrounding) onToggleSearchGrounding();
                      onPromptChange(starter.prompt);
                    }}
                    className="text-left rounded-xl border border-[#232834] bg-[#12151B] p-4 hover:border-[#3A455B] hover:bg-[#161A22] transition-colors space-y-2 cursor-pointer"
                  >
                    <p className="font-display text-sm font-semibold text-[#F1F5F9]">
                      {starter.title}
                    </p>
                    <p className="text-xs text-[#94A3B8] line-clamp-3 leading-relaxed">
                      {starter.prompt}
                    </p>
                    <p className="text-xs text-[#64748B] font-mono pt-1">
                      {starter.model}
                      {starter.thinking ? ' · High Thinking' : ''}
                      {starter.search ? ' · Google Search' : ''}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {runs.map((run) => {
                const isUser = run.role === 'user';
                const thoughtOpen = Boolean(expandedThoughts[run.id]);
                return (
                  <article
                    key={run.id}
                    className={`rounded-xl border p-4 space-y-3 ${
                      isUser
                        ? 'border-[#263147] bg-[#131823]'
                        : 'border-[#232834] bg-[#12151B]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                      <div className="flex items-center gap-2 font-mono">
                        <span className={isUser ? 'text-[#93C5FD] font-medium' : 'text-[#F1F5F9] font-medium'}>
                          {isUser ? 'You' : run.model}
                        </span>
                        {run.thinkingLevel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#CBD5E1]">Thinking {run.thinkingLevel}</span>
                          </>
                        )}
                        {run.searchGrounded && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-[#CBD5E1]">Search Grounded</span>
                          </>
                        )}
                        {run.latencyMs > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{(run.latencyMs / 1000).toFixed(1)}s</span>
                          </>
                        )}
                      </div>

                      {!isUser && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleCopy(run.id, run.content)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-[#94A3B8] hover:text-white hover:bg-[#1A1F2B] transition-colors cursor-pointer"
                            title="Copy response"
                          >
                            {copiedId === run.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                            <span>{copiedId === run.id ? 'Copied' : 'Copy'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onExportToDoc(run.content)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-[#94A3B8] hover:text-white hover:bg-[#1A1F2B] transition-colors cursor-pointer"
                            title="Save to Google Docs (requires confirmation)"
                          >
                            <FilePlus2 className="w-3.5 h-3.5" />
                            <span>Doc</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onCreateTaskFromOutput(run.content)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-[#94A3B8] hover:text-white hover:bg-[#1A1F2B] transition-colors cursor-pointer"
                            title="Create Google Task (requires confirmation)"
                          >
                            <ListTodo className="w-3.5 h-3.5" />
                            <span>Task</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onDraftGmailFromOutput(run.content)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs text-[#94A3B8] hover:text-white hover:bg-[#1A1F2B] transition-colors cursor-pointer"
                            title="Create Gmail Draft (requires confirmation)"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>Draft</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {run.attachedContext.length > 0 && (
                      <div className="text-xs text-[#94A3B8] font-mono">
                        Context attached:{' '}
                        {run.attachedContext.map((c) => `${c.service}/${c.title}`).join(' · ')}
                      </div>
                    )}

                    {run.thoughtSummary && (
                      <div className="border-t border-b border-[#1E232E] py-2">
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedThoughts((prev) => ({ ...prev, [run.id]: !prev[run.id] }))
                          }
                          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#94A3B8] hover:text-white cursor-pointer"
                        >
                          {thoughtOpen ? (
                            <ChevronDown className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5" />
                          )}
                          <span>Reasoning trace</span>
                        </button>
                        {thoughtOpen && (
                          <pre className="mt-2 whitespace-pre-wrap text-xs text-[#94A3B8] font-mono leading-relaxed max-h-60 overflow-y-auto">
                            {run.thoughtSummary}
                          </pre>
                        )}
                      </div>
                    )}

                    <div className="text-sm text-[#E2E8F0] leading-relaxed whitespace-pre-wrap break-words font-sans">
                      {run.content}
                    </div>

                    {run.groundingSources.length > 0 && (
                      <div className="pt-2 border-t border-[#1E232E] space-y-1.5">
                        <p className="text-xs font-medium text-[#94A3B8]">Google Search Sources</p>
                        <div className="flex flex-wrap gap-x-4 gap-y-1">
                          {run.groundingSources.map((src) => (
                            <a
                              key={src.uri}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-xs text-[#6BA0FF] hover:underline"
                            >
                              <span className="truncate max-w-[260px]">{src.title}</span>
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}

              {streaming && (
                <article className="rounded-xl border border-[#2C374F] bg-[#12151B] p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs font-mono text-[#93C5FD]">
                    <span>
                      {highThinking
                        ? 'gemini-4-carbon · High Thinking'
                        : searchGrounding
                          ? 'gemini-4-hydrogen · Search Grounding'
                          : model}
                    </span>
                    <span>Streaming response…</span>
                  </div>
                  {streamedThought && (
                    <div className="border-t border-b border-[#1E232E] py-2">
                      <p className="text-xs font-medium text-[#94A3B8] mb-1">Reasoning trace</p>
                      <pre className="whitespace-pre-wrap text-xs text-[#94A3B8] font-mono leading-relaxed max-h-48 overflow-y-auto">
                        {streamedThought}
                      </pre>
                    </div>
                  )}
                  <div className="text-sm text-[#E2E8F0] leading-relaxed whitespace-pre-wrap break-words">
                    {streamedText || 'Thinking…'}
                  </div>
                </article>
              )}
            </>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/40 bg-red-950/30 p-4 text-xs text-red-200 leading-relaxed">
              {error}
            </div>
          )}
        </div>
      </div>

      {/* Composer */}
      <div className="border-t border-[#232834] bg-[#0E1117] px-5 py-4">
        <div className="max-w-3xl mx-auto space-y-2.5">
          {(attachedContexts.length > 0 || inlineImage) && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#CBD5E1]">
              {attachedContexts.map((ctx) => (
                <span
                  key={ctx.id}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#12151B] px-2.5 py-1"
                >
                  <span className="font-mono text-[#6BA0FF]">{ctx.service}</span>
                  <span className="truncate max-w-[180px]">{ctx.title}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveContext(ctx.id)}
                    className="text-[#64748B] hover:text-white cursor-pointer"
                    aria-label={`Remove ${ctx.title}`}
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
              {inlineImage && (
                <span className="inline-flex items-center gap-2 rounded-md border border-[#232834] bg-[#12151B] px-2.5 py-1">
                  <img
                    src={inlineImage.preview}
                    alt={inlineImage.name}
                    className="w-4 h-4 rounded object-cover"
                  />
                  <span className="truncate max-w-[140px]">{inlineImage.name}</span>
                  <button
                    type="button"
                    onClick={() => setInlineImage(null)}
                    className="text-[#64748B] hover:text-white cursor-pointer"
                    aria-label="Remove image attachment"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              )}
            </div>
          )}

          <div className="rounded-xl border border-[#232834] bg-[#12151B] focus-within:border-[#4F8BFF] transition-colors">
            <textarea
              rows={compactMode ? 2 : 3}
              value={prompt}
              onChange={(e) => onPromptChange(e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
              placeholder="Write a prompt, paste a Blender traceback or IDE snippet, or attach Workspace files… (⌘/Ctrl + Enter to run)"
              className="w-full bg-transparent px-4 pt-3 pb-2 text-sm text-[#F1F5F9] placeholder-[#64748B] focus:outline-none resize-none"
            />

            <div className="flex items-center justify-between gap-2 px-3 py-2 border-t border-[#1C202B]">
              <div className="flex items-center gap-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleImagePick}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-[#94A3B8] hover:text-white hover:bg-[#181C24] transition-colors cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Image</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenWorkspaceDrawer}
                  className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-[#94A3B8] hover:text-white hover:bg-[#181C24] transition-colors cursor-pointer"
                >
                  <Paperclip className="w-3.5 h-3.5" />
                  <span>Workspace</span>
                </button>
                <button
                  type="button"
                  onClick={onQuickRefine}
                  disabled={refining || !prompt.trim()}
                  className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-[#94A3B8] hover:text-white hover:bg-[#181C24] transition-colors disabled:opacity-40 cursor-pointer"
                  title="Fast prompt polish via gemini-3.5-flash-lite"
                >
                  <Wand2 className="w-3.5 h-3.5" />
                  <span>{refining ? 'Refining…' : 'Refine'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={handleSubmit}
                disabled={streaming || (!prompt.trim() && !inlineImage)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#4F8BFF] px-4 py-1.5 text-xs font-medium text-white hover:bg-[#6BA0FF] transition-colors disabled:opacity-40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{streaming ? 'Running…' : 'Run'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
