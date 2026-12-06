import React from 'react';
import { CheckCircle2 } from 'lucide-react';

export function MarkdownBlocks({ content }: { content: string }) {
  return (
    <div className="markdown-render">
      {content.split('\n\n').map((paragraph, i) => {
        if (paragraph.startsWith('### ') || paragraph.startsWith('## ')) {
          return (
            <h3 key={i} className="brief-section-title">
              {paragraph.replace(/^#+\s*/, '')}
            </h3>
          );
        }
        if (
          paragraph.startsWith('- [ ]') ||
          paragraph.startsWith('- [x]') ||
          paragraph.startsWith('- ') ||
          paragraph.startsWith('* ')
        ) {
          return (
            <ul key={i} className="brief-list">
              {paragraph.split('\n').map((item, j) => {
                const isCheck = item.includes('[ ]') || item.includes('[x]');
                return (
                  <li key={j} style={isCheck ? { listStyleType: 'none', marginLeft: '-15px' } : undefined}>
                    {isCheck ? (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                        <CheckCircle2 size={13} color="#10b981" />
                        <span>{item.replace(/^[-*]\s*\[[ x]\]\s*/, '')}</span>
                      </span>
                    ) : (
                      item.replace(/^[-*]\s*/, '')
                    )}
                  </li>
                );
              })}
            </ul>
          );
        }
        return (
          <p key={i} className="brief-paragraph">
            {paragraph}
          </p>
        );
      })}
    </div>
  );
}
