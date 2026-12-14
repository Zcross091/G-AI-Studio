import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanelLeft, Plus, Settings, X } from 'lucide-react';
import { BrandLogo } from './components/BrandLogo';
import { EmbeddedPoolView } from './components/EmbeddedPoolView';
import { HistorySidebar } from './components/HistorySidebar';
import { PluginsMcpView } from './components/PluginsMcpView';
import { SettingsModal } from './components/SettingsModal';
import { UpdateNotice } from './components/UpdateNotice';
import { Workbench } from './components/Workbench';
import {
  abortGeminiStream,
  checkCredentialHealth,
  clearApiKey,
  clearEmbeddedSessions,
  clearFreellmapiKey,
  connectServiceAccount,
  deleteApiKey,
  disconnectServiceAccount,
  exportSession,
  fetchEngineSnapshot,
  fetchFreellmapiModels,
  getApiKey,
  getBootstrapState,
  isTauriDesktop,
  listApiKeys,
  logoutGoogleOAuth,
  navigateEmbeddedHome,
  onGeminiStreamEvent,
  onMcpDiscovery,
  onQuotaUsage,
  onTrayNewPrompt,
  onTraySwitchMode,
  reloadEmbeddedView,
  rerunMcpTool,
  resolveToolApproval,
  saveApiKeyWithId,
  saveMcpServers,
  savePreferences,
  saveSessions,
  setApiKey,
  setFreellmapiKey,
  startGeminiStream,
  startGoogleOAuth,
  testMcpServer,
} from './lib/tauri';
import { checkForAppUpdate, installAppUpdate, openReleasesPage } from './lib/updater';
import { useUpdater } from './lib/useUpdater';
import {
  DEFAULT_MCP_PRESETS,
  DEFAULT_PREFERENCES,
  DEFAULT_QUOTA_USAGE,
  GEMINI_MODELS,
  getModelSpec,
  type ApiKeyEntry,
  type AppPreferences,
  type EmbeddedPool,
  type FreellmapiModelInfo,
  type McpServerConfig,
  type MessageTurn,
  type OAuthProfile,
  type QuotaUsageSnapshot,
  type ServiceAccountStatus,
  type Session,
  type SessionExportFormat,
  type StudioMode,
  type ThinkingLevelOption,
  type ToolApprovalDecision,
  type ToolCallRecord,
} from './types';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createEmptySession(model = 'gemini-4-hydrogen'): Session {
  const now = Date.now();
  return {
    id: makeId('sess'),
    title: 'Untitled Prompt',
    model,
    thinkingLevel: 'AUTO',
    systemInstruction: '',
    createdAt: now,
    updatedAt: now,
    messages: [],
  };
}

function deriveSessionTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Untitled Prompt';
  return clean.length > 48 ? `${clean.slice(0, 48).trimEnd()}…` : clean;
}

function persistableSessions(sessions: Session[]): Session[] {
  return sessions.filter(
    (s) =>
      s.messages.length > 0 ||
      s.systemInstruction.trim().length > 0 ||
      s.title !== 'Untitled Prompt',
  );
}

function buildProjectBrief(session: Session): string {
  const sections: string[] = [`Project: ${session.title}`];
  if (session.systemInstruction.trim()) {
    sections.push(`System Instructions:\n${session.systemInstruction.trim()}`);
  }
  const recent = session.messages
    .filter((m) => m.text.trim().length > 0 && !m.error)
    .slice(-4);
  if (recent.length > 0) {
    sections.push(
      `Recent Context:\n${recent
        .map((m) => `${m.role === 'user' ? 'User' : 'Assistant'}: ${m.text.trim()}`)
        .join('\n\n')}`,
    );
  }
  return sections.join('\n\n');
}

function upsertToolCall(
  existing: ToolCallRecord[] | undefined,
  incoming: ToolCallRecord,
): ToolCallRecord[] {
  const list = existing ?? [];
  const idx = list.findIndex((t) => t.id === incoming.id);
  if (idx === -1) {
    return [...list, incoming];
  }
  return list.map((t, i) => (i === idx ? incoming : t));
}

const MODE_TABS: Array<{ id: StudioMode; label: string }> = [
  { id: 'aistudio', label: 'AI Studio' },
  { id: 'gemini', label: 'Gemini Pro' },
  { id: 'workbench', label: 'API Workbench' },
  { id: 'plugins', label: 'Plugins & MCP' },
];

export default function App() {
  const isDesktop = isTauriDesktop();
  const updater = useUpdater();
  const [hydrated, setHydrated] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [hasFreellmapiKey, setHasFreellmapiKey] = useState(false);
  const [freellmapiModels, setFreellmapiModels] = useState<FreellmapiModelInfo[]>([
    { id: 'auto', ownedBy: 'FreeLLMAPI Smart Router' },
  ]);
  const [apiKeys, setApiKeys] = useState<ApiKeyEntry[]>([]);
  const [oauthProfile, setOauthProfile] = useState<OAuthProfile | null>(null);
  const [serviceAccount, setServiceAccount] = useState<ServiceAccountStatus | null>(null);
  const [quotaUsage, setQuotaUsage] = useState<QuotaUsageSnapshot>(DEFAULT_QUOTA_USAGE);
  const [preferences, setPreferences] = useState<AppPreferences>(DEFAULT_PREFERENCES);
  const [mcpServers, setMcpServers] = useState<McpServerConfig[]>(DEFAULT_MCP_PRESETS);
  const [useMcpTools, setUseMcpTools] = useState<boolean>(true);
  const [shortcutError, setShortcutError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<Session[]>(() => [createEmptySession()]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [activeStreamId, setActiveStreamId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [handoffNotice, setHandoffNotice] = useState<string | null>(null);
  const [editingHeaderTitle, setEditingHeaderTitle] = useState(false);
  const [headerTitleDraft, setHeaderTitleDraft] = useState('Untitled Prompt');

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const historySearchRef = useRef<HTMLInputElement | null>(null);
  const sessionsRef = useRef<Session[]>(sessions);
  sessionsRef.current = sessions;
  const preferencesRef = useRef<AppPreferences>(preferences);
  preferencesRef.current = preferences;
  const saveTimerRef = useRef<number | null>(null);
  const noticeTimerRef = useRef<number | null>(null);

  const schedulePersistSessions = useCallback((nextSessions: Session[]) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void saveSessions(persistableSessions(nextSessions));
    }, 250);
  }, []);

  const showNotice = useCallback((message: string) => {
    setHandoffNotice(message);
    if (noticeTimerRef.current !== null) {
      window.clearTimeout(noticeTimerRef.current);
    }
    noticeTimerRef.current = window.setTimeout(() => {
      setHandoffNotice(null);
    }, 6500);
  }, []);

  useEffect(() => {
    let mounted = true;
    void getBootstrapState().then((state) => {
      if (!mounted) return;
      const loadedPrefs: AppPreferences = {
        ...DEFAULT_PREFERENCES,
        ...state.preferences,
        theme:
          state.preferences.theme === 'dark' ||
          state.preferences.theme === 'light' ||
          state.preferences.theme === 'system'
            ? state.preferences.theme
            : 'system',
        studioMode:
          state.preferences.studioMode === 'gemini' ||
          state.preferences.studioMode === 'workbench' ||
          state.preferences.studioMode === 'plugins'
            ? state.preferences.studioMode
            : 'aistudio',
      };
      const defaultInitialModel =
        loadedPrefs.authMode === 'freellmapi'
          ? loadedPrefs.freellmapiModel || 'auto'
          : loadedPrefs.defaultModel;
      const initialSessions =
        state.sessions.length > 0
          ? state.sessions
          : [createEmptySession(defaultInitialModel)];

      setHasApiKey(state.hasApiKey);
      setHasFreellmapiKey(Boolean(state.hasFreellmapiKey));
      setApiKeys(Object.values(loadedPrefs.keys));
      setOauthProfile(state.oauthProfile ?? null);
      setServiceAccount(state.serviceAccount ?? null);
      setQuotaUsage(state.quotaUsage ?? DEFAULT_QUOTA_USAGE);
      setPreferences(loadedPrefs);
      setMcpServers(
        state.mcpServers && state.mcpServers.length > 0 ? state.mcpServers : DEFAULT_MCP_PRESETS,
      );
      setShortcutError(state.shortcutError ?? null);
      setSessions(initialSessions);
      setActiveSessionId(initialSessions[0].id);
      setHydrated(true);

      if (loadedPrefs.authMode === 'freellmapi' && isDesktop) {
        void fetchFreellmapiModels(loadedPrefs.freellmapiBaseUrl)
          .then((models) => {
            if (mounted && models.length > 0) setFreellmapiModels(models);
          })
          .catch(() => {});
      }
    });
    return () => {
      mounted = false;
    };
  }, []);

  // Check GitHub Releases for a signed update once per app launch.
  useEffect(() => {
    void checkForAppUpdate();
  }, []);

  // Apply Dark/Light theme with prefers-color-scheme auto-detection and manual override
  useEffect(() => {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const mode = preferences.theme;
      const isDark = mode === 'dark' || (mode === 'system' && media.matches);
      const root = document.documentElement;
      root.classList.toggle('dark', isDark);
      root.classList.toggle('light', !isDark);
      root.style.colorScheme = isDark ? 'dark' : 'light';
    };
    applyTheme();
    if (preferences.theme === 'system') {
      media.addEventListener('change', applyTheme);
      return () => media.removeEventListener('change', applyTheme);
    }
    return undefined;
  }, [preferences.theme]);

  const activeSession = useMemo(() => {
    return (
      sessions.find((s) => s.id === activeSessionId) ??
      sessions[0] ??
      createEmptySession(preferences.defaultModel)
    );
  }, [sessions, activeSessionId, preferences.defaultModel]);

  useEffect(() => {
    setHeaderTitleDraft(activeSession.title);
    setEditingHeaderTitle(false);
  }, [activeSession.id, activeSession.title]);

  const handleSetStudioMode = useCallback((mode: StudioMode) => {
    setSettingsOpen(false);
    setPreferences((prev) => {
      if (prev.studioMode === mode) return prev;
      const next: AppPreferences = { ...prev, studioMode: mode };
      void savePreferences(next);
      return next;
    });
  }, []);

  const handleNewSession = useCallback(() => {
    if (activeStreamId) return;
    const existingBlank = sessionsRef.current.find(
      (s) =>
        s.messages.length === 0 &&
        s.systemInstruction.trim() === '' &&
        s.title === 'Untitled Prompt',
    );
    if (existingBlank) {
      setActiveSessionId(existingBlank.id);
      window.setTimeout(() => composerRef.current?.focus(), 20);
      return;
    }

    const initialModel =
      preferencesRef.current.authMode === 'freellmapi'
        ? preferencesRef.current.freellmapiModel || 'auto'
        : preferencesRef.current.defaultModel;
    const fresh = createEmptySession(initialModel);
    const next = [fresh, ...sessionsRef.current];
    setSessions(next);
    setActiveSessionId(fresh.id);
    window.setTimeout(() => composerRef.current?.focus(), 20);
  }, [activeStreamId]);

  useEffect(() => {
    let unlistenStream: (() => void) | undefined;
    let unlistenTrayNew: (() => void) | undefined;
    let unlistenTrayMode: (() => void) | undefined;

    void onGeminiStreamEvent((evt) => {
      setSessions((prev) => {
        const next = prev.map((session) => {
          if (session.id !== evt.sessionId) return session;
          return {
            ...session,
            updatedAt: Date.now(),
            messages: session.messages.map((turn) => {
              if (turn.id !== evt.turnId) return turn;
              if (evt.kind === 'thought' && evt.text) {
                return { ...turn, thought: `${turn.thought ?? ''}${evt.text}` };
              }
              if (evt.kind === 'delta' && evt.text) {
                return { ...turn, text: `${turn.text}${evt.text}` };
              }
              if (
                (evt.kind === 'tool_call' ||
                  evt.kind === 'tool_approval' ||
                  evt.kind === 'tool_result') &&
                evt.toolCall
              ) {
                return {
                  ...turn,
                  toolCalls: upsertToolCall(turn.toolCalls, evt.toolCall),
                };
              }
              if (evt.kind === 'error') {
                return {
                  ...turn,
                  error: evt.error || 'Gemini request failed.',
                };
              }
              return turn;
            }),
          };
        });

        if (evt.kind === 'done' || evt.kind === 'error' || evt.kind === 'aborted') {
          void saveSessions(persistableSessions(next));
        }
        return next;
      });

      if (evt.kind === 'done' || evt.kind === 'error' || evt.kind === 'aborted') {
        setActiveStreamId((curr) => (curr === evt.streamId ? null : curr));
      }
    }).then((fn) => {
      unlistenStream = fn;
    });

    void onTrayNewPrompt(() => {
      handleNewSession();
    }).then((fn) => {
      unlistenTrayNew = fn;
    });

    void onTraySwitchMode((mode) => {
      if (
        mode === 'aistudio' ||
        mode === 'gemini' ||
        mode === 'workbench' ||
        mode === 'plugins'
      ) {
        handleSetStudioMode(mode);
      }
    }).then((fn) => {
      unlistenTrayMode = fn;
    });

    return () => {
      unlistenStream?.();
      unlistenTrayNew?.();
      unlistenTrayMode?.();
    };
  }, [handleNewSession, handleSetStudioMode]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleNewSession();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        if (preferencesRef.current.sidebarCollapsed) {
          const nextPrefs = { ...preferencesRef.current, sidebarCollapsed: false };
          setPreferences(nextPrefs);
          void savePreferences(nextPrefs);
        }
        window.setTimeout(() => {
          historySearchRef.current?.focus();
          historySearchRef.current?.select();
        }, 30);
      } else if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNewSession]);

  useEffect(() => {
    let unlistenDiscovery: (() => void) | undefined;
    let unlistenQuota: (() => void) | undefined;
    void onMcpDiscovery(() => {
      void getBootstrapState().then((state) => {
        setMcpServers(
          state.mcpServers && state.mcpServers.length > 0
            ? state.mcpServers
            : DEFAULT_MCP_PRESETS,
        );
      });
    }).then((fn) => {
      unlistenDiscovery = fn;
    });
    void onQuotaUsage((snap) => {
      setQuotaUsage(snap);
    }).then((fn) => {
      unlistenQuota = fn;
    });
    return () => {
      unlistenDiscovery?.();
      unlistenQuota?.();
    };
  }, []);

  const updateActiveSession = useCallback(
    (updater: (s: Session) => Session, persistNow = false) => {
      setSessions((prev) => {
        const next = prev.map((s) => (s.id === activeSession.id ? updater(s) : s));
        if (persistNow) {
          schedulePersistSessions(next);
        }
        return next;
      });
    },
    [activeSession.id, schedulePersistSessions],
  );

  const handleRenameSession = (id: string, title: string) => {
    setSessions((prev) => {
      const next = prev.map((s) => (s.id === id ? { ...s, title, updatedAt: Date.now() } : s));
      schedulePersistSessions(next);
      return next;
    });
  };

  const handleDeleteSession = (id: string) => {
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      const next =
        remaining.length > 0 ? remaining : [createEmptySession(preferences.defaultModel)];
      if (id === activeSession.id) {
        setActiveSessionId(next[0].id);
      }
      void saveSessions(persistableSessions(next));
      return next;
    });
  };

  const dispatchGeminiRequest = async (
    targetSession: Session,
    assistantTurnId: string,
    historyTurns: MessageTurn[],
  ) => {
    const streamId = makeId('stream');
    setActiveStreamId(streamId);

    const isFreellmapi = preferencesRef.current.authMode === 'freellmapi';
    const spec = getModelSpec(targetSession.model);
    const thinking =
      !isFreellmapi &&
      targetSession.thinkingLevel &&
      targetSession.thinkingLevel !== 'AUTO' &&
      spec.supportedThinking.includes(targetSession.thinkingLevel)
        ? targetSession.thinkingLevel
        : undefined;

    try {
      await startGeminiStream({
        streamId,
        sessionId: targetSession.id,
        turnId: assistantTurnId,
        model: targetSession.model,
        systemInstruction: targetSession.systemInstruction,
        thinkingLevel: thinking,
        history: historyTurns
          .filter((t) => t.text.trim().length > 0 && !t.error)
          .map((t) => ({ role: t.role, text: t.text })),
        useMcpTools,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to start Gemini request.';
      setActiveStreamId(null);
      setSessions((prev) => {
        const next = prev.map((s) =>
          s.id !== targetSession.id
            ? s
            : {
                ...s,
                updatedAt: Date.now(),
                messages: s.messages.map((m) =>
                  m.id === assistantTurnId ? { ...m, error: msg } : m,
                ),
              },
        );
        void saveSessions(persistableSessions(next));
        return next;
      });
    }
  };

  const handleSendPrompt = async (promptText: string) => {
    if (activeStreamId) return;
    const now = Date.now();
    const userTurn: MessageTurn = {
      id: makeId('msg'),
      role: 'user',
      text: promptText,
      createdAt: now,
    };
    const modelTurn: MessageTurn = {
      id: makeId('msg'),
      role: 'model',
      text: '',
      thought: '',
      model: activeSession.model,
      createdAt: now + 1,
    };

    const nextHistory = [...activeSession.messages, userTurn];
    const shouldAutoName =
      preferencesRef.current.autoNameSessions &&
      activeSession.messages.length === 0 &&
      activeSession.title === 'Untitled Prompt';
    const nextTitle = shouldAutoName ? deriveSessionTitle(promptText) : activeSession.title;
    const updatedSession: Session = {
      ...activeSession,
      title: nextTitle,
      updatedAt: now,
      messages: [...nextHistory, modelTurn],
    };

    if (shouldAutoName && nextTitle !== 'Untitled Prompt') {
      showNotice(`Session named: "${nextTitle}"`);
    }

    setSessions((prev) => {
      const next = prev.map((s) => (s.id === activeSession.id ? updatedSession : s));
      void saveSessions(persistableSessions(next));
      return next;
    });

    await dispatchGeminiRequest(updatedSession, modelTurn.id, nextHistory);
  };

  const handleRetryTurn = async (turnId: string) => {
    if (activeStreamId) return;
    const idx = activeSession.messages.findIndex((m) => m.id === turnId);
    if (idx <= 0) return;

    const historyPrior = activeSession.messages.slice(0, idx);
    const updatedSession: Session = {
      ...activeSession,
      updatedAt: Date.now(),
      messages: activeSession.messages.map((m) =>
        m.id === turnId
          ? {
              ...m,
              text: '',
              thought: '',
              error: undefined,
              toolCalls: undefined,
              model: activeSession.model,
            }
          : m,
      ),
    };

    setSessions((prev) => prev.map((s) => (s.id === activeSession.id ? updatedSession : s)));
    await dispatchGeminiRequest(updatedSession, turnId, historyPrior);
  };

  const handleStopStreaming = async () => {
    await abortGeminiStream();
  };

  const handleToggleSidebar = () => {
    const nextPrefs = { ...preferences, sidebarCollapsed: !preferences.sidebarCollapsed };
    setPreferences(nextPrefs);
    void savePreferences(nextPrefs);
  };

  const handleSavePreferences = async (nextPrefs: AppPreferences) => {
    const prevAuth = preferencesRef.current.authMode;
    setPreferences(nextPrefs);
    const err = await savePreferences(nextPrefs);
    setShortcutError(err ?? null);

    const isGeminiModel = (id: string) => GEMINI_MODELS.some((m) => m.id === id);
    if (nextPrefs.authMode === 'freellmapi' && prevAuth !== 'freellmapi') {
      const targetModel = nextPrefs.freellmapiModel || 'auto';
      if (isGeminiModel(activeSession.model)) {
        updateActiveSession((s) => ({ ...s, model: targetModel, updatedAt: Date.now() }), true);
      }
    } else if (nextPrefs.authMode !== 'freellmapi' && prevAuth === 'freellmapi') {
      if (!isGeminiModel(activeSession.model)) {
        updateActiveSession(
          (s) => ({ ...s, model: nextPrefs.defaultModel, updatedAt: Date.now() }),
          true,
        );
      }
    }
  };

  const handleSaveApiKey = async (id: string, name: string, key: string) => {
    await saveApiKeyWithId(id, name, key);
    const keys = await listApiKeys();
    setApiKeys(keys);
    setHasApiKey(keys.length > 0);
    const nextPrefs: AppPreferences = { ...preferences, authMode: 'apiKey' };
    setPreferences(nextPrefs);
    await savePreferences(nextPrefs);
  };

  const handleDeleteApiKey = async (id: string) => {
    await deleteApiKey(id);
    const keys = await listApiKeys();
    setApiKeys(keys);
    setHasApiKey(keys.length > 0);
  };

  const handleGetApiKey = async (id: string) => {
    return await getApiKey(id);
  };

  const handleClearApiKey = async () => {
    // Clear all keys - this is a bulk operation
    for (const key of apiKeys) {
      await deleteApiKey(key.id);
    }
    setApiKeys([]);
    setHasApiKey(false);
    if (oauthProfile) {
      const nextPrefs: AppPreferences = { ...preferences, authMode: 'oauth' };
      setPreferences(nextPrefs);
      await savePreferences(nextPrefs);
    }
  };

  const handleStartGoogleOAuth = async (clientId: string, clientSecret?: string) => {
    const profile = await startGoogleOAuth(clientId, clientSecret);
    setOauthProfile(profile);
    setPreferences((prev) => ({
      ...prev,
      oauthClientId: clientId.trim(),
      authMode: 'oauth',
    }));
    return profile;
  };

  const handleLogoutGoogleOAuth = async () => {
    await logoutGoogleOAuth();
    setOauthProfile(null);
    setPreferences((prev) => ({
      ...prev,
      authMode: prev.authMode === 'oauth' ? 'apiKey' : prev.authMode,
    }));
  };

  const handleConnectServiceAccount = async (jsonContent: string) => {
    const status = await connectServiceAccount(jsonContent);
    setServiceAccount(status);
    setPreferences((prev) => ({
      ...prev,
      authMode: 'serviceAccount',
      gcpProjectId: prev.gcpProjectId.trim() || status.projectId || '',
    }));
    return status;
  };

  const handleDisconnectServiceAccount = async () => {
    await disconnectServiceAccount();
    setServiceAccount(null);
    setPreferences((prev) => ({
      ...prev,
      authMode: prev.authMode === 'serviceAccount' ? 'apiKey' : prev.authMode,
    }));
  };

  const handleSaveFreellmapiKey = async (key: string) => {
    await setFreellmapiKey(key);
    setHasFreellmapiKey(true);
    const nextPrefs: AppPreferences = { ...preferencesRef.current, authMode: 'freellmapi' };
    setPreferences(nextPrefs);
    await savePreferences(nextPrefs);
  };

  const handleClearFreellmapiKey = async () => {
    await clearFreellmapiKey();
    setHasFreellmapiKey(false);
  };

  const handleFetchFreellmapiModels = async (baseUrl: string) => {
    const models = await fetchFreellmapiModels(baseUrl);
    if (models.length > 0) {
      setFreellmapiModels(models);
    }
    return models;
  };

  const handleCheckCredentialHealth = async () => {
    return await checkCredentialHealth();
  };

  const handleInstallUpdate = useCallback(() => {
    void installAppUpdate();
  }, []);

  const handleCheckForUpdates = useCallback(() => {
    void checkForAppUpdate({ manual: true });
  }, []);

  const handleOpenReleases = useCallback(() => {
    void openReleasesPage();
  }, []);

  const copyActiveBrief = useCallback(() => {
    const brief = buildProjectBrief(activeSession);
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      void navigator.clipboard.writeText(brief).catch(() => {});
    }
  }, [activeSession]);

  const handleSwitchPool = useCallback(
    (nextPool: EmbeddedPool, copyContext: boolean) => {
      if (copyContext) {
        copyActiveBrief();
        const targetName = nextPool === 'gemini' ? 'Gemini Pro App' : 'Google AI Studio';
        showNotice(
          `Switched to ${targetName} (fresh quota pool) & copied your project brief — paste (Ctrl+V) to continue.`,
        );
      } else {
        setHandoffNotice(null);
      }
      handleSetStudioMode(nextPool);
    },
    [copyActiveBrief, handleSetStudioMode, showNotice],
  );

  const handleClearEmbeddedCookies = useCallback(async () => {
    await clearEmbeddedSessions();
    showNotice('Cleared saved Google cookies across AI Studio and Gemini Pro.');
  }, [showNotice]);

  const handleSaveMcpServers = useCallback(async (nextServers: McpServerConfig[]) => {
    setMcpServers(nextServers);
    await saveMcpServers(nextServers);
  }, []);

  const handleResolveToolApproval = useCallback(
    (approvalId: string, decision: ToolApprovalDecision) => {
      if (decision === 'always_allow') {
        // Optimistically sync local mcpServers policy map so UI reflects Always Allow right away
        const targetCall = activeSession.messages
          .flatMap((m) => m.toolCalls ?? [])
          .find((tc) => tc.id === approvalId);
        if (targetCall) {
          setMcpServers((prev) =>
            prev.map((srv) =>
              srv.id === targetCall.serverId
                ? {
                    ...srv,
                    toolPolicies: {
                      ...srv.toolPolicies,
                      [targetCall.toolName]: 'auto_allow',
                    },
                  }
                : srv,
            ),
          );
        }
      }
      void resolveToolApproval(approvalId, decision);
    },
    [activeSession.messages],
  );

  const handleRerunToolCall = useCallback(
    async (turnId: string, toolCall: ToolCallRecord) => {
      const targetSessionId = activeSession.id;
      const setCallPatch = (patch: Partial<ToolCallRecord>) => {
        setSessions((prev) => {
          const next = prev.map((s) =>
            s.id !== targetSessionId
              ? s
              : {
                  ...s,
                  updatedAt: Date.now(),
                  messages: s.messages.map((m) =>
                    m.id !== turnId
                      ? m
                      : {
                          ...m,
                          toolCalls: (m.toolCalls ?? []).map((tc) =>
                            tc.id === toolCall.id ? { ...tc, ...patch } : tc,
                          ),
                        },
                  ),
                },
          );
          void saveSessions(persistableSessions(next));
          return next;
        });
      };

      setCallPatch({ status: 'running', error: undefined });
      try {
        const output = await rerunMcpTool(
          toolCall.serverId,
          toolCall.toolName,
          toolCall.args ?? {},
        );
        setCallPatch({ status: 'completed', output, error: undefined });
        showNotice(`Re-ran ${toolCall.serverName} · ${toolCall.toolName}`);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Tool re-run failed.';
        setCallPatch({ status: 'error', error: msg });
        showNotice(msg);
      }
    },
    [activeSession.id, showNotice],
  );

  const handleCopyEngineSnapshot = useCallback(async () => {
    try {
      const snapshot = await fetchEngineSnapshot();
      if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(snapshot);
      }
      showNotice('Copied live game engine scene snapshot — paste (Ctrl+V) into your prompt.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not fetch engine snapshot.';
      showNotice(msg);
    }
  }, [showNotice]);

  const handleExportSession = useCallback(
    async (targetSession: Session, format: SessionExportFormat) => {
      try {
        const savedPath = await exportSession(targetSession, format);
        if (savedPath) {
          showNotice(`Exported session to ${savedPath}`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Failed to export session.';
        showNotice(msg);
      }
    },
    [showNotice],
  );

  const commitHeaderTitle = () => {
    const trimmed = headerTitleDraft.trim();
    if (trimmed && trimmed !== activeSession.title) {
      handleRenameSession(activeSession.id, trimmed);
    } else {
      setHeaderTitleDraft(activeSession.title);
    }
    setEditingHeaderTitle(false);
  };

  if (!hydrated) {
    return <div className="h-screen w-screen bg-[#0B0D11]" />;
  }

  return (
    <div className="h-screen w-screen overflow-hidden bg-[#0B0D11] text-[#F3F4F6] flex">
      {!preferences.sidebarCollapsed && (
        <HistorySidebar
          sessions={sessions}
          activeSessionId={activeSession.id}
          summonShortcut={preferences.summonShortcut}
          searchInputRef={historySearchRef}
          onSelectSession={(id) => {
            if (!activeStreamId) setActiveSessionId(id);
          }}
          onNewSession={handleNewSession}
          onRenameSession={handleRenameSession}
          onDeleteSession={handleDeleteSession}
          onExportSession={(target, format) => void handleExportSession(target, format)}
        />
      )}

      <div className="flex-1 min-w-0 h-full flex flex-col bg-[#0B0D11]">
        {/* Persistent 3-Zone App Top Bar */}
        <header className="h-12 shrink-0 px-3.5 border-b border-[#232834] bg-[#0E1117] flex items-center justify-between gap-3">
          {/* Left: Sidebar toggle + Brand + Active Session Title */}
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={handleToggleSidebar}
              title={preferences.sidebarCollapsed ? 'Show History' : 'Hide History'}
              aria-label={preferences.sidebarCollapsed ? 'Show History' : 'Hide History'}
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
                    setHeaderTitleDraft(activeSession.title);
                    setEditingHeaderTitle(false);
                  }
                }}
                className="h-7 px-2 rounded bg-[#0B0D11] border border-[#4F8BFF] text-xs font-medium text-white focus:outline-none min-w-[140px]"
              />
            ) : (
              <button
                type="button"
                onClick={() => setEditingHeaderTitle(true)}
                title="Click to rename active project"
                className="font-display text-xs font-semibold text-white truncate max-w-[180px] hover:text-[#93C5FD] transition-colors text-left cursor-pointer hidden sm:block"
              >
                {activeSession.title}
              </button>
            )}
          </div>

          {/* Center: In-App Mode & Quota Pool Switcher */}
          <nav
            aria-label="In-App Studio Mode"
            className="inline-flex items-center rounded-md border border-[#232834] bg-[#0B0D11] p-0.5 shrink-0"
          >
            {MODE_TABS.map((tab) => {
              const active = preferences.studioMode === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => handleSetStudioMode(tab.id)}
                  className={`h-7 px-3 rounded-[5px] text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#181C24] text-white border border-[#2A3140]'
                      : 'text-[#9CA3AF] hover:text-white border border-transparent'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          {/* Right: Settings & New Prompt */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              title="Settings — Google Sessions, API Key & Hotkey"
              aria-label="Settings"
              className="w-8 h-8 inline-flex items-center justify-center rounded-md border border-[#232834] bg-[#12151B] text-[#9CA3AF] hover:text-white transition-colors shrink-0 cursor-pointer"
            >
              <Settings className="w-4 h-4" />
            </button>

            <button
              type="button"
              onClick={handleNewSession}
              className="h-8 px-2.5 inline-flex items-center gap-1.5 rounded-md bg-[#181C24] hover:bg-[#232834] border border-[#2A3140] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-[#4F8BFF]" />
              <span className="hidden sm:inline">New</span>
            </button>
          </div>
        </header>

        {/* Active Mode Viewport */}
        {preferences.studioMode === 'workbench' ? (
          <Workbench
            session={activeSession}
            isStreaming={activeStreamId !== null}
            authMode={preferences.authMode}
            hasApiKey={hasApiKey}
            hasFreellmapiKey={hasFreellmapiKey}
            freellmapiBaseUrl={preferences.freellmapiBaseUrl}
            freellmapiModels={freellmapiModels}
            oauthProfile={oauthProfile}
            serviceAccount={serviceAccount}
            quotaUsage={quotaUsage}
            isDesktop={isDesktop}
            summonShortcut={preferences.summonShortcut}
            mcpServers={mcpServers}
            useMcpTools={useMcpTools}
            onToggleUseMcpTools={() => setUseMcpTools((v) => !v)}
            onOpenPlugins={() => handleSetStudioMode('plugins')}
            onResolveToolApproval={handleResolveToolApproval}
            onRerunToolCall={handleRerunToolCall}
            onOpenSettings={() => setSettingsOpen(true)}
            onSwitchToEmbedded={(pool) => handleSetStudioMode(pool)}
            onChangeModel={(model) =>
              updateActiveSession((s) => ({ ...s, model, updatedAt: Date.now() }), true)
            }
            onChangeThinkingLevel={(thinkingLevel: ThinkingLevelOption) =>
              updateActiveSession((s) => ({ ...s, thinkingLevel, updatedAt: Date.now() }), true)
            }
            onChangeSystemInstruction={(systemInstruction) =>
              updateActiveSession((s) => ({ ...s, systemInstruction, updatedAt: Date.now() }), true)
            }
            onSendPrompt={(text) => void handleSendPrompt(text)}
            onStopStreaming={() => void handleStopStreaming()}
            onRetryTurn={(turnId) => void handleRetryTurn(turnId)}
            onExportSession={(format) => void handleExportSession(activeSession, format)}
            composerRef={composerRef}
          />
        ) : preferences.studioMode === 'plugins' ? (
          <PluginsMcpView
            servers={mcpServers}
            isDesktop={isDesktop}
            onSaveServers={handleSaveMcpServers}
            onTestServer={testMcpServer}
            onOpenWorkbench={() => handleSetStudioMode('workbench')}
          />
        ) : (
          <EmbeddedPoolView
            pool={preferences.studioMode}
            obscured={settingsOpen}
            isDesktop={isDesktop}
            activeSession={activeSession}
            handoffNotice={handoffNotice}
            enabledEngineCount={mcpServers.filter((s) => s.enabled).length}
            onDismissNotice={() => setHandoffNotice(null)}
            onSwitchPool={handleSwitchPool}
            onCopyProjectContext={() => {
              copyActiveBrief();
              showNotice('Copied active project brief & system instructions to clipboard.');
            }}
            onCopyEngineSnapshot={handleCopyEngineSnapshot}
            onOpenWorkbench={() => handleSetStudioMode('workbench')}
            onReload={() => {
              if (
                preferences.studioMode === 'aistudio' ||
                preferences.studioMode === 'gemini'
              ) {
                void reloadEmbeddedView(preferences.studioMode);
              }
            }}
            onNavigateHome={() => {
              if (
                preferences.studioMode === 'aistudio' ||
                preferences.studioMode === 'gemini'
              ) {
                void navigateEmbeddedHome(preferences.studioMode);
              }
            }}
            onClearCookies={handleClearEmbeddedCookies}
          />
        )}
      </div>

      <SettingsModal
        open={settingsOpen}
        hasApiKey={hasApiKey}
        hasFreellmapiKey={hasFreellmapiKey}
        freellmapiModels={freellmapiModels}
        apiKeys={apiKeys}
        oauthProfile={oauthProfile}
        serviceAccount={serviceAccount}
        quotaUsage={quotaUsage}
        isDesktop={isDesktop}
        preferences={preferences}
        shortcutError={shortcutError}
        updaterState={updater}
        onClose={() => setSettingsOpen(false)}
        onSaveApiKey={handleSaveApiKey}
        onDeleteApiKey={handleDeleteApiKey}
        onGetApiKey={handleGetApiKey}
        onClearApiKey={handleClearApiKey}
        onSaveFreellmapiKey={handleSaveFreellmapiKey}
        onClearFreellmapiKey={handleClearFreellmapiKey}
        onFetchFreellmapiModels={handleFetchFreellmapiModels}
        onStartGoogleOAuth={handleStartGoogleOAuth}
        onLogoutGoogleOAuth={handleLogoutGoogleOAuth}
        onConnectServiceAccount={handleConnectServiceAccount}
        onDisconnectServiceAccount={handleDisconnectServiceAccount}
        onCheckCredentialHealth={handleCheckCredentialHealth}
        onClearEmbeddedSessions={handleClearEmbeddedCookies}
        onSavePreferences={handleSavePreferences}
        onCheckForUpdates={handleCheckForUpdates}
        onInstallUpdate={handleInstallUpdate}
        onOpenReleases={handleOpenReleases}
      />

      <UpdateNotice
        state={updater}
        onInstall={handleInstallUpdate}
        onOpenReleases={handleOpenReleases}
      />

      {handoffNotice &&
        (preferences.studioMode === 'workbench' || preferences.studioMode === 'plugins') && (
          <div className="fixed bottom-4 right-4 z-40 max-w-sm rounded-lg border border-[#4F8BFF]/50 bg-[#12151B] shadow-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs text-[#E5E7EB]">
            <span className="truncate">{handoffNotice}</span>
            <button
              type="button"
              onClick={() => setHandoffNotice(null)}
              aria-label="Dismiss notification"
              className="text-[#9CA3AF] hover:text-white cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
    </div>
  );
}
