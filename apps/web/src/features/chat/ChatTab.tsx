import React, { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  GitCompare,
  Lock,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Users,
  Zap
} from 'lucide-react';
import { MarkdownBlocks } from '../../components/ui/MarkdownBlocks';
import { formatBytes } from '../../lib/export';
import { canUserPerform } from '../../lib/rbac';
import type {
  AgentMode,
  ChatMessage,
  Department,
  DocumentItem,
  Role,
  SearchMode,
  WorkspaceTabKey
} from '../../types/domain';

interface ChatTabProps {
  role?: Role;
  currentDept?: Department;
  documents: DocumentItem[];
  chatHistory: ChatMessage[];
  question: string;
  setQuestion: (q: string) => void;
  searchMode: SearchMode;
  setSearchMode: (m: SearchMode) => void;
  agentMode?: AgentMode;
  setAgentMode?: (a: AgentMode) => void;
  isQuerying: boolean;
  copiedId: string | null;
  onAskQuestion: (e?: FormEvent, customPrompt?: string) => void;
  onClearChat: () => void;
  onExportChat: () => void;
  onCopyAnswer: (text: string, msgId: string) => void;
  onExportAnswerMarkdown: (msg: ChatMessage) => void;
  onFeedback: (msgId: string, rating: 'positive' | 'negative', questionText: string) => void;
  onOpenBriefing: (doc: DocumentItem) => void;
  onSwitchTab: (tab: WorkspaceTabKey) => void;
  onOpenQuickTool: (mode: 'summarize' | 'checklist' | 'compare') => void;
}

export function ChatTab({
  role,
  currentDept,
  documents,
  chatHistory,
  question,
  setQuestion,
  searchMode,
  setSearchMode,
  agentMode = 'auto',
  setAgentMode,
  isQuerying,
  copiedId,
  onAskQuestion,
  onClearChat,
  onExportChat,
  onCopyAnswer,
  onExportAnswerMarkdown,
  onFeedback,
  onOpenBriefing,
  onSwitchTab,
  onOpenQuickTool
}: ChatTabProps) {
  const canQuery = canUserPerform(role, 'rag:query');
  const [highlightedCitation, setHighlightedCitation] = useState<{ msgId: string; index: number } | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  const handleCitationJump = (msgId: string, citationNumber: number) => {
    setHighlightedCitation({ msgId, index: citationNumber });
    const targetEl = document.getElementById(`citation-${msgId}-${citationNumber}`);
    if (targetEl && typeof targetEl.scrollIntoView === 'function') {
      targetEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
    if (highlightTimerRef.current !== null) {
      window.clearTimeout(highlightTimerRef.current);
    }
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedCitation(null);
    }, 2400);
  };

  return (
    <div className="chat-layout-wrapper">
      {canQuery && (
        <div className="quick-launchpad-card">
          <div className="quick-launchpad-header">
            <div className="icon-badge">
              <Sparkles size={18} />
            </div>
            <div>
              <h4>Enterprise Intelligence Launchpad</h4>
              <p>Instant multi-format document analysis, policy checklists, cross-policy synthesis, and hybrid retrieval</p>
            </div>
          </div>
          <div className="quick-launchpad-actions">
            <button type="button" className="btn-quick-action primary" onClick={() => onOpenQuickTool('summarize')}>
              <FileText size={14} /> Instant Document Summarizer
            </button>
            <button type="button" className="btn-quick-action" onClick={() => onOpenQuickTool('checklist')}>
              <CheckCircle2 size={14} /> Extract Compliance Checklist
            </button>
            <button type="button" className="btn-quick-action" onClick={() => onOpenQuickTool('compare')}>
              <GitCompare size={14} /> Cross-Policy Comparison
            </button>
          </div>
        </div>
      )}

      <div className="chat-layout">
        <div className="chat-conversation-panel">
          <div className="department-barrier-banner">
            <div className="barrier-info-text">
              <Lock size={15} />
              <span>
                Query execution strictly bounded to <strong>{currentDept?.name}</strong>. Cross-department data leakage is prevented at API
                & PostgreSQL RLS layers.
              </span>
            </div>
            {chatHistory.length > 0 && (
              <div className="chat-top-actions">
                <button type="button" className="btn-chip" onClick={onExportChat} title="Export Transcript">
                  <Download size={13} /> Export
                </button>
                <button type="button" className="btn-chip danger" onClick={onClearChat} title="Clear Messages">
                  <Trash2 size={13} /> Clear
                </button>
              </div>
            )}
          </div>

          <div className="chat-message-list">
            {!canQuery ? (
              <div className="chat-empty-state">
                <div className="empty-icon-wrap">
                  <Lock size={32} />
                </div>
                <h3>Read-Only Compliance Auditor Session</h3>
                <p>
                  Compliance Auditors have read-only access to the Document Library, Immutable Audit Trail, and SRE Observability.
                  Interactive copilot prompts and document mutations are restricted by least-privilege RBAC.
                </p>
              </div>
            ) : chatHistory.length === 0 ? (
              <div className="chat-empty-state">
                <div className="empty-icon-wrap">
                  <Sparkles size={32} />
                </div>
                <h3>Start Grounded Intelligence Query</h3>
                <p>
                  Ask questions against authenticated documents in <strong>{currentDept?.name}</strong>. Responses are anchored to verified
                  vector chunks with citations.
                </p>

                <div className="suggested-prompts">
                  <span className="suggested-header">Suggested Inquiries for {currentDept?.name}:</span>
                  {currentDept?.name === 'Operations' && (
                    <>
                      <button
                        type="button"
                        className="prompt-chip"
                        onClick={() => onAskQuestion(undefined, 'What is the procedure for a Sev 1 incident?')}
                      >
                        "What is the procedure for a Sev 1 incident?"
                      </button>
                      <button
                        type="button"
                        className="prompt-chip"
                        onClick={() => onAskQuestion(undefined, 'What are the Zero Trust infrastructure security rules?')}
                      >
                        "What are the Zero Trust infrastructure security rules?"
                      </button>
                    </>
                  )}
                  {currentDept?.name === 'Finance' && (
                    <>
                      <button
                        type="button"
                        className="prompt-chip"
                        onClick={() => onAskQuestion(undefined, 'What are the meal allowances and per diem limits for travel?')}
                      >
                        "What are the meal allowances and per diem limits for travel?"
                      </button>
                      <button
                        type="button"
                        className="prompt-chip"
                        onClick={() => onAskQuestion(undefined, 'What are the spend thresholds for VP and CFO approval?')}
                      >
                        "What are the spend thresholds for VP and CFO approval?"
                      </button>
                    </>
                  )}
                  {currentDept?.name === 'Legal' && (
                    <>
                      <button
                        type="button"
                        className="prompt-chip"
                        onClick={() => onAskQuestion(undefined, 'What are the GDPR Right to Erasure terms in the MSA?')}
                      >
                        "What are the GDPR Right to Erasure terms in the MSA?"
                      </button>
                      <button
                        type="button"
                        className="prompt-chip"
                        onClick={() => onAskQuestion(undefined, 'What is Acme policy regarding customer IP in AI model outputs?')}
                      >
                        "What is Acme policy regarding customer IP in AI model outputs?"
                      </button>
                    </>
                  )}
                  {currentDept?.name !== 'Operations' && currentDept?.name !== 'Finance' && currentDept?.name !== 'Legal' && (
                    <button
                      type="button"
                      className="prompt-chip"
                      onClick={() => onAskQuestion(undefined, `Summarize the documents available in ${currentDept?.name}.`)}
                    >
                      "Summarize the documents available in {currentDept?.name}."
                    </button>
                  )}
                </div>
              </div>
            ) : (
              chatHistory.map((msg, msgIdx) => {
                const precedingQuestion =
                  chatHistory
                    .slice(0, msgIdx)
                    .reverse()
                    .find(m => m.sender === 'user')?.text || '';
                return (
                <div key={msg.id} className={`chat-bubble-row ${msg.sender}`}>
                  <div className="chat-avatar">{msg.sender === 'assistant' ? <Bot size={18} /> : <Users size={16} />}</div>
                  <div className="chat-bubble-content">
                    <div className="chat-meta">
                      <span className="sender-name">{msg.sender === 'assistant' ? msg.agent?.name || 'Enterprise Copilot' : 'You'}</span>
                      <span className="timestamp">{msg.timestamp}</span>
                      {msg.agent && (
                        <span
                          className={`agent-badge-pill ${msg.agent.id}`}
                          title={`${msg.agent.reason} (${msg.agent.confidencePct}% confidence)`}
                        >
                          <Bot size={11} />
                          <span>
                            {msg.agent.autoRouted ? `Auto: ${msg.agent.shortLabel}` : msg.agent.shortLabel}
                          </span>
                        </span>
                      )}
                      {msg.routing && (
                        <span
                          className="route-pill"
                          title={`${msg.routing.reason}${msg.routing.fallbackUsed ? ' (with automatic hybrid safety fallback)' : ''}`}
                        >
                          <Zap size={11} />
                          <span>
                            {msg.routing.autoRouted ? `Auto → ${msg.routing.resolvedMode}` : msg.routing.resolvedMode}
                          </span>
                        </span>
                      )}
                      {msg.generation && <span className="model-tag">{msg.generation}</span>}
                      {msg.verification && (
                        <span
                          className={`grounding-pill ${msg.verification.status}`}
                          title={`Claim Groundedness: ${msg.verification.supportedStatements}/${msg.verification.totalStatements} claims verified against citations`}
                        >
                          {msg.verification.status === 'verified' ? <ShieldCheck size={12} /> : <AlertTriangle size={12} />}
                          <span>
                            {msg.verification.scorePct}% Grounded ({msg.verification.supportedStatements}/
                            {msg.verification.totalStatements})
                          </span>
                        </span>
                      )}
                    </div>

                    {msg.dlpNotice && (
                      <div className="dlp-egress-notice">
                        <ShieldCheck size={13} />
                        <span>{msg.dlpNotice}</span>
                      </div>
                    )}

                    {msg.routing?.domainMismatchHint && (
                      <div className="domain-advisory-note">
                        <AlertTriangle size={13} />
                        <span>{msg.routing.domainMismatchHint}</span>
                      </div>
                    )}

                    <div className="chat-text">
                      {msg.sender === 'assistant' ? (
                        <MarkdownBlocks
                          content={msg.text}
                          citationCount={msg.citations?.length || 0}
                          onCitationClick={num => handleCitationJump(msg.id, num)}
                        />
                      ) : (
                        msg.text
                      )}
                    </div>

                    {msg.verification && msg.verification.verifiedFacts.length > 0 && (
                      <div className="verification-facts-row">
                        <span className="facts-label">Verified Evidence Anchor:</span>
                        {msg.verification.verifiedFacts.slice(0, 3).map((fact, fIdx) => (
                          <span key={fIdx} className="fact-chip">
                            <Check size={11} /> {fact}
                          </span>
                        ))}
                      </div>
                    )}

                    {msg.citations && msg.citations.length > 0 && (
                      <div className="citations-tray">
                        <span className="citations-title">
                          <BookOpen size={14} />
                          Verified Department Evidence ({msg.citations.length})
                        </span>
                        <div className="citations-grid">
                          {msg.citations.map((c, idx) => (
                            <div
                              key={idx}
                              id={`citation-${msg.id}-${idx + 1}`}
                              className={`citation-card${
                                highlightedCitation?.msgId === msg.id && highlightedCitation.index === idx + 1 ? ' highlighted' : ''
                              }`}
                            >
                              <div className="citation-card-header">
                                <span className="citation-num">[{idx + 1}]</span>
                                <strong className="citation-title" title={c.title}>
                                  {c.title}
                                </strong>
                                {c.matchType && (
                                  <span className={`match-badge ${c.matchType}`}>
                                    {c.matchType === 'hybrid'
                                      ? '✨ Hybrid Match'
                                      : c.matchType === 'vector'
                                      ? '⚡ Dense Vector'
                                      : '📝 Lexical Match'}
                                  </span>
                                )}
                                <div className="citation-scores-row">
                                  {c.vectorScore !== undefined && c.vectorScore > 0 && (
                                    <span className="citation-score-item" title="Vector Cosine Similarity">
                                      Cosine: <strong>{Math.round(c.vectorScore * 100)}%</strong>
                                    </span>
                                  )}
                                  <span className={`score-badge ${c.score > 0.015 || c.score > 0.4 ? 'high' : 'medium'}`}>
                                    {c.matchType === 'hybrid'
                                      ? `RRF Rank: ${Math.round(c.score * 1000) / 10}`
                                      : `${Math.round(Math.max(0, Math.min(1, c.score)) * 100)}% match`}
                                  </span>
                                </div>
                              </div>
                              <p className="citation-snippet">{c.text}</p>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {msg.sender === 'assistant' && (
                      <div className="message-toolbar">
                        <button
                          type="button"
                          className="btn-toolbar"
                          onClick={() => onCopyAnswer(msg.text, msg.id)}
                          title="Copy Answer"
                        >
                          {copiedId === msg.id ? <Check size={13} className="accent-icon" /> : <Copy size={13} />}
                          <span>{copiedId === msg.id ? 'Copied' : 'Copy'}</span>
                        </button>

                        <button
                          type="button"
                          className="btn-toolbar"
                          onClick={() => onExportAnswerMarkdown(msg)}
                          title="Export Markdown Document with Citations"
                        >
                          <Download size={13} />
                          <span>Export .md</span>
                        </button>

                        <button
                          type="button"
                          className={`btn-toolbar ${msg.feedback === 'positive' ? 'rated' : ''}`}
                          onClick={() => onFeedback(msg.id, 'positive', precedingQuestion)}
                          title="Helpful Answer"
                        >
                          <ThumbsUp size={13} />
                        </button>

                        <button
                          type="button"
                          className={`btn-toolbar ${msg.feedback === 'negative' ? 'rated' : ''}`}
                          onClick={() => onFeedback(msg.id, 'negative', precedingQuestion)}
                          title="Not Helpful"
                        >
                          <ThumbsDown size={13} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                );
              })
            )}
            {isQuerying && (
              <div className="chat-bubble-row assistant">
                <div className="chat-avatar">
                  <Bot size={18} />
                </div>
                <div className="chat-bubble-content">
                  <div className="query-loader">
                    <div className="pulse-dot" />
                    <span>Searching pgvector index and formulating grounded response...</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {canQuery && (
            <>
              <div className="composer-controls-bar">
                <div className="search-mode-selector">
                  <span className="search-mode-label">Retrieval:</span>
                  <button
                    type="button"
                    className={`mode-pill ${searchMode === 'auto' ? 'active' : ''}`}
                    onClick={() => setSearchMode('auto')}
                    title="Adaptive RAG Router automatically picks Lexical, Dense Vector, or Hybrid RRF + Reranking based on prompt cues"
                  >
                    <Sparkles size={12} /> Auto (Adaptive) <span className="recommended-tag">Best</span>
                  </button>
                  <button
                    type="button"
                    className={`mode-pill ${searchMode === 'hybrid' ? 'active' : ''}`}
                    onClick={() => setSearchMode('hybrid')}
                    title="Hybrid search combines dense pgvector semantic embeddings with PostgreSQL full-text tsvector rank using Reciprocal Rank Fusion (k=60)"
                  >
                    Hybrid RRF
                  </button>
                  <button
                    type="button"
                    className={`mode-pill ${searchMode === 'vector' ? 'active' : ''}`}
                    onClick={() => setSearchMode('vector')}
                    title="Dense 1536-dimensional vector embedding cosine similarity"
                  >
                    <Zap size={12} /> Dense Vector
                  </button>
                  <button
                    type="button"
                    className={`mode-pill ${searchMode === 'keyword' ? 'active' : ''}`}
                    onClick={() => setSearchMode('keyword')}
                    title="PostgreSQL English tsvector / websearch_to_tsquery lexical match"
                  >
                    <Search size={12} /> Lexical
                  </button>
                </div>

                {setAgentMode && (
                  <div className="agent-selector-wrap">
                    <label htmlFor="chat-agent-select" className="search-mode-label">
                      Specialist Agent:
                    </label>
                    <select
                      id="chat-agent-select"
                      className="agent-select-inline"
                      value={agentMode}
                      onChange={e => setAgentMode(e.target.value as AgentMode)}
                      title="Route prompts automatically to a specialized domain persona (Finance, Legal, Ops/SRE, HR, Security) or select explicitly"
                    >
                      <option value="auto">Auto Agent Router</option>
                      <option value="finance">Finance &amp; Treasury Agent</option>
                      <option value="legal">Legal &amp; Compliance Agent</option>
                      <option value="operations">Operations &amp; SRE Agent</option>
                      <option value="hr">People &amp; HR Policy Agent</option>
                      <option value="security">Zero-Trust Security Agent</option>
                      <option value="general">General Enterprise Copilot</option>
                    </select>
                  </div>
                )}
              </div>

              <form onSubmit={onAskQuestion} className="chat-input-bar">
                <textarea
                  rows={2}
                  value={question}
                  onChange={e => setQuestion(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      onAskQuestion();
                    }
                  }}
                  placeholder={`Ask a question bounded to ${currentDept?.name || 'department'}... (Press Enter to send)`}
                />
                <button type="submit" className="btn-send" disabled={isQuerying || !question.trim()} aria-label="Send query">
                  <Send size={16} />
                </button>
              </form>
            </>
          )}
        </div>

        <div className="chat-info-rail">
          <div className="rail-card">
            <h3>Active Department Scope</h3>
            <div className="rail-stat-row">
              <span>Department</span>
              <strong>{currentDept?.name}</strong>
            </div>
            <div className="rail-stat-row">
              <span>Indexed Documents</span>
              <strong>{documents.length}</strong>
            </div>
            <div className="rail-stat-row">
              <span>Security Boundary</span>
              <span className="status-pill ready">Isolated</span>
            </div>
            <div className="rail-stat-row">
              <span>Retrieval Engine</span>
              <small>Adaptive RRF + Reranker</small>
            </div>
            <div className="rail-stat-row">
              <span>Active Agent Mode</span>
              <small>{agentMode === 'auto' ? 'Auto Domain Router' : agentMode}</small>
            </div>
          </div>

          <div className="rail-card">
            <h3>Department Documents</h3>
            <div className="rail-docs-list">
              {documents.length === 0 ? (
                <p className="muted-text">No documents indexed in this department.</p>
              ) : (
                documents.slice(0, 5).map(doc => (
                  <button
                    key={doc.id}
                    type="button"
                    className="rail-doc-item clickable"
                    style={{ width: '100%', textAlign: 'left', background: 'transparent', border: 'none' }}
                    onClick={() => onOpenBriefing(doc)}
                    title="Click to view AI Briefing"
                  >
                    <FileText size={14} className="rail-doc-icon" />
                    <div className="rail-doc-details">
                      <span className="rail-doc-title">{doc.title}</span>
                      <span className="rail-doc-meta">
                        {formatBytes(doc.byteSize)} · {doc.classification}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
            {documents.length > 5 && (
              <button type="button" className="btn-link" onClick={() => onSwitchTab('documents')}>
                View all {documents.length} documents →
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
