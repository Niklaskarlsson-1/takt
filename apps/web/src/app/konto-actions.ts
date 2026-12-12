'use server';

import { redirect } from 'next/navigation';
import type { ZodError } from 'zod';
import { prisma } from '@takt/db';
import { DUMMY_HASH, hashPassword, verifyPassword } from '@takt/db/password';
import { loginSchema, safeRedirect, signupSchema, type AuthField, type AuthState } from '@/lib/account';
import { endSession, startSession } from '@/lib/auth';

function errorsOf(error: ZodError): AuthState['errors'] {
  const errors: AuthState['errors'] = {};
  for (const issue of error.issues) {
    const field = issue.path[0] as AuthField;
    errors[field] ??= issue.message;
  }
  return errors;
}

export async function login(_prev: AuthState, form: FormData): Promise<AuthState> {
  const email = String(form.get('email') ?? '');
  const parsed = loginSchema.safeParse({ email, password: form.get('password') });
  if (!parsed.success) return { errors: errorsOf(parsed.error), values: { email } };

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  // Jämför mot en hash även när kontot inte finns, så att svarstiden inte avslöjar vilka som har konto.
  const ok = await verifyPassword(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
  if (!user || !ok) return { message: 'Fel e-post eller lösenord.', values: { email } };

  await startSession(user.id);
  redirect(safeRedirect(form.get('till')));
}

export async function signup(_prev: AuthState, form: FormData): Promise<AuthState> {
  const values = { name: String(form.get('name') ?? ''), handle: String(form.get('handle') ?? ''), email: String(form.get('email') ?? '') };
  const parsed = signupSchema.safeParse({ ...values, password: form.get('password') });
  if (!parsed.success) return { errors: errorsOf(parsed.error), values };

  const [emailTaken, handleTaken] = await Promise.all([
    prisma.user.findUnique({ where: { email: parsed.data.email }, select: { id: true } }),
    prisma.user.findUnique({ where: { handle: parsed.data.handle }, select: { id: true } }),
  ]);
  if (emailTaken || handleTaken) {
    return {
      errors: {
        ...(emailTaken && { email: 'Det finns redan ett konto med den e-postadressen. Logga in i stället.' }),
        ...(handleTaken && { handle: 'Användarnamnet är upptaget.' }),
      },
      values,
    };
  }

  const user = await prisma.user.create({
    data: { name: parsed.data.name, handle: parsed.data.handle, email: parsed.data.email, passwordHash: await hashPassword(parsed.data.password) },
  });
  await startSession(user.id);
  redirect(safeRedirect(form.get('till')));
}

export async function logout() {
  await endSession();
  redirect('/');
}
