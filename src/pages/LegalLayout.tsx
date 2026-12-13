import type { ReactNode } from 'react';

export const UPDATED_DATE = 'December 13, 2026';

export const LEGAL_LINKS = [
  { href: '#/terms', label: 'Terms', id: 'terms' },
  { href: '#/privacy', label: 'Privacy', id: 'privacy' },
  { href: '#/security', label: 'Security', id: 'security' },
  { href: '#/contributing', label: 'Contributing', id: 'contributing' },
  { href: '#/license', label: 'License', id: 'license' },
] as const;

export const linkClass =
  'text-[#6BA0FF] underline decoration-[#4F8BFF]/40 underline-offset-4 transition-colors hover:text-white hover:decoration-[#6BA0FF]';

export function Section({
  id,
  index,
  title,
  children,
}: {
  id: string;
  index: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <section id={id} className="scroll-mt-28 border-t border-[#232834] pt-8">
      <h2 className="flex items-baseline gap-3 font-display text-lg font-semibold text-white">
        <span className="pt-0.5 font-mono text-sm font-normal tabular-nums text-[#4F8BFF]">
          {String(index).padStart(2, '0')}
        </span>
        {title}
      </h2>
      <div className="mt-4 space-y-3 text-[15px] leading-7 text-[#CBD5E1]">{children}</div>
    </section>
  );
}

export function LegalList({ children }: { children: ReactNode }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5 marker:text-[#4F8BFF]">{children}</ul>
  );
}

interface LegalLayoutProps {
  active: string;
  title: string;
  lede: string;
  toc: { id: string; label: string }[];
  children: ReactNode;
}

export default function LegalLayout({ active, title, lede, toc, children }: LegalLayoutProps) {
  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F1F5F9]">
      <header className="sticky top-0 z-40 border-b border-[#232834] bg-[#0B0D11]/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <a href="#/" className="flex shrink-0 items-center gap-2.5" aria-label="G AI Studio home">
            <img src="icon.svg" alt="" className="h-6 w-6 rounded-md" />
            <span className="font-display text-sm font-semibold tracking-tight text-white">
              G AI Studio
            </span>
            <span className="hidden text-xs text-[#64748B] lg:inline">
              Desktop companion for Google AI Studio
            </span>
          </a>
          <nav aria-label="Legal pages" className="hidden items-center gap-1 md:flex">
            {LEGAL_LINKS.map((link) => (
              <a
                key={link.id}
                href={link.href}
                aria-current={link.id === active ? 'page' : undefined}
                className={`rounded-md px-2.5 py-1.5 text-sm transition-colors ${
                  link.id === active
                    ? 'bg-[#181C24] text-white'
                    : 'text-[#94A3B8] hover:text-white'
                }`}
              >
                {link.label}
              </a>
            ))}
          </nav>
        </div>
        <nav
          aria-label="Legal pages"
          className="flex gap-1 overflow-x-auto border-t border-[#232834] px-4 py-2 md:hidden"
        >
          {LEGAL_LINKS.map((link) => (
            <a
              key={link.id}
              href={link.href}
              aria-current={link.id === active ? 'page' : undefined}
              className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-sm transition-colors ${
                link.id === active
                  ? 'bg-[#181C24] text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {link.label}
            </a>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="lg:grid lg:grid-cols-[210px_minmax(0,1fr)] lg:gap-14">
          <aside className="hidden lg:block">
            <nav aria-label="On this page" className="sticky top-24">
              <p className="mb-3 px-2 font-mono text-[11px] tracking-wide text-[#64748B]">
                ON THIS PAGE
              </p>
              <div className="space-y-0.5">
                {toc.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => scrollTo(item.id)}
                    className="block w-full rounded-md px-2 py-1.5 text-left text-[13px] text-[#94A3B8] transition-colors hover:bg-[#12151B] hover:text-white"
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </nav>
          </aside>

          <article className="min-w-0 max-w-3xl">
            <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {title}
            </h1>
            <p className="mt-4 text-base leading-7 text-[#94A3B8]">{lede}</p>
            <p className="mt-3 font-mono text-xs text-[#64748B]">Last updated {UPDATED_DATE}</p>
            <div className="mt-10 space-y-10">{children}</div>
          </article>
        </div>
      </main>

      <footer className="border-t border-[#232834]">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-[#64748B] sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            © 2026 G AI Studio contributors. Released under the{' '}
            <a href="#/license" className={linkClass}>
              MIT License
            </a>
            .
          </p>
          <nav aria-label="Legal pages" className="flex flex-wrap gap-x-4 gap-y-1.5">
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
      </footer>
    </div>
  );
}
