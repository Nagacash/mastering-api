'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const URL_ = process.env.NEXT_PUBLIC_SUPABASE_URL;
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

let client: SupabaseClient | null = null;
const supabase = () => (client ??= createClient(URL_!, ANON!));

type Data = {
  balanceMinutes: number;
  spendCapMinutes: number;
  usedThisMonthMinutes: number;
  webhookSecret: string;
  keys: { id: string; key_prefix: string; created_at: string }[];
  masters: { id: string; status: string; presetId: string; billedMinutes: number | null; createdAt: string }[];
};

const day = (iso: string) => new Date(iso).toLocaleDateString();

export default function DashboardApi() {
  const [token, setToken] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [data, setData] = useState<Data | null>(null);
  const [newKey, setNewKey] = useState<string | null>(null);
  const [reveal, setReveal] = useState(false);
  const [cap, setCap] = useState('');
  const configured = Boolean(URL_ && ANON);

  useEffect(() => {
    if (!configured) return;
    void supabase().auth.getSession().then(({ data }) => setToken(data.session?.access_token ?? null));
    const { data: sub } = supabase().auth.onAuthStateChange((_e, session) => setToken(session?.access_token ?? null));
    return () => sub.subscription.unsubscribe();
  }, [configured]);

  const call = useCallback(
    async (path: string, method = 'GET', body?: unknown) => {
      const res = await fetch(path, {
        method,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
      const json = res.status === 204 ? null : await res.json();
      if (!res.ok) throw new Error(json?.error?.message ?? `Request failed (${res.status}).`);
      return json;
    },
    [token],
  );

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
    if (token) run(refresh);
    else setData(null);
  }, [token, refresh]); // eslint-disable-line react-hooks/exhaustive-deps

  function signIn(e: FormEvent) {
    e.preventDefault();
    run(async () => {
      const { error } = await supabase().auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.href } });
      if (error) throw error;
      setNote('Check your email for the sign-in link.');
    });
  }

  return (
    <div className="grid">
      <div>
        <h1>Keys and usage</h1>
        <p className="muted">Create API keys, watch your minutes and set a monthly limit.</p>
      </div>

      {note && <p className="error" role="status">{note}</p>}

      {!configured && (
        <div className="panel">
          <h2>Sign-in is not set up</h2>
          <p className="muted">
            Set <code>NEXT_PUBLIC_SUPABASE_URL</code> and <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>, then redeploy.
          </p>
        </div>
      )}

      {configured && !token && (
        <form className="panel grid" onSubmit={signIn}>
          <h2>Sign in</h2>
          <input type="text" inputMode="email" autoComplete="email" required placeholder="you@example.com" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <div><button className="key primary" type="submit">Email me a sign-in link</button></div>
        </form>
      )}

      {data && (
        <>
          <div className="panel">
            <h2>Minutes</h2>
            <p>{data.balanceMinutes} left. {data.usedThisMonthMinutes} used this month.</p>
            <div className="row">
              <label htmlFor="cap">Monthly limit</label>
              <input id="cap" type="number" min={0} max={100000} value={cap} onChange={(e) => setCap(e.target.value)} style={{ width: 140 }} />
              <button onClick={() => run(async () => { await call('/api/dashboard', 'PATCH', { spendCapMinutes: Number(cap) }); await refresh(); })}>Save limit</button>
            </div>
          </div>

          <div className="panel">
            <h2>API keys</h2>
            {newKey && (
              <>
                <p>Copy this key now. It is not shown again.</p>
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
                      <button className="ghost" onClick={() => { if (window.confirm('Revoke this key? Apps using it stop working.')) run(async () => { await call(`/api/dashboard/keys/${k.id}`, 'DELETE'); await refresh(); }); }}>Revoke</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row" style={{ marginTop: 14 }}>
              <button className="key primary" onClick={() => run(async () => { const r = await call('/api/dashboard/keys', 'POST'); setNewKey(r.key); await refresh(); })}>Create key</button>
            </div>
          </div>

          <div className="panel">
            <h2>Webhook secret</h2>
            <p className="muted">Use it to check the X-BWB-Signature header on webhooks.</p>
            {reveal ? <pre>{data.webhookSecret}</pre> : <button onClick={() => setReveal(true)}>Show secret</button>}
          </div>

          <div className="panel">
            <h2>Recent masters</h2>
            {data.masters.length === 0 ? (
              <p className="muted">Nothing yet. Make a key and send your first request from the API page.</p>
            ) : (
              <table>
                <thead><tr><th>ID</th><th>Status</th><th>Style</th><th>Minutes</th><th>Date</th></tr></thead>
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

          <div><button className="ghost" onClick={() => run(() => supabase().auth.signOut())}>Sign out</button></div>
        </>
      )}
    </div>
  );
}
