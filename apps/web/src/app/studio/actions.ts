'use server';

import { redirect } from 'next/navigation';
import { refresh } from 'next/cache';
import { prisma } from '@takt/db';
import { createTicket } from '@takt/db/ticket';
import { demoSong, emptySong, normalizeSong } from '@takt/engine';
import { songToUpdate } from '@takt/engine/ydoc';
import { canEdit, getAccess } from '@/lib/access';
import { getCurrentUser } from '@/lib/auth';

/** En kortlivad biljett för att koppla upp mot realtidsservern. Hämtas på nytt vid varje anslutning. */
export async function getRealtimeTicket(songId: string): Promise<string | null> {
  const user = await getCurrentUser();
  const access = await getAccess(songId, user);
  if (!user || !access) return null;
  return createTicket({ userId: user.id, name: user.name, songId, role: access }, process.env.REALTIME_SECRET!);
}

export async function createSong(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) redirect('/logga-in?till=/mina-latar');
  const data = formData.get('mall') === 'tom' ? emptySong() : demoSong();
  const count = await prisma.song.count({ where: { ownerId: user.id } });
  const song = await prisma.song.create({
    data: {
      title: `Namnlös låt ${count + 1}`,
      ownerId: user.id,
      doc: Buffer.from(songToUpdate(data)),
      snapshot: data as object,
      bpm: data.bpm,
    },
  });
  redirect(`/studio/${song.id}`);
}

export async function renameSong(songId: string, title: string) {
  const user = await getCurrentUser();
  if (!canEdit(await getAccess(songId, user))) return { error: 'Du får inte ändra den här låten.' };
  const clean = title.trim().slice(0, 80);
  if (!clean) return { error: 'Låten behöver ett namn.' };
  await prisma.song.update({ where: { id: songId }, data: { title: clean } });
  refresh();
  return { ok: true };
}

/** Skapar en egen kopia av en publicerad låt. Originalet sparas som förälder i remixträdet. */
export async function remixSong(songId: string) {
  const user = await getCurrentUser();
  if (!user) redirect(`/logga-in?till=/lat/${songId}`);
  const source = await prisma.song.findUnique({ where: { id: songId } });
  const access = await getAccess(songId, user);
  if (!source || (source.visibility !== 'PUBLISHED' && !access)) redirect('/utforska');

  const data = normalizeSong(source.snapshot);
  const remix = await prisma.song.create({
    data: {
      title: `${source.title} (remix)`.slice(0, 80),
      ownerId: user.id,
      doc: Buffer.from(songToUpdate(data)),
      snapshot: data as object,
      bpm: data.bpm,
      parentId: source.id,
    },
  });
  redirect(`/studio/${remix.id}`);
}
