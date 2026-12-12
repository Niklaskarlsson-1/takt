import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Suspense } from 'react';
import { prisma } from '@takt/db';
import { getCurrentUser } from '@/lib/auth';
import { isPast } from '@/lib/time';

export const metadata: Metadata = { title: 'Inbjudan', robots: { index: false } };

export default function InvitePage({ params }: PageProps<'/inbjudan/[token]'>) {
  return (
    <div className="container-page grid min-h-[60dvh] place-items-center py-12">
      <Suspense fallback={<div className="skeleton h-40 w-full max-w-md" />}>
        <Accept params={params} />
      </Suspense>
    </div>
  );
}

/**
 * Att öppna länken räcker för att gå med. Ägaren väljer roll när länken
 * skapas; den som redan har högre behörighet behåller den.
 */
async function Accept({ params }: { params: PageProps<'/inbjudan/[token]'>['params'] }) {
  const { token } = await params;
  const invite = await prisma.invite.findUnique({ where: { token }, include: { song: { select: { id: true, title: true, ownerId: true } } } });

  if (!invite || isPast(invite.expiresAt)) {
    return (
      <div className="card max-w-md p-8 text-center">
        <h1 className="text-xl font-bold">Länken fungerar inte längre</h1>
        <p className="mt-2 text-sm text-muted">Inbjudningar gäller i sju dagar. Be den som bjöd in dig om en ny länk.</p>
        <Link href="/" className="btn btn-ghost mt-6">Till startsidan</Link>
      </div>
    );
  }

  const user = await getCurrentUser();
  if (!user) redirect(`/logga-in?till=/inbjudan/${token}`);

  if (invite.song.ownerId !== user.id) {
    const existing = await prisma.member.findUnique({ where: { songId_userId: { songId: invite.songId, userId: user.id } } });
    if (!existing) {
      await prisma.member.create({ data: { songId: invite.songId, userId: user.id, role: invite.role } });
    } else if (existing.role === 'VIEWER' && invite.role === 'EDITOR') {
      await prisma.member.update({ where: { songId_userId: { songId: invite.songId, userId: user.id } }, data: { role: 'EDITOR' } });
    }
  }
  redirect(`/studio/${invite.songId}`);
}
