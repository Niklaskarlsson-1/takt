'use client';

import { useEffect, useRef } from 'react';

/** Ett modalt fönster byggt på <dialog>, som sköter fokus och Escape själv. */
export function Dialog({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="dialog-title"
      className="m-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-line bg-panel p-0 text-text shadow-2xl backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      {open && (
        <div className="p-6">
          <div className="mb-5 flex items-center justify-between gap-4">
            <h2 id="dialog-title" className="text-lg font-bold">{title}</h2>
            <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-raised hover:text-text" aria-label="Stäng">
              <svg viewBox="0 0 24 24" className="size-4" aria-hidden><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" /></svg>
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
