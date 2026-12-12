'use server';

import { randomBytes } from 'node:crypto';
import { refresh } from 'next/cache';
import * as Y from 'yjs';
import { prisma } from '@takt/db';
import { normalizeSong, type SongData } from '@takt/engine';
import { readSong } from '@takt/engine/ydoc';
import { canEdit, getAccess } from '@/lib/access';
import { getCurrentUser } from '@/lib/auth';
import { SITE_URL } from '@/lib/site';

const INVITE_DAYS = 7;

async function requireOwner(songId: string) {
  const user = await getCurrentUser();
  if (!user || (await getAccess(songId, user)) !== 'OWNER') throw new Error('Bara ägaren kan göra det här.');
  return user;
}

async function requireEditor(songId: string) {
  const user = await getCurrentUser();
  if (!user || !canEdit(await getAccess(songId, user))) throw new Error('Du får inte ändra den här låten.');
  return user;
}

export interface ShareInfo {
  members: { userId: string; name: string; handle: string; role: 'EDITOR' | 'VIEWER' }[];
  invites: { url: string; role: 'EDITOR' | 'VIEWER'; expiresAt: string }[];
  visibility: 'PRIVATE' | 'PUBLISHED';
}

export async function getShareInfo(songId: string): Promise<ShareInfo> {
  await requireOwner(songId);
  const song = await prisma.song.findUniqueOrThrow({
    where: { id: songId },
    select: {
      visibility: true,
      members: { orderBy: { createdAt: 'asc' }, select: { role: true, user: { select: { id: true, name: true, handle: true } } } },
      invites: { where: { expiresAt: { gt: new Date() } }, orderBy: { createdAt: 'desc' }, select: { token: true, role: true, expiresAt: true } },
    },
  });
  return {
    visibility: song.visibility,
    members: song.members.map((m) => ({ userId: m.user.id, name: m.user.name, handle: m.user.handle, role: m.role })),
    invites: song.invites.map((i) => ({ url: `${SITE_URL}/inbjudan/${i.token}`, role: i.role, expiresAt: i.expiresAt.toISOString() })),
  };
}

export async function createInvite(songId: string, role: 'EDITOR' | 'VIEWER') {
  const user = await requireOwner(songId);
  const token = randomBytes(18).toString('base64url');
  await prisma.invite.create({
    data: { token, songId, role, createdById: user.id, expiresAt: new Date(Date.now() + INVITE_DAYS * 86_400_000) },
  });
  return `${SITE_URL}/inbjudan/${token}`;
}

export async function revokeInvites(songId: string) {
  await requireOwner(songId);
  await prisma.invite.deleteMany({ where: { songId } });
}

export async function setMemberRole(songId: string, userId: string, role: 'EDITOR' | 'VIEWER' | null) {
  await requireOwner(songId);
  if (role) await prisma.member.update({ where: { songId_userId: { songId, userId } }, data: { role } });
  else await prisma.member.delete({ where: { songId_userId: { songId, userId } } });
}

export async function setVisibility(songId: string, published: boolean) {
  await requireOwner(songId);
  await prisma.song.update({
    where: { id: songId },
    data: published ? { visibility: 'PUBLISHED', publishedAt: new Date() } : { visibility: 'PRIVATE' },
  });
  refresh();
}

// --- Versioner --------------------------------------------------------------

export interface VersionItem {
  id: string;
  label: string | null;
  author: string | null;
  createdAt: string;
}

export async function listVersions(songId: string): Promise<VersionItem[]> {
  const user = await getCurrentUser();
  if (!(await getAccess(songId, user))) return [];
  const versions = await prisma.version.findMany({
    where: { songId },
    orderBy: { createdAt: 'desc' },
    take: 50,
    select: { id: true, label: true, createdAt: true, author: { select: { name: true } } },
  });
  return versions.map((v) => ({ id: v.id, label: v.label, author: v.author?.name ?? null, createdAt: v.createdAt.toISOString() }));
}

/** Sparar dokumentet som klienten har just nu som en namngiven version. */
export async function saveVersion(songId: string, label: string, updateBase64: string) {
  const user = await requireEditor(songId);
  const bytes = Uint8Array.from(Buffer.from(updateBase64, 'base64'));
  if (bytes.length > 2_000_000) throw new Error('Låten är för stor.');
  const doc = new Y.Doc();
  Y.applyUpdate(doc, bytes);
  const snapshot = readSong(doc);
  await prisma.version.create({
    data: { songId, authorId: user.id, label: label.trim().slice(0, 60) || null, doc: bytes, snapshot: snapshot as object },
  });
}

/** Låten som den såg ut i en version. Klienten skriver in den i dokumentet, så att återställningen syns för alla och kan ångras. */
export async function getVersionSong(songId: string, versionId: string): Promise<SongData> {
  await requireEditor(songId);
  const version = await prisma.version.findFirstOrThrow({ where: { id: versionId, songId }, select: { snapshot: true } });
  return normalizeSong(version.snapshot);
}
