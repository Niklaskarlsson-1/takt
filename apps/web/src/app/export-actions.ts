'use server';

import { prisma } from '@takt/db';
import { exportQueue } from '@takt/db/queue';
import { getAccess } from '@/lib/access';
import { getCurrentUser } from '@/lib/auth';

export interface ExportStatusInfo {
  id: string;
  status: 'QUEUED' | 'RENDERING' | 'DONE' | 'FAILED';
  durationMs: number | null;
  /** Om ett mejl skickas när exporten är klar. */
  mailed: boolean;
}

const mailed = () => Boolean(process.env.SMTP_URL);

/** Lägger en export i kön. Den som har tillgång till låten, eller kan lyssna på den publicerade, får exportera. */
export async function requestExport(songId: string): Promise<ExportStatusInfo | { error: string }> {
  const user = await getCurrentUser();
  if (!user) return { error: 'Logga in för att exportera.' };
  const song = await prisma.song.findUnique({ where: { id: songId }, select: { visibility: true } });
  if (!song || (song.visibility !== 'PUBLISHED' && !(await getAccess(songId, user)))) return { error: 'Låten finns inte.' };

  // Högst en pågående export per person och låt.
  const running = await prisma.export.findFirst({
    where: { songId, userId: user.id, status: { in: ['QUEUED', 'RENDERING'] } },
    select: { id: true, status: true, durationMs: true },
  });
  if (running) return { ...running, mailed: mailed() };

  const exp = await prisma.export.create({ data: { songId, userId: user.id }, select: { id: true, status: true, durationMs: true } });
  try {
    await exportQueue().add('render', { exportId: exp.id }, { attempts: 2, backoff: { type: 'fixed', delay: 2000 }, removeOnComplete: { age: 3600 }, removeOnFail: { age: 86_400 } });
  } catch (e) {
    await prisma.export.update({ where: { id: exp.id }, data: { status: 'FAILED', error: 'Kunde inte läggas i kön' } });
    console.error('Exportkön svarar inte', e);
    return { error: 'Exporten kunde inte startas just nu. Försök igen om en stund.' };
  }
  return { ...exp, mailed: mailed() };
}

export async function getExportStatus(exportId: string): Promise<ExportStatusInfo | null> {
  const user = await getCurrentUser();
  if (!user) return null;
  const exp = await prisma.export.findFirst({ where: { id: exportId, userId: user.id }, select: { id: true, status: true, durationMs: true } });
  return exp && { ...exp, mailed: mailed() };
}
