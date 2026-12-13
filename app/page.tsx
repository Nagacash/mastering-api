import type { CSSProperties } from 'react';
import Link from 'next/link';
import Visualizer from './components/Visualizer';
import { getT } from './lang';
import { PACKS, price } from '@/lib/packs';
import { LOUDNESS, MACRO_IDS, MACRO_INFO, PRESETS, resolveMacros } from '@/lib/presets';

const GROUPS = [
  { title: 'Studio', masters: true, best: 'five', text: 'One credit, one finished 24-bit WAV.', href: '/studio', cta: 'Open the studio' },
  { title: 'API', masters: false, best: 'api-500', text: 'Billed by the minute of audio you send.', href: '/dashboard/api', cta: 'Get an API key' },
];

export default async function Landing() {
  const t = await getT();
  return (
    <div className="landing">
      <section className="hero">
        <div className="hero-copy">
          <h1>{t('Master your mix and hear every change before you download it.')}</h1>
          <p className="lede">
            {t('Turn the knobs while your mix plays, compare it with the original, then export a 24-bit WAV at streaming or club level.')}
          </p>
          <div className="actions">
            <Link className="key primary big" href="/studio">{t('Open the studio')}</Link>
            <Link className="key big" href="/api">{t('Use the API')}</Link>
          </div>
          <ul className="chips" aria-label={t('Loudness choices')}>
            {LOUDNESS.slice(0, 4).map((l) => (
              <li key={l.label}><strong>{l.lufs}</strong> {t(l.label)}</li>
            ))}
          </ul>
        </div>
        <figure className="portrait">
          <img src="/producer.jpg" alt={t('A music producer in cream headphones, eyes closed, listening')} width={1197} height={1600} />
          <figcaption>
            <Visualizer analyser={null} mastered />
          </figcaption>
        </figure>
      </section>

      <section>
        <h2>{t('Three steps')}</h2>
        <ol className="steps">
          <li><strong>{t('Drop in your mix.')}</strong> {t('WAV, MP3, FLAC or M4A.')}</li>
          <li><strong>{t('Shape it by ear.')}</strong> {t('Pick a style, turn the knobs and flip between original and mastered while it loops.')}</li>
          <li><strong>{t('Export.')}</strong> {t('Pick a level from -7 club to -24 film and download the file.')}</li>
        </ol>
      </section>

      <section>
        <h2>{t('Seven mastering styles')}</h2>
        <p className="muted">{t('The bars show how far each style turns the eleven knobs below, in the same order.')}</p>
        <ul className="styles">
          {PRESETS.map((p) => {
            const set = resolveMacros(p.id);
            return (
              <li key={p.id}>
                <h3>{t(p.name)}</h3>
                <p>{t(p.description)}</p>
                <div className="bars" aria-hidden="true">
                  {MACRO_IDS.map((id) => (
                    <i key={id} title={t(MACRO_INFO[id].label)} style={{ '--v': set[id] / 100 } as CSSProperties} />
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2>{t('Eleven sound controls')}</h2>
        <dl className="faceplate">
          {MACRO_IDS.map((id) => (
            <div key={id}>
              <dt>
                <span className="mini" aria-hidden="true" />
                {t(MACRO_INFO[id].label)}
              </dt>
              <dd>{t(MACRO_INFO[id].does)}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section>
        <h2>{t('Pricing')}</h2>
        <p className="muted">{t('Previewing is free. You pay when you download a finished master.')}</p>
        {GROUPS.map((g) => {
          const packs = PACKS.filter((p) => (p.masters > 0) === g.masters);
          const unit = (p: (typeof PACKS)[number]) => p.cents / (p.masters || p.minutes);
          return (
            <div key={g.title} className="tier">
              <div>
                <h3>{t(g.title)}</h3>
                <p className="muted">{t(g.text)}</p>
                <Link className="key" href={g.href}>{t(g.cta)}</Link>
              </div>
              <ul className="prices">
                {packs.map((p) => {
                  const saving = Math.round((1 - unit(p) / unit(packs[0])) * 100);
                  return (
                    <li key={p.id} className={p.id === g.best ? 'best' : undefined}>
                      <span>{t(p.name)}</span>
                      <strong>{price(p.cents)}</strong>
                      <small>{t(p.note)}</small>
                      {saving > 0 && <em>{t('Save {percent}%', { percent: saving })}</em>}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </section>

      <section className="panel">
        <h2>{t('Mastering API')}</h2>
        <p className="muted">
          {t('Send a file, poll the job or take a signed webhook, and download the result. Finished masters are kept for 5 minutes.')}
        </p>
        <pre>{`curl -X POST "$SITE/api/v1/masters" \\
  -H "Authorization: Bearer $BWB_API_KEY" \\
  -F "file=@input.wav" \\
  -F "preset=song-warm"`}</pre>
        <p><Link href="/api">{t('Read the quickstart')}</Link></p>
      </section>
    </div>
  );
}
