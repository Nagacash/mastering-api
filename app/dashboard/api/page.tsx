'use client';

import { useCallback, useEffect, useState } from 'react';
import { SignInButton, useAuth, useClerk } from '@clerk/nextjs';
import { useLang, useT } from '../../components/Lang';
import Packs from '../../components/Packs';
import { useAccountApi } from '../../components/useAccountApi';

const configured = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

type Data = {
  balanceMinutes: number;
  spendCapMinutes: number;
  usedThisMonthMinutes: number;
  webhookSecret: string;
  keys: { id: string; key_prefix: string; created_at: string }[];
  masters: { id: string; status: string; presetId: string; billedMinutes: number | null; createdAt: string }[];
  mastersLeft: number;
  isAdmin: boolean;
};

export default function DashboardApi() {
  const t = useT();
  return (
    <div className="grid">
      <div>
        <h1>{t('Keys and usage')}</h1>
        <p className="muted">{t('Buy masters and API minutes, create API keys and set a monthly limit.')}</p>
      </div>
      {configured ? (
        <Dashboard />
      ) : (
        <div className="panel">
          <h2>{t('Sign-in is not set up')}</h2>
          <p className="muted">
            Set <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and <code>CLERK_SECRET_KEY</code>, then redeploy.
          </p>
        </div>
      )}
    </div>
  );
}

function Dashboard() {
  const t = useT();
  const lang = useLang();
  const day = (iso: string) => new Date(iso).toLocaleDateString(lang);
  const { isLoaded, isSignedIn } = useAuth();
  const { call, buy } = useAccountApi();
  const { signOut } = useClerk();
  const [note, setNote] = useState<string | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [reveal, setReveal] = useState(false);
  const [cap, setCap] = useState('');

  const refresh = useCallback(async () => {
    const d = (await call('/api/dashboard')) as Data;
    setData(d);
    setCap(String(d.spendCapMinutes));
  }, [call]);

  const run = (task: () => Promise<unknown>) => {
    setNote(null);
    task().catch((e: Error) => setNote(e.message));
  };

  useEffect(() => {
    if (isSignedIn) run(refresh);
    else setData(null);
  }, [isSignedIn, refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="grid">
      {note && <p className="error" role="status">{t(note)}</p>}

      {isLoaded && !isSignedIn && (
        <div className="panel">
          <h2>{t('Sign in to manage your keys')}</h2>
          <SignInButton mode="modal">
            <button className="key primary">{t('Sign in')}</button>
          </SignInButton>
        </div>
      )}

      {data && (
        <>
          <div className="panel">
            <h2>{t('Studio masters')}</h2>
            <p>{data.isAdmin ? t('Admin account: studio downloads are free.') : t('{left} left.', { left: data.mastersLeft })}</p>
            <Packs kind="studio" onBuy={(id) => run(() => buy(id))} />
          </div>

          <div className="panel">
            <h2>{t('API minutes')}</h2>
            <p>{t('{left} left. {used} used this month.', { left: data.balanceMinutes, used: data.usedThisMonthMinutes })}</p>
            <Packs kind="api" onBuy={(id) => run(() => buy(id))} />
            <div className="row">
              <label htmlFor="cap">{t('Monthly limit')}</label>
              <input id="cap" type="number" min={0} max={100000} value={cap} onChange={(e) => setCap(e.target.value)} style={{ width: 140 }} />
              <button onClick={() => run(async () => { await call('/api/dashboard', 'PATCH', { spendCapMinutes: Number(cap) }); await refresh(); })}>{t('Save limit')}</button>
            </div>
          </div>

          <div className="panel">
            <h2>{t('API keys')}</h2>
            {newKey && (
              <>
                <p>{t('Copy this key now. It is not shown again.')}</p>
                <pre>{newKey}</pre>
              </>
            )}
            <table>
              <tbody>
                {data.keys.map((k) => (
                  <tr key={k.id}>
                    <td><code>{k.key_prefix}…</code></td>
                    <td>{day(k.created_at)}</td>
                    <td>
                      <button className="ghost" onClick={() => { if (window.confirm(t('Revoke this key? Apps using it stop working.'))) run(async () => { await call(`/api/dashboard/keys/${k.id}`, 'DELETE'); await refresh(); }); }}>{t('Revoke')}</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row" style={{ marginTop: 14 }}>
              <button className="key primary" onClick={() => run(async () => { const r = await call('/api/dashboard/keys', 'POST'); setNewKey(r.key); await refresh(); })}>{t('Create key')}</button>
            </div>
          </div>

          <div className="panel">
            <h2>{t('Webhook secret')}</h2>
            <p className="muted">{t('Use it to check the X-BWB-Signature header on webhooks.')}</p>
            {reveal ? <pre>{data.webhookSecret}</pre> : <button onClick={() => setReveal(true)}>{t('Show secret')}</button>}
          </div>

          <div className="panel">
            <h2>{t('Recent masters')}</h2>
            {data.masters.length === 0 ? (
              <p className="muted">{t('Nothing yet. Make a key and send your first request from the API page.')}</p>
            ) : (
              <table>
                <thead><tr><th>{t('ID')}</th><th>{t('Status')}</th><th>{t('Style')}</th><th>{t('Minutes')}</th><th>{t('Date')}</th></tr></thead>
                <tbody>
                  {data.masters.map((m) => (
                    <tr key={m.id}>
                      <td><code>{m.id.slice(0, 14)}…</code></td>
                      <td>{m.status}</td>
                      <td>{m.presetId}</td>
                      <td>{m.status === 'done' ? m.billedMinutes : '–'}</td>
                      <td>{day(m.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>

          <div><button className="ghost" onClick={() => void signOut()}>{t('Sign out')}</button></div>
        </>
      )}
    </div>
  );
}
