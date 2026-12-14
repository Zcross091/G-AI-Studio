import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Box,
  Check,
  CheckCircle2,
  ClipboardCopy,
  Code2,
  FolderOutput,
  Gamepad2,
  Layers,
  Loader2,
  Plug,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Server,
  Shield,
  ShieldCheck,
  Terminal,
  Trash2,
} from 'lucide-react';
import {
  exportBridgeFiles,
  getBridgeTemplates,
  onBridgeExportProgress,
  resetBridgeTemplateOverride,
  saveBridgeTemplateOverride,
  validateBridgeTemplate,
} from '../lib/tauri';
import type {
  BridgeExportProgressEvent,
  BridgeTemplate,
  BridgeValidationResult,
  LatencySample,
  McpPresetKind,
  McpServerConfig,
  McpTestResult,
  McpToolInfo,
  McpTransport,
  ToolPolicyMode,
} from '../types';

interface PluginsMcpViewProps {
  servers: McpServerConfig[];
  isDesktop: boolean;
  onSaveServers: (nextServers: McpServerConfig[]) => Promise<void> | void;
  onTestServer: (server: McpServerConfig) => Promise<McpTestResult>;
  onOpenWorkbench: () => void;
}

function makeCustomServer(): McpServerConfig {
  const id =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `custom-${crypto.randomUUID().slice(0, 8)}`
      : `custom-${Date.now().toString(36)}`;
  return {
    id,
    name: 'Custom MCP Server',
    presetKind: 'custom',
    transport: 'stdio',
    enabled: false,
    url: 'http://127.0.0.1:8080/mcp',
    headers: {},
    command: 'npx',
    args: [],
    env: {},
    cwd: '',
    toolPolicies: {},
    discoveredTools: [],
    lastStatus: 'disconnected',
    lastError: null,
    lastLatencyMs: null,
    latencyHistory: [],
    discovering: false,
    timeoutSecs: 30,
  };
}

function LatencySparkline({ history }: { history: LatencySample[] }) {
  if (history.length === 0) return null;
  const W = 96;
  const H = 20;
  const PAD = 2;
  const points = history.slice(-16);
  const max = Math.max(...points.map((p) => p.latencyMs), 1);
  const stepX = points.length > 1 ? (W - PAD * 2) / (points.length - 1) : 0;
  const coords = points.map((p, i) => {
    const x = PAD + i * stepX;
    const y = PAD + (H - PAD * 2) * (1 - p.latencyMs / max);
    return { x, y, ok: p.ok, latencyMs: p.latencyMs };
  });
  const path = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const last = coords[coords.length - 1];
  return (
    <svg
      width={W}
      height={H}
      viewBox={`0 0 ${W} ${H}`}
      aria-label={`Latency history: ${points.length} samples, latest ${last?.ok ? 'ok' : 'error'} · ${last?.latencyMs ?? 0}ms`}
      role="img"
      className="shrink-0"
    >
      <path d={path} fill="none" stroke={last?.ok ? '#16A34A' : '#DC2626'} strokeWidth="1.25" strokeLinejoin="round" strokeLinecap="round" opacity="0.8" />
      {coords.map((c, i) => (
        <circle key={i} cx={c.x} cy={c.y} r="1.6" fill={c.ok ? '#16A34A' : '#DC2626'} />
      ))}
    </svg>
  );
}

function parseCommandArgs(raw: string): string[] {
  const args: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;

  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current.length > 0) {
        args.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (current.length > 0) {
    args.push(current);
  }
  return args;
}

function formatCommandArgs(args: string[]): string {
  return args
    .map((arg) => (/\s/.test(arg) ? `"${arg.replace(/"/g, '\\"')}"` : arg))
    .join(' ');
}

function renderPresetIcon(kind: McpPresetKind) {
  switch (kind) {
    case 'roblox':
      return <Box className="w-4 h-4 text-[#4F8BFF] shrink-0" />;
    case 'godot':
      return <Gamepad2 className="w-4 h-4 text-[#60A5FA] shrink-0" />;
    case 'unity':
      return <Layers className="w-4 h-4 text-[#93C5FD] shrink-0" />;
    case 'unreal':
      return <Code2 className="w-4 h-4 text-[#A5B4FC] shrink-0" />;
    default:
      return <Server className="w-4 h-4 text-[#9CA3AF] shrink-0" />;
  }
}

export const PluginsMcpView: React.FC<PluginsMcpViewProps> = ({
  servers,
  isDesktop,
  onSaveServers,
  onTestServer,
  onOpenWorkbench,
}) => {
  const [selectedId, setSelectedId] = useState<string>(() => servers[0]?.id ?? '');
  const [templates, setTemplates] = useState<BridgeTemplate[]>([]);
  const [testingId, setTestingId] = useState<string | null>(null);
  const [lastProbeResult, setLastProbeResult] = useState<Record<string, McpTestResult>>({});
  const [targetDirs, setTargetDirs] = useState<Record<string, string>>({});
  const [selectedFileIdx, setSelectedFileIdx] = useState<number>(0);
  const [codePreviewOpen, setCodePreviewOpen] = useState<boolean>(false);
  const [exportStatus, setExportStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [exporting, setExporting] = useState<boolean>(false);
  const [openFolderAfterExport, setOpenFolderAfterExport] = useState<boolean>(true);
  const [exportProgress, setExportProgress] = useState<BridgeExportProgressEvent | null>(null);
  const [templateDraft, setTemplateDraft] = useState<string>('');
  const [savingTemplate, setSavingTemplate] = useState<boolean>(false);
  const [validationResult, setValidationResult] = useState<BridgeValidationResult | null>(null);
  const [copiedBridge, setCopiedBridge] = useState<boolean>(false);

  // Editable draft fields synced to selected server
  const selectedServer = useMemo(
    () => servers.find((s) => s.id === selectedId) ?? servers[0] ?? null,
    [servers, selectedId],
  );

  const [draftName, setDraftName] = useState('');
  const [draftUrl, setDraftUrl] = useState('');
  const [draftTimeoutSecs, setDraftTimeoutSecs] = useState('30');
  const [draftCommand, setDraftCommand] = useState('');
  const [draftArgs, setDraftArgs] = useState('');
  const [draftCwd, setDraftCwd] = useState('');
  const [newKeyInput, setNewKeyInput] = useState('');
  const [newValInput, setNewValInput] = useState('');

  useEffect(() => {
    let unlisten: (() => void) | undefined;
    void onBridgeExportProgress((evt) => {
      setExportProgress(evt);
    }).then((fn) => {
      unlisten = fn;
    });
    return () => {
      unlisten?.();
    };
  }, []);

  useEffect(() => {
    void getBridgeTemplates()
      .then((list) => {
        setTemplates(list);
        setTargetDirs((prev) => {
          const next = { ...prev };
          for (const tpl of list) {
            if (!(tpl.presetKind in next)) {
              next[tpl.presetKind] = tpl.suggestedTargetDir;
            }
          }
          return next;
        });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedServer) return;
    setDraftName(selectedServer.name);
    setDraftUrl(selectedServer.url);
    setDraftTimeoutSecs(String(selectedServer.timeoutSecs ?? 30));
    setDraftCommand(selectedServer.command);
    setDraftArgs(formatCommandArgs(selectedServer.args));
    setDraftCwd(selectedServer.cwd);
    setNewKeyInput('');
    setNewValInput('');
    setSelectedFileIdx(0);
    setExportStatus(null);
    setExportProgress(null);
    setValidationResult(null);
  }, [selectedServer?.id]);

  // Keep draft aligned if servers array resets
  useEffect(() => {
    if (servers.length > 0 && !servers.some((s) => s.id === selectedId)) {
      setSelectedId(servers[0].id);
    }
  }, [servers, selectedId]);

  const activeTemplate = useMemo(() => {
    if (!selectedServer || selectedServer.presetKind === 'custom') return null;
    return templates.find((t) => t.presetKind === selectedServer.presetKind) ?? null;
  }, [selectedServer, templates]);

  const activeTemplateFile = useMemo(() => {
    if (!activeTemplate) return null;
    return activeTemplate.files[selectedFileIdx] ?? activeTemplate.files[0] ?? null;
  }, [activeTemplate, selectedFileIdx]);

  useEffect(() => {
    setTemplateDraft(activeTemplateFile?.content ?? '');
    setValidationResult(null);
  }, [activeTemplate?.presetKind, activeTemplateFile?.relativePath, activeTemplateFile?.content]);

  const enginePresets = useMemo(
    () => servers.filter((s) => s.presetKind !== 'custom'),
    [servers],
  );
  const customServers = useMemo(
    () => servers.filter((s) => s.presetKind === 'custom'),
    [servers],
  );

  const updateServer = (id: string, patch: Partial<McpServerConfig>, persist = true) => {
    const next = servers.map((srv) => (srv.id === id ? { ...srv, ...patch } : srv));
    if (persist) {
      void onSaveServers(next);
    }
  };

  const buildMergedSelected = (): McpServerConfig | null => {
    if (!selectedServer) return null;
    const parsedTimeout = Number.parseInt(draftTimeoutSecs, 10);
    const timeoutSecs = Number.isFinite(parsedTimeout)
      ? Math.min(300, Math.max(5, parsedTimeout))
      : (selectedServer.timeoutSecs ?? 30);
    return {
      ...selectedServer,
      name: draftName.trim() || selectedServer.name,
      url: draftUrl.trim(),
      command: draftCommand.trim(),
      args: parseCommandArgs(draftArgs),
      cwd: draftCwd.trim(),
      timeoutSecs,
    };
  };

  const commitDraftFields = () => {
    const merged = buildMergedSelected();
    if (!merged) return;
    const changed =
      merged.name !== selectedServer?.name ||
      merged.url !== selectedServer?.url ||
      merged.command !== selectedServer?.command ||
      merged.cwd !== selectedServer?.cwd ||
      merged.timeoutSecs !== (selectedServer?.timeoutSecs ?? 30) ||
      formatCommandArgs(merged.args) !== formatCommandArgs(selectedServer?.args ?? []);
    if (changed) {
      updateServer(merged.id, merged, true);
    }
  };

  const handleToggleEnabled = (srv: McpServerConfig) => {
    const base = srv.id === selectedServer?.id ? buildMergedSelected() ?? srv : srv;
    const updated: McpServerConfig = { ...base, enabled: !base.enabled };
    const next = servers.map((s) => (s.id === updated.id ? updated : s));
    void onSaveServers(next);
  };

  const handleTransportChange = (transport: McpTransport) => {
    if (!selectedServer) return;
    const merged = buildMergedSelected() ?? selectedServer;
    const updated: McpServerConfig = { ...merged, transport };
    const next = servers.map((s) => (s.id === updated.id ? updated : s));
    void onSaveServers(next);
  };

  const handleAddCustomServer = () => {
    const fresh = makeCustomServer();
    const next = [...servers, fresh];
    void onSaveServers(next);
    setSelectedId(fresh.id);
  };

  const handleDeleteCustomServer = (id: string) => {
    const remaining = servers.filter((s) => s.id !== id);
    void onSaveServers(remaining);
    if (selectedId === id) {
      setSelectedId(remaining[0]?.id ?? '');
    }
  };

  const handleTestConnection = async () => {
    const candidate = buildMergedSelected();
    if (!candidate) return;

    // Persist any unsaved draft edits before probing
    const withEdits = servers.map((s) => (s.id === candidate.id ? candidate : s));
    await onSaveServers(withEdits);

    setTestingId(candidate.id);
    try {
      const result = await onTestServer(candidate);
      setLastProbeResult((prev) => ({ ...prev, [candidate.id]: result }));

      const refreshed = withEdits.map((s) =>
        s.id === candidate.id
          ? {
              ...s,
              discoveredTools: result.ok ? result.tools : s.discoveredTools,
              lastStatus: result.ok ? ('connected' as const) : ('error' as const),
              lastError: result.ok ? null : (result.error ?? 'Connection probe failed.'),
              lastLatencyMs: result.latencyMs,
              discovering: false,
              latencyHistory: [
                ...s.latencyHistory,
                { at: Date.now(), latencyMs: result.latencyMs, ok: result.ok },
              ].slice(-50),
            }
          : s,
      );
      await onSaveServers(refreshed);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Connection test failed.';
      setLastProbeResult((prev) => ({
        ...prev,
        [candidate.id]: {
          ok: false,
          latencyMs: 0,
          tools: [],
          error: message,
        },
      }));
    } finally {
      setTestingId(null);
    }
  };

  const handleAddKeyVal = () => {
    if (!selectedServer) return;
    const k = newKeyInput.trim();
    if (!k) return;
    const merged = buildMergedSelected() ?? selectedServer;
    if (merged.transport === 'http') {
      const updated = {
        ...merged,
        headers: { ...merged.headers, [k]: newValInput },
      };
      void onSaveServers(servers.map((s) => (s.id === updated.id ? updated : s)));
    } else {
      const updated = {
        ...merged,
        env: { ...merged.env, [k]: newValInput },
      };
      void onSaveServers(servers.map((s) => (s.id === updated.id ? updated : s)));
    }
    setNewKeyInput('');
    setNewValInput('');
  };

  const handleRemoveKeyVal = (key: string) => {
    if (!selectedServer) return;
    const merged = buildMergedSelected() ?? selectedServer;
    if (merged.transport === 'http') {
      const nextHeaders = { ...merged.headers };
      delete nextHeaders[key];
      const updated = { ...merged, headers: nextHeaders };
      void onSaveServers(servers.map((s) => (s.id === updated.id ? updated : s)));
    } else {
      const nextEnv = { ...merged.env };
      delete nextEnv[key];
      const updated = { ...merged, env: nextEnv };
      void onSaveServers(servers.map((s) => (s.id === updated.id ? updated : s)));
    }
  };

  const handleSetToolPolicy = (toolName: string, mode: 'default' | ToolPolicyMode) => {
    if (!selectedServer) return;
    const nextPolicies = { ...selectedServer.toolPolicies };
    if (mode === 'default') {
      delete nextPolicies[toolName];
    } else {
      nextPolicies[toolName] = mode;
    }
    updateServer(selectedServer.id, { toolPolicies: nextPolicies }, true);
  };

  const templateDirty =
    activeTemplateFile !== null && templateDraft !== activeTemplateFile.content;

  const handleSaveTemplateOverride = async () => {
    if (!activeTemplate || !activeTemplateFile) return;
    setSavingTemplate(true);
    try {
      const candidateFiles = activeTemplate.files.map((f) =>
        f.relativePath === activeTemplateFile.relativePath
          ? { ...f, content: templateDraft }
          : f,
      );
      const validation = await validateBridgeTemplate(candidateFiles);
      setValidationResult(validation);
      const updated = await saveBridgeTemplateOverride(
        activeTemplate.presetKind,
        activeTemplateFile.relativePath,
        templateDraft,
      );
      setTemplates((prev) =>
        prev.map((t) => (t.presetKind === updated.presetKind ? updated : t)),
      );
    } catch (err) {
      setExportStatus({
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to save template override.',
      });
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleResetTemplateOverride = async () => {
    if (!activeTemplate || !activeTemplateFile) return;
    setSavingTemplate(true);
    try {
      const updated = await resetBridgeTemplateOverride(
        activeTemplate.presetKind,
        activeTemplateFile.relativePath,
      );
      setTemplates((prev) =>
        prev.map((t) => (t.presetKind === updated.presetKind ? updated : t)),
      );
      setValidationResult(null);
    } catch (err) {
      setExportStatus({
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to reset template override.',
      });
    } finally {
      setSavingTemplate(false);
    }
  };

  const handleValidateTemplate = async () => {
    if (!activeTemplate || !activeTemplateFile) return;
    const candidateFiles = activeTemplate.files.map((f) =>
      f.relativePath === activeTemplateFile.relativePath
        ? { ...f, content: templateDraft }
        : f,
    );
    const res = await validateBridgeTemplate(candidateFiles);
    setValidationResult(res);
  };

  const handleExportBridge = async () => {
    if (!activeTemplate || !selectedServer) return;
    const dir = (targetDirs[activeTemplate.presetKind] ?? '').trim();
    if (!dir) {
      setExportStatus({
        ok: false,
        message: 'Enter the target project or Plugins folder path first.',
      });
      return;
    }

    setExporting(true);
    setExportStatus(null);
    setExportProgress(null);
    try {
      // Save unsaved draft override automatically before exporting
      if (templateDirty && activeTemplateFile) {
        const updated = await saveBridgeTemplateOverride(
          activeTemplate.presetKind,
          activeTemplateFile.relativePath,
          templateDraft,
        );
        setTemplates((prev) =>
          prev.map((t) => (t.presetKind === updated.presetKind ? updated : t)),
        );
      }

      const result = await exportBridgeFiles(
        activeTemplate.presetKind,
        dir,
        openFolderAfterExport,
      );
      setValidationResult(result.validation);
      setExportStatus({
        ok: true,
        message: `Exported ${result.written.length} file${result.written.length === 1 ? '' : 's'}: ${result.written.join(', ')}${result.openedFolder ? ' (opened folder)' : ''}`,
      });
    } catch (err) {
      setExportStatus({
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to export bridge files.',
      });
    } finally {
      setExporting(false);
    }
  };

  const handleCopyBridgeFile = () => {
    if (!activeTemplateFile) return;
    void navigator.clipboard.writeText(templateDraft || activeTemplateFile.content).then(() => {
      setCopiedBridge(true);
      window.setTimeout(() => setCopiedBridge(false), 1800);
    });
  };

  const probe = selectedServer ? lastProbeResult[selectedServer.id] : undefined;
  const activeKeyValMap =
    selectedServer?.transport === 'http' ? selectedServer.headers : selectedServer?.env ?? {};
  const enabledCount = servers.filter((s) => s.enabled).length;
  const totalToolsCount = servers
    .filter((s) => s.enabled)
    .reduce((acc, s) => acc + s.discoveredTools.length, 0);

  const renderServerRow = (srv: McpServerConfig) => {
    const isSelected = selectedServer?.id === srv.id;
    const toolCount = srv.discoveredTools.length;
    let statusDot = 'bg-[#6B7280]';
    let statusLabel = srv.enabled ? 'Enabled · Untested' : 'Disabled';
    if (srv.discovering) {
      statusDot = 'bg-[#F59E0B] animate-pulse';
      statusLabel = 'Discovering...';
    } else if (srv.lastStatus === 'connected') {
      statusDot = srv.enabled ? 'bg-[#16A34A]' : 'bg-[#6B7280]';
      statusLabel = srv.enabled
        ? `Connected · ${toolCount} tool${toolCount === 1 ? '' : 's'}`
        : `Ready · ${toolCount} tool${toolCount === 1 ? '' : 's'}`;
    } else if (srv.lastStatus === 'error') {
      statusDot = 'bg-[#DC2626]';
      statusLabel = 'Connection error';
    }

    return (
      <div
        key={srv.id}
        className={`group rounded-lg border transition-colors ${
          isSelected
            ? 'border-[#4F8BFF] bg-[#181C24]'
            : 'border-[#232834] bg-[#0B0D11] hover:border-[#344056]'
        }`}
      >
        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
          <button
            type="button"
            onClick={() => setSelectedId(srv.id)}
            className="flex-1 min-w-0 flex items-start gap-2.5 text-left cursor-pointer"
          >
            <div className="mt-0.5">{renderPresetIcon(srv.presetKind)}</div>
            <div className="min-w-0 flex-1">
              <div className="text-xs font-semibold text-white truncate">{srv.name}</div>
              <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#9CA3AF] truncate tabular-nums">
                <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusDot}`} />
                <span className="truncate">{statusLabel}</span>
              </div>
            </div>
            {srv.latencyHistory.length > 0 && (
              <div className="shrink-0 flex items-center">
                <LatencySparkline history={srv.latencyHistory} />
              </div>
            )}
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={srv.enabled}
            aria-label={`Enable ${srv.name}`}
            onClick={() => handleToggleEnabled(srv)}
            className={`w-8 h-4.5 rounded-full transition-colors p-0.5 shrink-0 cursor-pointer ${
              srv.enabled ? 'bg-[#4F8BFF]' : 'bg-[#232834]'
            }`}
          >
            <span
              className={`block w-3.5 h-3.5 rounded-full bg-white transition-transform ${
                srv.enabled ? 'translate-x-3.5' : 'translate-x-0'
              }`}
            />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[#0B0D11]">
      {/* Sub-header summary strip */}
      <div className="h-11 shrink-0 px-4 border-b border-[#232834] bg-[#12151B] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Plug className="w-4 h-4 text-[#4F8BFF] shrink-0" />
          <span className="text-xs font-semibold text-white truncate">
            Game Engine Bridges &amp; MCP Servers
          </span>
          <span className="hidden md:inline font-mono text-[11px] text-[#9CA3AF] tabular-nums">
            {enabledCount} active · {totalToolsCount} discovered tools
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenWorkbench}
          className="h-7 px-2.5 inline-flex items-center gap-1.5 rounded-md border border-[#232834] bg-[#0B0D11] hover:border-[#4F8BFF] text-xs text-[#E5E7EB] hover:text-white transition-colors cursor-pointer shrink-0"
        >
          <Terminal className="w-3.5 h-3.5 text-[#4F8BFF]" />
          <span>Back to API Workbench</span>
        </button>
      </div>

      {/* Master-Detail Workspace */}
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row">
        {/* Left Directory */}
        <aside className="w-full lg:w-72 shrink-0 border-b lg:border-b-0 lg:border-r border-[#232834] bg-[#12151B] p-3 overflow-y-auto space-y-5">
          <div className="space-y-2">
            <div className="px-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#6B7280]">
              Game Engine Presets
            </div>
            <div className="space-y-1.5">{enginePresets.map(renderServerRow)}</div>
          </div>

          <div className="space-y-2">
            <div className="px-1 flex items-center justify-between">
              <span className="text-[10.5px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Custom MCP Servers
              </span>
              <button
                type="button"
                onClick={handleAddCustomServer}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-[#4F8BFF] hover:text-[#6BA0FF] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Custom</span>
              </button>
            </div>

            {customServers.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#232834] p-3 text-[11px] text-[#6B7280]">
                Add any local stdio (`npx`, `uvx`, `.exe`) or HTTP/SSE MCP server.
              </div>
            ) : (
              <div className="space-y-1.5">{customServers.map(renderServerRow)}</div>
            )}
          </div>
        </aside>

        {/* Right Detail Inspector */}
        <main className="flex-1 min-h-0 overflow-y-auto p-5">
          {!selectedServer ? (
            <div className="max-w-2xl mx-auto py-12 text-center text-xs text-[#9CA3AF]">
              Select a game engine bridge or add a custom MCP server to configure its connection.
            </div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-5">
              {/* Server Header & Actions */}
              <div className="rounded-xl border border-[#232834] bg-[#12151B] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg border border-[#232834] bg-[#0B0D11] flex items-center justify-center shrink-0">
                    {renderPresetIcon(selectedServer.presetKind)}
                  </div>
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center gap-2">
                      {selectedServer.presetKind === 'custom' ? (
                        <input
                          type="text"
                          value={draftName}
                          onChange={(e) => setDraftName(e.target.value)}
                          onBlur={commitDraftFields}
                          aria-label="Custom Server Name"
                          className="h-7 px-2 rounded bg-[#0B0D11] border border-[#232834] focus:border-[#4F8BFF] text-sm font-semibold text-white focus:outline-none"
                        />
                      ) : (
                        <h2 className="font-display text-base font-semibold text-white truncate">
                          {selectedServer.name}
                        </h2>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono text-[#9CA3AF] tabular-nums">
                      <span>{selectedServer.transport === 'http' ? 'HTTP / Local Bridge' : 'Stdio Process'}</span>
                      <span>·</span>
                      <span>
                        {selectedServer.enabled
                          ? 'Exposed to API Workbench'
                          : 'Paused (toggle switch to expose tools)'}
                      </span>
                      {typeof selectedServer.lastLatencyMs === 'number' &&
                        selectedServer.lastStatus === 'connected' && (
                          <>
                            <span>·</span>
                            <span className="text-[#16A34A]">{selectedServer.lastLatencyMs}ms</span>
                          </>
                        )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleTestConnection()}
                    disabled={testingId === selectedServer.id}
                    className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#4F8BFF] hover:bg-[#6BA0FF] disabled:opacity-50 text-xs font-medium text-white transition-colors cursor-pointer"
                  >
                    {testingId === selectedServer.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3.5 h-3.5" />
                    )}
                    <span>{testingId === selectedServer.id ? 'Testing...' : 'Test Connection'}</span>
                  </button>

                  {selectedServer.presetKind === 'custom' && (
                    <button
                      type="button"
                      onClick={() => handleDeleteCustomServer(selectedServer.id)}
                      title="Delete custom MCP server"
                      aria-label="Delete custom MCP server"
                      className="w-8 h-8 inline-flex items-center justify-center rounded-lg border border-[#232834] bg-[#0B0D11] text-[#9CA3AF] hover:text-[#FCA5A5] hover:border-[#DC2626]/50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Latest Connection Probe Status */}
              {(probe || selectedServer.lastStatus === 'error') && (
                <div
                  className={`rounded-xl border p-3.5 space-y-2 ${
                    probe
                      ? probe.ok
                        ? 'border-[#16A34A]/50 bg-[#16A34A]/10'
                        : 'border-[#DC2626]/50 bg-[#DC2626]/10'
                      : 'border-[#DC2626]/50 bg-[#DC2626]/10'
                  }`}
                >
                  <div className="flex items-start gap-2.5 text-xs">
                    {probe?.ok ? (
                      <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="font-medium text-white">
                        {probe?.ok
                          ? `Connected${probe.serverInfo ? ` to ${probe.serverInfo}` : ''} · ${probe.tools.length} tools (${probe.latencyMs}ms)`
                          : probe?.error || selectedServer.lastError || 'Connection check failed.'}
                      </div>
                      {probe?.stderrTail && (
                        <pre className="mt-1.5 p-2 rounded bg-[#0B0D11] border border-[#232834] text-[11px] font-mono text-[#FCA5A5] overflow-x-auto whitespace-pre-wrap">
                          {probe.stderrTail}
                        </pre>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Transport & Endpoint / Command Form */}
              <section className="rounded-xl border border-[#232834] bg-[#12151B] p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-semibold text-white">Connection Transport</h3>
                    <p className="text-[11px] text-[#9CA3AF]">
                      Connect to a local or remote HTTP/SSE MCP endpoint, or spawn a local stdio process.
                    </p>
                  </div>

                  <div className="inline-flex rounded-md border border-[#232834] bg-[#0B0D11] p-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleTransportChange('http')}
                      className={`h-7 px-2.5 rounded text-[11px] font-medium cursor-pointer ${
                        selectedServer.transport === 'http'
                          ? 'bg-[#181C24] text-white'
                          : 'text-[#9CA3AF] hover:text-white'
                      }`}
                    >
                      HTTP Bridge
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTransportChange('stdio')}
                      className={`h-7 px-2.5 rounded text-[11px] font-medium cursor-pointer ${
                        selectedServer.transport === 'stdio'
                          ? 'bg-[#181C24] text-white'
                          : 'text-[#9CA3AF] hover:text-white'
                      }`}
                    >
                      Stdio Process
                    </button>
                  </div>
                </div>

                {selectedServer.transport === 'http' ? (
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div className="sm:col-span-3">
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <label className="block text-[11px] font-medium text-[#9CA3AF]">
                          MCP Endpoint URL
                        </label>
                        {(() => {
                          try {
                            const u = new URL(draftUrl.trim());
                            const isLocal =
                              u.hostname === '127.0.0.1' ||
                              u.hostname === 'localhost' ||
                              u.hostname === '::1' ||
                              u.hostname === '[::1]';
                            if (isLocal) {
                              return (
                                <span className="text-[10px] font-mono text-[#9CA3AF]">
                                  Localhost
                                </span>
                              );
                            }
                            return u.protocol === 'https:' ? (
                              <span className="text-[10px] font-mono text-[#16A34A]">
                                Remote HTTPS
                              </span>
                            ) : (
                              <span className="text-[10px] font-mono text-[#FBBF24]">
                                Remote HTTP (unencrypted)
                              </span>
                            );
                          } catch {
                            return null;
                          }
                        })()}
                      </div>
                      <input
                        type="text"
                        value={draftUrl}
                        onChange={(e) => setDraftUrl(e.target.value)}
                        onBlur={commitDraftFields}
                        placeholder="https://mcp.example.com/mcp or http://127.0.0.1:6505/mcp"
                        className="w-full h-8 px-2.5 rounded-lg bg-[#0B0D11] border border-[#232834] focus:border-[#4F8BFF] font-mono text-xs text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                        Timeout (sec)
                      </label>
                      <input
                        type="number"
                        min={5}
                        max={300}
                        value={draftTimeoutSecs}
                        onChange={(e) => setDraftTimeoutSecs(e.target.value)}
                        onBlur={commitDraftFields}
                        aria-label="Request Timeout Seconds"
                        className="w-full h-8 px-2.5 rounded-lg bg-[#0B0D11] border border-[#232834] focus:border-[#4F8BFF] font-mono text-xs text-white focus:outline-none"
                      />
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                        Command / Executable
                      </label>
                      <input
                        type="text"
                        value={draftCommand}
                        onChange={(e) => setDraftCommand(e.target.value)}
                        onBlur={commitDraftFields}
                        placeholder="npx, uvx, python, or C:\\path\\server.exe"
                        className="w-full h-8 px-2.5 rounded-lg bg-[#0B0D11] border border-[#232834] focus:border-[#4F8BFF] font-mono text-xs text-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                        Working Directory (optional)
                      </label>
                      <input
                        type="text"
                        value={draftCwd}
                        onChange={(e) => setDraftCwd(e.target.value)}
                        onBlur={commitDraftFields}
                        placeholder="C:\\Projects\\MyGame"
                        className="w-full h-8 px-2.5 rounded-lg bg-[#0B0D11] border border-[#232834] focus:border-[#4F8BFF] font-mono text-xs text-white focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-4 gap-3">
                      <div className="sm:col-span-3">
                        <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                          Arguments
                        </label>
                        <input
                          type="text"
                          value={draftArgs}
                          onChange={(e) => setDraftArgs(e.target.value)}
                          onBlur={commitDraftFields}
                          placeholder="-y @modelcontextprotocol/server-filesystem C:\\Projects\\MyGame"
                          className="w-full h-8 px-2.5 rounded-lg bg-[#0B0D11] border border-[#232834] focus:border-[#4F8BFF] font-mono text-xs text-white focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-[#9CA3AF] mb-1">
                          Timeout (sec)
                        </label>
                        <input
                          type="number"
                          min={5}
                          max={300}
                          value={draftTimeoutSecs}
                          onChange={(e) => setDraftTimeoutSecs(e.target.value)}
                          onBlur={commitDraftFields}
                          aria-label="Request Timeout Seconds"
                          className="w-full h-8 px-2.5 rounded-lg bg-[#0B0D11] border border-[#232834] focus:border-[#4F8BFF] font-mono text-xs text-white focus:outline-none"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {/* Headers (HTTP) or Env Vars (Stdio) */}
                <div className="pt-2 border-t border-[#232834] space-y-2">
                  <div className="text-[11px] font-medium text-[#9CA3AF]">
                    {selectedServer.transport === 'http'
                      ? 'Optional HTTP Headers'
                      : 'Environment Variables'}
                  </div>

                  {Object.entries(activeKeyValMap).length > 0 && (
                    <div className="space-y-1.5">
                      {Object.entries(activeKeyValMap).map(([k, v]) => (
                        <div
                          key={k}
                          className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded bg-[#0B0D11] border border-[#232834] text-xs font-mono"
                        >
                          <span className="text-[#93C5FD] truncate">
                            {k} = <span className="text-[#D1D5DB]">{v}</span>
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRemoveKeyVal(k)}
                            className="text-[#6B7280] hover:text-[#FCA5A5] cursor-pointer shrink-0"
                            aria-label={`Remove ${k}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={newKeyInput}
                      onChange={(e) => setNewKeyInput(e.target.value)}
                      placeholder={
                        selectedServer.transport === 'http' ? 'Header name' : 'ENV_VAR_NAME'
                      }
                      className="flex-1 h-8 px-2.5 rounded-lg bg-[#0B0D11] border border-[#232834] focus:border-[#4F8BFF] font-mono text-xs text-white focus:outline-none"
                    />
                    <input
                      type="text"
                      value={newValInput}
                      onChange={(e) => setNewValInput(e.target.value)}
                      placeholder="Value"
                      className="flex-1 h-8 px-2.5 rounded-lg bg-[#0B0D11] border border-[#232834] focus:border-[#4F8BFF] font-mono text-xs text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleAddKeyVal}
                      disabled={!newKeyInput.trim()}
                      className="h-8 px-3 rounded-lg border border-[#232834] bg-[#181C24] hover:border-[#4F8BFF] disabled:opacity-40 text-xs text-white cursor-pointer shrink-0"
                    >
                      Add
                    </button>
                  </div>
                </div>
              </section>

              {/* Companion Engine Bridge Template Exporter */}
              {activeTemplate && (
                <section className="rounded-xl border border-[#232834] bg-[#12151B] p-4 space-y-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                    <div className="space-y-1">
                      <h3 className="text-xs font-semibold text-white">
                        {activeTemplate.engineName} Companion Bridge Setup
                      </h3>
                      <p className="text-xs text-[#9CA3AF] leading-relaxed">
                        {activeTemplate.installHint}
                      </p>
                    </div>
                    <span className="font-mono text-[11px] text-[#6B7280] shrink-0 tabular-nums">
                      Port {activeTemplate.defaultPort}
                    </span>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={targetDirs[activeTemplate.presetKind] ?? ''}
                      onChange={(e) =>
                        setTargetDirs((prev) => ({
                          ...prev,
                          [activeTemplate.presetKind]: e.target.value,
                        }))
                      }
                      placeholder={
                        activeTemplate.suggestedTargetDir ||
                        `Path to your ${activeTemplate.engineName} project folder`
                      }
                      aria-label="Target Project Folder"
                      className="flex-1 h-8 px-2.5 rounded-lg bg-[#0B0D11] border border-[#232834] focus:border-[#4F8BFF] font-mono text-xs text-white focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleExportBridge()}
                      disabled={exporting || !isDesktop}
                      title={
                        isDesktop
                          ? 'Write companion plugin files directly into your project folder'
                          : 'Exporting files to disk runs inside the Windows desktop app'
                      }
                      className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg bg-[#181C24] border border-[#2A364F] hover:border-[#4F8BFF] disabled:opacity-40 text-xs font-medium text-white cursor-pointer shrink-0"
                    >
                      {exporting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <FolderOutput className="w-3.5 h-3.5 text-[#4F8BFF]" />
                      )}
                      <span>Export Bridge Files</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyBridgeFile}
                      className="h-8 px-3 inline-flex items-center gap-1.5 rounded-lg border border-[#232834] bg-[#0B0D11] hover:border-[#4F8BFF] text-xs text-[#D1D5DB] hover:text-white cursor-pointer shrink-0"
                    >
                      {copiedBridge ? (
                        <Check className="w-3.5 h-3.5 text-[#16A34A]" />
                      ) : (
                        <ClipboardCopy className="w-3.5 h-3.5 text-[#4F8BFF]" />
                      )}
                      <span>{copiedBridge ? 'Copied' : 'Copy Script'}</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <label className="inline-flex items-center gap-2 text-[#9CA3AF] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={openFolderAfterExport}
                        onChange={(e) => setOpenFolderAfterExport(e.target.checked)}
                        className="w-3.5 h-3.5 accent-[#4F8BFF] cursor-pointer"
                      />
                      <span>Open folder after export</span>
                    </label>
                    {activeTemplate.hasOverrides && (
                      <span className="font-mono text-[10.5px] px-2 py-0.5 rounded bg-[#4F8BFF]/15 text-[#93C5FD] border border-[#4F8BFF]/40">
                        Custom Override Active
                      </span>
                    )}
                  </div>

                  {exporting && exportProgress && (
                    <div className="rounded-lg border border-[#2A364F] bg-[#0B0D11] px-3 py-2 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px] font-mono text-[#93C5FD]">
                        <span className="truncate">
                          {exportProgress.status}: {exportProgress.relativePath || activeTemplate.engineName}
                        </span>
                        <span className="tabular-nums shrink-0">
                          {exportProgress.index}/{exportProgress.total}
                        </span>
                      </div>
                      <div className="h-1 w-full rounded-full bg-[#181C24] overflow-hidden">
                        <div
                          className="h-full bg-[#4F8BFF] transition-all duration-150"
                          style={{
                            width: `${exportProgress.total > 0 ? Math.round((exportProgress.index / exportProgress.total) * 100) : 0}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}

                  {exportStatus && (
                    <div
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        exportStatus.ok
                          ? 'border-[#16A34A]/50 bg-[#16A34A]/10 text-[#BBF7D0]'
                          : 'border-[#DC2626]/50 bg-[#DC2626]/10 text-[#FCA5A5]'
                      }`}
                    >
                      {exportStatus.message}
                    </div>
                  )}

                  {/* Bridge File Tabs + Editable Template Inspector */}
                  <div className="rounded-lg border border-[#232834] bg-[#0B0D11] overflow-hidden">
                    <div className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 border-b border-[#232834]/70">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {activeTemplate.files.map((file, idx) => (
                          <button
                            key={file.relativePath}
                            type="button"
                            onClick={() => {
                              setSelectedFileIdx(idx);
                              setCodePreviewOpen(true);
                            }}
                            className={`px-2 py-1 rounded text-[11px] font-mono cursor-pointer inline-flex items-center gap-1.5 ${
                              idx === selectedFileIdx && codePreviewOpen
                                ? 'bg-[#181C24] text-white border border-[#2A3140]'
                                : 'text-[#9CA3AF] hover:text-white'
                            }`}
                          >
                            <span>{file.relativePath}</span>
                            {file.isOverridden && (
                              <span
                                className="w-1.5 h-1.5 rounded-full bg-[#4F8BFF]"
                                title="Overridden template"
                              />
                            )}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setCodePreviewOpen((o) => !o)}
                        className="text-[11px] text-[#4F8BFF] hover:text-[#6BA0FF] cursor-pointer shrink-0"
                      >
                        {codePreviewOpen ? 'Hide Editor' : 'Inspect / Edit Source'}
                      </button>
                    </div>
                    {codePreviewOpen && activeTemplateFile && (
                      <div className="p-3 space-y-2.5">
                        <textarea
                          value={templateDraft}
                          onChange={(e) => {
                            setTemplateDraft(e.target.value);
                            setValidationResult(null);
                          }}
                          spellCheck={false}
                          rows={12}
                          aria-label={`Edit ${activeTemplateFile.relativePath}`}
                          className="w-full p-2.5 rounded-md bg-[#12151B] border border-[#232834] focus:border-[#4F8BFF] font-mono text-[11px] leading-relaxed text-[#E5E7EB] focus:outline-none resize-y"
                        />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleSaveTemplateOverride()}
                              disabled={savingTemplate || !templateDirty}
                              className="h-7 px-2.5 inline-flex items-center gap-1 rounded bg-[#4F8BFF] hover:bg-[#6BA0FF] disabled:opacity-40 text-[11px] font-medium text-white cursor-pointer"
                            >
                              <Save className="w-3 h-3" />
                              <span>Save Override</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleValidateTemplate()}
                              className="h-7 px-2.5 inline-flex items-center gap-1 rounded border border-[#232834] bg-[#181C24] hover:border-[#4F8BFF] text-[11px] text-[#E5E7EB] cursor-pointer"
                            >
                              <ShieldCheck className="w-3 h-3 text-[#16A34A]" />
                              <span>Validate Syntax</span>
                            </button>
                            {(activeTemplateFile.isOverridden || templateDirty) && (
                              <button
                                type="button"
                                onClick={() => {
                                  if (activeTemplateFile.isOverridden) {
                                    void handleResetTemplateOverride();
                                  } else {
                                    setTemplateDraft(activeTemplateFile.content);
                                    setValidationResult(null);
                                  }
                                }}
                                disabled={savingTemplate}
                                className="h-7 px-2.5 inline-flex items-center gap-1 rounded border border-[#232834] bg-[#181C24] hover:border-[#DC2626]/60 text-[11px] text-[#9CA3AF] hover:text-[#FCA5A5] cursor-pointer"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Reset to Default</span>
                              </button>
                            )}
                          </div>
                          {templateDirty && (
                            <span className="text-[11px] font-mono text-[#FBBF24]">
                              Unsaved edits
                            </span>
                          )}
                        </div>

                        {validationResult && (
                          <div
                            className={`rounded-md border px-2.5 py-2 text-[11px] space-y-1 ${
                              validationResult.valid
                                ? 'border-[#16A34A]/40 bg-[#16A34A]/10 text-[#BBF7D0]'
                                : 'border-[#DC2626]/40 bg-[#DC2626]/10 text-[#FCA5A5]'
                            }`}
                          >
                            <div className="font-semibold">
                              {validationResult.valid
                                ? 'Syntax sanity checks passed'
                                : 'Syntax sanity checks found issues'}
                            </div>
                            {validationResult.errors.map((err) => (
                              <div key={err} className="font-mono">
                                • {err}
                              </div>
                            ))}
                            {validationResult.warnings.map((warn) => (
                              <div key={warn} className="font-mono text-[#FDE68A]">
                                • Warning: {warn}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </section>
              )}

              {/* Discovered Tools & Permission Policies */}
              <section className="rounded-xl border border-[#232834] bg-[#12151B] p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-[#4F8BFF]" />
                      <h3 className="text-xs font-semibold text-white">
                        Discovered Tools &amp; Approval Policy
                      </h3>
                    </div>
                    <p className="text-[11px] text-[#9CA3AF]">
                      Default rule: read-only scene inspection runs automatically; edits pause for
                      inline Allow / Deny approval.
                    </p>
                  </div>
                  <span className="font-mono text-[11px] text-[#6B7280] tabular-nums shrink-0">
                    {selectedServer.discoveredTools.length} tools cached
                  </span>
                </div>

                {selectedServer.discoveredTools.length === 0 ? (
                  <div className="rounded-lg border border-dashed border-[#232834] bg-[#0B0D11] p-4 text-xs text-[#9CA3AF]">
                    No tools discovered yet. Launch your engine project (or local MCP server) and
                    click <span className="text-white font-medium">Test Connection</span> above to
                    inspect available tools.
                  </div>
                ) : (
                  <div className="divide-y divide-[#232834] rounded-lg border border-[#232834] bg-[#0B0D11]">
                    {selectedServer.discoveredTools.map((tool: McpToolInfo) => {
                      const override = selectedServer.toolPolicies[tool.name];
                      const defaultAuto = tool.classifiedReadOnly;
                      return (
                        <div
                          key={tool.name}
                          className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-white">
                                {tool.name}
                              </span>
                              <span
                                className={`text-[10.5px] font-mono ${
                                  defaultAuto ? 'text-[#16A34A]' : 'text-[#D97706]'
                                }`}
                              >
                                {defaultAuto ? 'Read-Only' : 'Edit Action'}
                              </span>
                            </div>
                            {tool.description && (
                              <p className="text-[11.5px] text-[#9CA3AF] leading-relaxed">
                                {tool.description}
                              </p>
                            )}
                          </div>

                          <select
                            aria-label={`Policy for ${tool.name}`}
                            value={override ?? 'default'}
                            onChange={(e) =>
                              handleSetToolPolicy(
                                tool.name,
                                e.target.value as 'default' | ToolPolicyMode,
                              )
                            }
                            className="h-7 px-2 rounded-md bg-[#12151B] border border-[#232834] text-[11px] text-[#E5E7EB] focus:outline-none focus:border-[#4F8BFF] cursor-pointer shrink-0"
                          >
                            <option value="default">
                              Default ({defaultAuto ? 'Auto-Run' : 'Ask Approval'})
                            </option>
                            <option value="auto_allow">Always Auto-Run</option>
                            <option value="ask">Ask Approval Every Time</option>
                            <option value="deny">Block Tool</option>
                          </select>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};
