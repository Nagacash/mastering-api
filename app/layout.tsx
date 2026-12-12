import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import './globals.css';

export const metadata: Metadata = {
  title: 'Mastering API',
  description: 'Audio mastering studio and developer API.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <Link href="/" className="brand">Mastering API</Link>
          <nav>
            <Link href="/">Studio</Link>
            <Link href="/api">API</Link>
            <Link href="/dashboard/api">Dashboard</Link>
          </nav>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}
