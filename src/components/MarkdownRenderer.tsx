import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

interface CodeBlockProps {
  language: string;
  code: string;
}

const CodeBlock: React.FC<CodeBlockProps> = ({ language, code }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    });
  };

  return (
    <div className="my-3 rounded-lg border border-[#232834] bg-[#0E1117] overflow-hidden">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-[#232834] bg-[#12151B]">
        <span className="font-mono text-[11px] uppercase tracking-wider text-[#6B7280]">
          {language || 'code'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1 text-[11px] text-[#9CA3AF] hover:text-white transition-colors cursor-pointer"
        >
          {copied ? (
            <>
              <Check className="w-3 h-3 text-[#16A34A]" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-3 h-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="p-3 overflow-x-auto text-[12.5px] leading-relaxed font-mono text-[#E5E7EB]">
        <code>{code}</code>
      </pre>
    </div>
  );
};

function renderInline(text: string): React.ReactNode[] {
  const tokens: React.ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[([^\]]+)\]\((https?:\/\/[^\s)]+)\))/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      tokens.push(text.slice(lastIndex, match.index));
    }

    const full = match[0];
    if (full.startsWith('`') && full.endsWith('`')) {
      tokens.push(
        <code
          key={key++}
          className="px-1.5 py-0.5 rounded bg-[#181C24] border border-[#232834] font-mono text-[12px] text-[#93C5FD]"
        >
          {full.slice(1, -1)}
        </code>,
      );
    } else if (full.startsWith('**') && full.endsWith('**')) {
      tokens.push(
        <strong key={key++} className="font-semibold text-white">
          {full.slice(2, -2)}
        </strong>,
      );
    } else if (full.startsWith('*') && full.endsWith('*')) {
      tokens.push(
        <em key={key++} className="italic text-[#D1D5DB]">
          {full.slice(1, -1)}
        </em>,
      );
    } else if (match[2] && match[3]) {
      tokens.push(
        <a
          key={key++}
          href={match[3]}
          target="_blank"
          rel="noopener noreferrer"
          className="text-[#4F8BFF] hover:underline"
        >
          {match[2]}
        </a>,
      );
    }

    lastIndex = match.index + full.length;
  }

  if (lastIndex < text.length) {
    tokens.push(text.slice(lastIndex));
  }

  return tokens;
}

interface MarkdownRendererProps {
  content: string;
}

export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content }) => {
  if (!content) return null;

  const segments: Array<{ type: 'text' | 'code'; content: string; lang?: string }> = [];
  const fenceRegex = /```([a-zA-Z0-9_+-]*)\n([\s\S]*?)```/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = fenceRegex.exec(content)) !== null) {
    if (match.index > lastIdx) {
      segments.push({ type: 'text', content: content.slice(lastIdx, match.index) });
    }
    segments.push({
      type: 'code',
      lang: match[1] || 'text',
      content: match[2].replace(/\n$/, ''),
    });
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < content.length) {
    segments.push({ type: 'text', content: content.slice(lastIdx) });
  }

  return (
    <div className="space-y-2.5 text-[13.5px] leading-relaxed text-[#E5E7EB]">
      {segments.map((seg, segIdx) => {
        if (seg.type === 'code') {
          return <CodeBlock key={segIdx} language={seg.lang || ''} code={seg.content} />;
        }

        const blocks = seg.content.split(/\n{2,}/);
        return blocks.map((block, bIdx) => {
          const trimmed = block.trim();
          if (!trimmed) return null;

          const lines = trimmed.split('\n');

          // Headings
          if (lines.length === 1 && /^#{1,3}\s+/.test(trimmed)) {
            const level = trimmed.match(/^(#{1,3})/)?.[1].length ?? 3;
            const headingText = trimmed.replace(/^#{1,3}\s+/, '');
            const sizeCls =
              level === 1
                ? 'text-base font-semibold text-white pt-1'
                : level === 2
                  ? 'text-[14.5px] font-semibold text-white pt-1'
                  : 'text-[13.5px] font-semibold text-[#F3F4F6]';
            return (
              <div key={`${segIdx}-${bIdx}`} className={`font-display ${sizeCls}`}>
                {renderInline(headingText)}
              </div>
            );
          }

          // Bullet list
          if (lines.every((l) => /^\s*[-*]\s+/.test(l))) {
            return (
              <ul key={`${segIdx}-${bIdx}`} className="list-disc pl-5 space-y-1 text-[#D1D5DB]">
                {lines.map((line, lIdx) => (
                  <li key={lIdx}>{renderInline(line.replace(/^\s*[-*]\s+/, ''))}</li>
                ))}
              </ul>
            );
          }

          // Numbered list
          if (lines.every((l) => /^\s*\d+\.\s+/.test(l))) {
            return (
              <ol key={`${segIdx}-${bIdx}`} className="list-decimal pl-5 space-y-1 text-[#D1D5DB]">
                {lines.map((line, lIdx) => (
                  <li key={lIdx}>{renderInline(line.replace(/^\s*\d+\.\s+/, ''))}</li>
                ))}
              </ol>
            );
          }

          // Blockquote
          if (lines.every((l) => l.startsWith('>'))) {
            return (
              <blockquote
                key={`${segIdx}-${bIdx}`}
                className="border-l-2 border-[#4F8BFF]/60 pl-3 text-[#9CA3AF] italic"
              >
                {renderInline(lines.map((l) => l.replace(/^>\s?/, '')).join(' '))}
              </blockquote>
            );
          }

          return (
            <p key={`${segIdx}-${bIdx}`} className="whitespace-pre-wrap break-words">
              {renderInline(trimmed)}
            </p>
          );
        });
      })}
    </div>
  );
};
