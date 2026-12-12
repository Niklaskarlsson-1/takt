import 'server-only';
import { prisma, type Prisma } from '@takt/db';
import { normalizeSong, type SongData } from '@takt/engine';

export interface SongCardData {
  id: string;
  title: string;
  bpm: number;
  publishedAt: string | null;
  owner: { name: string; handle: string };
  song: SongData;
  likes: number;
  liked: boolean;
  remixes: number;
  parent: { id: string; title: string } | null;
}

/** Hämtar publicerade låtar som kort, med om den inloggade har gillat dem. */
export async function publishedSongs(where: Prisma.SongWhereInput, viewerId: string | null, take = 30): Promise<SongCardData[]> {
  const songs = await prisma.song.findMany({
    where: { ...where, visibility: 'PUBLISHED' },
    orderBy: { publishedAt: 'desc' },
    take,
    select: {
      id: true,
      title: true,
      bpm: true,
      snapshot: true,
      publishedAt: true,
      owner: { select: { name: true, handle: true } },
      parent: { select: { id: true, title: true, visibility: true } },
      likes: viewerId ? { where: { userId: viewerId }, select: { userId: true } } : false,
      _count: { select: { likes: true, remixes: { where: { visibility: 'PUBLISHED' } } } },
    },
  });
  return songs.map((s) => ({
    id: s.id,
    title: s.title,
    bpm: s.bpm,
    publishedAt: s.publishedAt?.toISOString() ?? null,
    owner: s.owner,
    song: normalizeSong(s.snapshot),
    likes: s._count.likes,
    liked: Boolean(s.likes?.length),
    remixes: s._count.remixes,
    parent: s.parent?.visibility === 'PUBLISHED' ? { id: s.parent.id, title: s.parent.title } : null,
  }));
}

export interface RemixNode {
  id: string;
  title: string;
  handle: string;
  children: RemixNode[];
}

/**
 * Hela släktträdet för en låt: gå upp till ursprungslåten och sedan ner
 * genom alla publicerade remixer. Begränsat i djup och antal så att ett
 * populärt träd inte blir en tung fråga.
 */
export async function remixTree(songId: string): Promise<RemixNode | null> {
  let rootId = songId;
  for (let i = 0; i < 20; i++) {
    const s = await prisma.song.findUnique({ where: { id: rootId }, select: { parent: { select: { id: true, visibility: true } } } });
    if (!s?.parent || s.parent.visibility !== 'PUBLISHED') break;
    rootId = s.parent.id;
  }

  const select = { id: true, title: true, parentId: true, owner: { select: { handle: true } } } as const;
  const root = await prisma.song.findUnique({ where: { id: rootId }, select });
  if (!root) return null;

  const nodes = new Map<string, RemixNode>([[root.id, { id: root.id, title: root.title, handle: root.owner.handle, children: [] }]]);
  let frontier = [root.id];
  for (let depth = 0; depth < 6 && frontier.length && nodes.size < 100; depth++) {
    const kids = await prisma.song.findMany({
      where: { parentId: { in: frontier }, visibility: 'PUBLISHED' },
      orderBy: { publishedAt: 'asc' },
      take: 100,
      select,
    });
    for (const k of kids) {
      const node = { id: k.id, title: k.title, handle: k.owner.handle, children: [] };
      nodes.set(k.id, node);
      nodes.get(k.parentId!)?.children.push(node);
    }
    frontier = kids.map((k) => k.id);
  }
  return nodes.get(root.id)!;
}
