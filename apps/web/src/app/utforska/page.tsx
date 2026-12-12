import type { Metadata } from 'next';
import Link from 'next/link';
import { Suspense } from 'react';
import { SongCard } from '@/components/social/SongCard';
import { getCurrentUser } from '@/lib/auth';
import { publishedSongs } from '@/lib/songs';

export const metadata: Metadata = {
  title: 'Utforska',
  description: 'Lyssna på låtar som andra gjort i Takt och gör en egen remix.',
};

export default function ExplorePage({ searchParams }: PageProps<'/utforska'>) {
  return (
    <div className="container-page py-10">
      <p className="eyebrow">Flödet</p>
      <h1 className="mt-1 mb-6 text-3xl font-bold">Utforska</h1>
      <Suspense fallback={<FeedSkeleton />}>
        <Feed searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Feed({ searchParams }: { searchParams: PageProps<'/utforska'>['searchParams'] }) {
  const [{ visa }, user] = await Promise.all([searchParams, getCurrentUser()]);
  const following = visa === 'foljer' && user;
  const songs = await publishedSongs(following ? { owner: { followers: { some: { followerId: user.id } } } } : {}, user?.id ?? null);

  return (
    <>
      {user && (
        <nav aria-label="Filter" className="mb-6 inline-flex rounded-lg bg-panel p-1 text-sm">
          <Link href="/utforska" aria-current={!following ? 'page' : undefined} className={`rounded-md px-3 py-1.5 ${!following ? 'bg-raised font-semibold' : 'text-muted hover:text-text'}`}>
            Senaste
          </Link>
          <Link href="/utforska?visa=foljer" aria-current={following ? 'page' : undefined} className={`rounded-md px-3 py-1.5 ${following ? 'bg-raised font-semibold' : 'text-muted hover:text-text'}`}>
            Från dem du följer
          </Link>
        </nav>
      )}
      {songs.length === 0 ? (
        <div className="card p-10 text-center text-muted">
          {following ? 'De du följer har inte publicerat något ännu.' : 'Inga publicerade låtar ännu.'}
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {songs.map((s) => (
            <li key={s.id}>
              <SongCard s={s} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function FeedSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true">
      {[0, 1, 2, 3, 4, 5].map((i) => <div key={i} className="skeleton h-48" />)}
    </div>
  );
}
