import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="container-page grid min-h-[60dvh] place-items-center py-16 text-center">
      <div>
        <p className="eyebrow">404</p>
        <h1 className="mt-2 text-3xl font-bold">Här finns ingenting</h1>
        <p className="mt-2 text-muted">Sidan har flyttats, tagits bort eller aldrig funnits.</p>
        <div className="mt-6 flex justify-center gap-3">
          <Link href="/utforska" className="btn btn-primary">Utforska låtar</Link>
          <Link href="/" className="btn btn-ghost">Till startsidan</Link>
        </div>
      </div>
    </div>
  );
}
