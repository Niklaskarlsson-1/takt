'use client';

import Link from 'next/link';
import { useActionState, useEffect, useRef, useState } from 'react';
import { login, signup } from '@/app/konto-actions';
import type { AuthState } from '@/lib/account';

export function LoginForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(login, {});
  const messageRef = useFocusOnMessage(state);

  return (
    <form action={action} noValidate className="space-y-5">
      {next && <input type="hidden" name="till" value={next} />}
      <FormMessage state={state} ref={messageRef} />
      <AuthField name="email" label="E-post" type="email" autoComplete="email" defaultValue={state.values?.email} error={state.errors?.email} />
      <PasswordField autoComplete="current-password" error={state.errors?.password} />
      <button type="submit" className="btn btn-primary w-full py-3" disabled={pending}>
        {pending ? 'Loggar in…' : 'Logga in'}
      </button>
      <p className="text-center text-sm text-muted">
        Inget konto?{' '}
        <Link href={next ? `/skapa-konto?till=${encodeURIComponent(next)}` : '/skapa-konto'} className="font-semibold text-accent-strong underline">
          Skapa ett
        </Link>
      </p>
    </form>
  );
}

export function SignupForm({ next }: { next?: string }) {
  const [state, action, pending] = useActionState<AuthState, FormData>(signup, {});
  const messageRef = useFocusOnMessage(state);

  return (
    <form action={action} noValidate className="space-y-5">
      {next && <input type="hidden" name="till" value={next} />}
      <FormMessage state={state} ref={messageRef} />
      <AuthField name="name" label="Namn" autoComplete="name" defaultValue={state.values?.name} error={state.errors?.name} />
      <AuthField name="handle" label="Användarnamn" autoComplete="username" defaultValue={state.values?.handle} error={state.errors?.handle} hint="Syns i adressen till din profil." autoCapitalize="none" spellCheck={false} />
      <AuthField name="email" label="E-post" type="email" autoComplete="email" defaultValue={state.values?.email} error={state.errors?.email} />
      <PasswordField autoComplete="new-password" error={state.errors?.password} hint="Minst 8 tecken." />
      <button type="submit" className="btn btn-primary w-full py-3" disabled={pending}>
        {pending ? 'Skapar konto…' : 'Skapa konto'}
      </button>
      <p className="text-center text-sm text-muted">
        Har du redan ett konto?{' '}
        <Link href={next ? `/logga-in?till=${encodeURIComponent(next)}` : '/logga-in'} className="font-semibold text-accent-strong underline">
          Logga in
        </Link>
      </p>
    </form>
  );
}

/** Flyttar fokus till felmeddelandet eller första felaktiga fältet efter ett misslyckat försök. */
function useFocusOnMessage(state: AuthState) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state.message) ref.current?.focus();
    else if (state.errors) {
      const first = Object.keys(state.errors)[0];
      if (first) document.getElementById(first)?.focus();
    }
  }, [state]);
  return ref;
}

function FormMessage({ state, ref }: { state: AuthState; ref: React.Ref<HTMLDivElement> }) {
  if (!state.message) return null;
  return (
    <div ref={ref} tabIndex={-1} role="alert" className="rounded-xl border border-danger/60 bg-danger/10 px-4 py-3 text-sm font-semibold text-danger">
      {state.message}
    </div>
  );
}

function AuthField({
  name,
  label,
  error,
  hint,
  ...input
}: { name: string; label: string; error?: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  const describedBy = [error && `${name}-error`, hint && `${name}-hint`].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <label htmlFor={name} className="field-label">
        {label}
      </label>
      <input id={name} name={name} className="field-input" required aria-invalid={Boolean(error)} aria-describedby={describedBy} {...input} />
      {hint && !error && (
        <p id={`${name}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${name}-error`} className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}

function PasswordField({ error, hint, autoComplete }: { error?: string; hint?: string; autoComplete: string }) {
  const [visible, setVisible] = useState(false);
  const describedBy = [error && 'password-error', hint && 'password-hint'].filter(Boolean).join(' ') || undefined;
  return (
    <div>
      <label htmlFor="password" className="field-label">
        Lösenord
      </label>
      <div className="relative">
        <input
          id="password"
          name="password"
          type={visible ? 'text' : 'password'}
          className="field-input pr-20"
          autoComplete={autoComplete}
          required
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy}
        />
        <button
          type="button"
          className="absolute inset-y-0 right-2 my-auto h-8 rounded-lg px-3 text-sm font-medium hover:bg-raised"
          onClick={() => setVisible((v) => !v)}
          aria-pressed={visible}
        >
          {visible ? 'Dölj' : 'Visa'}
          <span className="sr-only"> lösenord</span>
        </button>
      </div>
      {hint && !error && (
        <p id="password-hint" className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id="password-error" className="field-error">
          {error}
        </p>
      )}
    </div>
  );
}
