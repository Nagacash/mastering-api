import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { ClerkProvider } from '@clerk/nextjs';
import { Plus_Jakarta_Sans, Sora } from 'next/font/google';
import Link from 'next/link';
import AuthControls from './components/AuthControls';
import Nav from './components/Nav';
import './globals.css';

const display = Sora({ subsets: ['latin'], variable: '--font-display' });
const body = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-body' });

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
    </div>
  );
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        {clerk ? (
          <ClerkProvider appearance={{ variables: { colorPrimary: '#6d35e8' } }}>{shell}</ClerkProvider>
        ) : (
          shell
        )}
      </body>
    </html>
  );
}
