import type { Metadata, Viewport } from 'next';
import { Inter, Space_Grotesk } from 'next/font/google';
import { SiteHeader } from '@/components/layout/SiteHeader';
import { SITE_URL } from '@/lib/site';
import './globals.css';

const inter = Inter({ variable: '--font-inter', subsets: ['latin'], display: 'swap' });
const grotesk = Space_Grotesk({ variable: '--font-grotesk', subsets: ['latin'], display: 'swap' });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'Takt – gör musik tillsammans i webbläsaren', template: '%s | Takt' },
  description: 'En musikstudio i webbläsaren där flera kan göra beats samtidigt. Trummor, synthar, effekter, remixer och export till WAV.',
  openGraph: { siteName: 'Takt', locale: 'sv_SE', type: 'website' },
};

export const viewport: Viewport = { themeColor: '#0d0e12' };

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="sv" className={`${inter.variable} ${grotesk.variable}`}>
      <body className="flex min-h-dvh flex-col">
        <a href="#main" className="sr-only fixed top-2 left-2 z-50 rounded-lg bg-accent-button px-4 py-2 text-sm font-semibold text-white focus:not-sr-only">
          Hoppa till innehållet
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <footer className="border-t border-line py-6 text-center text-xs text-faint">
          Takt är ett portfolioprojekt. Allt ljud syntetiseras i webbläsaren.
        </footer>
      </body>
    </html>
  );
}
