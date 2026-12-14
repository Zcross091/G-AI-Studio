import React, { useMemo, useState } from 'react';
import { Check, Download, MessageSquare, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type { Session, SessionExportFormat } from '../types';

interface HistorySidebarProps {
  sessions: Session[];
  activeSessionId: string;
  summonShortcut: string;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onRenameSession: (id: string, title: string) => void;
  onDeleteSession: (id: string) => void;
  onExportSession?: (session: Session, format: SessionExportFormat) => void;
}

function formatRelativeTime(epochMs: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - epochMs) / 1000));
  if (diffSec < 60) return 'now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 30) return `${diffDay}d`;
  return new Date(epochMs).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export const HistorySidebar: React.FC<HistorySidebarProps> = ({
  sessions,
  activeSessionId,
  summonShortcut,
  searchInputRef,
  onSelectSession,
  onNewSession,
  onRenameSession,
  onDeleteSession,
  onExportSession,
}) => {
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [exportMenuId, setExportMenuId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return sessions;
    return sessions.filter((s) => {
      if (s.title.toLowerCase().includes(q)) return true;
      if (s.systemInstruction.toLowerCase().includes(q)) return true;
      return s.messages.some((m) => {
        if (m.text.toLowerCase().includes(q)) return true;
        if (m.thought && m.thought.toLowerCase().includes(q)) return true;
        if (
          m.toolCalls?.some(
            (tc) =>
              tc.toolName.toLowerCase().includes(q) ||
              tc.serverName.toLowerCase().includes(q) ||
              (tc.output && tc.output.toLowerCase().includes(q)),
          )
        ) {
          return true;
        }
        return false;
      });
    });
  }, [sessions, query]);

  const startRename = (session: Session, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(session.id);
    setDraftTitle(session.title);
  };

  const commitRename = (id: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onRenameSession(id, trimmed);
    }
    setEditingId(null);
  };

  return (
    <aside className="w-64 shrink-0 h-full flex flex-col bg-[#12151B] border-r border-[#232834] select-none">
      {/* Top action & search */}
      <div className="p-3 space-y-2.5 border-b border-[#232834]">
        <button
          type="button"
          onClick={onNewSession}
          className="w-full h-9 inline-flex items-center justify-center gap-2 rounded-lg bg-[#4F8BFF] hover:bg-[#6BA0FF] text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New Prompt</span>
        </button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                if (query) {
                  setQuery('');
                } else {
                  e.currentTarget.blur();
                }
              }
            }}
            placeholder="Filter history... (Ctrl+F)"
            aria-label="Filter conversation history"
            className="w-full h-8 pl-8 pr-7 rounded-md bg-[#0B0D11] border border-[#232834] text-xs text-[#F3F4F6] placeholder-[#6B7280] focus:outline-none focus:border-[#4F8BFF]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear filter"
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>

      {/* Saved Sessions */}
      <div className="px-3 pt-3 pb-1.5 flex items-center justify-between text-[11px] font-medium uppercase tracking-wider text-[#6B7280]">
        <span>Local History</span>
        <span className="font-mono tabular-nums">
          {query.trim() ? `${filtered.length}/${sessions.length}` : sessions.length}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5">
        {filtered.length === 0 ? (
          <div className="px-3 py-8 text-center text-xs text-[#6B7280] space-y-1">
            <MessageSquare className="w-4 h-4 mx-auto opacity-50" />
            <p>{query ? 'No matching prompts.' : 'No saved prompts yet.'}</p>
          </div>
        ) : (
          filtered.map((session) => {
            const active = session.id === activeSessionId;
            const isEditing = editingId === session.id;

            return (
              <div
                key={session.id}
                onClick={() => {
                  if (!isEditing) onSelectSession(session.id);
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (!isEditing && (e.key === 'Enter' || e.key === ' ')) {
                    e.preventDefault();
                    onSelectSession(session.id);
                  }
                }}
                className={`group flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#181C24] border-[#2A3140] text-white'
                    : 'bg-transparent border-transparent text-[#9CA3AF] hover:bg-[#181C24]/60 hover:text-[#F3F4F6]'
                }`}
              >
                {isEditing ? (
                  <div
                    className="flex-1 flex items-center gap-1 min-w-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      autoFocus
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(session.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      onBlur={() => commitRename(session.id)}
                      className="flex-1 min-w-0 px-1.5 py-0.5 rounded bg-[#0B0D11] border border-[#4F8BFF] text-xs text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => commitRename(session.id)}
                      className="text-[#16A34A] hover:text-white p-0.5 cursor-pointer"
                      aria-label="Save title"
                    >
                      <Check className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium">{session.title}</div>
                      <div className="flex items-center gap-2 text-[10.5px] text-[#6B7280] font-mono tabular-nums mt-0.5">
                        <span className="truncate">{session.model.replace('gemini-', '')}</span>
                        <span>·</span>
                        <span>{formatRelativeTime(session.updatedAt)}</span>
                      </div>
                    </div>
                    <div className="relative flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                      {onExportSession && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExportMenuId((curr) => (curr === session.id ? null : session.id));
                          }}
                          className="p-1 rounded text-[#6B7280] hover:text-white hover:bg-[#232834] cursor-pointer"
                          title="Export conversation"
                          aria-label="Export conversation"
                        >
                          <Download className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={(e) => startRename(session, e)}
                        className="p-1 rounded text-[#6B7280] hover:text-white hover:bg-[#232834] cursor-pointer"
                        title="Rename prompt"
                        aria-label="Rename prompt"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setExportMenuId(null);
                          onDeleteSession(session.id);
                        }}
                        className="p-1 rounded text-[#6B7280] hover:text-[#DC2626] hover:bg-[#232834] cursor-pointer"
                        title="Delete prompt"
                        aria-label="Delete prompt"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>

                      {onExportSession && exportMenuId === session.id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-7 z-30 w-36 rounded-lg border border-[#232834] bg-[#12151B] shadow-lg p-1 text-left"
                        >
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
                                setExportMenuId(null);
                                onExportSession(session, fmt);
                              }}
                              className="w-full px-2.5 py-1.5 rounded text-[11px] text-[#E5E7EB] hover:bg-[#181C24] hover:text-white text-left cursor-pointer"
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Footer shortcut reminder */}
      <div className="px-3 py-2.5 border-t border-[#232834] flex items-center justify-between text-[11px] text-[#6B7280]">
        <span>Global Summon</span>
        <kbd className="px-1.5 py-0.5 rounded bg-[#0B0D11] border border-[#232834] font-mono text-[10.5px] text-[#9CA3AF]">
          {summonShortcut}
        </kbd>
      </div>
    </aside>
  );
};
