import React, { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CornerDownLeft, Search, X } from 'lucide-react';

export interface CommandPaletteItem {
  id: string;
  group: 'Navigation' | 'Departments' | 'Quick Actions' | 'Session';
  label: string;
  meta?: string;
  icon: ReactNode;
  keywords?: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  items: CommandPaletteItem[];
}

export function CommandPalette({ open, onClose, items }: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      item =>
        item.label.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q) ||
        (item.meta || '').toLowerCase().includes(q) ||
        (item.keywords || '').toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    if (!open) return;
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(focusTimer);
  }, [open]);

  const handleClose = () => {
    setQuery('');
    setActiveIndex(0);
    onClose();
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setQuery('');
        setActiveIndex(0);
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex(i => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex(i => (filtered.length ? (i - 1 + filtered.length) % filtered.length : 0));
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        const chosen = filtered[activeIndex];
        setQuery('');
        setActiveIndex(0);
        onClose();
        chosen.onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  const grouped: Array<{ group: string; entries: Array<{ item: CommandPaletteItem; flatIdx: number }> }> = [];
  filtered.forEach((item, flatIdx) => {
    const existing = grouped.find(g => g.group === item.group);
    if (existing) existing.entries.push({ item, flatIdx });
    else grouped.push({ group: item.group, entries: [{ item, flatIdx }] });
  });

  return (
    <div className="modal-backdrop" onClick={handleClose} role="presentation">
      <div
        className="cmd-palette-card"
        role="dialog"
        aria-modal="true"
        aria-label="Quick Command Palette"
        onClick={e => e.stopPropagation()}
      >
        <div className="cmd-palette-search">
          <Search size={17} aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={e => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Jump to workspace, switch department, or run action..."
            aria-label="Search commands"
          />
          <button type="button" className="btn-close" onClick={handleClose} aria-label="Close command palette">
            <X size={16} />
          </button>
        </div>

        <div className="cmd-palette-list" role="listbox" aria-label="Available commands">
          {filtered.length === 0 ? (
            <div style={{ padding: '24px 12px', textAlign: 'center', fontSize: '13px', color: 'var(--text-muted)' }}>
              No matching commands for “{query}”.
            </div>
          ) : (
            grouped.map(({ group, entries }) => (
              <React.Fragment key={group}>
                <div className="cmd-palette-group">{group}</div>
                {entries.map(({ item, flatIdx }) => (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={flatIdx === activeIndex}
                    className={`cmd-palette-item${flatIdx === activeIndex ? ' active' : ''}`}
                    onMouseEnter={() => setActiveIndex(flatIdx)}
                    onClick={() => {
                      handleClose();
                      item.onSelect();
                    }}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                    {item.meta && <span className="cmd-palette-item-meta">{item.meta}</span>}
                  </button>
                ))}
              </React.Fragment>
            ))
          )}
        </div>

        <div className="cmd-palette-footer">
          <span>
            <span className="cmd-kbd-hint">↑↓</span> Navigate · <span className="cmd-kbd-hint">
              <CornerDownLeft size={10} style={{ display: 'inline', verticalAlign: '-1px' }} />
            </span>{' '}
            Run · <span className="cmd-kbd-hint">Esc</span> Close
          </span>
          <span>{filtered.length} commands</span>
        </div>
      </div>
    </div>
  );
}
