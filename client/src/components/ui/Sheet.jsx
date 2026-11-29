import { X } from 'lucide-react';

export default function Sheet({ open, onClose, title, children }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/30 flex items-end justify-center lg:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
    >
      <div
        className="w-full max-h-[82vh] bg-surface border-t border-border rounded-t-[20px] shadow-card flex flex-col pb-[env(safe-area-inset-bottom)] transition-transform duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border">
          <h2 className="font-display text-lg uppercase tracking-wide text-ink">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center rounded-full border border-border text-ink hover:border-ink/40 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}
