import React, { useCallback, useEffect, useState } from 'react';
import {
  Calendar,
  CheckSquare,
  ClipboardList,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  Mail,
  MessageSquare,
  Paperclip,
  Pin,
  Plus,
  Presentation,
  RefreshCw,
  Search,
  StickyNote,
  Trash2,
  Users,
  Video,
  X,
} from 'lucide-react';
import { FIREBASE_PROJECT_ID } from '../lib/firebase';
import {
  createCalendarEvent,
  createGmailDraft,
  createGoogleDocWithContent,
  createGoogleMeetSpace,
  createGoogleTask,
  createSlidesDeck,
  createSpreadsheetWithRows,
  fetchRichItemContent,
  fetchWorkspaceItems,
  postGoogleChatMessage,
} from '../lib/workspace-api';
import type {
  AttachedContextItem,
  KeepNote,
  PendingMutationConfirmation,
  WorkspaceItem,
  WorkspacePin,
  WorkspaceServiceId,
} from '../types/studio';
import { GoogleSignInButton } from './GoogleSignInButton';

const WORKSPACE_APPS: Array<{
  id: WorkspaceServiceId;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'drive', label: 'Drive', icon: FolderOpen },
  { id: 'docs', label: 'Docs', icon: FileText },
  { id: 'sheets', label: 'Sheets', icon: FileSpreadsheet },
  { id: 'slides', label: 'Slides', icon: Presentation },
  { id: 'gmail', label: 'Gmail', icon: Mail },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
  { id: 'tasks', label: 'Tasks', icon: CheckSquare },
  { id: 'keep', label: 'Keep', icon: StickyNote },
  { id: 'forms', label: 'Forms', icon: ClipboardList },
  { id: 'chat', label: 'Chat', icon: MessageSquare },
  { id: 'meet', label: 'Meet', icon: Video },
  { id: 'contacts', label: 'Contacts', icon: Users },
];

interface WorkspaceDrawerProps {
  open: boolean;
  onClose: () => void;
  activeService: WorkspaceServiceId;
  onSelectService: (service: WorkspaceServiceId) => void;
  workspaceToken: string | null;
  userUid: string | null;
  onSignIn: () => void;
  signingIn: boolean;
  onAttachContext: (item: AttachedContextItem) => void;
  workspacePins: WorkspacePin[];
  onPinItem: (item: WorkspaceItem) => Promise<void>;
  onDeletePin: (pinId: string) => Promise<void>;
  keepNotes: KeepNote[];
  onCreateKeepNote: (title: string, body: string) => Promise<void>;
  onDeleteKeepNote: (noteId: string) => Promise<void>;
  onRequestConfirmation: (req: PendingMutationConfirmation) => void;
  onNotify: (msg: string) => void;
}

export const WorkspaceDrawer: React.FC<WorkspaceDrawerProps> = ({
  open,
  onClose,
  activeService,
  onSelectService,
  workspaceToken,
  userUid,
  onSignIn,
  signingIn,
  onAttachContext,
  workspacePins,
  onPinItem,
  onDeletePin,
  keepNotes,
  onCreateKeepNote,
  onDeleteKeepNote,
  onRequestConfirmation,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [items, setItems] = useState<WorkspaceItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [attachingId, setAttachingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Quick action input states
  const [quickTitle, setQuickTitle] = useState('');
  const [quickBody, setQuickBody] = useState('');
  const [quickRecipient, setQuickRecipient] = useState('');
  const [showQuickCreate, setShowQuickCreate] = useState(false);

  const loadItems = useCallback(async () => {
    if (activeService === 'keep') {
      setItems([]);
      setError(null);
      return;
    }
    if (!workspaceToken) {
      setItems([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const fetched = await fetchWorkspaceItems(activeService, workspaceToken, search);
      setItems(fetched);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Workspace items.');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }, [activeService, workspaceToken, search]);

  useEffect(() => {
    if (open) {
      void loadItems();
    }
  }, [open, loadItems]);

  const handleAttach = async (item: WorkspaceItem) => {
    setAttachingId(item.id);
    try {
      const rich = workspaceToken
        ? await fetchRichItemContent(item, workspaceToken)
        : item.snippet;
      onAttachContext({
        id: `${item.service}:${item.id}`,
        service: item.service,
        title: item.title,
        content: rich,
        url: item.url,
      });
      onNotify(`Attached "${item.title}" to prompt context.`);
    } finally {
      setAttachingId(null);
    }
  };

  const handleConfirmedCreate = () => {
    if (activeService === 'keep') {
      if (!quickTitle.trim()) return;
      void onCreateKeepNote(quickTitle.trim(), quickBody.trim()).then(() => {
        setQuickTitle('');
        setQuickBody('');
        setShowQuickCreate(false);
        onNotify('Saved quick note to Firestore sync.');
      });
      return;
    }

    if (!workspaceToken) {
      onSignIn();
      return;
    }

    if (activeService === 'docs') {
      const title = quickTitle.trim() || 'G AI Studio Notes';
      const body = quickBody.trim() || 'Created from G AI Studio.';
      onRequestConfirmation({
        title: `Create Google Doc "${title}"?`,
        service: 'docs',
        summary: 'G AI Studio will create a new Google Doc in your Google Drive with the content below.',
        details: [`Title: ${title}`, `Body length: ${body.length} characters`],
        confirmLabel: 'Create Google Doc',
        onConfirm: async () => {
          const doc = await createGoogleDocWithContent(workspaceToken, title, body);
          setQuickTitle('');
          setQuickBody('');
          setShowQuickCreate(false);
          onNotify(`Created Google Doc: ${doc.url}`);
          void loadItems();
        },
      });
      return;
    }

    if (activeService === 'sheets') {
      const title = quickTitle.trim() || 'G AI Studio Data Sheet';
      const rows = (quickBody.trim() || 'Item,Notes\nTask 1,Created from G AI Studio')
        .split('\n')
        .map((r) => r.split(',').map((c) => c.trim()));
      onRequestConfirmation({
        title: `Create Google Sheet "${title}"?`,
        service: 'sheets',
        summary: 'G AI Studio will create a new spreadsheet and append your comma-separated rows.',
        details: [`Spreadsheet: ${title}`, `Rows to insert: ${rows.length}`],
        confirmLabel: 'Create Google Sheet',
        onConfirm: async () => {
          const sheet = await createSpreadsheetWithRows(workspaceToken, title, rows);
          setQuickTitle('');
          setQuickBody('');
          setShowQuickCreate(false);
          onNotify(`Created Google Sheet: ${sheet.url}`);
          void loadItems();
        },
      });
      return;
    }

    if (activeService === 'slides') {
      const title = quickTitle.trim() || 'G AI Studio Presentation';
      onRequestConfirmation({
        title: `Create Google Slides deck "${title}"?`,
        service: 'slides',
        summary: 'G AI Studio will create a new blank presentation deck in your Google Drive.',
        details: [`Presentation title: ${title}`],
        confirmLabel: 'Create Slides Deck',
        onConfirm: async () => {
          const deck = await createSlidesDeck(workspaceToken, title);
          setQuickTitle('');
          setShowQuickCreate(false);
          onNotify(`Created Google Slides deck: ${deck.url}`);
          void loadItems();
        },
      });
      return;
    }

    if (activeService === 'tasks') {
      const title = quickTitle.trim() || 'Follow up from G AI Studio';
      const notes = quickBody.trim();
      onRequestConfirmation({
        title: `Add Google Task "${title}"?`,
        service: 'tasks',
        summary: 'G AI Studio will add this item to your primary Google Tasks list.',
        details: [`Task: ${title}`, ...(notes ? [`Notes: ${notes}`] : [])],
        confirmLabel: 'Add Google Task',
        onConfirm: async () => {
          await createGoogleTask(workspaceToken, title, notes);
          setQuickTitle('');
          setQuickBody('');
          setShowQuickCreate(false);
          onNotify(`Added Google Task "${title}".`);
          void loadItems();
        },
      });
      return;
    }

    if (activeService === 'calendar') {
      const summary = quickTitle.trim() || 'Blender & AI Dev Focus Block';
      const start = new Date(Date.now() + 60 * 60 * 1000);
      const end = new Date(start.getTime() + 60 * 60 * 1000);
      onRequestConfirmation({
        title: `Create Calendar event "${summary}"?`,
        service: 'calendar',
        summary: 'G AI Studio will schedule a 1-hour focus event on your primary Google Calendar.',
        details: [
          `Event: ${summary}`,
          `Start: ${start.toLocaleString()}`,
          `End: ${end.toLocaleString()}`,
        ],
        confirmLabel: 'Create Calendar Event',
        onConfirm: async () => {
          await createCalendarEvent(
            workspaceToken,
            summary,
            quickBody.trim() || 'Scheduled via G AI Studio',
            start.toISOString(),
            end.toISOString(),
          );
          setQuickTitle('');
          setQuickBody('');
          setShowQuickCreate(false);
          onNotify(`Scheduled "${summary}" on Google Calendar.`);
          void loadItems();
        },
      });
      return;
    }

    if (activeService === 'gmail') {
      const to = quickRecipient.trim();
      const subject = quickTitle.trim() || 'Update from G AI Studio';
      const body = quickBody.trim() || '';
      onRequestConfirmation({
        title: `Create Gmail draft "${subject}"?`,
        service: 'gmail',
        summary: 'G AI Studio will save a draft email in your Gmail Drafts folder (nothing is sent automatically).',
        details: [`To: ${to || '(blank)'}`, `Subject: ${subject}`, `Body length: ${body.length} chars`],
        confirmLabel: 'Save Gmail Draft',
        onConfirm: async () => {
          await createGmailDraft(workspaceToken, to, subject, body);
          setQuickRecipient('');
          setQuickTitle('');
          setQuickBody('');
          setShowQuickCreate(false);
          onNotify(`Saved Gmail draft "${subject}".`);
        },
      });
      return;
    }

    if (activeService === 'meet') {
      onRequestConfirmation({
        title: 'Create instant Google Meet room?',
        service: 'meet',
        summary: 'G AI Studio will create a new Google Meet conference space under your account.',
        details: ['Action: POST https://meet.googleapis.com/v2/spaces'],
        confirmLabel: 'Create Meet Room',
        onConfirm: async () => {
          const space = await createGoogleMeetSpace(workspaceToken);
          setShowQuickCreate(false);
          onNotify(
            space.meetingUri
              ? `Created Google Meet: ${space.meetingUri}`
              : 'Created Google Meet space.',
          );
          void loadItems();
        },
      });
      return;
    }

    if (activeService === 'chat') {
      const targetSpace = items[0]?.id || quickTitle.trim();
      const text = quickBody.trim();
      if (!targetSpace || !text) {
        setError('Enter a Chat space resource name (e.g., spaces/AAAA...) and message text.');
        return;
      }
      onRequestConfirmation({
        title: `Post message to Google Chat?`,
        service: 'chat',
        summary: 'G AI Studio will post the following message to your selected Google Chat space.',
        details: [`Space: ${targetSpace}`, `Message: ${text}`],
        confirmLabel: 'Send Chat Message',
        onConfirm: async () => {
          await postGoogleChatMessage(workspaceToken, targetSpace, text);
          setQuickBody('');
          setShowQuickCreate(false);
          onNotify('Posted message to Google Chat.');
        },
      });
    }
  };

  if (!open) return null;

  const supportsQuickCreate = [
    'docs',
    'sheets',
    'slides',
    'tasks',
    'calendar',
    'gmail',
    'meet',
    'chat',
    'keep',
  ].includes(activeService);

  return (
    <aside className="w-full sm:w-[376px] border-l border-[#232834] bg-[#12151B] flex flex-col h-full shrink-0">
      <div className="flex items-center justify-between px-4 py-3 border-b border-[#232834]">
        <div>
          <h2 className="font-display text-sm font-semibold text-white">
            Google Workspace
          </h2>
          <p className="text-xs text-[#64748B]">
            12 apps · Attach context or run confirmed actions
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1.5 text-[#94A3B8] hover:text-white rounded-md cursor-pointer"
          aria-label="Close Workspace drawer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* 12-App Segmented Switcher */}
      <div className="grid grid-cols-4 gap-1 p-2.5 border-b border-[#232834] bg-[#0E1117]">
        {WORKSPACE_APPS.map((app) => {
          const Icon = app.icon;
          const active = activeService === app.id;
          return (
            <button
              key={app.id}
              type="button"
              onClick={() => {
                onSelectService(app.id);
                setShowQuickCreate(false);
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#1D2433] text-white border border-[#34425E]'
                  : 'text-[#94A3B8] hover:text-white hover:bg-[#161A22] border border-transparent'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{app.label}</span>
            </button>
          );
        })}
      </div>

      {/* Pinned Workspace Context Strip (Synced via Firestore) */}
      {workspacePins.length > 0 && (
        <div className="px-3.5 py-2.5 border-b border-[#232834] bg-[#0F131A] space-y-1.5">
          <p className="text-[11px] font-medium text-[#94A3B8]">
            Pinned across devices ({workspacePins.length})
          </p>
          <div className="flex flex-wrap gap-1.5">
            {workspacePins.slice(0, 6).map((pin) => (
              <span
                key={pin.id}
                className="inline-flex items-center gap-1 rounded-md border border-[#232834] bg-[#12151B] px-2 py-1 text-[11px] text-[#CBD5E1]"
              >
                <button
                  type="button"
                  onClick={() =>
                    onAttachContext({
                      id: `pin:${pin.id}`,
                      service: pin.service,
                      title: pin.title,
                      content: pin.snippet || pin.title,
                      url: pin.url,
                    })
                  }
                  className="hover:text-white truncate max-w-[115px] cursor-pointer"
                  title="Attach pinned item to prompt"
                >
                  {pin.title}
                </button>
                <button
                  type="button"
                  onClick={() => void onDeletePin(pin.id)}
                  className="text-[#64748B] hover:text-red-400 cursor-pointer"
                  aria-label="Unpin"
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Search & Quick Action Toolbar */}
      <div className="flex items-center gap-2 px-3.5 py-2.5 border-b border-[#232834]">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void loadItems();
            }}
            placeholder={`Search ${activeService}…`}
            className="w-full rounded-lg border border-[#232834] bg-[#0B0D11] pl-8 pr-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-[#4F8BFF] focus:outline-none"
          />
        </div>
        {activeService !== 'keep' && (
          <button
            type="button"
            onClick={() => void loadItems()}
            disabled={loading}
            className="p-1.5 rounded-lg border border-[#232834] bg-[#181C24] text-[#94A3B8] hover:text-white cursor-pointer"
            title="Refresh items"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        )}
        {supportsQuickCreate && (
          <button
            type="button"
            onClick={() => setShowQuickCreate((s) => !s)}
            className="inline-flex items-center gap-1 rounded-lg bg-[#4F8BFF] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#6BA0FF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New</span>
          </button>
        )}
      </div>

      {/* Quick Create Panel */}
      {showQuickCreate && (
        <div className="p-3.5 border-b border-[#232834] bg-[#161A22] space-y-2.5">
          {activeService === 'gmail' && (
            <input
              value={quickRecipient}
              onChange={(e) => setQuickRecipient(e.target.value)}
              placeholder="Recipient email"
              className="w-full rounded-lg border border-[#232834] bg-[#0B0D11] px-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-[#4F8BFF] focus:outline-none"
            />
          )}
          {activeService !== 'meet' && (
            <input
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={
                activeService === 'chat'
                  ? 'Space resource name (e.g. spaces/AAAA...)'
                  : activeService === 'gmail'
                    ? 'Email subject'
                    : `New ${activeService} title`
              }
              className="w-full rounded-lg border border-[#232834] bg-[#0B0D11] px-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-[#4F8BFF] focus:outline-none"
            />
          )}
          {activeService !== 'slides' && activeService !== 'meet' && (
            <textarea
              rows={2}
              value={quickBody}
              onChange={(e) => setQuickBody(e.target.value)}
              placeholder={
                activeService === 'sheets'
                  ? 'CSV rows (e.g., Asset,Polycount\\nPedestal,4200)'
                  : 'Content or notes…'
              }
              className="w-full rounded-lg border border-[#232834] bg-[#0B0D11] px-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B] focus:border-[#4F8BFF] focus:outline-none resize-none"
            />
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowQuickCreate(false)}
              className="px-3 py-1 text-xs text-[#94A3B8] hover:text-white cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmedCreate}
              className="px-3 py-1 rounded-md bg-[#4F8BFF] text-xs font-medium text-white hover:bg-[#6BA0FF] cursor-pointer"
            >
              {activeService === 'keep' ? 'Save Note' : 'Review & Confirm'}
            </button>
          </div>
        </div>
      )}

      {/* Main List Viewport */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
        {activeService === 'keep' ? (
          <div className="space-y-3">
            <div className="rounded-lg border border-[#232834] bg-[#0B0D11] p-3 text-xs text-[#94A3B8] leading-relaxed">
              Google Keep&apos;s REST API is limited to Enterprise Workspace domains with domain-wide delegation. G AI Studio provides real-time Firestore-synced Quick Notes here so consumer and Workspace accounts can attach notes to prompts instantly.
            </div>
            {!userUid ? (
              <div className="py-6 flex flex-col items-center gap-3 text-center">
                <p className="text-xs text-[#94A3B8]">Sign in with Google to sync Quick Notes across desktop windows.</p>
                <GoogleSignInButton onClick={onSignIn} loading={signingIn} compact />
              </div>
            ) : keepNotes.length === 0 ? (
              <p className="text-xs text-[#64748B] text-center py-6">
                No notes yet. Click New to add a Blender or IDE scratch note.
              </p>
            ) : (
              keepNotes
                .filter(
                  (n) =>
                    !search.trim() ||
                    n.title.toLowerCase().includes(search.toLowerCase()) ||
                    n.body.toLowerCase().includes(search.toLowerCase()),
                )
                .map((note) => (
                  <div
                    key={note.id}
                    className="rounded-lg border border-[#232834] bg-[#0B0D11] p-3 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-medium text-[#F1F5F9]">{note.title}</p>
                      <button
                        type="button"
                        onClick={() => void onDeleteKeepNote(note.id)}
                        className="text-[#64748B] hover:text-red-400 cursor-pointer"
                        aria-label="Delete note"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {note.body && (
                      <p className="text-xs text-[#94A3B8] whitespace-pre-wrap line-clamp-3">
                        {note.body}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onAttachContext({
                          id: `keep:${note.id}`,
                          service: 'keep',
                          title: note.title,
                          content: `${note.title}\n${note.body}`,
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs text-[#6BA0FF] hover:underline cursor-pointer"
                    >
                      <Paperclip className="w-3 h-3" />
                      <span>Attach to prompt</span>
                    </button>
                  </div>
                ))
            )}
          </div>
        ) : !workspaceToken ? (
          <div className="py-10 px-4 text-center space-y-4">
            <p className="font-display text-sm font-medium text-[#F1F5F9]">
              Connect Google Workspace
            </p>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Sign in with Google to browse your live {activeService} items and attach them to Gemini prompts. Access tokens stay in memory only and are never saved to browser storage.
            </p>
            <div className="flex justify-center">
              <GoogleSignInButton onClick={onSignIn} loading={signingIn} />
            </div>
          </div>
        ) : (
          <>
            {activeService === 'chat' && (
              <div className="rounded-lg border border-[#232834] bg-[#0B0D11] p-3 text-xs text-[#94A3B8] space-y-1.5">
                <p>
                  Google Chat requires a Business or Enterprise Workspace account and a one-time Chat app configuration in Google Cloud Console.
                </p>
                <a
                  href={`https://console.cloud.google.com/apis/api/chat.googleapis.com/hangouts-chat?project=${FIREBASE_PROJECT_ID}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[#6BA0FF] hover:underline"
                >
                  <span>Open Chat API Console</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}

            {error && (
              <div className="rounded-lg border border-red-500/40 bg-red-950/30 p-3 text-xs text-red-200 space-y-2">
                <p>{error}</p>
                <button
                  type="button"
                  onClick={onSignIn}
                  className="text-xs font-medium text-white underline cursor-pointer"
                >
                  Re-authenticate Google session
                </button>
              </div>
            )}

            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4].map((k) => (
                  <div key={k} className="h-16 rounded-lg bg-[#181C24] animate-pulse" />
                ))}
              </div>
            ) : items.length === 0 && !error ? (
              <p className="text-xs text-[#64748B] text-center py-8">
                No recent {activeService} items found.
              </p>
            ) : (
              items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border border-[#232834] bg-[#0B0D11] p-3 space-y-2 hover:border-[#333C4D] transition-colors"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#F1F5F9] truncate">{item.title}</p>
                      <p className="text-[11px] text-[#64748B] truncate mt-0.5">{item.subtitle}</p>
                    </div>
                    {item.url && (
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 text-[#64748B] hover:text-white shrink-0"
                        title="Open in Google Workspace"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    )}
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <button
                      type="button"
                      onClick={() => void handleAttach(item)}
                      disabled={attachingId === item.id}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#6BA0FF] hover:text-[#93C5FD] cursor-pointer disabled:opacity-50"
                    >
                      <Paperclip className="w-3 h-3" />
                      <span>{attachingId === item.id ? 'Reading…' : 'Attach to prompt'}</span>
                    </button>

                    {userUid && (
                      <button
                        type="button"
                        onClick={() => void onPinItem(item)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#64748B] hover:text-[#F1F5F9] cursor-pointer"
                        title="Pin across devices via Firestore"
                      >
                        <Pin className="w-3 h-3" />
                        <span>Pin</span>
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </>
        )}
      </div>
    </aside>
  );
};
