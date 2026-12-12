import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ClerkProvider } from '@clerk/nextjs';
import { Baloo_2, Figtree } from 'next/font/google';
import Link from 'next/link';
import AuthControls from './components/AuthControls';
import Nav from './components/Nav';
import './globals.css';

const display = Baloo_2({ subsets: ['latin'], variable: '--font-display' });
const body = Figtree({ subsets: ['latin'], variable: '--font-body' });

export const metadata: Metadata = {
  title: 'Naga Master',
  description: 'Audio mastering studio and developer API.',
};

const clerk = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export default function RootLayout({ children }: { children: ReactNode }) {
  const shell = (
    <div className="shell">
      <header className="top">
        <Link href="/" className="brand">Naga Master</Link>
        <Nav />
        {clerk && <AuthControls />}
      </header>
      <main>{children}</main>
    </div>
  );
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        {clerk ? (
          <ClerkProvider appearance={{ variables: { colorPrimary: '#6a45e8' } }}>{shell}</ClerkProvider>
        ) : (
          shell
        )}
      </body>
    </html>
  );
}
