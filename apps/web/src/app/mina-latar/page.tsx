import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { prisma } from '@takt/db';
import { createSong } from '@/app/studio/actions';
import { getCurrentUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'Mina låtar' };

export default function MySongsPage() {
  return (
    <div className="container-page py-10">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="eyebrow">Studio</p>
          <h1 className="mt-1 text-3xl font-bold">Mina låtar</h1>
        </div>
        <form action={createSong} className="flex gap-2">
          <button name="mall" value="demo" className="btn btn-primary">Ny låt med exempel</button>
          <button name="mall" value="tom" className="btn btn-ghost">Tom låt</button>
        </form>
      </div>
      <Suspense fallback={<div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-32" />)}</div>}>
        <SongList />
      </Suspense>
    </div>
  );
}

const ROLE: Record<string, string> = { OWNER: 'Ägare', EDITOR: 'Redaktör', VIEWER: 'Lyssnare' };

async function SongList() {
  const user = await getCurrentUser();
  if (!user) redirect('/logga-in?till=/mina-latar');

  const songs = await prisma.song.findMany({
    where: { OR: [{ ownerId: user.id }, { members: { some: { userId: user.id } } }] },
    orderBy: { updatedAt: 'desc' },
    select: {
      id: true, title: true, bpm: true, visibility: true, updatedAt: true, ownerId: true,
      owner: { select: { name: true } },
      members: { where: { userId: user.id }, select: { role: true } },
    },
  });

  if (songs.length === 0) {
    return (
      <div className="card p-10 text-center">
        <h2 className="text-lg font-semibold">Inga låtar ännu</h2>
        <p className="mt-1 text-sm text-muted">Börja med exemplet och ändra tills det låter som du vill.</p>
      </div>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {songs.map((s) => {
        const role = s.ownerId === user.id ? 'OWNER' : (s.members[0]?.role ?? 'VIEWER');
        return (
          <li key={s.id}>
            <Link href={`/studio/${s.id}`} className="card block p-5 transition hover:border-accent">
              <div className="flex items-start justify-between gap-3">
                <h2 className="font-semibold">{s.title}</h2>
                {s.visibility === 'PUBLISHED' && <span className="rounded-full bg-mint/15 px-2 py-0.5 text-[11px] font-semibold text-mint">Publicerad</span>}
              </div>
              <p className="mt-2 text-xs text-muted">
                {s.bpm} bpm · {ROLE[role]}{role !== 'OWNER' && ` hos ${s.owner.name}`}
              </p>
              <p className="mt-3 text-xs text-faint">
                Ändrad {s.updatedAt.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
