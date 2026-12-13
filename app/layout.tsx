import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ClerkProvider } from '@clerk/nextjs';
import { deDE, enUS, frFR } from '@clerk/localizations';
import { Archivo } from 'next/font/google';
import Link from 'next/link';
import AuthControls from './components/AuthControls';
import CookieNotice from './components/CookieNotice';
import { LangProvider, LangSwitch } from './components/Lang';
import Nav from './components/Nav';
import { getLang } from './lang';
import { translator } from '@/lib/i18n';
import './globals.css';

const font = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font' });

export async function generateMetadata(): Promise<Metadata> {
  return { title: 'Naga Master', description: translator(await getLang())('Audio mastering studio and developer API.') };
}

const CLERK_TEXT = { en: enUS, de: deDE, fr: frFR };

const clerk = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export default async function RootLayout({ children }: { children: ReactNode }) {
  const lang = await getLang();
  const t = translator(lang);
  const shell = (
    <div className="shell">
      <header className="top">
        <Link href="/" className="brand">
          <img src="/logo.png" alt="" width={40} height={40} />
          Naga Master
        </Link>
        <Nav />
        <LangSwitch />
        {clerk && <AuthControls />}
      </header>
      <main>{children}</main>
      <footer className="foot">
        <span>{t('Uploaded songs are deleted after 5 minutes.')}</span>
        <Link href="/impressum">{t('Impressum')}</Link>
        <Link href="/privacy-policy">{t('Privacy policy')}</Link>
      </footer>
      <CookieNotice />
    </div>
  );
  return (
    <html lang={lang} className={font.variable}>
      <body>
        <LangProvider lang={lang}>
          {clerk ? (
            <ClerkProvider localization={CLERK_TEXT[lang]} appearance={{ variables: { colorPrimary: '#141414', borderRadius: '2px' } }}>
              {shell}
            </ClerkProvider>
          ) : (
            shell
          )}
        </LangProvider>
      </body>
    </html>
  );
}
