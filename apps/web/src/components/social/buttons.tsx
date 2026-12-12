'use client';

import { usePathname } from 'next/navigation';
import { useOptimistic, useTransition } from 'react';
import type { SongData } from '@takt/engine';
import { toggleFollow, toggleLike } from '@/app/social-actions';
import { engine } from '@/lib/audio/engine';
import { useEngine } from '@/lib/audio/use-engine';

/** Spela en publicerad låt direkt i flödet. Varje låt äger sin egen uppspelning. */
export function PlayButton({ songId, song, title, size = 'md' }: { songId: string; song: SongData; title: string; size?: 'md' | 'lg' }) {
  const { playing } = useEngine(songId);
  const dim = size === 'lg' ? 'size-14' : 'size-10';
  return (
    <button
      type="button"
      onClick={() => (playing ? engine.stop() : engine.play(song, songId))}
      aria-pressed={playing}
      aria-label={playing ? `Stoppa ${title}` : `Spela ${title}`}
      className={`grid ${dim} shrink-0 place-items-center rounded-full text-bg transition ${playing ? 'bg-mint' : 'bg-accent hover:bg-accent-strong'}`}
    >
      {playing ? (
        <svg viewBox="0 0 24 24" className="size-5" aria-hidden><rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" /></svg>
      ) : (
        <svg viewBox="0 0 24 24" className="ml-0.5 size-5" aria-hidden><path d="M7 5v14l12-7z" fill="currentColor" /></svg>
      )}
    </button>
  );
}

export function LikeButton({ songId, liked, count }: { songId: string; liked: boolean; count: number }) {
  const path = usePathname();
  const [state, setState] = useOptimistic({ liked, count });
  const [, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={state.liked}
      onClick={() =>
        startTransition(async () => {
          setState({ liked: !state.liked, count: state.count + (state.liked ? -1 : 1) });
          await toggleLike(songId, path);
        })
      }
      className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm transition ${state.liked ? 'text-kick' : 'text-muted hover:text-text'}`}
    >
      <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
        <path
          d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"
          fill={state.liked ? 'currentColor' : 'none'}
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      </svg>
      <span className="tabular-nums">{state.count}</span>
      <span className="sr-only">{state.liked ? 'gillad, klicka för att ta bort' : 'gilla'}</span>
    </button>
  );
}

export function FollowButton({ userId, following }: { userId: string; following: boolean }) {
  const path = usePathname();
  const [state, setState] = useOptimistic(following);
  const [, startTransition] = useTransition();
  return (
    <button
      type="button"
      aria-pressed={state}
      onClick={() =>
        startTransition(async () => {
          setState(!state);
          await toggleFollow(userId, path);
        })
      }
      className={`btn ${state ? 'btn-ghost' : 'btn-primary'}`}
    >
      {state ? 'Följer' : 'Följ'}
    </button>
  );
}
