'use client';

import { useT } from './Lang';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/', label: 'Home', icon: 'M4 11l8-7 8 7M6 10v10h12V10' },
  { href: '/studio', label: 'Studio', icon: 'M4 10v4M8 6v12M12 9v6M16 4v16M20 10v4' },
  { href: '/api', label: 'API', icon: 'M9 7l-5 5 5 5M15 7l5 5-5 5' },
  { href: '/dashboard/api', label: 'Keys and usage', icon: 'M4 6h16M4 12h16M4 18h10' },
];

export default function Nav() {
  const path = usePathname();
  const t = useT();
  return (
    <nav aria-label="Main">
      {LINKS.map((l) => (
        <Link key={l.href} href={l.href} aria-current={path === l.href ? 'page' : undefined}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d={l.icon} /></svg>
          <span>{t(l.label)}</span>
        </Link>
      ))}
    </nav>
  );
}
