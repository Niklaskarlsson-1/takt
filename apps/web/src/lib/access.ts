import 'server-only';
import { cache } from 'react';
import { prisma } from '@takt/db';
import type { CurrentUser } from './auth';

export type Access = 'OWNER' | 'EDITOR' | 'VIEWER' | null;

/**
 * Vad en användare får göra med en låt.
 * - Ägaren och redaktörer får redigera.
 * - Lyssnare (inbjudna som VIEWER) får se studion live men inte ändra.
 * - Publicerade låtar får alla lyssna på, men inte öppna i studion.
 */
export const getAccess = cache(async (songId: string, user: CurrentUser | null): Promise<Access> => {
  if (!user) return null;
  const song = await prisma.song.findUnique({
    where: { id: songId },
    select: { ownerId: true, members: { where: { userId: user.id }, select: { role: true } } },
  });
  if (!song) return null;
  if (song.ownerId === user.id) return 'OWNER';
  return song.members[0]?.role ?? null;
});

export const canEdit = (access: Access) => access === 'OWNER' || access === 'EDITOR';
