import React from 'react';
import { Bot, Check, CheckCircle2, Copy, Download, FileText, GitCompare, Sparkles } from 'lucide-react';
import { MarkdownBlocks } from '../../components/ui/MarkdownBlocks';
import { ModalShell } from '../../components/ui/ModalShell';
import { formatBytes, triggerFileDownload } from '../../lib/export';
import type { DocumentItem } from '../../types/domain';

interface QuickToolsModalProps {
  open: boolean;
  onClose: () => void;
  documents: DocumentItem[];
  quickToolMode: 'summarize' | 'checklist' | 'compare' | 'adhoc';
  setQuickToolMode: (m: 'summarize' | 'checklist' | 'compare' | 'adhoc') => void;
  selectedToolDocId: string;
  setSelectedToolDocId: (id: string) => void;
  selectedToolDocId2: string;
  setSelectedToolDocId2: (id: string) => void;
  summaryStyle: 'executive' | 'checklist' | 'risks' | 'takeaways';
  setSummaryStyle: (s: 'executive' | 'checklist' | 'risks' | 'takeaways') => void;
  adHocText: string;
  setAdHocText: (t: string) => void;
  quickResult: { title: string; subtitle?: string; content: string } | null;
  setQuickResult: (r: { title: string; subtitle?: string; content: string } | null) => void;
  isGeneratingTool: boolean;
  copiedResult: boolean;
  onCopyResult: (content: string) => void;
  onRunSummarize: (docId?: string, style?: 'executive' | 'checklist' | 'risks' | 'takeaways') => void;
  onRunCompare: () => void;
  onAskInChat: (prompt: string) => void;
}

export function QuickToolsModal({
  open,
  onClose,
  documents,
  quickToolMode,
  setQuickToolMode,
  selectedToolDocId,
  setSelectedToolDocId,
  selectedToolDocId2,
  setSelectedToolDocId2,
  summaryStyle,
  setSummaryStyle,
  adHocText,
  setAdHocText,
  quickResult,
  setQuickResult,
  isGeneratingTool,
  copiedResult,
  onCopyResult,
  onRunSummarize,
  onRunCompare,
  onAskInChat
}: QuickToolsModalProps) {
  return (
    <ModalShell
      open={open}
      onClose={onClose}
      titleId="quick-tools-modal-title"
      cardClassName="modal-content intelligence-modal"
      headerContent={
        <div>
          <h2 id="quick-tools-modal-title">Enterprise Intelligence & Resource Tools</h2>
          <p>Instant multi-format document briefings, compliance checklists, cross-policy alignment, and ad-hoc analysis</p>
        </div>
      }
      footer={
        <button type="button" className="btn-primary" onClick={onClose}>
          Done
        </button>
      }
    >
      <div className="tool-nav-tabs">
        <button
          type="button"
          className={`tool-nav-tab ${quickToolMode === 'summarize' ? 'active' : ''}`}
          onClick={() => {
            setQuickToolMode('summarize');
            setQuickResult(null);
          }}
        >
          <Sparkles size={14} /> Multi-Style Summarizer
        </button>
        <button
          type="button"
          className={`tool-nav-tab ${quickToolMode === 'checklist' ? 'active' : ''}`}
          onClick={() => {
            setQuickToolMode('checklist');
            setSummaryStyle('checklist');
            setQuickResult(null);
            if (selectedToolDocId) onRunSummarize(selectedToolDocId, 'checklist');
          }}
        >
          <CheckCircle2 size={14} /> Compliance Checklist
        </button>
        <button
          type="button"
          className={`tool-nav-tab ${quickToolMode === 'compare' ? 'active' : ''}`}
          onClick={() => {
            setQuickToolMode('compare');
            setQuickResult(null);
          }}
        >
          <GitCompare size={14} /> Cross-Policy Comparison
        </button>
        <button
          type="button"
          className={`tool-nav-tab ${quickToolMode === 'adhoc' ? 'active' : ''}`}
          onClick={() => {
            setQuickToolMode('adhoc');
            setQuickResult(null);
          }}
        >
          <FileText size={14} /> Ad-Hoc Text Analysis
        </button>
      </div>

      <div className="tool-body-pane">
        {(quickToolMode === 'summarize' || quickToolMode === 'checklist') && (
          <>
            <div className="field-group">
              <label>Select Target Enterprise Resource</label>
              <select
                className="form-select"
                value={selectedToolDocId || documents[0]?.id || ''}
                onChange={e => setSelectedToolDocId(e.target.value)}
              >
                {documents.map(d => (
                  <option key={d.id} value={d.id}>
                    {d.title} ({formatBytes(d.byteSize)})
                  </option>
                ))}
              </select>
            </div>

            {quickToolMode === 'summarize' && (
              <div className="field-group">
                <label>Select Intelligence Digest Style</label>
                <div className="style-selector-grid">
                  {(
                    [
                      ['executive', '👔 Executive Brief', 'Strategic overview, scope, and enterprise business impact.'],
                      ['checklist', '📋 Compliance Checklist', 'Mandatory obligations, thresholds, roles, and audit points.'],
                      ['risks', '⚠️ Risk & Exceptions', 'Identified liabilities, prohibited actions, and escalation matrix.'],
                      ['takeaways', '💡 Key Takeaways', 'Bullet rules, quantitative limits, and quick decision parameters.']
                    ] as const
                  ).map(([key, label, desc]) => (
                    <button
                      key={key}
                      type="button"
                      className={`style-choice-btn ${summaryStyle === key ? 'active' : ''}`}
                      onClick={() => setSummaryStyle(key)}
                    >
                      <strong>{label}</strong>
                      <span>{desc}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="tool-actions-row">
              <button
                type="button"
                className="btn-primary"
                disabled={isGeneratingTool || !documents.length}
                onClick={() =>
                  onRunSummarize(selectedToolDocId || documents[0]?.id, quickToolMode === 'checklist' ? 'checklist' : summaryStyle)
                }
              >
                <Sparkles size={14} />
                <span>
                  {isGeneratingTool
                    ? 'Synthesizing with Enterprise Engine...'
                    : quickToolMode === 'checklist'
                    ? 'Extract Compliance Checklist'
                    : 'Generate Intelligence Digest'}
                </span>
              </button>
            </div>
          </>
        )}

        {quickToolMode === 'compare' && (
          <>
            <div className="tool-compare-grid">
              <div className="field-group">
                <label>Document A (Baseline Policy)</label>
                <select
                  className="form-select"
                  value={selectedToolDocId || documents[0]?.id || ''}
                  onChange={e => setSelectedToolDocId(e.target.value)}
                >
                  {documents.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field-group">
                <label>Document B (Comparative Policy)</label>
                <select
                  className="form-select"
                  value={selectedToolDocId2 || documents[1]?.id || documents[0]?.id || ''}
                  onChange={e => setSelectedToolDocId2(e.target.value)}
                >
                  {documents.map(d => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="tool-actions-row">
              <button type="button" className="btn-primary" disabled={isGeneratingTool || documents.length < 2} onClick={onRunCompare}>
                <GitCompare size={14} />
                <span>{isGeneratingTool ? 'Analyzing Cross-Policy Harmonization...' : 'Synthesize Policy Alignment & Handoffs'}</span>
              </button>
            </div>
          </>
        )}

        {quickToolMode === 'adhoc' && (
          <>
            <div className="field-group">
              <label>Paste Raw Resource Text or Policy Notes (Min. 20 chars)</label>
              <textarea
                rows={5}
                className="form-select"
                style={{ height: 'auto', resize: 'vertical', fontFamily: 'inherit' }}
                placeholder="Paste contract excerpt, vendor policy, email, or meeting notes here..."
                value={adHocText}
                onChange={e => setAdHocText(e.target.value)}
              />
            </div>
            <div className="field-group">
              <label>Select Digest Format</label>
              <div className="style-selector-grid">
                {(
                  [
                    ['executive', '👔 Executive Brief'],
                    ['checklist', '📋 Compliance Checklist'],
                    ['risks', '⚠️ Risk Analysis'],
                    ['takeaways', '💡 Key Takeaways']
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`style-choice-btn ${summaryStyle === key ? 'active' : ''}`}
                    onClick={() => setSummaryStyle(key)}
                  >
                    <strong>{label}</strong>
                  </button>
                ))}
              </div>
            </div>
            <div className="tool-actions-row">
              <button
                type="button"
                className="btn-primary"
                disabled={isGeneratingTool || adHocText.trim().length < 20}
                onClick={() => onRunSummarize(undefined, summaryStyle)}
              >
                <Sparkles size={14} />
                <span>{isGeneratingTool ? 'Analyzing Raw Content...' : 'Summarize Text'}</span>
              </button>
            </div>
          </>
        )}

        {quickResult && (
          <div className="tool-result-panel">
            <div className="tool-result-header">
              <div>
                <h4>{quickResult.title}</h4>
                {quickResult.subtitle && <p className="meta-text">{quickResult.subtitle}</p>}
              </div>
              <div className="tool-result-actions">
                <button type="button" className="btn-toolbar" onClick={() => onCopyResult(quickResult.content)}>
                  {copiedResult ? <Check size={13} className="accent-icon" /> : <Copy size={13} />}
                  <span>{copiedResult ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  className="btn-toolbar"
                  onClick={() =>
                    triggerFileDownload(`digest-${Date.now()}.md`, `# ${quickResult.title}\n\n${quickResult.content}`, 'text/markdown')
                  }
                >
                  <Download size={13} /> Export
                </button>
                <button
                  type="button"
                  className="btn-toolbar"
                  onClick={() =>
                    onAskInChat(`Based on this analysis:\n\n${quickResult.content.slice(0, 300)}...\n\nWhat are the next operational steps?`)
                  }
                >
                  <Bot size={13} /> Ask in Chat
                </button>
              </div>
            </div>

            <MarkdownBlocks content={quickResult.content} />
          </div>
        )}
      </div>
    </ModalShell>
  );
}
