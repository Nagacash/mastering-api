'use client';

import { useEffect, useMemo, useState } from 'react';
import { useT } from '../components/Lang';
import { MODE_TARGETS, PRESETS, type Mode } from '@/lib/presets';
import { buildSnippets, ERROR_TABLE, type Flow } from '@/lib/snippets';

export default function ApiQuickstart() {
  const t = useT();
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
        <h1>{t('API Quickstart')}</h1>
        <p className="muted">{t('Keys are server-side only. Requests from a browser (with an Origin header) get 403.')}</p>
      </div>

      <div className="panel">
        <h2>{t('1. Preset')}</h2>
        <div className="badges">
          {PRESETS.map((p) => (
            <button key={p.id} className={`badge ${presetId === p.id ? 'on' : ''}`} onClick={() => setPresetId(p.id)}>
              {p.id}
            </button>
          ))}
        </div>
        <p className="muted" style={{ marginTop: 10 }}>{t(PRESETS.find((p) => p.id === presetId)?.description ?? '')}</p>
      </div>

      <div className="grid grid-2">
        <div className="panel">
          <h2>{t('2. Mode and loudness')}</h2>
          <label htmlFor="mode">{t('Mode')}</label>
          <select id="mode" value={mode} onChange={(e) => { const m = e.target.value as Mode; setMode(m); setTargetLufs(MODE_TARGETS[m]); }}>
            <option value="song">song</option>
            <option value="podcast">podcast (-16 LUFS)</option>
            <option value="film">film (-24 LUFS)</option>
          </select>
          <label htmlFor="lufs">{t('Target LUFS (-24 to -2)')}</label>
          <input id="lufs" type="number" min={-24} max={-2} step={0.5} value={targetLufs}
            onChange={(e) => setTargetLufs(Number(e.target.value))} />
        </div>
        <div className="panel">
          <h2>{t('3. Upload workflow')}</h2>
          <div className="row">
            <button className={`ghost ${flow === 'multipart' ? 'active' : ''}`} onClick={() => setFlow('multipart')}>{t('One-step (≤ 4 MB)')}</button>
            <button className={`ghost ${flow === 'upload' ? 'active' : ''}`} onClick={() => setFlow('upload')}>{t('Large file (≤ 50 MB)')}</button>
          </div>
          <p className="muted" style={{ marginTop: 10, fontSize: '.85rem' }}>
            {t('Large files go straight to storage: ask POST /api/v1/uploads for a signed URL.')}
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
        <h2>{t('Errors')}</h2>
        <p className="muted" style={{ fontSize: '.85rem' }}>
          {t('Every error returns')} <code>{'{ error: { code, message, hint, docs } }'}</code>.
        </p>
        <table id="errors">
          <thead>
            <tr><th>{t('Code')}</th><th>{t('HTTP')}</th><th>{t('Meaning')}</th><th>{t('Fix')}</th></tr>
          </thead>
          <tbody>
            {ERROR_TABLE.map((e) => (
              <tr key={e.code}>
                <td><code>{e.code}</code></td>
                <td>{e.status}</td>
                <td>{t(e.meaning)}</td>
                <td>{t(e.fix)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h2>{t('Endpoints')}</h2>
        <table>
          <tbody>
            <tr><td><code>GET /api/v1/presets</code></td><td>{t('Public preset list')}</td></tr>
            <tr><td><code>GET /api/v1/quote?seconds=</code></td><td>{t('Billed minutes for a length')}</td></tr>
            <tr><td><code>GET /api/v1/account</code></td><td>{t('Balance, cap, usage')}</td></tr>
            <tr><td><code>POST /api/v1/uploads</code></td><td>{t('Signed upload URL')}</td></tr>
            <tr><td><code>POST /api/v1/masters</code></td><td>{t('Create job (202)')}</td></tr>
            <tr><td><code>GET /api/v1/masters</code> / <code>/:id</code></td><td>{t('List or poll (download kept for 5 minutes)')}</td></tr>
            <tr><td><code>GET /api/v1/openapi.json</code></td><td>{t('OpenAPI 3.1 spec')}</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}
