import React from 'react';
import { ModalShell } from '../../components/ui/ModalShell';

interface ReferencesModalProps {
  refs: { title: string; chunks: { chunk: number; text: string; tokenCount: number }[] } | null;
  onClose: () => void;
}

export function ReferencesModal({ refs, onClose }: ReferencesModalProps) {
  return (
    <ModalShell
      open={Boolean(refs)}
      onClose={onClose}
      titleId="references-modal-title"
      headerContent={
        refs ? (
          <div>
            <h2 id="references-modal-title">{refs.title}</h2>
            <p>Vectorized Document Chunks & Knowledge References (1536-d)</p>
          </div>
        ) : null
      }
      footer={
        <button type="button" className="btn-primary" onClick={onClose}>
          Done
        </button>
      }
    >
      {refs && (
        <div className="modal-body">
          <div className="chunk-list">
            {refs.chunks.map(chunk => (
              <div key={chunk.chunk} className="chunk-card">
                <div className="chunk-header">
                  <strong>Chunk #{chunk.chunk + 1}</strong>
                  <span className="token-count">~{chunk.tokenCount} estimated tokens</span>
                </div>
                <pre className="chunk-text">{chunk.text}</pre>
              </div>
            ))}
          </div>
        </div>
      )}
    </ModalShell>
  );
}
