import { describe, expect, it, vi } from 'vitest';
import { DUMMY_HASH, hashPassword, verifyPassword } from '../src/password';
import { createTicket, verifyTicket } from '../src/ticket';

const SECRET = 'test-secret';
const data = { userId: 'u1', name: 'Test', songId: 's1', role: 'EDITOR' as const };

describe('realtidsbiljetter', () => {
  it('godkänner en giltig biljett och ger tillbaka innehållet', () => {
    const ticket = verifyTicket(createTicket(data, SECRET), SECRET);
    expect(ticket).toMatchObject(data);
  });

  it('avvisar fel hemlighet', () => {
    expect(verifyTicket(createTicket(data, SECRET), 'annan')).toBeNull();
  });

  it('avvisar en ändrad biljett, t.ex. uppgraderad roll', () => {
    const [, sig] = createTicket(data, SECRET).split('.');
    const forged = Buffer.from(JSON.stringify({ ...data, role: 'OWNER', exp: 9e9 })).toString('base64url');
    expect(verifyTicket(`${forged}.${sig}`, SECRET)).toBeNull();
  });

  it('avvisar en utgången biljett', () => {
    vi.useFakeTimers();
    const token = createTicket(data, SECRET, 60);
    vi.advanceTimersByTime(61_000);
    expect(verifyTicket(token, SECRET)).toBeNull();
    vi.useRealTimers();
  });

  it('avvisar skräp', () => {
    expect(verifyTicket('', SECRET)).toBeNull();
    expect(verifyTicket('abc', SECRET)).toBeNull();
    expect(verifyTicket('a.b', SECRET)).toBeNull();
  });
});

describe('lösenord', () => {
  it('verifierar rätt lösenord och avvisar fel', async () => {
    const hash = await hashPassword('hemligt123');
    expect(hash).not.toContain('hemligt123');
    expect(await verifyPassword('hemligt123', hash)).toBe(true);
    expect(await verifyPassword('hemligt124', hash)).toBe(false);
  });

  it('ger olika hash för samma lösenord (slumpat salt)', async () => {
    expect(await hashPassword('samma')).not.toBe(await hashPassword('samma'));
  });

  it('släpper aldrig igenom den låtsade hashen', async () => {
    expect(await verifyPassword('', DUMMY_HASH)).toBe(false);
    expect(await verifyPassword('vad som helst', DUMMY_HASH)).toBe(false);
  });
});
