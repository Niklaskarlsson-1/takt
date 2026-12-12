/**
 * Exportworkern. Tar jobb från kön, renderar låten till WAV med samma
 * ljudmotor som webbläsaren använder, laddar upp filen och mejlar
 * användaren när den är klar.
 */
import { Worker, type Job } from 'bullmq';
import nodemailer from 'nodemailer';
import { prisma } from '@takt/db';
import { EXPORT_QUEUE, redisConnection, type ExportJob } from '@takt/db/queue';
import { ensureBucket, putFile } from '@takt/db/storage';
import { encodeWav, normalizeSong, peaks, renderSong } from '@takt/engine';

const APP_URL = process.env.APP_URL ?? 'http://localhost:3000';
const mailer = process.env.SMTP_URL ? nodemailer.createTransport(process.env.SMTP_URL) : null;

async function renderExport(job: Job<ExportJob>) {
  const exp = await prisma.export.update({
    where: { id: job.data.exportId },
    data: { status: 'RENDERING' },
    include: { song: { select: { id: true, title: true, snapshot: true } }, user: { select: { email: true, name: true } } },
  });

  const started = Date.now();
  const song = normalizeSong(exp.song.snapshot);
  const { left, right, sampleRate } = renderSong(song, { loops: 4, tailSeconds: 2 });
  const wav = encodeWav(left, right, sampleRate);
  const fileKey = `exports/${exp.id}.wav`;
  await putFile(fileKey, wav, 'audio/wav');

  await prisma.export.update({
    where: { id: exp.id },
    data: {
      status: 'DONE',
      fileKey,
      peaks: peaks(left, right, 160),
      durationMs: Math.round((left.length / sampleRate) * 1000),
      finishedAt: new Date(),
    },
  });
  console.log(`Export ${exp.id} klar på ${Date.now() - started} ms (${(wav.length / 1e6).toFixed(1)} MB)`);

  if (mailer) {
    const link = `${APP_URL}/export/${exp.id}`;
    await mailer.sendMail({
      from: process.env.MAIL_FROM ?? 'Takt <noreply@takt.test>',
      to: exp.user.email,
      subject: `Din export av ”${exp.song.title}” är klar`,
      text: `Hej ${exp.user.name}!\n\nWAV-filen för ”${exp.song.title}” är klar. Ladda ner den här:\n${link}\n\nLänken kräver att du är inloggad.\n\n/Takt`,
      html: `<p>Hej ${escapeHtml(exp.user.name)}!</p><p>WAV-filen för <strong>${escapeHtml(exp.song.title)}</strong> är klar.</p><p><a href="${link}">Ladda ner filen</a></p><p style="color:#888">Länken kräver att du är inloggad.</p>`,
    });
  }
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

await ensureBucket();

// Renderingen är CPU-tung och synkron, så ett jobb i taget per process.
const worker = new Worker<ExportJob>(EXPORT_QUEUE, renderExport, { connection: redisConnection(), concurrency: 1 });

worker.on('failed', async (job, error) => {
  console.error(`Export misslyckades`, job?.data.exportId, error);
  if (job && job.attemptsMade >= (job.opts.attempts ?? 1)) {
    await prisma.export.update({ where: { id: job.data.exportId }, data: { status: 'FAILED', error: error.message.slice(0, 500), finishedAt: new Date() } }).catch(() => {});
  }
});

console.log('Exportworkern väntar på jobb');

async function shutdown() {
  await worker.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
