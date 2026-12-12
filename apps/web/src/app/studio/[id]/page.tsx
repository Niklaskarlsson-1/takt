import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Suspense } from 'react';
import { prisma } from '@takt/db';
import { normalizeSong } from '@takt/engine';
import { ExportButton } from '@/components/ExportButton';
import { Studio } from '@/components/studio/Studio';
import { getAccess } from '@/lib/access';
import { getCurrentUser } from '@/lib/auth';
import { realtimeUrl } from '@/lib/site';

export const metadata: Metadata = { title: 'Studio', robots: { index: false } };

export default function StudioPage({ params }: PageProps<'/studio/[id]'>) {
  return (
    <Suspense fallback={<StudioSkeleton />}>
      <StudioLoader params={params} />
    </Suspense>
  );
}

async function StudioLoader({ params }: { params: PageProps<'/studio/[id]'>['params'] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  if (!user) redirect(`/logga-in?till=/studio/${id}`);

  const [song, access] = await Promise.all([
    prisma.song.findUnique({ where: { id }, select: { id: true, title: true, snapshot: true } }),
    getAccess(id, user),
  ]);
  if (!song || !access) notFound();

  return (
    <Studio
      songId={song.id}
      title={song.title}
      initial={normalizeSong(song.snapshot)}
      me={{ id: user.id, name: user.name }}
      access={access}
      realtimeUrl={realtimeUrl()}
      actions={<ExportButton songId={song.id} className="btn btn-ghost px-3 py-1.5 text-xs" />}
    />
  );
}

function StudioSkeleton() {
  return (
    <div className="container-page space-y-5 py-6" aria-busy="true" aria-label="Laddar studion">
      <div className="skeleton h-10 w-72" />
      <div className="skeleton h-24" />
      <div className="skeleton h-[28rem]" />
    </div>
  );
}
