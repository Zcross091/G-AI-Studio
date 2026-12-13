import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HistorySidebar } from './components/HistorySidebar';
import { SettingsModal } from './components/SettingsModal';
import { Workbench } from './components/Workbench';
import {
  abortGeminiStream,
  clearApiKey,
  getBootstrapState,
  isTauriDesktop,
  onGeminiStreamEvent,
  onTrayNewPrompt,
  savePreferences,
  saveSessions,
  setApiKey,
  startGeminiStream,
} from './lib/tauri';
import {
  DEFAULT_PREFERENCES,
  getModelSpec,
  type AppPreferences,
  type GeminiModelId,
  type MessageTurn,
  type Session,
  type ThinkingLevelOption,
} from './types';

function makeId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function createEmptySession(model: GeminiModelId = 'gemini-4-hydrogen'): Session {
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
    (s) => s.messages.length > 0 || s.systemInstruction.trim().length > 0 || s.title !== 'Untitled Prompt',
  );
}

export default function App() {
  const isDesktop = isTauriDesktop();
  const [hydrated, setHydrated] = useState(false);
  const [hasApiKey, setHasApiKey] = useState(false);
  const [preferences, setPreferences] = useState<AppPreferences>(DEFAULT_PREFERENCES);
  const [shortcutError, setShortcutError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<Session[]>(() => [createEmptySession()]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [activeStreamId, setActiveStreamId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const composerRef = useRef<HTMLTextAreaElement | null>(null);
  const sessionsRef = useRef<Session[]>(sessions);
  sessionsRef.current = sessions;
  const saveTimerRef = useRef<number | null>(null);

  const schedulePersistSessions = useCallback((nextSessions: Session[]) => {
    if (saveTimerRef.current !== null) {
      window.clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = window.setTimeout(() => {
      void saveSessions(persistableSessions(nextSessions));
    }, 250);
  }, []);

  // Bootstrap desktop state on startup
  useEffect(() => {
    let mounted = true;
    void getBootstrapState().then((state) => {
      if (!mounted) return;
      const loadedPrefs = { ...DEFAULT_PREFERENCES, ...state.preferences };
      const initialSessions =
        state.sessions.length > 0
          ? state.sessions
          : [createEmptySession(loadedPrefs.defaultModel)];

      setHasApiKey(state.hasApiKey);
      setPreferences(loadedPrefs);
      setShortcutError(state.shortcutError ?? null);
      setSessions(initialSessions);
      setActiveSessionId(initialSessions[0].id);
      setHydrated(true);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const activeSession = useMemo(() => {
    return (
      sessions.find((s) => s.id === activeSessionId) ??
      sessions[0] ??
      createEmptySession(preferences.defaultModel)
    );
  }, [sessions, activeSessionId, preferences.defaultModel]);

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

    const fresh = createEmptySession(preferences.defaultModel);
    const next = [fresh, ...sessionsRef.current];
    setSessions(next);
    setActiveSessionId(fresh.id);
    window.setTimeout(() => composerRef.current?.focus(), 20);
  }, [activeStreamId, preferences.defaultModel]);

  // Listen to native Rust Gemini stream events and Tray actions
  useEffect(() => {
    let unlistenStream: (() => void) | undefined;
    let unlistenTray: (() => void) | undefined;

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
      unlistenTray = fn;
    });

    return () => {
      unlistenStream?.();
      unlistenTray?.();
    };
  }, [handleNewSession]);

  // Global in-window shortcuts (Ctrl+N new prompt, Ctrl+, settings)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        handleNewSession();
      } else if ((e.ctrlKey || e.metaKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleNewSession]);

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
      const next = remaining.length > 0 ? remaining : [createEmptySession(preferences.defaultModel)];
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

    const spec = getModelSpec(targetSession.model);
    const thinking =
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
    const updatedSession: Session = {
      ...activeSession,
      title:
        activeSession.messages.length === 0 && activeSession.title === 'Untitled Prompt'
          ? deriveSessionTitle(promptText)
          : activeSession.title,
      updatedAt: now,
      messages: [...nextHistory, modelTurn],
    };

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
          ? { ...m, text: '', thought: '', error: undefined, model: activeSession.model }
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
    setPreferences(nextPrefs);
    const err = await savePreferences(nextPrefs);
    setShortcutError(err ?? null);
  };

  const handleSaveApiKey = async (key: string) => {
    await setApiKey(key);
    setHasApiKey(true);
  };

  const handleClearApiKey = async () => {
    await clearApiKey();
    setHasApiKey(false);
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
          onSelectSession={(id) => {
            if (!activeStreamId) setActiveSessionId(id);
          }}
          onNewSession={handleNewSession}
          onRenameSession={handleRenameSession}
          onDeleteSession={handleDeleteSession}
        />
      )}

      <Workbench
        session={activeSession}
        sidebarCollapsed={preferences.sidebarCollapsed}
        isStreaming={activeStreamId !== null}
        hasApiKey={hasApiKey}
        isDesktop={isDesktop}
        summonShortcut={preferences.summonShortcut}
        onToggleSidebar={handleToggleSidebar}
        onNewSession={handleNewSession}
        onOpenSettings={() => setSettingsOpen(true)}
        onChangeModel={(model) =>
          updateActiveSession((s) => ({ ...s, model, updatedAt: Date.now() }), true)
        }
        onChangeThinkingLevel={(thinkingLevel: ThinkingLevelOption) =>
          updateActiveSession((s) => ({ ...s, thinkingLevel, updatedAt: Date.now() }), true)
        }
        onChangeSystemInstruction={(systemInstruction) =>
          updateActiveSession((s) => ({ ...s, systemInstruction, updatedAt: Date.now() }), true)
        }
        onRenameSession={(title) => handleRenameSession(activeSession.id, title)}
        onSendPrompt={(text) => void handleSendPrompt(text)}
        onStopStreaming={() => void handleStopStreaming()}
        onRetryTurn={(turnId) => void handleRetryTurn(turnId)}
        composerRef={composerRef}
      />

      <SettingsModal
        open={settingsOpen}
        hasApiKey={hasApiKey}
        isDesktop={isDesktop}
        preferences={preferences}
        shortcutError={shortcutError}
        onClose={() => setSettingsOpen(false)}
        onSaveApiKey={handleSaveApiKey}
        onClearApiKey={handleClearApiKey}
        onSavePreferences={handleSavePreferences}
      />
    </div>
  );
}
