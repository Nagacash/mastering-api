'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';

const SEEN = 'cookie-notice';

// Only necessary cookies are used, so this informs rather than asks for consent.
export default function CookieNotice() {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(localStorage.getItem(SEEN) !== '1'), []);
  if (!open) return null;

  return (
    <aside className="cookies" aria-label="Cookie notice">
      <p>
        We only use cookies needed to sign you in and take payments. No tracking. <Link href="/privacy-policy">Privacy policy</Link>
      </p>
      <button
        className="key primary"
        onClick={() => {
          localStorage.setItem(SEEN, '1');
          setOpen(false);
        }}
      >
        OK
      </button>
    </aside>
  );
}
