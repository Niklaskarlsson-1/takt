import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { prisma } from '@takt/db';
import { keyName } from '@takt/engine';
import { remixSong } from '@/app/studio/actions';
import { ExportButton } from '@/components/ExportButton';
import { LikeButton, PlayButton } from '@/components/social/buttons';
import { SongPattern } from '@/components/social/SongCard';
import { getAccess } from '@/lib/access';
import { getCurrentUser } from '@/lib/auth';
import { publishedSongs, remixTree, type RemixNode } from '@/lib/songs';

const SCALE: Record<string, string> = { minor: 'moll', major: 'dur', dorian: 'dorisk', pentatonic: 'pentatonisk' };

export async function generateMetadata({ params }: PageProps<'/lat/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const song = await prisma.song.findFirst({ where: { id, visibility: 'PUBLISHED' }, select: { title: true, owner: { select: { name: true } } } });
  if (!song) return { title: 'Låten finns inte' };
  return { title: `${song.title} av ${song.owner.name}`, description: `Lyssna på ${song.title} av ${song.owner.name} och gör en egen remix i Takt.` };
}

export default function SongPage({ params }: PageProps<'/lat/[id]'>) {
  return (
    <div className="container-page py-10">
      <Suspense fallback={<div className="skeleton h-96" />}>
        <SongView params={params} />
      </Suspense>
    </div>
  );
}

async function SongView({ params }: { params: PageProps<'/lat/[id]'>['params'] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  const [s] = await publishedSongs({ id }, user?.id ?? null, 1);
  if (!s) notFound();
  const [tree, access] = await Promise.all([remixTree(id), getAccess(id, user)]);
  const remix = remixSong.bind(null, id);

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_20rem]">
      <div className="space-y-6">
        <header className="flex items-start gap-5">
          <PlayButton songId={s.id} song={s.song} title={s.title} size="lg" />
          <div className="min-w-0">
            <h1 className="text-3xl font-bold">{s.title}</h1>
            <p className="mt-1 text-muted">
              av <Link href={`/@${s.owner.handle}`} className="font-medium text-text hover:text-accent-strong">{s.owner.name}</Link>
              {s.parent && (
                <>
                  {' · remix av '}
                  <Link href={`/lat/${s.parent.id}`} className="hover:text-text">{s.parent.title}</Link>
                </>
              )}
            </p>
            <p className="mt-2 text-sm text-faint">
              {s.bpm} bpm · {keyName(s.song.key)}-{SCALE[s.song.scale]} · {s.song.bars} {s.song.bars === 1 ? 'takt' : 'takter'}
            </p>
          </div>
        </header>

        <div className="card p-4">
          <SongPattern song={s.song} className="h-40 w-full" />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <LikeButton songId={s.id} liked={s.liked} count={s.likes} />
          <form action={remix}>
            <button type="submit" className="btn btn-primary">Gör en egen remix</button>
          </form>
          {access && <Link href={`/studio/${s.id}`} className="btn btn-ghost">Öppna i studion</Link>}
          {user && <ExportButton songId={s.id} />}
        </div>
      </div>

      <aside className="card h-fit p-5">
        <h2 className="mb-3 font-semibold">Remixträd</h2>
        {tree && (tree.children.length > 0 || tree.id !== id) ? (
          <ul className="text-sm">
            <TreeNode node={tree} current={id} />
          </ul>
        ) : (
          <p className="text-sm text-muted">Ingen har remixat låten ännu. Bli först!</p>
        )}
      </aside>
    </div>
  );
}

function TreeNode({ node, current }: { node: RemixNode; current: string }) {
  return (
    <li className="relative">
      <div className="py-1">
        {node.id === current ? (
          <span aria-current="page" className="font-semibold text-accent-strong">{node.title}</span>
        ) : (
          <Link href={`/lat/${node.id}`} className="hover:text-accent-strong">{node.title}</Link>
        )}
        <span className="text-faint"> · @{node.handle}</span>
      </div>
      {node.children.length > 0 && (
        <ul className="ml-2 border-l border-line pl-4">
          {node.children.map((c) => (
            <TreeNode key={c.id} node={c} current={current} />
          ))}
        </ul>
      )}
    </li>
  );
}
