import Link from 'next/link';
import { STEPS_PER_BAR, type SongData } from '@takt/engine';
import type { SongCardData } from '@/lib/songs';
import { LikeButton, PlayButton } from './buttons';

/** En liten bild av låten: varje trumspår och melodispår som en rad med prickar. */
export function SongPattern({ song, className = '' }: { song: SongData; className?: string }) {
  const steps = STEPS_PER_BAR * song.bars;
  const rows = [
    ...song.drums.map((d) => ({ id: d.kind, on: d.steps.slice(0, steps).map((v) => v > 0) })),
    ...song.synths.map((t) => {
      const on = new Array<boolean>(steps).fill(false);
      for (const n of t.notes) for (let i = n.step; i < Math.min(steps, n.step + n.length); i++) on[i] = true;
      return { id: t.id, on };
    }),
  ];
  return (
    <svg viewBox={`0 0 ${steps * 4} ${rows.length * 4}`} preserveAspectRatio="none" className={className} aria-hidden>
      {rows.flatMap((r, y) =>
        r.on.map((v, x) => (v ? <rect key={`${r.id}${x}`} x={x * 4 + 0.5} y={y * 4 + 0.5} width={3} height={3} rx={0.8} fill={`var(--color-${r.id})`} /> : null))
      )}
    </svg>
  );
}

export function SongCard({ s }: { s: SongCardData }) {
  return (
    <article className="card flex flex-col gap-4 p-5">
      <div className="flex items-start gap-3">
        <PlayButton songId={s.id} song={s.song} title={s.title} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-semibold">
            <Link href={`/lat/${s.id}`} className="hover:text-accent-strong">{s.title}</Link>
          </h2>
          <p className="truncate text-sm text-muted">
            <Link href={`/@${s.owner.handle}`} className="hover:text-text">{s.owner.name}</Link>
            {s.parent && (
              <>
                {' · remix av '}
                <Link href={`/lat/${s.parent.id}`} className="hover:text-text">{s.parent.title}</Link>
              </>
            )}
          </p>
        </div>
      </div>
      <Link href={`/lat/${s.id}`} tabIndex={-1} aria-hidden className="block rounded-lg bg-bg p-2">
        <SongPattern song={s.song} className="h-16 w-full" />
      </Link>
      <div className="flex items-center gap-2 text-xs text-faint">
        <LikeButton songId={s.id} liked={s.liked} count={s.likes} />
        {s.remixes > 0 && <span>{s.remixes} {s.remixes === 1 ? 'remix' : 'remixer'}</span>}
        <span className="ml-auto">{s.bpm} bpm</span>
      </div>
    </article>
  );
}
