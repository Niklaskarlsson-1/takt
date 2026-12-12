'use client';

import { useEffect, useState, useTransition } from 'react';
import * as Y from 'yjs';
import { replaceSong } from '@takt/engine/ydoc';
import { getVersionSong, listVersions, saveVersion, type VersionItem } from '@/app/studio/collab-actions';
import { Dialog } from './Dialog';

function toBase64(bytes: Uint8Array) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

const fmt = new Intl.DateTimeFormat('sv-SE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * Versionshistorik. Servern sparar automatiskt en version var femte minut när
 * låten ändras; här kan man också spara egna med namn. Att återställa skriver
 * in den gamla versionen i dokumentet, så att alla i rummet får den och man
 * kan ångra återställningen.
 */
export function HistoryDialog({ songId, doc, open, onClose, editable }: { songId: string; doc: Y.Doc; open: boolean; onClose: () => void; editable: boolean }) {
  const [versions, setVersions] = useState<VersionItem[] | null>(null);
  const [label, setLabel] = useState('');
  const [message, setMessage] = useState('');
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!open) return;
    startTransition(async () => setVersions(await listVersions(songId)));
  }, [open, songId]);

  function save(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      await saveVersion(songId, label, toBase64(Y.encodeStateAsUpdate(doc)));
      setLabel('');
      setMessage('Versionen är sparad.');
      setVersions(await listVersions(songId));
    });
  }

  function restore(v: VersionItem) {
    startTransition(async () => {
      const song = await getVersionSong(songId, v.id);
      replaceSong(doc, song);
      setMessage(`Återställde versionen från ${fmt.format(new Date(v.createdAt))}. Ctrl+Z ångrar.`);
    });
  }

  return (
    <Dialog open={open} onClose={onClose} title="Historik">
      {editable && (
        <form onSubmit={save} className="mb-5 flex gap-2">
          <label htmlFor="version-label" className="sr-only">Namn på versionen</label>
          <input id="version-label" className="field-input py-2 text-sm" placeholder="Namn, t.ex. ”Före bridgen”" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={60} />
          <button type="submit" className="btn btn-primary py-2" disabled={pending}>Spara version</button>
        </form>
      )}
      <p className="sr-only" aria-live="polite">{message}</p>
      {message && <p className="mb-4 rounded-lg bg-mint/10 px-3 py-2 text-sm text-mint">{message}</p>}

      {!versions ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-12" />)}</div>
      ) : versions.length === 0 ? (
        <p className="text-sm text-muted">Inga versioner ännu. De sparas automatiskt medan ni jobbar.</p>
      ) : (
        <ol className="max-h-80 divide-y divide-line overflow-y-auto">
          {versions.map((v) => (
            <li key={v.id} className="flex items-center gap-3 py-2.5 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{v.label ?? 'Automatisk'}</p>
                <p className="text-xs text-faint">
                  <time dateTime={v.createdAt}>{fmt.format(new Date(v.createdAt))}</time>
                  {v.author && ` · ${v.author}`}
                </p>
              </div>
              {editable && (
                <button type="button" className="btn btn-ghost px-3 py-1.5 text-xs" disabled={pending} onClick={() => restore(v)}>
                  Återställ
                </button>
              )}
            </li>
          ))}
        </ol>
      )}
    </Dialog>
  );
}
