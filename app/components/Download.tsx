'use client';

import { useT } from './Lang';
import { SignInButton } from '@clerk/nextjs';
import { useCallback, useEffect, useState } from 'react';
import type { PackId } from '@/lib/packs';
import Packs from './Packs';
import { useAccountApi } from './useAccountApi';

// Charges one master the first time this render is downloaded. Downloading it again is free.
export default function Download({ save }: { save: () => void }) {
  const t = useT();
  const { call, buy, isSignedIn } = useAccountApi();
  const [left, setLeft] = useState<number | null>(null);
  const [admin, setAdmin] = useState(false);
  const [paid, setPaid] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const d = await call('/api/dashboard');
    setLeft(d.mastersLeft);
    setAdmin(d.isAdmin);
  }, [call]);

  // Coming back from the checkout tab refreshes the balance.
  useEffect(() => {
    if (!isSignedIn) return;
    const load = () => void refresh().catch((e: Error) => setNote(e.message));
    load();
    window.addEventListener('focus', load);
    return () => window.removeEventListener('focus', load);
  }, [isSignedIn, refresh]);

  if (!isSignedIn) {
    return (
      <SignInButton mode="modal">
        <button className="key primary">{t('Sign in to download')}</button>
      </SignInButton>
    );
  }

  async function download() {
    setNote(null);
    setBusy(true);
    try {
      if (!paid) {
        await call('/api/dashboard/unlock', 'POST');
        setPaid(true);
        await refresh();
      }
      save();
    } catch (e) {
      setNote((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const canDownload = paid || admin || (left ?? 0) > 0;
  const onBuy = (id: PackId) => void buy(id).catch((e: Error) => setNote(e.message));

  return (
    <div className="pay">
      {canDownload ? (
        <button className="key primary" disabled={busy} onClick={download}>{t('Download WAV (24-bit)')}</button>
      ) : (
        left !== null && <Packs kind="studio" onBuy={onBuy} />
      )}
      <p className="muted">
        {admin ? t('Admin account: downloads are free.') : paid ? t('This master is paid for.') : left === null ? '' : t('{left} left. A download uses 1; changing a setting makes a new master.', { left })}
      </p>
      {note && <p className="error" role="alert">{t(note)}</p>}
    </div>
  );
}
