'use client';

import { useEffect, useMemo, useState } from 'react';
import { MODE_TARGETS, PRESETS, type Mode } from '@/lib/presets';
import { buildSnippets, ERROR_TABLE, type Flow } from '@/lib/snippets';

export default function ApiQuickstart() {
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [mode, setMode] = useState<Mode>('song');
  const [targetLufs, setTargetLufs] = useState<number>(MODE_TARGETS.song);
  const [flow, setFlow] = useState<Flow>('multipart');
  const [lang, setLang] = useState<'curl' | 'node' | 'python'>('curl');
  const [base, setBase] = useState('https://mastering-api.netlify.app');

  useEffect(() => setBase(window.location.origin), []);
  const snippets = useMemo(
    () => buildSnippets({ base, presetId, mode, targetLufs, flow }),
    [base, presetId, mode, targetLufs, flow],
  );

  return (
    <div className="grid">
      <div>
        <h1>API Quickstart</h1>
        <p className="muted">Keys are server-side only. Requests from a browser (with an Origin header) get 403.</p>
      </div>

      <div className="panel">
        <h2>1. Preset</h2>
        <div className="badges">
          {PRESETS.map((p) => (
            <button key={p.id} className={`badge ${presetId === p.id ? 'on' : ''}`} onClick={() => setPresetId(p.id)}>
              {p.id}
            </button>
          ))}
        </div>
        <p className="muted" style={{ marginTop: 10 }}>{PRESETS.find((p) => p.id === presetId)?.description}</p>
      </div>

      <div className="grid grid-2">
        <div className="panel">
          <h2>2. Mode and loudness</h2>
          <label htmlFor="mode">Mode</label>
          <select id="mode" value={mode} onChange={(e) => { const m = e.target.value as Mode; setMode(m); setTargetLufs(MODE_TARGETS[m]); }}>
            <option value="song">song</option>
            <option value="podcast">podcast (-16 LUFS)</option>
            <option value="film">film (-24 LUFS)</option>
          </select>
          <label htmlFor="lufs">Target LUFS (-24 to -2)</label>
          <input id="lufs" type="number" min={-24} max={-2} step={0.5} value={targetLufs}
            onChange={(e) => setTargetLufs(Number(e.target.value))} />
        </div>
        <div className="panel">
          <h2>3. Upload workflow</h2>
          <div className="row">
            <button className={`ghost ${flow === 'multipart' ? 'active' : ''}`} onClick={() => setFlow('multipart')}>One-step (≤ 4 MB)</button>
            <button className={`ghost ${flow === 'upload' ? 'active' : ''}`} onClick={() => setFlow('upload')}>Large file (≤ 5 GB)</button>
          </div>
          <p className="muted" style={{ marginTop: 10, fontSize: '.85rem' }}>
            Large files need Supabase Storage. Until it is configured, <code>POST /api/v1/uploads</code> returns 503.
          </p>
        </div>
      </div>

      <div className="panel">
        <div className="row" style={{ marginBottom: 12 }}>
          {(['curl', 'node', 'python'] as const).map((l) => (
            <button key={l} className={`ghost ${lang === l ? 'active' : ''}`} onClick={() => setLang(l)}>
              {l === 'node' ? 'Node.js / TS' : l === 'curl' ? 'cURL' : 'Python'}
            </button>
          ))}
        </div>
        <pre>{snippets[lang]}</pre>
      </div>

      <div className="panel">
        <h2>Errors</h2>
        <p className="muted" style={{ fontSize: '.85rem' }}>
          Every error returns <code>{'{ error: { code, message, hint, docs } }'}</code>.
        </p>
        <table id="errors">
          <thead>
            <tr><th>Code</th><th>HTTP</th><th>Meaning</th><th>Fix</th></tr>
          </thead>
          <tbody>
            {ERROR_TABLE.map((e) => (
              <tr key={e.code}>
                <td><code>{e.code}</code></td>
                <td>{e.status}</td>
                <td>{e.meaning}</td>
                <td>{e.fix}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h2>Endpoints</h2>
        <table>
          <tbody>
            <tr><td><code>GET /api/v1/presets</code></td><td>Public preset list</td></tr>
            <tr><td><code>GET /api/v1/quote?seconds=</code></td><td>Billed minutes for a length</td></tr>
            <tr><td><code>GET /api/v1/account</code></td><td>Balance, cap, usage</td></tr>
            <tr><td><code>POST /api/v1/uploads</code></td><td>Signed upload URL</td></tr>
            <tr><td><code>POST /api/v1/masters</code></td><td>Create job (202)</td></tr>
            <tr><td><code>GET /api/v1/masters</code> / <code>/:id</code></td><td>List or poll (fresh 1-hour download link)</td></tr>
            <tr><td><code>GET /api/v1/openapi.json</code></td><td>OpenAPI 3.1 spec</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
