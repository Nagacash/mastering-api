import Link from 'next/link';
import Stage from './components/Stage';
import { MACRO_IDS, MACRO_INFO, PRESETS } from '@/lib/presets';

export default function Landing() {
  return (
    <div className="landing">
      <section className="stage hero">
        <h1>Master your track and hear every move</h1>
        <p className="lede">
          Turn the knobs while your mix plays, compare it with the original at the same loudness, then export a 24-bit WAV.
        </p>
        <Stage analyser={null} color="#9274ff" />
        <div className="actions">
          <Link className="key primary big" href="/studio">Open the studio</Link>
          <Link className="key big" href="/api">Use the API</Link>
        </div>
        <p className="muted">In the studio, your audio stays on your computer.</p>
      </section>

      <section>
        <h2>From mix to master</h2>
        <ol className="steps">
          <li><strong>Drop in your mix.</strong> WAV, MP3, FLAC or M4A.</li>
          <li><strong>Shape it by ear.</strong> Pick a style, turn the knobs and flip between original and mastered while it loops.</li>
          <li><strong>Export.</strong> Set a loudness target for streaming, podcast or film and download the file.</li>
        </ol>
      </section>

      <section className="panel">
        <h2>Five styles to start from</h2>
        <dl className="styles">
          {PRESETS.map((p) => (
            <div key={p.id}>
              <dt>{p.name}</dt>
              <dd>{p.description}</dd>
            </div>
          ))}
        </dl>
        <h2>Nine knobs to make it yours</h2>
        <dl className="help">
          {MACRO_IDS.map((id) => (
            <div key={id}>
              <dt>{MACRO_INFO[id].label}</dt>
              <dd>{MACRO_INFO[id].does}</dd>
            </div>
          ))}
        </dl>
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
