import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  Box,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Gamepad2,
  KeyRound,
  Layers,
  Lock,
  Play,
  Scale,
  Server,
  ShieldCheck,
} from 'lucide-react';
import { STUDIO_NODES, ThreeStudioCanvas, type StudioNodeId } from './ThreeStudioCanvas';

const RELEASES_URL = 'https://github.com/Zcross091/G-AI-Studio/releases/latest';
const REPO_URL = 'https://github.com/Zcross091/G-AI-Studio';
const SECURITY_ADVISORY_URL = 'https://github.com/Zcross091/G-AI-Studio/security';

interface ShowcaseImageProps {
  src: string;
  alt: string;
  fallbackTitle: string;
  className?: string;
}

const ShowcaseImage: React.FC<ShowcaseImageProps> = ({
  src,
  alt,
  fallbackTitle,
  className = '',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`w-full h-full min-h-[240px] bg-[#12151B] border border-[#232834] flex flex-col items-center justify-center p-6 text-center ${className}`}
      >
        <Layers className="w-7 h-7 text-[#4F8BFF] mb-2" />
        <div className="text-sm font-semibold text-white">{fallbackTitle}</div>
        <div className="mt-1 text-xs text-[#9CA3AF]">G AI Studio Desktop Showcase</div>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
};

const ENGINE_SPECS = [
  {
    name: 'Roblox Studio',
    port: '127.0.0.1:44755',
    bridge: 'GAIStudioMCP.server.lua',
    transport: 'Built-in Rust HTTP Polling Relay',
    detail:
      'Polls Studio locally via HttpService with zero external Node or Python setup and records ChangeHistoryService undo waypoints.',
  },
  {
    name: 'Godot 4',
    port: '127.0.0.1:6505/mcp',
    bridge: 'addons/g_ai_studio_mcp/plugin.gd',
    transport: 'Embedded GDScript TCPServer',
    detail:
      'Runs directly as an EditorPlugin inside Godot 4 to inspect scene trees, nodes, and scripts over localhost HTTP JSON-RPC.',
  },
  {
    name: 'Unity Editor',
    port: '127.0.0.1:6506/mcp',
    bridge: 'Assets/Editor/GAIStudioMcpBridge.cs',
    transport: 'C# HttpListener & Main-Thread Queue',
    detail:
      'Compiles automatically under Assets/Editor and dispatches scene and component queries safely onto EditorApplication.update.',
  },
  {
    name: 'Unreal Engine 5',
    port: '127.0.0.1:6507/mcp',
    bridge: 'Content/Python/init_unreal.py',
    transport: 'Python ThreadingHTTPServer',
    detail:
      'Executes actor inspection and editor automation inside ScopedEditorTransaction undo blocks via Slate post-tick callbacks.',
  },
];

export const PublicWebsite: React.FC = () => {
  const [activeNode, setActiveNode] = useState<StudioNodeId>('overview');
  const [explodeAmount, setExplodeAmount] = useState<number>(0);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [activeLegalTab, setActiveLegalTab] = useState<'terms' | 'security' | 'privacy' | 'license'>('terms');

  const activeSpec = STUDIO_NODES.find((n) => n.id === activeNode) ?? STUDIO_NODES[0];

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'h' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA') {
          setDockCollapsed((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const jumpToLegal = (tab: 'terms' | 'security' | 'privacy' | 'license') => {
    setActiveLegalTab(tab);
    const el = document.getElementById(tab);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#0B0D11] text-[#F3F4F6] selection:bg-[#4F8BFF]/30 selection:text-white">
      {/* Three-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 h-16 border-b border-[#232834] bg-[#0B0D11]/95">
        <div className="max-w-7xl mx-auto h-full px-6 flex items-center justify-between gap-8">
          <a
            href="#overview"
            className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            G AI Studio
          </a>

          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#9CA3AF]"
          >
            <a
              href="#overview"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Overview
            </a>
            <a
              href="#studio-3d"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              3D Studio
            </a>
            <a
              href="#engines"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Engine MCP
            </a>
            <a
              href="#freellmapi"
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              FreeLLMAPI
            </a>
            <a
              href="#security"
              onClick={() => setActiveLegalTab('security')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Security
            </a>
            <a
              href="#terms"
              onClick={() => setActiveLegalTab('terms')}
              className="hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Terms &amp; Policy
            </a>
          </nav>

          <a
            href={RELEASES_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="px-4 py-2 rounded-lg bg-[#4F8BFF] hover:bg-[#6BA0FF] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-2"
          >
            <ArrowDownToLine className="w-3.5 h-3.5" />
            <span>Download Windows App</span>
          </a>
        </div>
      </header>

      {/* Hero + Interactive Three.js / ThreeUI 3D Architecture Viewport */}
      <main>
      <section
        id="studio-3d"
        className="relative w-full h-[660px] lg:h-[740px] border-b border-[#232834] overflow-hidden bg-[#0B0D11]"
      >
        {/* Dedicated Isolated WebGL Canvas Mount */}
        <div className="absolute inset-0">
          <ThreeStudioCanvas
            activeNode={activeNode}
            explodeAmount={explodeAmount}
            onSelectNode={(id) => setActiveNode(id)}
          />
        </div>

        {/* Left Editorial Hero Overlay (Unobstructed 3D Center) */}
        <div className="relative z-10 max-w-7xl mx-auto h-full px-6 pt-10 lg:pt-14 pointer-events-none flex flex-col justify-between">
          <div className="max-w-lg pointer-events-auto space-y-4 bg-[#0B0D11]/85 border border-[#232834] rounded-xl p-6">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#9CA3AF]">
              <span>v0.1.7 · Windows 10 &amp; 11</span>
              <span aria-hidden="true">·</span>
              <span>Tauri v2 &amp; Rust</span>
              <span aria-hidden="true">·</span>
              <span>MIT License</span>
            </div>

            <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-white leading-[1.12]">
              Native Windows studio for Google Gemini &amp; game engines.
            </h1>

            <p className="text-sm sm:text-[15px] text-[#D1D5DB] leading-relaxed">
              Run embedded Google AI Studio and Gemini Pro quota pools, stream directly from the
              Gemini API or a self-hosted FreeLLMAPI multi-provider gateway with live RPM/TPM
              tracking, and connect Roblox Studio, Godot 4, Unity, and Unreal Engine via Model
              Context Protocol bridges.
            </p>

            <div className="pt-1 flex flex-wrap items-center gap-3">
              <a
                href={RELEASES_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-lg bg-[#4F8BFF] hover:bg-[#6BA0FF] text-xs font-semibold text-white transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <ArrowDownToLine className="w-4 h-4" />
                <span>Download Installer (.exe)</span>
              </a>
              <a
                href="#intro-video"
                className="px-4 py-2.5 rounded-lg border border-[#232834] bg-[#12151B] hover:border-[#4F8BFF] text-xs font-medium text-[#E5E7EB] hover:text-white transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <Play className="w-3.5 h-3.5 text-[#4F8BFF]" />
                <span>Watch 20s Intro</span>
              </a>
              <a
                href="#overview"
                className="px-4 py-2.5 rounded-lg border border-[#232834] bg-[#12151B] hover:border-[#4F8BFF] text-xs font-medium text-[#E5E7EB] hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                Explore Features
              </a>
            </div>
          </div>

          {/* Collapsible Bottom ThreeUI Control Dock (No backdrop-filter over WebGL) */}
          <div className="pb-5 flex flex-col items-center pointer-events-none">
            <button
              type="button"
              onClick={() => setDockCollapsed((v) => !v)}
              className="pointer-events-auto mb-2 px-3 py-1 rounded-md border border-[#232834] bg-[#12151B]/95 hover:border-[#4F8BFF] text-[11px] font-medium text-[#D1D5DB] hover:text-white inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              {dockCollapsed ? (
                <>
                  <ChevronUp className="w-3.5 h-3.5 text-[#4F8BFF]" />
                  <span>Show ThreeUI Controls (H)</span>
                </>
              ) : (
                <>
                  <ChevronDown className="w-3.5 h-3.5 text-[#4F8BFF]" />
                  <span>Hide Controls (H)</span>
                </>
              )}
            </button>

            <div
              className={`pointer-events-auto w-full max-w-[940px] rounded-xl border border-[#232834] bg-[#12151B]/95 p-3.5 transition-all duration-200 ${
                dockCollapsed
                  ? 'translate-y-6 opacity-0 pointer-events-none h-0 overflow-hidden p-0 border-0'
                  : 'translate-y-0 opacity-100'
              }`}
            >
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[11px] font-mono text-[#4F8BFF]">
                    {activeSpec.eyebrow} · {activeSpec.label}
                  </div>
                  <p className="text-xs text-[#D1D5DB] truncate lg:max-w-md">
                    {activeSpec.summary}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <div
                    role="tablist"
                    aria-label="Inspect 3D Architecture Subsystems"
                    className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#232834] bg-[#0B0D11] p-1"
                  >
                    {STUDIO_NODES.map((node) => {
                      const active = activeNode === node.id;
                      return (
                        <button
                          key={node.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setActiveNode(node.id)}
                          className={`px-2.5 py-1 rounded-md text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            active
                              ? 'bg-[#181C24] text-white border border-[#2A3140]'
                              : 'text-[#9CA3AF] hover:text-white border border-transparent'
                          }`}
                        >
                          {node.label}
                        </button>
                      );
                    })}
                  </div>

                  <label className="inline-flex items-center gap-2 pl-2 text-[11px] font-mono text-[#9CA3AF] tabular-nums">
                    <span>Explode</span>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(explodeAmount * 100)}
                      onChange={(e) => setExplodeAmount(Number(e.target.value) / 100)}
                      aria-label="Exploded 3D Architecture View"
                      className="w-24 accent-[#4F8BFF] cursor-pointer"
                    />
                    <span className="w-8 text-right text-white">
                      {Math.round(explodeAmount * 100)}%
                    </span>
                  </label>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 01: Core Desktop Capabilities & Real Screenshots */}
      <section id="overview" className="max-w-7xl mx-auto px-6 py-20 space-y-12">
        <div className="max-w-3xl space-y-3">
          <div className="text-xs font-medium text-[#4F8BFF]">01. Desktop Architecture</div>
          <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Zero developer servers. Direct custody on Windows.
          </h2>
          <p className="text-[15px] text-[#9CA3AF] leading-relaxed">
            G AI Studio eliminates proxy accounts and browser clutter. Choose between your consumer
            Google AI Pro subscription in embedded Edge WebView2 pools or direct Rust HTTPS
            streaming with your personal API key.
          </p>
        </div>

        {/* 20-Second Product Intro Film */}
        <div
          id="intro-video"
          className="scroll-mt-24 rounded-xl border border-[#232834] bg-[#12151B] overflow-hidden"
        >
          <div className="px-5 py-3 border-b border-[#232834] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-medium text-white">
              <Play className="w-3.5 h-3.5 text-[#4F8BFF]" />
              <span>G AI Studio — 20s Product Intro</span>
            </div>
            <div className="font-mono text-[11px] text-[#9CA3AF]">
              1920×1080 · Zero Developer Servers · 4 Game Engine Bridges
            </div>
          </div>
          <div className="aspect-video w-full bg-[#0B0D11]">
            <video
              controls
              playsInline
              preload="metadata"
              poster="./showcase/intro-poster.jpg"
              aria-label="G AI Studio 20-second product introduction video"
              className="w-full h-full object-contain bg-[#0B0D11]"
            >
              <source src="./showcase/intro-video.mp4" type="video/mp4" />
              Your browser does not support embedded HTML5 video. You can{' '}
              <a href="./showcase/intro-video.mp4" className="text-[#4F8BFF] underline">
                download the 20s intro MP4
              </a>{' '}
              directly.
            </video>
          </div>
          <div className="px-5 py-2.5 border-t border-[#232834] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#9CA3AF]">
            <span>
              Direct SSE workbench, pooled quota, and local MCP bridges for Roblox Studio, Godot 4,
              Unity, and Unreal Engine.
            </span>
            <span className="font-mono text-[#6B7280]">
              Music:{' '}
              <a
                href="https://ende.app"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#9CA3AF] hover:text-white underline underline-offset-2"
              >
                Sascha Ende, ende.app
              </a>{' '}
              (CC BY 4.0)
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          <article className="lg:col-span-7 rounded-xl border border-[#232834] bg-[#12151B] overflow-hidden flex flex-col">
            <div className="aspect-[16/10] bg-[#0B0D11] border-b border-[#232834] overflow-hidden">
              <ShowcaseImage
                src="./showcase/workbench.png"
                alt="G AI Studio API Workbench showing streamed Gemini output, reasoning trace, code blocks, and local history"
                fallbackTitle="Direct API Workbench"
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="p-6 space-y-2">
              <h3 className="font-display text-lg font-semibold text-white">
                Direct Gemini &amp; FreeLLMAPI SSE Workbench
              </h3>
              <p className="text-sm text-[#9CA3AF] leading-relaxed">
                Streams tokens and reasoning traces across Gemini 4 Hydrogen, Neon, Carbon, and
                3.5 Flash Lite or routes through an external FreeLLMAPI OpenAI-compatible gateway
                using API keys, OAuth 2.0 PKCE, or Service Account JWT credentials with live
                RPM/TPM usage and Markdown/JSON/Text export.
              </p>
            </div>
          </article>

          <article className="lg:col-span-5 rounded-xl border border-[#232834] bg-[#12151B] overflow-hidden flex flex-col">
            <div className="aspect-[16/10] bg-[#0B0D11] border-b border-[#232834] overflow-hidden">
              <ShowcaseImage
                src="./showcase/embedded-pools.png"
                alt="Embedded Google AI Studio and Gemini Pro pools inside the G AI Studio desktop window"
                fallbackTitle="Dual Quota Pools"
                className="w-full h-full object-cover object-top"
              />
            </div>
            <div className="p-6 space-y-2">
              <h3 className="font-display text-lg font-semibold text-white">
                Embedded AI Studio &amp; Gemini Pro Pools
              </h3>
              <p className="text-sm text-[#9CA3AF] leading-relaxed">
                Sign in directly inside the desktop window using shared WebView2 cookies. When one
                pool hits a rate limit, copy your active project brief or live engine snapshot and
                continue in the other pool immediately.
              </p>
            </div>
          </article>
        </div>
      </section>

      {/* Section 02: Game Engine Plugins & MCP */}
      <section
        id="engines"
        className="border-t border-[#232834] bg-[#0E1117] py-20"
      >
        <div className="max-w-7xl mx-auto px-6 space-y-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 space-y-4">
              <div className="text-xs font-medium text-[#4F8BFF]">
                02. Plugins &amp; Model Context Protocol
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Direct bridges for Roblox Studio, Godot 4, Unity, and Unreal Engine.
              </h2>
              <p className="text-[15px] text-[#9CA3AF] leading-relaxed">
                Edit, validate, and export companion editor scripts directly from the app, monitor
                latency sparklines, re-run or copy tool outputs inline, and connect remote HTTPS or
                local stdio MCP servers with configurable timeouts.
              </p>
              <div className="flex flex-wrap items-center gap-3 text-xs font-mono text-[#D1D5DB] pt-1">
                <span className="inline-flex items-center gap-1.5">
                  <Box className="w-3.5 h-3.5 text-[#4F8BFF]" />
                  <span>Roblox Studio</span>
                </span>
                <span aria-hidden="true" className="text-[#6B7280]">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Gamepad2 className="w-3.5 h-3.5 text-[#4F8BFF]" />
                  <span>Godot 4</span>
                </span>
                <span aria-hidden="true" className="text-[#6B7280]">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#4F8BFF]" />
                  <span>Unity Editor</span>
                </span>
                <span aria-hidden="true" className="text-[#6B7280]">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#4F8BFF]" />
                  <span>Unreal Engine 5</span>
                </span>
              </div>
            </div>

            <div className="lg:col-span-6 rounded-xl border border-[#232834] bg-[#12151B] overflow-hidden">
              <ShowcaseImage
                src="./showcase/plugins-mcp-showcase.jpg"
                alt="G AI Studio Model Context Protocol schematic connecting four game engines"
                fallbackTitle="MCP Game Engine Hub"
                className="w-full aspect-video object-cover"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {ENGINE_SPECS.map((engine) => (
              <div
                key={engine.name}
                className="rounded-xl border border-[#232834] bg-[#12151B] p-5 space-y-2.5"
              >
                <div className="text-sm font-semibold text-white">{engine.name}</div>
                <div className="font-mono text-[11px] text-[#4F8BFF] tabular-nums">
                  {engine.port}
                </div>
                <div className="font-mono text-[11px] text-[#9CA3AF] truncate">
                  {engine.bridge}
                </div>
                <p className="text-xs text-[#9CA3AF] leading-relaxed">{engine.detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Section 03: FreeLLMAPI OpenAI-Compatible Multi-Provider Gateway */}
      <section
        id="freellmapi"
        className="border-t border-[#232834] bg-[#0B0D11] py-20"
      >
        <div className="max-w-7xl mx-auto px-6 space-y-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-6 rounded-xl border border-[#232834] bg-[#12151B] overflow-hidden">
              <ShowcaseImage
                src="./showcase/freellmapi-gateway.jpg"
                alt="G AI Studio connecting to a local FreeLLMAPI gateway with automatic failover across multiple free-tier LLM providers"
                fallbackTitle="FreeLLMAPI Multi-Provider Gateway"
                className="w-full aspect-video object-cover"
              />
            </div>

            <div className="lg:col-span-6 space-y-4">
              <div className="text-xs font-medium text-[#16A34A]">
                03. FreeLLMAPI Gateway (OpenAI-Compatible)
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Route through a FreeLLMAPI gateway with full MCP tool calling.
              </h2>
              <p className="text-[15px] text-[#9CA3AF] leading-relaxed">
                Point API Workbench at a running FreeLLMAPI server (
                <code className="font-mono text-xs text-[#D1D5DB]">localhost:3001/v1</code>) or
                FreeLLMAPI Desktop App (
                <code className="font-mono text-xs text-[#D1D5DB]">localhost:31415/v1</code>). Your
                FreeLLMAPI gateway handles multi-provider failover across Google AI Studio, Groq,
                Cerebras, and Mistral on <code className="font-mono text-xs text-[#D1D5DB]">auto</code>,
                while G AI Studio adds transient retries and keeps your exact same Roblox, Godot 4,
                Unity, and Unreal MCP bridges and edit approval cards.
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
                <div className="rounded-lg border border-[#232834] bg-[#12151B] p-3.5 space-y-1">
                  <div className="font-semibold text-white inline-flex items-center gap-1.5">
                    <Server className="w-3.5 h-3.5 text-[#16A34A]" />
                    <span>Gateway Routing</span>
                  </div>
                  <p className="text-[#9CA3AF]">
                    Smart <code className="font-mono text-[#D1D5DB]">auto</code> routing &amp; live{' '}
                    <code className="font-mono text-[#D1D5DB]">/models</code> catalog discovery.
                  </p>
                </div>
                <div className="rounded-lg border border-[#232834] bg-[#12151B] p-3.5 space-y-1">
                  <div className="font-semibold text-white inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#4F8BFF]" />
                    <span>Keyring Custody</span>
                  </div>
                  <p className="text-[#9CA3AF]">
                    Optional Bearer keys saved in Windows Credential Manager, never plaintext.
                  </p>
                </div>
                <div className="rounded-lg border border-[#232834] bg-[#12151B] p-3.5 space-y-1">
                  <div className="font-semibold text-white inline-flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#4F8BFF]" />
                    <span>Full MCP Tools</span>
                  </div>
                  <p className="text-[#9CA3AF]">
                    Streams reasoning traces and OpenAI tool calls through the same safety gate.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 04: Getting Started & Key Questions */}
      <section className="border-t border-[#232834] bg-[#0E1117] py-16">
        <div className="max-w-7xl mx-auto px-6 space-y-10">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="max-w-2xl space-y-2">
              <div className="text-xs font-medium text-[#4F8BFF]">04. Quick Start &amp; FAQ</div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Up and running on Windows 10 &amp; 11 in under a minute.
              </h2>
            </div>
            <a
              href={RELEASES_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2.5 rounded-lg bg-[#4F8BFF] hover:bg-[#6BA0FF] text-xs font-semibold text-white transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 self-start"
            >
              <ArrowDownToLine className="w-4 h-4" />
              <span>Download Latest Installer (.exe)</span>
            </a>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            <article className="rounded-xl border border-[#232834] bg-[#12151B] p-5 space-y-2">
              <h3 className="text-sm font-semibold text-white">
                Can I use Google AI Pro or FreeLLMAPI without API billing?
              </h3>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Yes. Sign in inside the embedded AI Studio or Gemini Pro tabs with shared Edge
                WebView2 cookies, or point API Workbench at your local FreeLLMAPI gateway to pool
                free-tier quotas across providers automatically.
              </p>
            </article>
            <article className="rounded-xl border border-[#232834] bg-[#12151B] p-5 space-y-2">
              <h3 className="text-sm font-semibold text-white">
                How does Gemini connect to Roblox, Godot 4, Unity, and Unreal?
              </h3>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Each engine preset exports an open-source companion bridge script directly into
                your project folder with built-in syntax checks and a local Model Context Protocol
                relay—no external Node or Python server required for Roblox Studio.
              </p>
            </article>
            <article className="rounded-xl border border-[#232834] bg-[#12151B] p-5 space-y-2">
              <h3 className="text-sm font-semibold text-white">
                Are updates and credentials verified?
              </h3>
              <p className="text-xs text-[#9CA3AF] leading-relaxed">
                Gemini keys, FreeLLMAPI Bearer keys, OAuth tokens, and Service Account JSON keys
                stay encrypted inside Windows Credential Manager. Every release installer and
                in-app update is minisign-verified against the committed public key before applying.
              </p>
            </article>
          </div>
        </div>
      </section>

      {/* Section 05: Trust, Terms (TOP), Security, Privacy Policy & MIT License */}
      <section id="legal" className="border-t border-[#232834] bg-[#0B0D11] py-20">
        <div className="max-w-7xl mx-auto px-6 space-y-12">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-2.5">
              <div className="text-xs font-medium text-[#4F8BFF]">
                05. Governance, Trust &amp; Legal Documentation
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Terms of Service, Security, Privacy Policy &amp; MIT License
              </h2>
              <p className="text-sm text-[#9CA3AF] leading-relaxed">
                Complete transparency on how G AI Studio handles your keys, local game-engine
                permissions, privacy, and open-source usage rights.
              </p>
            </div>

            <div
              role="navigation"
              aria-label="Legal & Governance Sections"
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#232834] bg-[#12151B] p-1 shrink-0"
            >
              {[
                { id: 'terms' as const, label: 'Terms of Service' },
                { id: 'security' as const, label: 'Security' },
                { id: 'privacy' as const, label: 'Privacy Policy' },
                { id: 'license' as const, label: 'MIT License' },
              ].map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => jumpToLegal(item.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeLegalTab === item.id
                      ? 'bg-[#181C24] text-white border border-[#2A3140]'
                      : 'text-[#9CA3AF] hover:text-white border border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Visual Safety Overview Card */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-5 rounded-xl border border-[#232834] bg-[#12151B] overflow-hidden">
              <ShowcaseImage
                src="./showcase/security-approval-gate.jpg"
                alt="G AI Studio read auto-run and edit approval gate safety architecture"
                fallbackTitle="Read Auto-Run & Edit Approval Gate"
                className="w-full h-full min-h-[240px] object-cover"
              />
            </div>

            <div className="lg:col-span-7 rounded-xl border border-[#232834] bg-[#12151B] p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-white">
                  <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                  <span>Auto-Run Reads, Interactive Approval Before Edits</span>
                </div>
                <p className="text-sm text-[#9CA3AF] leading-relaxed">
                  Read-only scene queries execute smoothly during multi-step Gemini tool calls.
                  Any tool capable of modifying scripts, objects, or files pauses execution inside
                  Rust until you explicitly choose Allow Once, Always Allow Tool, or Deny.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-[#232834] text-xs">
                <div className="space-y-1">
                  <div className="font-semibold text-white inline-flex items-center gap-1.5">
                    <KeyRound className="w-3.5 h-3.5 text-[#4F8BFF]" />
                    <span>OS Keyring</span>
                  </div>
                  <p className="text-[#9CA3AF]">
                    API keys stay in Windows Credential Manager, never browser storage.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-white inline-flex items-center gap-1.5">
                    <Lock className="w-3.5 h-3.5 text-[#4F8BFF]" />
                    <span>Signed Updates</span>
                  </div>
                  <p className="text-[#9CA3AF]">
                    Every release package is minisign-verified before installing in place.
                  </p>
                </div>
                <div className="space-y-1">
                  <div className="font-semibold text-white inline-flex items-center gap-1.5">
                    <Scale className="w-3.5 h-3.5 text-[#4F8BFF]" />
                    <span>Zero Telemetry</span>
                  </div>
                  <p className="text-[#9CA3AF]">
                    No analytics SDKs, no crash uploaders, and no developer servers.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Structured 2x2 Legal Ledger: Terms (TOP), Security, Privacy Policy, MIT License */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* 1. Terms of Service (TOP / TOS) */}
            <article
              id="terms"
              className="scroll-mt-24 rounded-xl border border-[#232834] bg-[#12151B] p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#232834] pb-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#4F8BFF]" />
                  <h3 className="font-display text-base font-semibold text-white">
                    Terms of Service (Terms of Operation)
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-[#6B7280]">Effective Dec 2026</span>
              </div>

              <div className="space-y-3 text-xs sm:text-[13px] text-[#D1D5DB] leading-relaxed">
                <p>
                  <strong className="text-white">1. Independent Local Client:</strong> G AI Studio
                  is an open-source Windows desktop client distributed under the MIT License. It is
                  not affiliated with, sponsored by, or endorsed by Google LLC, Roblox Corporation,
                  Godot Engine, Unity Technologies, or Epic Games.
                </p>
                <p>
                  <strong className="text-white">2. Bring-Your-Own Credentials &amp; Compliance:</strong>{' '}
                  You are responsible for your own Google account, Gemini API keys, OAuth client
                  credentials, and compliance with Google&apos;s Terms of Service, Generative AI
                  Prohibited Use Policy, and applicable billing quotas.
                </p>
                <p>
                  <strong className="text-white">3. Local Automation &amp; MCP Execution:</strong>{' '}
                  When enabling game-engine bridges or custom Model Context Protocol servers, all
                  commands run locally on your hardware under your operating system user account.
                  Review edit approval prompts carefully before authorizing project modifications.
                </p>
                <p>
                  <strong className="text-white">4. Disclaimer of Warranty:</strong> Software is
                  provided &ldquo;AS IS&rdquo;, without warranty of any kind. Maintainers are not
                  liable for API charges, model output accuracy, or unintended modifications to
                  local project files.
                </p>
              </div>
            </article>

            {/* 2. Security Policy & Architecture */}
            <article
              id="security"
              className="scroll-mt-24 rounded-xl border border-[#232834] bg-[#12151B] p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#232834] pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-[#16A34A]" />
                  <h3 className="font-display text-base font-semibold text-white">
                    Security Architecture &amp; Disclosure
                  </h3>
                </div>
                <a
                  href={SECURITY_ADVISORY_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-[#4F8BFF] hover:text-[#6BA0FF]"
                >
                  <span>SECURITY.md</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="space-y-3 text-xs sm:text-[13px] text-[#D1D5DB] leading-relaxed">
                <p>
                  <strong className="text-white">Credential Custody:</strong> Personal Gemini API
                  keys, FreeLLMAPI Bearer keys, OAuth tokens, and Service Account keys are stored
                  exclusively inside Windows Credential Manager via the native Rust keyring crate
                  and sent only to{' '}
                  <code className="font-mono text-[#93C5FD]">generativelanguage.googleapis.com</code>{' '}
                  or your explicitly configured FreeLLMAPI gateway URL.
                </p>
                <p>
                  <strong className="text-white">Tauri v2 Scoped Capabilities &amp; CSP:</strong>{' '}
                  Privileged desktop IPC commands are restricted to the local main window via{' '}
                  <code className="font-mono text-[#93C5FD]">capabilities/default.json</code> and
                  enforced by a strict Content Security Policy.
                </p>
                <p>
                  <strong className="text-white">Signed Releases:</strong> Official Windows NSIS
                  updates are verified against the committed minisign public key before in-place
                  installation; tampered downloads are rejected automatically.
                </p>
                <p>
                  <strong className="text-white">Vulnerability Reporting:</strong> Report potential
                  vulnerabilities privately via{' '}
                  <a
                    href={SECURITY_ADVISORY_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[#4F8BFF] hover:underline"
                  >
                    GitHub Private Security Advisories
                  </a>{' '}
                  rather than opening a public issue.
                </p>
              </div>
            </article>

            {/* 3. Privacy Policy */}
            <article
              id="privacy"
              className="scroll-mt-24 rounded-xl border border-[#232834] bg-[#12151B] p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#232834] pb-3">
                <div className="flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#4F8BFF]" />
                  <h3 className="font-display text-base font-semibold text-white">
                    Privacy Policy
                  </h3>
                </div>
                <span className="font-mono text-[11px] text-[#6B7280]">Zero Data Collection</span>
              </div>

              <div className="space-y-3 text-xs sm:text-[13px] text-[#D1D5DB] leading-relaxed">
                <p>
                  <strong className="text-white">No Developer Collection or Telemetry:</strong> This
                  website is purely static and sets no tracking cookies. The desktop application
                  contains no analytics SDKs, crash telemetry reporters, or developer cloud servers.
                </p>
                <p>
                  <strong className="text-white">Data Stored Locally on Your PC:</strong> Prompt
                  conversations, system instructions, app preferences, and MCP server profiles are
                  written solely to your local <code className="font-mono text-[#93C5FD]">%APPDATA%</code>{' '}
                  folder. Embedded AI Studio and Gemini Pro cookies stay in your local Edge WebView2
                  profile.
                </p>
                <p>
                  <strong className="text-white">Direct Third-Party Connections:</strong> Network
                  requests travel directly from your device to Google services you invoke, GitHub
                  Releases for signed update checks, or local localhost/stdio MCP bridges you
                  explicitly enable.
                </p>
                <p>
                  <strong className="text-white">Deletion &amp; Control:</strong> Clear credentials,
                  sign out of OAuth, wipe WebView2 cookies, or delete local sessions anytime from
                  Settings inside the desktop app.
                </p>
              </div>
            </article>

            {/* 4. MIT License */}
            <article
              id="license"
              className="scroll-mt-24 rounded-xl border border-[#232834] bg-[#12151B] p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-3 border-b border-[#232834] pb-3">
                <div className="flex items-center gap-2">
                  <Scale className="w-4 h-4 text-[#4F8BFF]" />
                  <h3 className="font-display text-base font-semibold text-white">
                    Open-Source License (MIT)
                  </h3>
                </div>
                <a
                  href={`${REPO_URL}/blob/main/LICENSE`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] text-[#4F8BFF] hover:text-[#6BA0FF]"
                >
                  <span>LICENSE</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              <div className="rounded-lg border border-[#232834] bg-[#0B0D11] p-4 font-mono text-[11.5px] leading-relaxed text-[#9CA3AF] space-y-2.5">
                <p className="text-white">MIT License — Copyright (c) 2026 Zcross091</p>
                <p>
                  Permission is hereby granted, free of charge, to any person obtaining a copy of
                  this software and associated documentation files (the &ldquo;Software&rdquo;), to
                  deal in the Software without restriction, including without limitation the rights
                  to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies
                  of the Software, and to permit persons to whom the Software is furnished to do so,
                  subject to the following conditions:
                </p>
                <p>
                  The above copyright notice and this permission notice shall be included in all
                  copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED &ldquo;AS
                  IS&rdquo;, WITHOUT WARRANTY OF ANY KIND.
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#232834] bg-[#0E1117] py-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-1">
            <div className="font-display text-sm font-bold text-white">G AI Studio</div>
            <p className="text-xs text-[#6B7280]">
              Copyright © 2026 Zcross091 · Released under the MIT License · Independent open-source
              Windows client.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-[#9CA3AF]">
            <a href="#overview" className="hover:text-white transition-colors">
              Overview
            </a>
            <a href="#studio-3d" className="hover:text-white transition-colors">
              3D Studio
            </a>
            <a href="#terms" className="hover:text-white transition-colors">
              Terms of Service
            </a>
            <a href="#security" className="hover:text-white transition-colors">
              Security
            </a>
            <a href="#privacy" className="hover:text-white transition-colors">
              Privacy Policy
            </a>
            <a href="#license" className="hover:text-white transition-colors">
              MIT License
            </a>
            <a
              href={REPO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-white transition-colors"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
};
