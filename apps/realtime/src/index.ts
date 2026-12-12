/**
 * Realtidsservern. Varje låt är ett Yjs-dokument med namnet "song:<id>".
 * Alla som har låten öppen kopplar upp sig hit; ändringar skickas vidare
 * till de andra och sparas i databasen. Var femte minut, när någon har
 * ändrat något, sparas också en version till historiken.
 */
import { Database } from '@hocuspocus/extension-database';
import { Server } from '@hocuspocus/server';
import { prisma } from '@takt/db';
import { verifyTicket, type Ticket } from '@takt/db/ticket';
import { readSong } from '@takt/engine/ydoc';
import * as Y from 'yjs';

const SECRET = process.env.REALTIME_SECRET;
if (!SECRET) throw new Error('REALTIME_SECRET saknas');

const VERSION_EVERY_MS = 5 * 60_000;
const port = Number(process.env.PORT ?? process.env.REALTIME_PORT ?? 1234);

const songId = (documentName: string) => (documentName.startsWith('song:') ? documentName.slice(5) : null);

interface Context {
  ticket: Ticket;
}

const server = new Server({
  port,
  name: 'takt-realtime',
  // Vänta lite efter senaste ändringen innan databasen skrivs, men aldrig mer än 10 s.
  debounce: 2000,
  maxDebounce: 10_000,

  async onAuthenticate({ token, documentName, connectionConfig }): Promise<Context> {
    const ticket = verifyTicket(token, SECRET);
    if (!ticket || ticket.songId !== songId(documentName)) {
      throw new Error('Ogiltig eller utgången biljett');
    }
    // Lyssnare får se ändringar live men inte göra egna.
    if (ticket.role === 'VIEWER') connectionConfig.readOnly = true;
    return { ticket };
  },

  extensions: [
    new Database({
      async fetch({ documentName }) {
        const id = songId(documentName);
        if (!id) return null;
        const song = await prisma.song.findUnique({ where: { id }, select: { doc: true } });
        return song?.doc ? new Uint8Array(song.doc) : null;
      },

      async store({ documentName, state, lastContext }) {
        const id = songId(documentName);
        if (!id) return;
        const bytes = Uint8Array.from(state);
        const doc = new Y.Doc();
        Y.applyUpdate(doc, bytes);
        const snapshot = readSong(doc);
        const authorId = (lastContext as Context | undefined)?.ticket?.userId ?? null;

        await prisma.song.update({
          where: { id },
          data: { doc: bytes, snapshot: snapshot as object, bpm: snapshot.bpm },
        });

        const last = await prisma.version.findFirst({ where: { songId: id }, orderBy: { createdAt: 'desc' }, select: { createdAt: true } });
        if (!last || Date.now() - last.createdAt.getTime() > VERSION_EVERY_MS) {
          await prisma.version.create({ data: { songId: id, authorId, doc: bytes, snapshot: snapshot as object } });
        }
      },
    }),
  ],
});

await server.listen();
console.log(`Realtidsservern lyssnar på port ${port}`);

async function shutdown() {
  await server.destroy();
  await prisma.$disconnect();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
