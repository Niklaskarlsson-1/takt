import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Skriv en giltig e-postadress.'),
  password: z.string().min(1, 'Skriv ditt lösenord.'),
});

export const signupSchema = z.object({
  name: z.string().trim().min(2, 'Skriv ditt namn.').max(60, 'Namnet får vara högst 60 tecken.'),
  handle: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,20}$/, 'Användarnamnet ska vara 3–20 tecken: a–z, siffror och understreck.'),
  email: z.string().trim().toLowerCase().email('Skriv en giltig e-postadress, t.ex. namn@exempel.se.'),
  password: z.string().min(8, 'Lösenordet behöver minst 8 tecken.').max(200, 'Lösenordet får vara högst 200 tecken.'),
});

export type AuthField = 'name' | 'handle' | 'email' | 'password';

export interface AuthState {
  message?: string;
  errors?: Partial<Record<AuthField, string>>;
  values?: { name?: string; handle?: string; email?: string };
}

/** Bara sökvägar på den egna sajten tillåts, så att länken inte kan skicka vidare till en annan sida. */
export function safeRedirect(target: unknown, fallback = '/mina-latar'): string {
  if (typeof target !== 'string' || !target.startsWith('/') || target.startsWith('//') || target.startsWith('/\\')) {
    return fallback;
  }
  return target;
}
