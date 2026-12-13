import React, { useState } from 'react';
import { AlertTriangle, ShieldCheck, X } from 'lucide-react';
import type { PendingMutationConfirmation } from '../types/studio';

interface Props {
  confirmation: PendingMutationConfirmation | null;
  onCancel: () => void;
}

export const ConfirmationModal: React.FC<Props> = ({ confirmation, onCancel }) => {
  const [executing, setExecuting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!confirmation) return null;

  const handleConfirm = async () => {
    setExecuting(true);
    setError(null);
    try {
      await confirmation.onConfirm();
      onCancel();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed.');
    } finally {
      setExecuting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workspace-confirm-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-[#2B3140] bg-[#12151B] p-6 space-y-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            {confirmation.destructive ? (
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0 mt-0.5" />
            ) : (
              <ShieldCheck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            )}
            <div>
              <h2
                id="workspace-confirm-title"
                className="font-display text-base font-semibold text-white"
              >
                {confirmation.title}
              </h2>
              <p className="text-xs text-[#94A3B8] mt-1">
                Google Workspace · {confirmation.service.toUpperCase()}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={executing}
            className="p-1 text-[#94A3B8] hover:text-white rounded-md cursor-pointer"
            aria-label="Cancel action"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[#CBD5E1] leading-relaxed">{confirmation.summary}</p>

        {confirmation.details.length > 0 && (
          <div className="rounded-lg border border-[#232834] bg-[#0B0D11] p-3.5 space-y-1.5">
            {confirmation.details.map((detail, idx) => (
              <p key={idx} className="text-xs text-[#94A3B8] font-mono break-words">
                {detail}
              </p>
            ))}
          </div>
        )}

        {error && (
          <div className="rounded-lg border border-red-500/40 bg-red-950/30 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        <div className="flex items-center justify-end gap-2.5 pt-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={executing}
            className="px-4 py-2 text-xs font-medium rounded-lg border border-[#232834] bg-[#181C24] text-[#CBD5E1] hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={executing}
            className={`px-4 py-2 text-xs font-medium rounded-lg text-white transition-colors cursor-pointer disabled:opacity-50 ${
              confirmation.destructive
                ? 'bg-red-600 hover:bg-red-500'
                : 'bg-[#4F8BFF] hover:bg-[#6BA0FF]'
            }`}
          >
            {executing ? 'Applying…' : confirmation.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
};
