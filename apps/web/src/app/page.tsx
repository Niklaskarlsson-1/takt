import Link from 'next/link';

export default function HomePage() {
  return (
    <div className="container-page py-20">
      <p className="eyebrow">Musikstudio i webbläsaren</p>
      <h1 className="mt-3 max-w-3xl text-5xl font-bold leading-[1.05] sm:text-6xl">Gör beats tillsammans, i realtid.</h1>
      <p className="mt-5 max-w-xl text-lg text-muted">
        Trummor, bas, melodi och mattor. Bjud in vänner och redigera samma loop samtidigt, publicera, remixa andras låtar och exportera till WAV.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link href="/mina-latar" className="btn btn-primary px-6 py-3">Öppna studion</Link>
        <Link href="/utforska" className="btn btn-ghost px-6 py-3">Lyssna på andras låtar</Link>
      </div>
    </div>
  );
}
