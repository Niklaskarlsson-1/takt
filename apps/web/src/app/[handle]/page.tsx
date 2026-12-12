import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { prisma } from '@takt/db';
import { FollowButton } from '@/components/social/buttons';
import { SongCard } from '@/components/social/SongCard';
import { getCurrentUser } from '@/lib/auth';
import { publishedSongs } from '@/lib/songs';

/** Profiler ligger på /@namn. Andra adresser på toppnivå som inte är egna sidor ger 404. */
function handleOf(param: string) {
  const decoded = decodeURIComponent(param);
  return decoded.startsWith('@') ? decoded.slice(1).toLowerCase() : null;
}

export async function generateMetadata({ params }: PageProps<'/[handle]'>): Promise<Metadata> {
  const handle = handleOf((await params).handle);
  const user = handle ? await prisma.user.findUnique({ where: { handle }, select: { name: true } }) : null;
  return user ? { title: `${user.name} (@${handle})` } : { title: 'Sidan finns inte' };
}

export default function ProfilePage({ params }: PageProps<'/[handle]'>) {
  return (
    <div className="container-page py-10">
      <Suspense fallback={<div className="skeleton h-64" />}>
        <Profile params={params} />
      </Suspense>
    </div>
  );
}

async function Profile({ params }: { params: PageProps<'/[handle]'>['params'] }) {
  const handle = handleOf((await params).handle);
  if (!handle) notFound();
  const [profile, viewer] = await Promise.all([
    prisma.user.findUnique({
      where: { handle },
      select: { id: true, name: true, handle: true, createdAt: true, _count: { select: { followers: true, following: true } } },
    }),
    getCurrentUser(),
  ]);
  if (!profile) notFound();

  const [songs, follows] = await Promise.all([
    publishedSongs({ ownerId: profile.id }, viewer?.id ?? null, 60),
    viewer && viewer.id !== profile.id
      ? prisma.follow.findUnique({ where: { followerId_followingId: { followerId: viewer.id, followingId: profile.id } } })
      : null,
  ]);

  return (
    <>
      <header className="mb-8 flex flex-wrap items-center gap-5">
        <div className="grid size-16 place-items-center rounded-full bg-accent font-display text-2xl font-bold text-bg" aria-hidden>
          {profile.name[0]}
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-3xl font-bold">{profile.name}</h1>
          <p className="text-muted">
            @{profile.handle} · {profile._count.followers} följare · följer {profile._count.following}
          </p>
        </div>
        {viewer && viewer.id !== profile.id && <FollowButton userId={profile.id} following={Boolean(follows)} />}
      </header>
      <h2 className="mb-4 text-lg font-semibold">Publicerade låtar</h2>
      {songs.length === 0 ? (
        <p className="card p-8 text-center text-muted">Inga publicerade låtar ännu.</p>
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
