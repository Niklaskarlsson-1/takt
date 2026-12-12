'use server';

import { refresh } from 'next/cache';
import { redirect } from 'next/navigation';
import { prisma } from '@takt/db';
import { getCurrentUser } from '@/lib/auth';

/** Gilla eller sluta gilla en publicerad låt. Returnerar det nya läget. */
export async function toggleLike(songId: string, path: string): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user) redirect(`/logga-in?till=${encodeURIComponent(path)}`);
  const key = { userId_songId: { userId: user.id, songId } };
  const existing = await prisma.like.findUnique({ where: key });
  if (existing) {
    await prisma.like.delete({ where: key });
    refresh();
    return false;
  }
  const song = await prisma.song.findUnique({ where: { id: songId }, select: { visibility: true } });
  if (song?.visibility !== 'PUBLISHED') return false;
  await prisma.like.create({ data: { userId: user.id, songId } });
  refresh();
  return true;
}

export async function toggleFollow(userId: string, path: string): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user) redirect(`/logga-in?till=${encodeURIComponent(path)}`);
  if (user.id === userId) return false;
  const key = { followerId_followingId: { followerId: user.id, followingId: userId } };
  const existing = await prisma.follow.findUnique({ where: key });
  if (existing) {
    await prisma.follow.delete({ where: key });
    refresh();
    return false;
  }
  await prisma.follow.create({ data: { followerId: user.id, followingId: userId } });
  refresh();
  return true;
}
