import Link from 'next/link';
import { Suspense } from 'react';
import { logout } from '@/app/konto-actions';
import { getCurrentUser } from '@/lib/auth';

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur">
      <div className="container-page flex h-14 items-center gap-6">
        <Link href="/" className="flex items-center gap-2 font-display text-lg font-bold tracking-tight">
          <Logo />
          Takt
        </Link>
        <nav aria-label="Huvudmeny">
          <ul className="flex items-center gap-1 text-sm">
            <li>
              <Link href="/utforska" className="rounded-lg px-3 py-1.5 text-muted hover:bg-panel hover:text-text">Utforska</Link>
            </li>
            <li>
              <Link href="/mina-latar" className="rounded-lg px-3 py-1.5 text-muted hover:bg-panel hover:text-text">Mina låtar</Link>
            </li>
          </ul>
        </nav>
        <div className="ml-auto">
          <Suspense fallback={<div className="skeleton h-8 w-24" />}>
            <Account />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

async function Account() {
  const user = await getCurrentUser();
  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link href="/logga-in" className="btn btn-ghost px-3 py-1.5 text-xs">Logga in</Link>
        <Link href="/skapa-konto" className="btn btn-primary px-3 py-1.5 text-xs">Skapa konto</Link>
      </div>
    );
  }
  return (
    <div className="flex items-center gap-3 text-sm">
      <Link href={`/@${user.handle}`} className="font-medium hover:text-accent-strong">@{user.handle}</Link>
      <form action={logout}>
        <button type="submit" className="text-xs text-muted hover:text-text">Logga ut</button>
      </form>
    </div>
  );
}

export function Logo({ className = 'size-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <rect width="32" height="32" rx="9" fill="#8b6cff" />
      <rect x="7" y="14" width="3" height="11" rx="1.5" fill="#0d0e12" />
      <rect x="12.5" y="8" width="3" height="17" rx="1.5" fill="#0d0e12" />
      <rect x="18" y="11" width="3" height="14" rx="1.5" fill="#0d0e12" />
      <rect x="23.5" y="17" width="3" height="8" rx="1.5" fill="#2fd3a7" />
    </svg>
  );
}
