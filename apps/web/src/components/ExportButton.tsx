'use client';

import { useEffect, useState, useTransition } from 'react';
import { getExportStatus, requestExport, type ExportStatusInfo } from '@/app/export-actions';

const LABEL: Record<ExportStatusInfo['status'], string> = {
  QUEUED: 'I kö…',
  RENDERING: 'Renderar…',
  DONE: 'Klar',
  FAILED: 'Misslyckades',
};

/** Startar en export och frågar servern om läget tills filen är klar. Ett mejl skickas också. */
export function ExportButton({ songId, className = 'btn btn-ghost' }: { songId: string; className?: string }) {
  const [exp, setExp] = useState<ExportStatusInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const busy = exp?.status === 'QUEUED' || exp?.status === 'RENDERING';

  useEffect(() => {
    if (!exp || !busy) return;
    const t = setInterval(async () => {
      const next = await getExportStatus(exp.id);
      if (next) setExp(next);
    }, 1500);
    return () => clearInterval(t);
  }, [exp, busy]);

  function start() {
    setError(null);
    startTransition(async () => {
      const res = await requestExport(songId);
      if ('error' in res) setError(res.error);
      else setExp(res);
    });
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      {exp?.status === 'DONE' ? (
        <a href={`/export/${exp.id}`} className="btn btn-primary px-3 py-1.5 text-xs">
          Ladda ner WAV{exp.durationMs ? ` (${Math.round(exp.durationMs / 1000)} s)` : ''}
        </a>
      ) : (
        <button type="button" className={className} onClick={start} disabled={pending || busy}>
          {busy ? LABEL[exp!.status] : 'Exportera WAV'}
        </button>
      )}
      <span className="sr-only" aria-live="polite">{exp ? `Export: ${LABEL[exp.status]}` : ''}</span>
      {exp?.status === 'DONE' && exp.mailed && <span className="text-xs text-faint">Länken har också mejlats till dig.</span>}
      {(error || exp?.status === 'FAILED') && <span role="alert" className="text-xs text-danger">{error ?? 'Exporten misslyckades. Försök igen.'}</span>}
    </div>
  );
}
