import React from 'react';
import { Eye, FileText, Sparkles } from 'lucide-react';
import { MarkdownBlocks } from '../../components/ui/MarkdownBlocks';
import { ModalShell } from '../../components/ui/ModalShell';
import { formatBytes } from '../../lib/export';
import { canUserPerform } from '../../lib/rbac';
import type { DocumentItem, Role } from '../../types/domain';

interface BriefingModalProps {
  doc: DocumentItem | null;
  role?: Role;
  isGenerating: boolean;
  onClose: () => void;
  onRegenerate: (doc: DocumentItem) => void;
  onInspectReferences: (doc: DocumentItem) => void;
}

export function BriefingModal({ doc, role, isGenerating, onClose, onRegenerate, onInspectReferences }: BriefingModalProps) {
  const canAnalyze = canUserPerform(role, 'documents:analyze');

  return (
    <ModalShell
      open={Boolean(doc)}
      onClose={onClose}
      titleId="briefing-modal-title"
      cardClassName="modal-content briefing-modal"
      headerContent={
        doc ? (
          <div className="briefing-header-info">
            <div className="briefing-title-row">
              <FileText size={20} className="accent-icon" />
              <h2 id="briefing-modal-title">{doc.title}</h2>
            </div>
            <div className="briefing-badges-row">
              <span className={`tag-pill ${doc.classification}`}>{doc.classification}</span>
              <span className={`status-pill ${doc.status}`}>{doc.status}</span>
              <span className="meta-text">{formatBytes(doc.byteSize)}</span>
              <span className="meta-text">Updated {new Date(doc.updatedAt).toLocaleDateString()}</span>
            </div>
          </div>
        ) : null
      }
      footer={
        <button type="button" className="btn-primary" onClick={onClose}>
          Close
        </button>
      }
    >
      {doc && (
        <div className="modal-body">
          <div className="briefing-controls">
            {canAnalyze && (
              <button type="button" className="btn-primary sm" disabled={isGenerating} onClick={() => onRegenerate(doc)}>
                <Sparkles size={14} />
                <span>{isGenerating ? 'Synthesizing Briefing...' : 'Re-Generate Executive Briefing'}</span>
              </button>
            )}
            <button type="button" className="btn-outline sm" onClick={() => onInspectReferences(doc)}>
              <Eye size={14} /> Inspect Chunks
            </button>
          </div>

          <div className="briefing-markdown-content">
            {doc.summary ? (
              <MarkdownBlocks content={doc.summary} />
            ) : (
              <div className="empty-briefing">
                <Sparkles size={24} className="accent-icon" />
                <p>No briefing generated yet.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </ModalShell>
  );
}
