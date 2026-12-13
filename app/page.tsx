import type { CSSProperties } from 'react';
import Link from 'next/link';
import Visualizer from './components/Visualizer';
import { PACKS, price } from '@/lib/packs';
import { LOUDNESS, MACRO_IDS, MACRO_INFO, PRESETS, resolveMacros } from '@/lib/presets';

export default function Landing() {
  return (
    <div className="landing">
      <section className="hero">
        <div className="hero-copy">
          <h1>Loud, wide, finished. Hear it before you print it.</h1>
          <p className="lede">
            Turn the knobs while your mix plays, compare it with the original, then export a 24-bit WAV at streaming or club level.
          </p>
          <div className="actions">
            <Link className="key primary big" href="/studio">Open the studio</Link>
            <Link className="key big" href="/api">Use the API</Link>
          </div>
          <ul className="chips" aria-label="Loudness choices">
            {LOUDNESS.slice(0, 4).map((l) => (
              <li key={l.label}><strong>{l.lufs}</strong> {l.label}</li>
            ))}
          </ul>
        </div>
        <figure className="portrait">
          <img src="/producer.jpg" alt="A music producer in cream headphones, eyes closed, listening" width={1197} height={1600} />
          <figcaption>
            <Visualizer analyser={null} mastered />
          </figcaption>
        </figure>
      </section>

      <section>
        <h2>From mix to master</h2>
        <ol className="steps">
          <li><strong>Drop in your mix.</strong> WAV, MP3, FLAC or M4A.</li>
          <li><strong>Shape it by ear.</strong> Pick a style, turn the knobs and flip between original and mastered while it loops.</li>
          <li><strong>Export.</strong> Pick a level from -7 club to -24 film and download the file.</li>
        </ol>
      </section>

      <section>
        <h2>Seven styles to start from</h2>
        <p className="muted">The bars show how far each style turns the ten knobs below, in the same order.</p>
        <ul className="styles">
          {PRESETS.map((p) => {
            const set = resolveMacros(p.id);
            return (
              <li key={p.id}>
                <h3>{p.name}</h3>
                <p>{p.description}</p>
                <div className="bars" aria-hidden="true">
                  {MACRO_IDS.map((id) => (
                    <i key={id} title={MACRO_INFO[id].label} style={{ '--v': set[id] / 100 } as CSSProperties} />
                  ))}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section>
        <h2>Ten knobs to make it yours</h2>
        <dl className="faceplate">
          {MACRO_IDS.map((id) => (
            <div key={id}>
              <dt>
                <span className="mini" aria-hidden="true" />
                {MACRO_INFO[id].label}
              </dt>
              <dd>{MACRO_INFO[id].does}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="panel">
        <h2>Pricing</h2>
        <p className="muted">Previewing is free. You pay when you download a finished master.</p>
        <ul className="prices">
          {PACKS.map((p) => (
            <li key={p.id}><strong>{price(p.cents)}</strong> {p.name} <small>{p.note}</small></li>
          ))}
        </ul>
      </section>

      <section className="panel">
        <h2>The same engine as an API</h2>
        <p className="muted">
          Send a file, poll the job or take a signed webhook, and download the result. Finished masters are kept for 5 minutes.
        </p>
        <pre>{`curl -X POST "$SITE/api/v1/masters" \\
  -H "Authorization: Bearer $BWB_API_KEY" \\
  -F "file=@input.wav" \\
  -F "preset=song-warm"`}</pre>
        <p><Link href="/api">Read the quickstart</Link></p>
      </section>
    </div>
  );
}
