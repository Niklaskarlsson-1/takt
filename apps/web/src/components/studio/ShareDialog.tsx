'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { createInvite, getShareInfo, revokeInvites, setMemberRole, setVisibility, type ShareInfo } from '@/app/studio/collab-actions';
import { Dialog } from './Dialog';

const ROLE_LABEL = { EDITOR: 'Kan redigera', VIEWER: 'Kan lyssna' } as const;

export function ShareDialog({ songId, open, onClose }: { songId: string; open: boolean; onClose: () => void }) {
  const [info, setInfo] = useState<ShareInfo | null>(null);
  const [role, setRole] = useState<'EDITOR' | 'VIEWER'>('EDITOR');
  const [copied, setCopied] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const load = () => startTransition(async () => setInfo(await getShareInfo(songId)));
  useEffect(() => {
    if (open) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, songId]);

  const run = (fn: () => Promise<unknown>) =>
    startTransition(async () => {
      try {
        setError(null);
        await fn();
        setInfo(await getShareInfo(songId));
      } catch {
        setError('Något gick fel. Försök igen.');
      }
    });

  async function copy(url: string) {
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Urklipp kan vara blockerat; länken syns ändå i listan och kan markeras.
      return;
    }
    setCopied(url);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <Dialog open={open} onClose={onClose} title="Dela låten">
      <div className="space-y-6 text-sm">
        <section>
          <h3 className="mb-2 font-semibold">Bjud in med länk</h3>
          <p className="mb-3 text-muted">Den som öppnar länken och loggar in får tillgång. Länken gäller i sju dagar.</p>
          <div className="flex gap-2">
            <label htmlFor="invite-role" className="sr-only">Behörighet</label>
            <select id="invite-role" className="field-input w-auto py-2" value={role} onChange={(e) => setRole(e.target.value as 'EDITOR' | 'VIEWER')}>
              <option value="EDITOR">{ROLE_LABEL.EDITOR}</option>
              <option value="VIEWER">{ROLE_LABEL.VIEWER}</option>
            </select>
            <button type="button" className="btn btn-primary" disabled={pending} onClick={() => run(async () => void copy(await createInvite(songId, role)))}>
              Skapa och kopiera länk
            </button>
          </div>
          {info && info.invites.length > 0 && (
            <ul className="mt-3 space-y-2">
              {info.invites.map((i) => (
                <li key={i.url} className="flex items-center gap-2 rounded-lg bg-bg px-3 py-2">
                  <span className="shrink-0 rounded bg-raised px-1.5 py-0.5 text-[11px] text-muted">{ROLE_LABEL[i.role]}</span>
                  <code className="min-w-0 flex-1 truncate text-xs text-faint">{i.url}</code>
                  <button type="button" className="text-xs font-semibold text-accent-strong hover:underline" onClick={() => copy(i.url)}>
                    {copied === i.url ? 'Kopierad' : 'Kopiera'}
                  </button>
                </li>
              ))}
              <li>
                <button type="button" className="text-xs text-danger hover:underline" onClick={() => run(() => revokeInvites(songId))}>
                  Gör alla länkar ogiltiga
                </button>
              </li>
            </ul>
          )}
        </section>

        <section>
          <h3 className="mb-2 font-semibold">Med i låten</h3>
          {!info ? (
            <div className="skeleton h-10" />
          ) : info.members.length === 0 ? (
            <p className="text-muted">Bara du än så länge.</p>
          ) : (
            <ul className="divide-y divide-line">
              {info.members.map((m) => (
                <li key={m.userId} className="flex items-center gap-3 py-2">
                  <span className="min-w-0 flex-1 truncate">
                    {m.name} <span className="text-faint">@{m.handle}</span>
                  </span>
                  <label htmlFor={`role-${m.userId}`} className="sr-only">Behörighet för {m.name}</label>
                  <select
                    id={`role-${m.userId}`}
                    className="field-input w-auto py-1 text-xs"
                    value={m.role}
                    disabled={pending}
                    onChange={(e) => run(() => setMemberRole(songId, m.userId, e.target.value === 'REMOVE' ? null : (e.target.value as 'EDITOR' | 'VIEWER')))}
                  >
                    <option value="EDITOR">{ROLE_LABEL.EDITOR}</option>
                    <option value="VIEWER">{ROLE_LABEL.VIEWER}</option>
                    <option value="REMOVE">Ta bort</option>
                  </select>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-line bg-bg/50 p-4">
          <h3 className="font-semibold">Publicera</h3>
          <p className="mt-1 mb-3 text-muted">Publicerade låtar syns i flödet och på din profil. Alla kan lyssna och göra en egen remix.</p>
          {info?.visibility === 'PUBLISHED' ? (
            <div className="flex flex-wrap items-center gap-3">
              <Link href={`/lat/${songId}`} className="btn btn-ghost py-2">Visa låtsidan</Link>
              <button type="button" className="text-xs text-muted hover:text-text hover:underline" disabled={pending} onClick={() => run(() => setVisibility(songId, false))}>
                Sluta publicera
              </button>
            </div>
          ) : (
            <button type="button" className="btn btn-primary py-2" disabled={pending || !info} onClick={() => run(() => setVisibility(songId, true))}>
              Publicera låten
            </button>
          )}
        </section>

        {error && <p role="alert" className="field-error">{error}</p>}
        <p className="sr-only" aria-live="polite">{copied ? 'Länken är kopierad' : ''}</p>
      </div>
    </Dialog>
  );
}
