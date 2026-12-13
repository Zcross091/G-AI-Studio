import React, { useCallback, useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Bookmark,
  Command,
  FolderOpen,
  Image as ImageIcon,
  Keyboard,
  LogOut,
  Maximize2,
  Minimize2,
  PanelLeftClose,
  PanelLeftOpen,
  Pin,
  Plus,
  Terminal,
  Trash2,
  X,
} from 'lucide-react';
import { CommandPalette } from './components/CommandPalette';
import { ConfirmationModal } from './components/ConfirmationModal';
import { DesktopShortcutsView } from './components/DesktopShortcutsView';
import { GoogleSignInButton } from './components/GoogleSignInButton';
import { ImageStudioView } from './components/ImageStudioView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { LEGAL_LINKS } from './pages/LegalLayout';
import { WorkbenchView } from './components/WorkbenchView';
import { WorkspaceDrawer } from './components/WorkspaceDrawer';
import {
  authFetch,
  getWorkspaceAccessToken,
  googleSignIn,
  initAuth,
  logOut,
} from './lib/firebase';
import {
  createKeepNote,
  createPromptTemplate,
  createWorkspacePin,
  deleteKeepNote,
  deletePromptTemplate,
  deleteWorkspacePin,
  subscribeKeepNotes,
  subscribeTemplates,
  subscribeWorkspacePins,
} from './lib/firestore-store';
import {
  DEFAULT_SHORTCUT_PROFILE,
  formatShortcutLabel,
  matchesShortcut,
} from './lib/shortcuts';
import {
  createGmailDraft,
  createGoogleDocWithContent,
  createGoogleTask,
  saveImageToGoogleDrive,
} from './lib/workspace-api';
import type {
  AspectRatioId,
  AttachedContextItem,
  GeneratedImageRecord,
  GroundingSource,
  ImageSizeId,
  KeepNote,
  PendingMutationConfirmation,
  PromptRun,
  PromptSession,
  PromptTemplate,
  ShortcutProfile,
  StudioViewMode,
  TextModelId,
  WorkspaceItem,
  WorkspacePin,
  WorkspaceServiceId,
} from './types/studio';

const LOCAL_SHORTCUTS_KEY = 'g-ai-studio_shortcuts_v1';
// Pre-rename key, read once as a fallback so existing users keep their shortcuts.
const LEGACY_LOCAL_SHORTCUTS_KEY = 'studiodesk_shortcuts_v1';

function loadLocalShortcuts(): ShortcutProfile {
  try {
    const raw =
      localStorage.getItem(LOCAL_SHORTCUTS_KEY) ??
      localStorage.getItem(LEGACY_LOCAL_SHORTCUTS_KEY);
    if (!raw) return DEFAULT_SHORTCUT_PROFILE;
    return { ...DEFAULT_SHORTCUT_PROFILE, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SHORTCUT_PROFILE;
  }
}

export default function App() {
  // Auth & Workspace token state
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [workspaceToken, setWorkspaceToken] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  // Navigation & layout state
  const [viewMode, setViewMode] = useState<StudioViewMode>('workbench');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeWorkspaceService, setActiveWorkspaceService] =
    useState<WorkspaceServiceId>('drive');
  const [compactMode, setCompactMode] = useState(false);
  const [summonMinimized, setSummonMinimized] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // Sessions & Runs (Cloud SQL PostgreSQL)
  const [sessions, setSessions] = useState<PromptSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<number | null>(null);
  const [runs, setRuns] = useState<PromptRun[]>([]);
  const [loadingRuns, setLoadingRuns] = useState(false);

  // Workbench composer & streaming state
  const [model, setModel] = useState<TextModelId>('gemini-4-hydrogen');
  const [highThinking, setHighThinking] = useState(false);
  const [searchGrounding, setSearchGrounding] = useState(false);
  const [systemInstruction, setSystemInstruction] = useState('');
  const [prompt, setPrompt] = useState('');
  const [attachedContexts, setAttachedContexts] = useState<AttachedContextItem[]>([]);
  const [streaming, setStreaming] = useState(false);
  const [streamedText, setStreamedText] = useState('');
  const [streamedThought, setStreamedThought] = useState('');
  const [workbenchError, setWorkbenchError] = useState<string | null>(null);
  const [refining, setRefining] = useState(false);

  // Image Studio state
  const [imageHistory, setImageHistory] = useState<GeneratedImageRecord[]>([]);
  const [loadingImages, setLoadingImages] = useState(false);
  const [generatingImage, setGeneratingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  // Global Shortcuts profile (Cloud SQL + local fallback)
  const [shortcuts, setShortcuts] = useState<ShortcutProfile>(loadLocalShortcuts);
  const [savingShortcuts, setSavingShortcuts] = useState(false);

  // Firestore real-time collections
  const [templates, setTemplates] = useState<PromptTemplate[]>([]);
  const [workspacePins, setWorkspacePins] = useState<WorkspacePin[]>([]);
  const [keepNotes, setKeepNotes] = useState<KeepNote[]>([]);

  // Template modal, Workspace confirmation modal & Toast
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [templateTitle, setTemplateTitle] = useState('');
  const [templateCategory, setTemplateCategory] =
    useState<PromptTemplate['category']>('blender');
  const [pendingConfirmation, setPendingConfirmation] =
    useState<PendingMutationConfirmation | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((curr) => (curr === message ? null : curr));
    }, 3600);
  }, []);

  // Auth listener
  useEffect(() => {
    return initAuth(({ authReady: ready, user: u, workspaceToken: tok }) => {
      setAuthReady(ready);
      setUser(u);
      setWorkspaceToken(tok);
    });
  }, []);

  // Subscribe to Firestore live collections when signed in
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) {
      setTemplates([]);
      setWorkspacePins([]);
      setKeepNotes([]);
      return;
    }
    const unsubTemplates = subscribeTemplates(uid, setTemplates);
    const unsubPins = subscribeWorkspacePins(uid, setWorkspacePins);
    const unsubNotes = subscribeKeepNotes(uid, setKeepNotes);
    return () => {
      unsubTemplates();
      unsubPins();
      unsubNotes();
    };
  }, [authReady, uid]);

  // Load PostgreSQL sessions, images, and shortcut profile on auth
  const loadUserCloudSqlData = useCallback(async () => {
    if (!uid) return;
    try {
      const [sessRes, imgRes, scRes] = await Promise.all([
        authFetch('/api/sessions'),
        authFetch('/api/images'),
        authFetch('/api/shortcuts'),
      ]);

      if (sessRes.ok) {
        const data = (await sessRes.json()) as { sessions: PromptSession[] };
        setSessions(data.sessions ?? []);
        if (data.sessions?.length > 0) {
          setActiveSessionId((prev) => prev ?? data.sessions[0].id);
        }
      }
      if (imgRes.ok) {
        setLoadingImages(false);
        const data = (await imgRes.json()) as { images: GeneratedImageRecord[] };
        setImageHistory(data.images ?? []);
      }
      if (scRes.ok) {
        const data = (await scRes.json()) as { profile?: ShortcutProfile };
        if (data.profile) {
          setShortcuts(data.profile);
          setCompactMode(Boolean(data.profile.compactModeDefault));
          localStorage.setItem(LOCAL_SHORTCUTS_KEY, JSON.stringify(data.profile));
        }
      }
    } catch (err) {
      console.error('Failed loading Cloud SQL workspace data:', err);
    }
  }, [uid]);

  useEffect(() => {
    if (authReady && uid) {
      setLoadingImages(true);
      void loadUserCloudSqlData();
    } else if (authReady && !uid) {
      setSessions([]);
      setActiveSessionId(null);
      setRuns([]);
      setImageHistory([]);
    }
  }, [authReady, uid, loadUserCloudSqlData]);

  // Load runs when activeSessionId changes
  useEffect(() => {
    if (!uid || !activeSessionId) return;
    let cancelled = false;
    setLoadingRuns(true);
    authFetch(`/api/sessions/${activeSessionId}/runs`)
      .then((res) => (res.ok ? res.json() : { runs: [] }))
      .then(
        (data: {
          runs: Array<
            Omit<PromptRun, 'groundingSources' | 'attachedContext'> & {
              groundingSourcesJson?: string;
              attachedContextJson?: string;
            }
          >;
        }) => {
          if (cancelled) return;
          const parsed: PromptRun[] = (data.runs ?? []).map((r) => ({
            ...r,
            groundingSources: (() => {
              try {
                return JSON.parse(r.groundingSourcesJson || '[]');
              } catch {
                return [];
              }
            })(),
            attachedContext: (() => {
              try {
                return JSON.parse(r.attachedContextJson || '[]');
              } catch {
                return [];
              }
            })(),
          }));
          setRuns(parsed);
        },
      )
      .catch((err) => console.error('Failed to load session runs:', err))
      .finally(() => {
        if (!cancelled) setLoadingRuns(false);
      });
    return () => {
      cancelled = true;
    };
  }, [uid, activeSessionId]);

  const handleSignIn = useCallback(async () => {
    setSigningIn(true);
    try {
      const res = await googleSignIn();
      setUser(res.user);
      setWorkspaceToken(res.accessToken);
      notify(`Signed in as ${res.user.email || res.user.displayName || 'Google user'}.`);
    } catch (err) {
      console.error('Sign in failed:', err);
      notify('Google sign-in was cancelled or blocked by popup settings.');
    } finally {
      setSigningIn(false);
    }
  }, [notify]);

  const handleSignOut = async () => {
    await logOut();
    setUser(null);
    setWorkspaceToken(null);
    setSessions([]);
    setRuns([]);
    setActiveSessionId(null);
    notify('Signed out and cleared in-memory Workspace token.');
  };

  const handleCreateSession = useCallback(
    async (initialTitle = 'Untitled Workbench'): Promise<number | null> => {
      setViewMode('workbench');
      setWorkbenchError(null);
      if (!uid) {
        setActiveSessionId(null);
        setRuns([]);
        setPrompt('');
        return null;
      }
      try {
        const res = await authFetch('/api/sessions', {
          method: 'POST',
          body: JSON.stringify({
            title: initialTitle,
            mode: 'workbench',
            defaultModel: model,
            systemInstruction,
          }),
        });
        if (!res.ok) throw new Error('Could not create session.');
        const data = (await res.json()) as { session: PromptSession };
        setSessions((prev) => [data.session, ...prev]);
        setActiveSessionId(data.session.id);
        setRuns([]);
        return data.session.id;
      } catch (err) {
        console.error(err);
        return null;
      }
    },
    [uid, model, systemInstruction],
  );

  const handleDeleteSession = async (id: number) => {
    try {
      const res = await authFetch(`/api/sessions/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setSessions((prev) => prev.filter((s) => s.id !== id));
        if (activeSessionId === id) {
          setActiveSessionId(null);
          setRuns([]);
        }
      }
    } catch (err) {
      console.error('Delete session failed:', err);
    }
  };

  const handleTogglePinSession = async (session: PromptSession) => {
    try {
      const res = await authFetch(`/api/sessions/${session.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isPinned: !session.isPinned }),
      });
      if (res.ok) {
        const data = (await res.json()) as { session: PromptSession };
        setSessions((prev) =>
          prev
            .map((s) => (s.id === session.id ? data.session : s))
            .sort((a, b) => Number(b.isPinned) - Number(a.isPinned)),
        );
      }
    } catch (err) {
      console.error('Pin session failed:', err);
    }
  };

  // Global in-app keyboard shortcut listener (mirrors native Tauri global-shortcut behavior)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (matchesShortcut(e, shortcuts.summonShortcut)) {
        e.preventDefault();
        setSummonMinimized((prev) => !prev);
        return;
      }
      if (matchesShortcut(e, shortcuts.paletteShortcut)) {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
        return;
      }
      if (matchesShortcut(e, shortcuts.drawerShortcut)) {
        e.preventDefault();
        setDrawerOpen((prev) => !prev);
        return;
      }
      if (matchesShortcut(e, shortcuts.newPromptShortcut)) {
        e.preventDefault();
        void handleCreateSession();
        return;
      }
      if (matchesShortcut(e, shortcuts.thinkingShortcut)) {
        e.preventDefault();
        setHighThinking((prev) => {
          const next = !prev;
          if (next) {
            setModel('gemini-4-carbon');
            setSearchGrounding(false);
          }
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [shortcuts, handleCreateSession]);

  // Send prompt to server-side Gemini SSE stream & persist to Cloud SQL
  const handleSendPrompt = async (inlineImage?: {
    data: string;
    mimeType: string;
    name: string;
  }) => {
    const trimmed = prompt.trim();
    if (!trimmed && !inlineImage) return;

    setWorkbenchError(null);
    let sessionId = activeSessionId;
    if (uid && !sessionId) {
      const autoTitle = (trimmed || inlineImage?.name || 'Workbench Run').slice(0, 60);
      sessionId = await handleCreateSession(autoTitle);
    }

    const activeModel: TextModelId = highThinking
      ? 'gemini-4-carbon'
      : searchGrounding
        ? 'gemini-4-hydrogen'
        : model;

    const currentAttachments = [...attachedContexts];
    const optimisticUserRun: PromptRun = {
      id: Date.now(),
      sessionId: sessionId ?? 0,
      role: 'user',
      content: trimmed || `[Attached image: ${inlineImage?.name}]`,
      thoughtSummary: '',
      model: activeModel,
      thinkingLevel: highThinking ? 'HIGH' : '',
      searchGrounded: Boolean(searchGrounding && !highThinking),
      groundingSources: [],
      attachedContext: currentAttachments,
      latencyMs: 0,
      createdAt: new Date().toISOString(),
    };

    const historySnapshot = runs.map((r) => ({ role: r.role, content: r.content }));
    setRuns((prev) => [...prev, optimisticUserRun]);
    setPrompt('');
    setStreaming(true);
    setStreamedText('');
    setStreamedThought('');

    // Persist user run in PostgreSQL if signed in
    if (uid && sessionId) {
      void authFetch(`/api/sessions/${sessionId}/runs`, {
        method: 'POST',
        body: JSON.stringify({
          role: 'user',
          content: optimisticUserRun.content,
          model: activeModel,
          thinkingLevel: optimisticUserRun.thinkingLevel,
          searchGrounded: optimisticUserRun.searchGrounded,
          attachedContext: currentAttachments,
        }),
      }).catch((e) => console.error('Save user run failed:', e));
    }

    let accText = '';
    let accThought = '';
    let finalSources: GroundingSource[] = [];
    let finalLatency = 0;

    try {
      const response = await fetch('/api/gemini/stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: activeModel,
          messages: historySnapshot,
          prompt: trimmed,
          systemInstruction,
          highThinking,
          searchGrounding: searchGrounding && !highThinking,
          attachedContexts: currentAttachments,
          inlineImage,
        }),
      });

      if (!response.ok || !response.body) {
        const errPayload = await response.json().catch(() => ({}));
        throw new Error(errPayload.error || `Request failed (${response.status})`);
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const events = buffer.split('\n\n');
        buffer = events.pop() ?? '';

        for (const rawEvent of events) {
          const lines = rawEvent.split('\n');
          let eventType = 'message';
          let dataLine = '';
          for (const line of lines) {
            if (line.startsWith('event:')) eventType = line.slice(6).trim();
            if (line.startsWith('data:')) dataLine += line.slice(5).trim();
          }
          if (!dataLine) continue;
          const payload = JSON.parse(dataLine);

          if (eventType === 'thought' && payload.text) {
            accThought += payload.text;
            setStreamedThought(accThought);
          } else if (eventType === 'chunk' && payload.text) {
            accText += payload.text;
            setStreamedText(accText);
          } else if (eventType === 'done') {
            finalSources = Array.isArray(payload.groundingSources)
              ? payload.groundingSources
              : [];
            finalLatency = Number(payload.latencyMs || 0);
          } else if (eventType === 'error') {
            throw new Error(payload.message || 'Gemini stream error.');
          }
        }
      }

      const modelRun: PromptRun = {
        id: Date.now() + 1,
        sessionId: sessionId ?? 0,
        role: 'model',
        content: accText || '(No text output returned.)',
        thoughtSummary: accThought,
        model: activeModel,
        thinkingLevel: highThinking ? 'HIGH' : '',
        searchGrounded: Boolean(searchGrounding && !highThinking),
        groundingSources: finalSources,
        attachedContext: [],
        latencyMs: finalLatency,
        createdAt: new Date().toISOString(),
      };
      setRuns((prev) => [...prev, modelRun]);

      if (uid && sessionId) {
        void authFetch(`/api/sessions/${sessionId}/runs`, {
          method: 'POST',
          body: JSON.stringify({
            role: 'model',
            content: modelRun.content,
            thoughtSummary: modelRun.thoughtSummary,
            model: modelRun.model,
            thinkingLevel: modelRun.thinkingLevel,
            searchGrounded: modelRun.searchGrounded,
            groundingSources: modelRun.groundingSources,
            latencyMs: modelRun.latencyMs,
          }),
        }).catch((e) => console.error('Save model run failed:', e));
      }
    } catch (err) {
      setWorkbenchError(err instanceof Error ? err.message : 'Failed to run Gemini prompt.');
    } finally {
      setStreaming(false);
      setStreamedText('');
      setStreamedThought('');
    }
  };

  const handleQuickRefine = async () => {
    if (!prompt.trim() || refining) return;
    setRefining(true);
    setWorkbenchError(null);
    try {
      const res = await fetch('/api/gemini/quick-refine', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: prompt }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Refinement failed.');
      if (data.text) {
        setPrompt(data.text);
        notify('Refined prompt with gemini-3.5-flash-lite.');
      }
    } catch (err) {
      setWorkbenchError(err instanceof Error ? err.message : 'Quick refine failed.');
    } finally {
      setRefining(false);
    }
  };

  // Image Studio generation handler
  const handleGenerateImage = async (params: {
    prompt: string;
    imageSize: ImageSizeId;
    aspectRatio: AspectRatioId;
    searchGrounding: boolean;
    referenceImage?: { data: string; mimeType: string };
  }): Promise<GeneratedImageRecord | null> => {
    setGeneratingImage(true);
    setImageError(null);
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user) {
        const idToken = await user.getIdToken();
        headers.Authorization = `Bearer ${idToken}`;
      }
      const res = await fetch('/api/gemini/image', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          ...params,
          saveToHistory: Boolean(user),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Image generation failed.');
      }
      const record: GeneratedImageRecord = data.savedRecord ?? {
        id: -Date.now(),
        prompt: params.prompt,
        resolution: params.imageSize,
        aspectRatio: params.aspectRatio,
        searchGrounded: params.searchGrounding,
        mimeType: data.mimeType || 'image/png',
        imageDataUrl: data.imageDataUrl,
        createdAt: new Date().toISOString(),
      };
      setImageHistory((prev) => [record, ...prev]);
      notify(`Rendered ${params.imageSize} image with gemini-nano-banana-3.`);
      return record;
    } catch (err) {
      setImageError(err instanceof Error ? err.message : 'Image generation failed.');
      return null;
    } finally {
      setGeneratingImage(false);
    }
  };

  const handleDeleteImage = async (id: number) => {
    if (id <= 0) {
      setImageHistory((prev) => prev.filter((img) => img.id !== id));
      return;
    }
    try {
      const res = await authFetch(`/api/images/${id}`, { method: 'DELETE' });
      if (res.ok) {
        setImageHistory((prev) => prev.filter((img) => img.id !== id));
      }
    } catch (err) {
      console.error('Delete image failed:', err);
    }
  };

  // Save shortcut profile (Cloud SQL + localStorage fallback)
  const handleSaveShortcuts = async (next: ShortcutProfile) => {
    setSavingShortcuts(true);
    setShortcuts(next);
    setCompactMode(next.compactModeDefault);
    localStorage.setItem(LOCAL_SHORTCUTS_KEY, JSON.stringify(next));
    try {
      if (uid) {
        const res = await authFetch('/api/shortcuts', {
          method: 'PUT',
          body: JSON.stringify(next),
        });
        if (res.ok) {
          const data = (await res.json()) as { profile: ShortcutProfile };
          setShortcuts(data.profile);
        }
      }
      notify(`Global summon shortcut set to ${formatShortcutLabel(next.summonShortcut)}.`);
    } catch (err) {
      console.error('Save shortcuts failed:', err);
    } finally {
      setSavingShortcuts(false);
    }
  };

  // Confirmed Workspace export actions from Workbench & Image Studio
  const requireWorkspaceToken = (): string | null => {
    const token = workspaceToken || getWorkspaceAccessToken();
    if (!token) {
      setDrawerOpen(true);
      notify('Sign in with Google to authorize Google Workspace actions.');
      void handleSignIn();
      return null;
    }
    return token;
  };

  const handleExportToDoc = (content: string) => {
    const token = requireWorkspaceToken();
    if (!token) return;
    const title = `G AI Studio Output — ${new Date().toLocaleDateString()}`;
    setPendingConfirmation({
      title: `Save response to a new Google Doc?`,
      service: 'docs',
      summary: 'G AI Studio will create a Google Doc in your Drive containing this Gemini output.',
      details: [`Document Title: ${title}`, `Length: ${content.length} characters`],
      confirmLabel: 'Create Google Doc',
      onConfirm: async () => {
        const doc = await createGoogleDocWithContent(token, title, content);
        notify(`Saved to Google Docs: ${doc.url}`);
      },
    });
  };

  const handleCreateTaskFromOutput = (content: string) => {
    const token = requireWorkspaceToken();
    if (!token) return;
    const firstLine = content.split('\n').find((l) => l.trim())?.slice(0, 90) || 'Review G AI Studio output';
    setPendingConfirmation({
      title: 'Add response to Google Tasks?',
      service: 'tasks',
      summary: 'G AI Studio will create a new task in your primary Google Tasks list.',
      details: [`Task Title: ${firstLine}`],
      confirmLabel: 'Create Task',
      onConfirm: async () => {
        await createGoogleTask(token, firstLine, content.slice(0, 2000));
        notify('Added task to Google Tasks.');
      },
    });
  };

  const handleDraftGmailFromOutput = (content: string) => {
    const token = requireWorkspaceToken();
    if (!token) return;
    const subject = `G AI Studio Notes — ${new Date().toLocaleDateString()}`;
    setPendingConfirmation({
      title: 'Create a Gmail draft from this response?',
      service: 'gmail',
      summary: 'G AI Studio will save this output in your Gmail Drafts folder without sending it.',
      details: [`Subject: ${subject}`, `Body: ${content.slice(0, 120)}…`],
      confirmLabel: 'Save Gmail Draft',
      onConfirm: async () => {
        await createGmailDraft(token, '', subject, content);
        notify('Saved draft to Gmail.');
      },
    });
  };

  const handleSaveImageToDrive = (record: GeneratedImageRecord) => {
    const token = requireWorkspaceToken();
    if (!token) return;
    const filename = `g-ai-studio-${record.resolution.toLowerCase()}-${Date.now()}.png`;
    setPendingConfirmation({
      title: `Upload ${record.resolution} image to Google Drive?`,
      service: 'drive',
      summary: 'G AI Studio will upload this generated image file to your Google Drive.',
      details: [`Filename: ${filename}`, `Resolution: ${record.resolution} (${record.aspectRatio})`],
      confirmLabel: 'Upload to Drive',
      onConfirm: async () => {
        const file = await saveImageToGoogleDrive(token, filename, record.imageDataUrl);
        notify(`Uploaded image to Google Drive: ${file.url}`);
      },
    });
  };

  const handleSaveTemplateConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uid) {
      notify('Sign in with Google to save templates to Firestore.');
      return;
    }
    const title = templateTitle.trim() || 'Workbench Preset';
    const body = prompt.trim() || runs[0]?.content || 'Describe your task…';
    await createPromptTemplate(uid, {
      title,
      category: templateCategory,
      model,
      systemInstruction,
      promptBody: body,
    });
    setTemplateTitle('');
    setTemplateModalOpen(false);
    notify(`Saved template "${title}" to Firestore sync.`);
  };

  // Minimized Quick-Summon Floating HUD state (triggered by Global Summon Shortcut)
  if (summonMinimized) {
    return (
      <div className="min-h-screen bg-[#07080B] text-[#F1F5F9] flex flex-col items-center justify-center p-6">
        <div className="w-full max-w-xl rounded-2xl border border-[#2B3345] bg-[#12151B] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <img src="/icon.svg" alt="G AI Studio" className="w-6 h-6 rounded-md" />
              <span className="font-display text-sm font-semibold text-white">
                G AI Studio Quick-Summon HUD
              </span>
            </div>
            <button
              type="button"
              onClick={() => setSummonMinimized(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#232834] bg-[#181C24] px-3 py-1.5 text-xs font-medium text-[#F1F5F9] hover:border-[#4F8BFF] cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5 text-[#4F8BFF]" />
              <span>Restore Workbench ({formatShortcutLabel(shortcuts.summonShortcut)})</span>
            </button>
          </div>

          <p className="text-xs text-[#94A3B8]">
            Low-memory overlay active. Press{' '}
            <kbd className="px-1.5 py-0.5 rounded bg-[#0B0D11] border border-[#232834] font-mono text-[#CBD5E1]">
              {formatShortcutLabel(shortcuts.summonShortcut)}
            </kbd>{' '}
            at any time to hide or restore full G AI Studio alongside Blender or your IDE.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!prompt.trim()) return;
              setSummonMinimized(false);
              setViewMode('workbench');
              void handleSendPrompt();
            }}
            className="flex items-center gap-2"
          >
            <input
              autoFocus
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="Quick ask Gemini without opening full chrome…"
              className="flex-1 rounded-lg border border-[#232834] bg-[#0B0D11] px-3.5 py-2 text-sm text-white placeholder-[#64748B] focus:border-[#4F8BFF] focus:outline-none"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#4F8BFF] text-xs font-medium text-white hover:bg-[#6BA0FF] cursor-pointer"
            >
              Run
            </button>
          </form>
        </div>
        <OfflineIndicator />
      </div>
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0B0D11] text-[#F1F5F9] flex flex-col">
      {/* Top Bar — Clean 3-Zone Contract */}
      <header className="h-13 shrink-0 flex items-center justify-between gap-6 px-4 border-b border-[#232834] bg-[#0E1117]">
        {/* Zone 1: Wordmark + Sidebar toggle */}
        <div className="flex items-center gap-3 shrink-0">
          {!compactMode && (
            <button
              type="button"
              onClick={() => setSidebarOpen((s) => !s)}
              className="p-1.5 rounded-md text-[#94A3B8] hover:text-white hover:bg-[#181C24] transition-colors cursor-pointer"
              title={sidebarOpen ? 'Hide sidebar' : 'Show sidebar'}
            >
              {sidebarOpen ? (
                <PanelLeftClose className="w-4 h-4" />
              ) : (
                <PanelLeftOpen className="w-4 h-4" />
              )}
            </button>
          )}
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <img src="/icon.svg" alt="" className="w-5 h-5 rounded" />
            <span className="font-display text-sm font-semibold tracking-tight text-white">
              G AI Studio
            </span>
          </div>
        </div>

        {/* Zone 2: Primary Mode Navigation */}
        <nav className="flex items-center gap-1 p-1 rounded-lg bg-[#12151B] border border-[#232834]">
          <button
            type="button"
            onClick={() => setViewMode('workbench')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'workbench'
                ? 'bg-[#1D2433] text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <Terminal className="w-3.5 h-3.5" />
            <span>Workbench</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('image')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'image'
                ? 'bg-[#1D2433] text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span>Image Studio</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('desktop')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              viewMode === 'desktop'
                ? 'bg-[#1D2433] text-white'
                : 'text-[#94A3B8] hover:text-white'
            }`}
          >
            <Keyboard className="w-3.5 h-3.5" />
            <span>Shortcuts &amp; macOS</span>
          </button>
        </nav>

        {/* Zone 3: Workspace Drawer, Install, Account */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setDrawerOpen((d) => !d)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              drawerOpen
                ? 'border-[#4F8BFF] bg-[#4F8BFF]/15 text-white'
                : 'border-[#232834] bg-[#12151B] text-[#CBD5E1] hover:text-white'
            }`}
          >
            <FolderOpen className="w-3.5 h-3.5 text-[#4F8BFF]" />
            <span>Workspace</span>
          </button>

          <PWAInstallButton onOpenDesktopPackager={() => setViewMode('desktop')} />

          {user ? (
            <div className="flex items-center gap-2 pl-1">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Account'}
                  referrerPolicy="no-referrer"
                  className="w-6 h-6 rounded-full border border-[#232834]"
                />
              ) : (
                <div className="w-6 h-6 rounded-full bg-[#1D2433] border border-[#232834] flex items-center justify-center text-[11px] font-medium text-white">
                  {(user.email?.[0] || 'U').toUpperCase()}
                </div>
              )}
              <button
                type="button"
                onClick={handleSignOut}
                className="p-1.5 rounded-md text-[#94A3B8] hover:text-white hover:bg-[#181C24] cursor-pointer"
                title={`Sign out (${user.email ?? 'Google Account'})`}
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <GoogleSignInButton onClick={handleSignIn} loading={signingIn} compact />
          )}
        </div>
      </header>

      {/* Main 3-Pane Body */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left Navigation Sidebar */}
        {sidebarOpen && !compactMode && (
          <aside className="w-64 shrink-0 border-r border-[#232834] bg-[#101319] flex flex-col">
            <div className="p-3 border-b border-[#232834]">
              <button
                type="button"
                onClick={() => void handleCreateSession()}
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#4F8BFF] px-3 py-2 text-xs font-medium text-white hover:bg-[#6BA0FF] transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Prompt Session</span>
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-5">
              {/* Cloud SQL Sessions */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-medium text-[#94A3B8]">Sessions</span>
                  <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
                    {sessions.length}
                  </span>
                </div>
                {!user ? (
                  <p className="px-1 py-2 text-xs text-[#64748B] leading-relaxed">
                    Sign in with Google to persist sessions and prompt history across restarts.
                  </p>
                ) : sessions.length === 0 ? (
                  <p className="px-1 py-2 text-xs text-[#64748B]">
                    No saved sessions yet. Run a prompt to start one.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {sessions.map((session) => {
                      const active = session.id === activeSessionId && viewMode === 'workbench';
                      return (
                        <div
                          key={session.id}
                          className={`group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-xs transition-colors ${
                            active
                              ? 'bg-[#181E2B] text-white border border-[#2C374F]'
                              : 'text-[#CBD5E1] hover:bg-[#161A22] border border-transparent'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSessionId(session.id);
                              setSystemInstruction(session.systemInstruction || '');
                              setModel(session.defaultModel || 'gemini-4-hydrogen');
                              setViewMode('workbench');
                            }}
                            className="flex-1 text-left truncate cursor-pointer"
                          >
                            {session.title}
                          </button>
                          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleTogglePinSession(session)}
                              className={`p-1 rounded cursor-pointer ${
                                session.isPinned
                                  ? 'text-[#4F8BFF]'
                                  : 'text-[#64748B] hover:text-white'
                              }`}
                              title="Pin session"
                            >
                              <Pin className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteSession(session.id)}
                              className="p-1 rounded text-[#64748B] hover:text-red-400 cursor-pointer"
                              title="Delete session"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Synced Firestore Templates */}
              <div className="space-y-1.5 pt-2 border-t border-[#1D222D]">
                <div className="flex items-center justify-between px-1">
                  <span className="text-xs font-medium text-[#94A3B8]">Pinned Templates</span>
                  <span className="text-[11px] font-mono text-[#64748B] tabular-nums">
                    {templates.length}
                  </span>
                </div>
                {templates.length === 0 ? (
                  <p className="px-1 py-2 text-xs text-[#64748B]">
                    Save reusable Blender or coding system prompts from the workbench toolbar.
                  </p>
                ) : (
                  <div className="space-y-1">
                    {templates.map((tpl) => (
                      <div
                        key={tpl.id}
                        className="group flex items-center justify-between gap-1 rounded-lg px-2.5 py-2 text-xs text-[#CBD5E1] hover:bg-[#161A22]"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setModel(tpl.model);
                            setSystemInstruction(tpl.systemInstruction);
                            setPrompt(tpl.promptBody);
                            setViewMode('workbench');
                            notify(`Loaded template "${tpl.title}".`);
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <Bookmark className="w-3 h-3 text-[#4F8BFF] shrink-0" />
                          <span className="truncate">{tpl.title}</span>
                        </button>
                        {uid && (
                          <button
                            type="button"
                            onClick={() => void deletePromptTemplate(uid, tpl.id)}
                            className="p-1 text-[#64748B] hover:text-red-400 opacity-0 group-hover:opacity-100 cursor-pointer"
                            aria-label="Delete template"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Sidebar Utility Footer */}
            <div className="p-3 border-t border-[#232834] space-y-1.5">
              <button
                type="button"
                onClick={() => setPaletteOpen(true)}
                className="w-full flex items-center justify-between rounded-lg border border-[#232834] bg-[#0B0D11] px-3 py-1.5 text-xs text-[#94A3B8] hover:text-white transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Command className="w-3.5 h-3.5" />
                  <span>Command Palette</span>
                </span>
                <span className="font-mono text-[11px] text-[#64748B]">
                  {formatShortcutLabel(shortcuts.paletteShortcut)}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setSummonMinimized(true)}
                className="w-full flex items-center justify-between rounded-lg border border-[#232834] bg-[#0B0D11] px-3 py-1.5 text-xs text-[#94A3B8] hover:text-white transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Minimize2 className="w-3.5 h-3.5" />
                  <span>Quick-Summon HUD</span>
                </span>
                <span className="font-mono text-[11px] text-[#64748B]">
                  {formatShortcutLabel(shortcuts.summonShortcut)}
                </span>
              </button>

              <nav
                aria-label="Legal"
                className="flex flex-wrap gap-x-3 gap-y-1 px-1 pt-1.5 text-[11px] text-[#64748B]"
              >
                {LEGAL_LINKS.map((link) => (
                  <a
                    key={link.id}
                    href={link.href}
                    className="transition-colors hover:text-white"
                  >
                    {link.label}
                  </a>
                ))}
              </nav>
            </div>
          </aside>
        )}

        {/* Primary Center Viewport */}
        <main className="flex-1 min-w-0 h-full overflow-hidden bg-[#0B0D11]">
          {viewMode === 'workbench' && (
            <WorkbenchView
              runs={runs}
              loadingRuns={loadingRuns}
              streaming={streaming}
              streamedText={streamedText}
              streamedThought={streamedThought}
              error={workbenchError}
              model={model}
              onModelChange={(m) => {
                setModel(m);
                if (m !== 'gemini-4-carbon') setHighThinking(false);
                if (m !== 'gemini-4-hydrogen') setSearchGrounding(false);
              }}
              highThinking={highThinking}
              onToggleHighThinking={() => {
                setHighThinking((prev) => {
                  const next = !prev;
                  if (next) {
                    setModel('gemini-4-carbon');
                    setSearchGrounding(false);
                  }
                  return next;
                });
              }}
              searchGrounding={searchGrounding}
              onToggleSearchGrounding={() => {
                setSearchGrounding((prev) => {
                  const next = !prev;
                  if (next) {
                    setModel('gemini-4-hydrogen');
                    setHighThinking(false);
                  }
                  return next;
                });
              }}
              systemInstruction={systemInstruction}
              onSystemInstructionChange={setSystemInstruction}
              prompt={prompt}
              onPromptChange={setPrompt}
              attachedContexts={attachedContexts}
              onRemoveContext={(id) =>
                setAttachedContexts((prev) => prev.filter((c) => c.id !== id))
              }
              onOpenWorkspaceDrawer={() => setDrawerOpen(true)}
              onSend={(img) => void handleSendPrompt(img)}
              onQuickRefine={handleQuickRefine}
              refining={refining}
              onSaveTemplate={() => setTemplateModalOpen(true)}
              onExportToDoc={handleExportToDoc}
              onCreateTaskFromOutput={handleCreateTaskFromOutput}
              onDraftGmailFromOutput={handleDraftGmailFromOutput}
              compactMode={compactMode}
            />
          )}

          {viewMode === 'image' && (
            <ImageStudioView
              history={imageHistory}
              loadingHistory={loadingImages}
              generating={generatingImage}
              error={imageError}
              onGenerate={handleGenerateImage}
              onDeleteImage={(id) => void handleDeleteImage(id)}
              onSaveToDrive={handleSaveImageToDrive}
            />
          )}

          {viewMode === 'desktop' && (
            <DesktopShortcutsView
              profile={shortcuts}
              onSaveProfile={handleSaveShortcuts}
              saving={savingShortcuts}
              onTestSummonToggle={() => setSummonMinimized(true)}
              isSignedIn={Boolean(user)}
            />
          )}
        </main>

        {/* Unified 12-App Google Workspace Slide Drawer */}
        <WorkspaceDrawer
          open={drawerOpen}
          onClose={() => setDrawerOpen(false)}
          activeService={activeWorkspaceService}
          onSelectService={setActiveWorkspaceService}
          workspaceToken={workspaceToken}
          userUid={uid}
          onSignIn={() => void handleSignIn()}
          signingIn={signingIn}
          onAttachContext={(item) => {
            setAttachedContexts((prev) =>
              prev.some((c) => c.id === item.id) ? prev : [...prev, item],
            );
            setViewMode('workbench');
          }}
          workspacePins={workspacePins}
          onPinItem={async (item: WorkspaceItem) => {
            if (!uid) return;
            await createWorkspacePin(uid, {
              service: item.service,
              externalId: item.id,
              title: item.title,
              snippet: item.snippet,
              url: item.url,
            });
            notify(`Pinned "${item.title}" across devices.`);
          }}
          onDeletePin={async (pinId) => {
            if (!uid) return;
            await deleteWorkspacePin(uid, pinId);
          }}
          keepNotes={keepNotes}
          onCreateKeepNote={async (title, body) => {
            if (!uid) return;
            await createKeepNote(uid, { title, body, pinned: false });
          }}
          onDeleteKeepNote={async (noteId) => {
            if (!uid) return;
            await deleteKeepNote(uid, noteId);
          }}
          onRequestConfirmation={setPendingConfirmation}
          onNotify={notify}
        />
      </div>

      {/* Save Prompt Template Modal */}
      {templateModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleSaveTemplateConfirm(e)}
            className="w-full max-w-md rounded-xl border border-[#232834] bg-[#12151B] p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-white">
                Save Pinned Template
              </h3>
              <button
                type="button"
                onClick={() => setTemplateModalOpen(false)}
                className="p-1 text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <input
                required
                value={templateTitle}
                onChange={(e) => setTemplateTitle(e.target.value)}
                placeholder="Template title (e.g., Blender Shader Optimizer)"
                className="w-full rounded-lg border border-[#232834] bg-[#0B0D11] px-3 py-2 text-sm text-white placeholder-[#64748B] focus:border-[#4F8BFF] focus:outline-none"
              />
              <select
                value={templateCategory}
                onChange={(e) =>
                  setTemplateCategory(e.target.value as PromptTemplate['category'])
                }
                className="w-full rounded-lg border border-[#232834] bg-[#0B0D11] px-3 py-2 text-xs text-[#F1F5F9] focus:border-[#4F8BFF] focus:outline-none"
              >
                <option value="blender">Blender / 3D Pipeline</option>
                <option value="coding">IDE &amp; Systems Coding</option>
                <option value="reasoning">Deep Reasoning</option>
                <option value="workspace">Google Workspace Workflow</option>
                <option value="general">General</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setTemplateModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[#232834] bg-[#181C24] text-xs font-medium text-[#CBD5E1] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#4F8BFF] text-xs font-medium text-white hover:bg-[#6BA0FF] cursor-pointer"
              >
                Save to Firestore
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Command Palette */}
      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        shortcuts={shortcuts}
        onNavigate={setViewMode}
        onNewSession={() => void handleCreateSession()}
        onToggleWorkspaceDrawer={(svc) => {
          if (svc) setActiveWorkspaceService(svc);
          setDrawerOpen((d) => (svc ? true : !d));
        }}
        onToggleHighThinking={() => {
          setHighThinking((prev) => {
            const next = !prev;
            if (next) {
              setModel('gemini-4-carbon');
              setSearchGrounding(false);
            }
            return next;
          });
        }}
        onToggleSearchGrounding={() => {
          setSearchGrounding((prev) => {
            const next = !prev;
            if (next) {
              setModel('gemini-4-hydrogen');
              setHighThinking(false);
            }
            return next;
          });
        }}
        onToggleCompactHud={() => setCompactMode((c) => !c)}
      />

      {/* Mandatory Workspace Mutation Confirmation Modal */}
      <ConfirmationModal
        confirmation={pendingConfirmation}
        onCancel={() => setPendingConfirmation(null)}
      />

      {/* Offline PWA Banner */}
      <OfflineIndicator />

      {/* Transient Completion Toast */}
      {toast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-md rounded-lg border border-[#2C374F] bg-[#141925] px-4 py-2.5 text-xs text-[#E2E8F0]">
          {toast}
        </div>
      )}
    </div>
  );
}
