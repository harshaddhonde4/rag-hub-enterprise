import React, { type ReactNode } from 'react';
import { CheckCircle2, Square } from 'lucide-react';

interface MarkdownBlocksProps {
  content: string;
  onCitationClick?: (citationNumber: number) => void;
  citationCount?: number;
}

const INLINE_TOKEN_RE = /(`[^`\n]+`|\*\*[^*\n]+\*\*|(?<!\*)\*[^*\n]+\*(?!\*)|\[\d{1,2}\])/g;

function renderInline(
  text: string,
  keyPrefix: string,
  onCitationClick?: (citationNumber: number) => void,
  citationCount?: number
): ReactNode[] {
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  INLINE_TOKEN_RE.lastIndex = 0;

  while ((match = INLINE_TOKEN_RE.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    const key = `${keyPrefix}-${match.index}`;

    if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={key} className="inline-md-code">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else if (token.startsWith('[') && token.endsWith(']') && onCitationClick) {
      const num = Number.parseInt(token.slice(1, -1), 10);
      if (Number.isFinite(num) && num >= 1 && (citationCount === undefined || num <= citationCount)) {
        parts.push(
          <button
            key={key}
            type="button"
            className="citation-jump-chip"
            onClick={() => onCitationClick(num)}
            aria-label={`Jump to citation ${num}`}
            title={`Jump to verified citation [${num}]`}
          >
            [{num}]
          </button>
        );
      } else {
        parts.push(token);
      }
    } else {
      parts.push(token);
    }
    lastIndex = match.index + token.length;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

export function MarkdownBlocks({ content, onCitationClick, citationCount }: MarkdownBlocksProps) {
  const normalized = content.replace(/\r\n/g, '\n').trim();
  if (!normalized) return null;

  const lines = normalized.split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Blank line separator
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1; // skip closing fence
      blocks.push(
        <pre key={`code-${i}`} className="md-code-block" data-lang={lang || undefined}>
          <code>{codeLines.join('\n')}</code>
        </pre>
      );
      continue;
    }

    // Heading (##, ###, ####)
    const headingMatch = line.match(/^(#{2,4})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1].length;
      const text = headingMatch[2].trim();
      blocks.push(
        level === 2 ? (
          <h3 key={`h-${i}`} className="brief-section-title">
            {renderInline(text, `h-${i}`, onCitationClick, citationCount)}
          </h3>
        ) : (
          <h4 key={`h-${i}`} className="brief-subsection-title">
            {renderInline(text, `h-${i}`, onCitationClick, citationCount)}
          </h4>
        )
      );
      i += 1;
      continue;
    }

    // Unordered or checklist list
    if (/^[-*]\s+/.test(line.trim())) {
      const items: ReactNode[] = [];
      const startIdx = i;
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        const raw = lines[i].trim().replace(/^[-*]\s+/, '');
        const checkMatch = raw.match(/^\[( |x|X)\]\s+(.*)$/);
        if (checkMatch) {
          const checked = checkMatch[1].toLowerCase() === 'x';
          items.push(
            <li key={`li-${i}`} className="brief-checklist-item">
              {checked ? (
                <CheckCircle2 size={13} className="checklist-icon checked" aria-hidden="true" />
              ) : (
                <Square size={13} className="checklist-icon" aria-hidden="true" />
              )}
              <span>{renderInline(checkMatch[2], `li-${i}`, onCitationClick, citationCount)}</span>
            </li>
          );
        } else {
          items.push(<li key={`li-${i}`}>{renderInline(raw, `li-${i}`, onCitationClick, citationCount)}</li>);
        }
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${startIdx}`} className="brief-list">
          {items}
        </ul>
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line.trim())) {
      const items: ReactNode[] = [];
      const startIdx = i;
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const raw = lines[i].trim().replace(/^\d+\.\s+/, '');
        items.push(<li key={`ol-${i}`}>{renderInline(raw, `ol-${i}`, onCitationClick, citationCount)}</li>);
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${startIdx}`} className="brief-ordered-list">
          {items}
        </ol>
      );
      continue;
    }

    // Paragraph (preserve soft single-line breaks until next block or blank line)
    const paraLines: string[] = [];
    const startIdx = i;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !/^#{2,4}\s+/.test(lines[i]) &&
      !/^[-*]\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim())
    ) {
      paraLines.push(lines[i]);
      i += 1;
    }
    blocks.push(
      <p key={`p-${startIdx}`} className="brief-paragraph">
        {paraLines.map((pLine, pIdx) => (
          <React.Fragment key={pIdx}>
            {pIdx > 0 && <br />}
            {renderInline(pLine, `p-${startIdx}-${pIdx}`, onCitationClick, citationCount)}
          </React.Fragment>
        ))}
      </p>
    );
  }

  return <div className="markdown-render">{blocks}</div>;
}
