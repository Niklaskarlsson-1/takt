/**
 * Fyller databasen med två demokonton och några publicerade låtar, varav en
 * remix, så att flödet och remixträdet har något att visa. Befintlig data
 * skrivs aldrig över.
 */
import { demoSong, type SongData } from '@takt/engine';
import { songToUpdate } from '@takt/engine/ydoc';
import { hashPassword } from './password';
import { prisma } from './index';

export const DEMO_USERS = [
  { email: 'demo@takt.test', handle: 'demo', name: 'Demo Användare', password: 'takt1234' },
  { email: 'alex@takt.test', handle: 'alex', name: 'Alex Lind', password: 'takt1234' },
];

async function user(u: (typeof DEMO_USERS)[number]) {
  const existing = await prisma.user.findUnique({ where: { email: u.email } });
  if (existing) return existing;
  return prisma.user.create({ data: { email: u.email, handle: u.handle, name: u.name, passwordHash: await hashPassword(u.password) } });
}

async function song(title: string, ownerId: string, data: SongData, opts: { parentId?: string; daysAgo: number }) {
  const existing = await prisma.song.findFirst({ where: { title, ownerId } });
  if (existing) return existing;
  const publishedAt = new Date(Date.now() - opts.daysAgo * 86_400_000);
  return prisma.song.create({
    data: {
      title,
      ownerId,
      doc: Buffer.from(songToUpdate(data)),
      snapshot: data as object,
      bpm: data.bpm,
      visibility: 'PUBLISHED',
      publishedAt,
      createdAt: publishedAt,
      parentId: opts.parentId,
    },
  });
}

function nightBus(): SongData {
  const s = demoSong();
  s.bpm = 92;
  s.swing = 0.25;
  s.key = 2;
  s.scale = 'dorian';
  s.reverbSize = 0.8;
  const synth = (id: string) => s.synths.find((x) => x.id === id)!;
  for (const t of s.synths) t.notes = t.notes.map((n) => ({ ...n, pitch: n.pitch - 7 }));
  synth('lead').wave = 'triangle';
  synth('lead').delaySend = 0.5;
  synth('bass').wave = 'sine';
  synth('bass').drive = 0.5;
  s.drums.find((d) => d.kind === 'clap')!.steps.fill(0);
  return s;
}

function morningRemix(): SongData {
  const s = demoSong();
  s.bpm = 124;
  const hat = s.drums.find((d) => d.kind === 'hat')!;
  hat.steps = hat.steps.map((_, i) => (i % 2 === 0 ? 0.6 : 0.9));
  const lead = s.synths.find((x) => x.id === 'lead')!;
  lead.wave = 'saw';
  lead.cutoff = 0.7;
  return s;
}

const [demo, alex] = [await user(DEMO_USERS[0]), await user(DEMO_USERS[1])];
const original = await song('Morgonloop', demo.id, demoSong(), { daysAgo: 6 });
await song('Morgonloop (snabbare)', alex.id, morningRemix(), { parentId: original.id, daysAgo: 3 });
await song('Nattbuss', alex.id, nightBus(), { daysAgo: 1 });

console.log(`Demokonton: ${DEMO_USERS.map((u) => u.email).join(', ')} (lösenord: ${DEMO_USERS[0].password})`);
await prisma.$disconnect();
