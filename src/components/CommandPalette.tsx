import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brain,
  FolderOpen,
  Image as ImageIcon,
  Keyboard,
  Minimize2,
  Plus,
  Search,
  Sparkles,
  Terminal,
  X,
} from 'lucide-react';
import { formatShortcutLabel } from '../lib/shortcuts';
import type { ShortcutProfile, StudioViewMode, WorkspaceServiceId } from '../types/studio';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  shortcuts: ShortcutProfile;
  onNavigate: (mode: StudioViewMode) => void;
  onNewSession: () => void;
  onToggleWorkspaceDrawer: (service?: WorkspaceServiceId) => void;
  onToggleHighThinking: () => void;
  onToggleSearchGrounding: () => void;
  onToggleCompactHud: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  shortcuts,
  onNavigate,
  onNewSession,
  onToggleWorkspaceDrawer,
  onToggleHighThinking,
  onToggleSearchGrounding,
  onToggleCompactHud,
}) => {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const actions = useMemo(
    () => [
      {
        id: 'new-session',
        label: 'New Workbench Session',
        hint: formatShortcutLabel(shortcuts.newPromptShortcut),
        icon: Plus,
        run: () => onNewSession(),
      },
      {
        id: 'mode-workbench',
        label: 'Switch to Prompt & Code Workbench',
        hint: 'Workbench',
        icon: Terminal,
        run: () => onNavigate('workbench'),
      },
      {
        id: 'mode-image',
        label: 'Switch to 4K Image Studio (Nano Banana 3)',
        hint: '1K · 2K · 4K',
        icon: ImageIcon,
        run: () => onNavigate('image'),
      },
      {
        id: 'mode-desktop',
        label: 'Configure Global Hotkeys & macOS Tauri Wrapper',
        hint: formatShortcutLabel(shortcuts.summonShortcut),
        icon: Keyboard,
        run: () => onNavigate('desktop'),
      },
      {
        id: 'toggle-thinking',
        label: 'Toggle High Thinking Mode (gemini-4-carbon)',
        hint: formatShortcutLabel(shortcuts.thinkingShortcut),
        icon: Brain,
        run: () => onToggleHighThinking(),
      },
      {
        id: 'toggle-search',
        label: 'Toggle Google Search Grounding (gemini-4-hydrogen)',
        hint: 'Live Web',
        icon: Sparkles,
        run: () => onToggleSearchGrounding(),
      },
      {
        id: 'toggle-workspace',
        label: 'Toggle Google Workspace Drawer',
        hint: formatShortcutLabel(shortcuts.drawerShortcut),
        icon: FolderOpen,
        run: () => onToggleWorkspaceDrawer(),
      },
      {
        id: 'toggle-compact',
        label: 'Toggle Compact Low-RAM HUD (Blender / IDE Sidecar)',
        hint: formatShortcutLabel(shortcuts.summonShortcut),
        icon: Minimize2,
        run: () => onToggleCompactHud(),
      },
    ],
    [
      shortcuts,
      onNewSession,
      onNavigate,
      onToggleHighThinking,
      onToggleSearchGrounding,
      onToggleWorkspaceDrawer,
      onToggleCompactHud,
    ],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q),
    );
  }, [actions, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-24 px-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="G AI Studio Command Palette"
    >
      <div
        className="w-full max-w-xl rounded-xl border border-[#2B3140] bg-[#12151B] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[#232834]">
          <Search className="w-4 h-4 text-[#64748B] shrink-0" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') onClose();
              if (e.key === 'Enter' && filtered[0]) {
                filtered[0].run();
                onClose();
              }
            }}
            placeholder="Jump to model, Workspace app, image studio, or macOS shortcut…"
            className="w-full bg-transparent text-sm text-[#F1F5F9] placeholder-[#64748B] focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-[#64748B] hover:text-white cursor-pointer"
            aria-label="Close palette"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto py-1.5">
          {filtered.length === 0 ? (
            <p className="px-4 py-6 text-center text-xs text-[#64748B]">
              No matching commands.
            </p>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className="w-full flex items-center justify-between gap-3 px-4 py-2.5 text-left text-sm text-[#CBD5E1] hover:bg-[#181C24] hover:text-white transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 text-[#4F8BFF] shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <span className="font-mono text-xs text-[#64748B] whitespace-nowrap shrink-0">
                    {item.hint}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
