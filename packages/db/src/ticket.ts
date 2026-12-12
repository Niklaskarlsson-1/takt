/**
 * Realtidsbiljetter. Webbappen (som vet vem som är inloggad och vilken
 * behörighet personen har) signerar en kortlivad biljett. Realtidsservern
 * kontrollerar bara signaturen, så den behöver varken läsa cookies eller
 * fråga databasen vid varje anslutning.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

export interface Ticket {
  userId: string;
  name: string;
  songId: string;
  role: 'OWNER' | 'EDITOR' | 'VIEWER';
  /** Unix-tid i sekunder. */
  exp: number;
}

const b64 = (s: string | Buffer) => Buffer.from(s).toString('base64url');

function sign(payload: string, secret: string) {
  return createHmac('sha256', secret).update(payload).digest('base64url');
}

export function createTicket(data: Omit<Ticket, 'exp'>, secret: string, ttlSeconds = 300): string {
  const payload = b64(JSON.stringify({ ...data, exp: Math.floor(Date.now() / 1000) + ttlSeconds }));
  return `${payload}.${sign(payload, secret)}`;
}

/** Returnerar biljetten om signaturen stämmer och den inte gått ut, annars null. */
export function verifyTicket(token: string, secret: string): Ticket | null {
  const [payload, signature] = token.split('.');
  if (!payload || !signature) return null;
  const expected = Buffer.from(sign(payload, secret));
  const actual = Buffer.from(signature);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const ticket = JSON.parse(Buffer.from(payload, 'base64url').toString()) as Ticket;
    if (typeof ticket.exp !== 'number' || ticket.exp < Date.now() / 1000) return null;
    return ticket;
  } catch {
    return null;
  }
}
