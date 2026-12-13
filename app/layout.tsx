import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ClerkProvider } from '@clerk/nextjs';
import { Archivo } from 'next/font/google';
import Link from 'next/link';
import AuthControls from './components/AuthControls';
import CookieNotice from './components/CookieNotice';
import Nav from './components/Nav';
import './globals.css';

const font = Archivo({ subsets: ['latin'], axes: ['wdth'], variable: '--font' });

export const metadata: Metadata = {
  title: 'Naga Master',
  description: 'Audio mastering studio and developer API.',
};

const clerk = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export default function RootLayout({ children }: { children: ReactNode }) {
  const shell = (
    <div className="shell">
      <header className="top">
        <Link href="/" className="brand">
          <img src="/logo.png" alt="" width={40} height={40} />
          Naga Master
        </Link>
        <Nav />
        {clerk && <AuthControls />}
      </header>
      <main>{children}</main>
      <footer className="foot">
        <span>Uploaded songs are deleted after 5 minutes.</span>
        <Link href="/impressum">Impressum</Link>
        <Link href="/privacy-policy">Privacy policy</Link>
      </footer>
      <CookieNotice />
    </div>
  );
  return (
    <html lang="en" className={font.variable}>
      <body>
        {clerk ? (
          <ClerkProvider appearance={{ variables: { colorPrimary: '#141414', borderRadius: '2px' } }}>{shell}</ClerkProvider>
        ) : (
          shell
        )}
      </body>
    </html>
  );
}
