'use client';

import { useEffect, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirmer',
  cancelLabel = 'Annuler',
  danger = true,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (open) {
      const t = setTimeout(() => setVisible(true), 10);
      return () => clearTimeout(t);
    } else {
      setVisible(false);
    }
  }, [open]);

  if (!open) return null;

  return (
    <div
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
      style={{
        position: 'fixed', inset: 0, zIndex: 2000,
        background: 'rgba(15,23,42,0.5)',
        backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        padding: 16,
        opacity: visible ? 1 : 0,
        transition: 'opacity 0.2s ease',
      }}
    >
      <div style={{
        background: '#fff',
        borderRadius: 20,
        padding: '28px 32px',
        width: '100%',
        maxWidth: 400,
        boxShadow: '0 32px 80px rgba(0,0,0,0.22)',
        transform: visible ? 'scale(1) translateY(0)' : 'scale(0.94) translateY(12px)',
        transition: 'transform 0.25s cubic-bezier(0.34,1.56,0.64,1)',
      }}>
        {/* Header */}
        <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 42, height: 42, borderRadius: 12, flexShrink: 0,
              background: danger ? '#fee2e2' : '#fffbeb',
              color: danger ? '#dc2626' : '#d97706',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <AlertTriangle size={20} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: 16, fontWeight: 700, color: '#0f172a' }}>{title}</h3>
            </div>
          </div>
          <button
            onClick={onCancel}
            style={{
              background: '#f1f5f9', border: 'none', borderRadius: 8,
              padding: 6, cursor: 'pointer', color: '#64748b',
              display: 'flex', alignItems: 'center', flexShrink: 0,
              transition: 'background 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.background = '#e2e8f0')}
            onMouseLeave={e => (e.currentTarget.style.background = '#f1f5f9')}
          >
            <X size={15} />
          </button>
        </div>

        {/* Message */}
        <p style={{
          margin: '0 0 24px',
          fontSize: 13.5, color: '#475569', lineHeight: 1.6,
          paddingLeft: 54,
        }}>
          {message}
        </p>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 10, paddingLeft: 54 }}>
          <button
            onClick={onCancel}
            style={{
              flex: 1, padding: '10px 16px', borderRadius: 10,
              background: '#f1f5f9', border: 'none', cursor: 'pointer',
              fontSize: 13.5, fontWeight: 600, color: '#475569',
              transition: 'background 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.background = '#e2e8f0')}
            onMouseLeave={e => (e.currentTarget.style.background = '#f1f5f9')}
          >
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            style={{
              flex: 1, padding: '10px 16px', borderRadius: 10,
              background: danger
                ? 'linear-gradient(135deg,#ef4444,#dc2626)'
                : 'linear-gradient(135deg,#f59e0b,#d97706)',
              border: 'none', cursor: 'pointer',
              fontSize: 13.5, fontWeight: 600, color: '#fff',
              boxShadow: danger
                ? '0 4px 12px rgba(239,68,68,0.35)'
                : '0 4px 12px rgba(245,158,11,0.35)',
              transition: 'opacity 0.15s',
            }}
            onMouseEnter={e => (e.currentTarget.style.opacity = '0.88')}
            onMouseLeave={e => (e.currentTarget.style.opacity = '1')}
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
