import { ImageResponse } from 'next/og';
import { prisma } from '@takt/db';
import { normalizeSong, STEPS_PER_BAR } from '@takt/engine';

export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';
export const alt = 'Låt i Takt';

/**
 * Delningsbilden för en låt. Finns en färdig export används dess vågform;
 * annars räknas en "aktivitetskurva" fram ur stegen, så att varje låt ändå
 * får en egen bild.
 */
export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const song = await prisma.song.findFirst({
    where: { id, visibility: 'PUBLISHED' },
    select: {
      title: true,
      bpm: true,
      snapshot: true,
      owner: { select: { name: true } },
      exports: { where: { status: 'DONE' }, orderBy: { finishedAt: 'desc' }, take: 1, select: { peaks: true } },
    },
  });

  const title = song?.title ?? 'Takt';
  let bars: number[];
  const exported = song?.exports[0]?.peaks as number[] | undefined;
  if (exported?.length) {
    bars = exported;
  } else {
    const data = normalizeSong(song?.snapshot);
    const steps = STEPS_PER_BAR * data.bars;
    bars = Array.from({ length: steps }, (_, i) => {
      const drums = data.drums.reduce((sum, d) => sum + d.steps[i] * d.volume, 0);
      const notes = data.synths.reduce((sum, t) => sum + t.notes.filter((n) => i >= n.step && i < n.step + n.length).length * t.volume * 0.5, 0);
      return drums + notes;
    });
  }
  const max = Math.max(0.0001, ...bars);

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#0d0e12', color: '#eceef3', padding: 72, fontFamily: 'sans-serif' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 16, fontSize: 30, color: '#a48bff', fontWeight: 700 }}>
          <div style={{ width: 44, height: 44, borderRadius: 12, background: '#8b6cff' }} />
          Takt
        </div>
        <div style={{ display: 'flex', fontSize: 76, fontWeight: 800, marginTop: 40, letterSpacing: -2 }}>{title}</div>
        <div style={{ display: 'flex', fontSize: 32, color: '#9399aa', marginTop: 12 }}>
          {song ? `${song.owner.name} · ${song.bpm} bpm` : 'Gör musik tillsammans'}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, height: 180, marginTop: 'auto' }}>
          {bars.map((v, i) => (
            <div
              key={i}
              style={{ flex: 1, height: `${Math.max(4, (v / max) * 100)}%`, borderRadius: 4, background: i % 2 ? '#8b6cff' : '#2fd3a7', opacity: 0.85 }}
            />
          ))}
        </div>
      </div>
    ),
    size
  );
}
