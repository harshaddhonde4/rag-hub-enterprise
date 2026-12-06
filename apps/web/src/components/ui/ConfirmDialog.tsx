import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { ModalShell } from './ModalShell';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel
}: ConfirmDialogProps) {
  return (
    <ModalShell
      open={open}
      onClose={onCancel}
      titleId="confirm-dialog-title"
      cardClassName="modal-card"
      headerContent={
        <div className="modal-header-left">
          <div className="modal-header-icon" style={{ background: 'rgba(239, 68, 68, 0.15)', color: '#ef4444' }}>
            <AlertTriangle size={20} />
          </div>
          <div>
            <h3 id="confirm-dialog-title">{title}</h3>
          </div>
        </div>
      }
      footer={
        <>
          <button type="button" className="btn-outline" onClick={onCancel}>
            Cancel
          </button>
          <button type="button" className="btn-danger" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </>
      }
    >
      <div className="modal-body">
        <p style={{ margin: 0, lineHeight: 1.5 }}>{message}</p>
      </div>
    </ModalShell>
  );
}
