'use client';

import { useAuth } from '@clerk/nextjs';
import { useCallback } from 'react';
import type { PackId } from '@/lib/packs';

// Signed-in calls to our own dashboard routes.
export function useAccountApi() {
  const { getToken, isSignedIn } = useAuth();

  const call = useCallback(
    async (path: string, method = 'GET', body?: unknown) => {
      const res = await fetch(path, {
        method,
        headers: { Authorization: `Bearer ${await getToken()}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = res.status === 204 ? null : await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? `Request failed (${res.status}).`);
      return json;
    },
    [getToken],
  );

  // Checkout opens in a new tab so a loaded track is not lost. The tab is opened before awaiting, or it gets blocked.
  const buy = useCallback(
    async (pack: PackId) => {
      const tab = window.open('', '_blank');
      try {
        const { url } = await call('/api/dashboard/checkout', 'POST', { pack });
        if (tab) tab.location.href = url;
        else window.location.assign(url);
      } catch (e) {
        tab?.close();
        throw e;
      }
    },
    [call],
  );

  return { call, buy, isSignedIn };
}
