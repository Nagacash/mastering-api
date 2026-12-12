import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { Bricolage_Grotesque, Figtree } from 'next/font/google';
import Link from 'next/link';
import Nav from './components/Nav';
import './globals.css';

const display = Bricolage_Grotesque({ subsets: ['latin'], variable: '--font-display' });
const body = Figtree({ subsets: ['latin'], variable: '--font-body' });

export const metadata: Metadata = {
  title: 'Naga Master',
  description: 'Audio mastering studio and developer API.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body>
        <div className="shell">
          <aside className="side">
            <Link href="/" className="brand">Naga Master</Link>
            <Nav />
          </aside>
          <main>{children}</main>
        </div>
      </body>
    </html>
  );
}
