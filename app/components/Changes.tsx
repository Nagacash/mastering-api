import type { Analysis } from '@/lib/master.worker';

const BANDS = ['Sub and bass', 'Low mids', 'Mids', 'Presence', 'Highs', 'Air'];
const signed = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;

// What mastering did to this excerpt, with overall loudness taken out so only the shape is compared.
export default function Changes({ before, after }: { before: Analysis; after: Analysis }) {
  const raw = after.bands.map((v, i) => v - before.bands[i]);
  const mean = raw.reduce((a, b) => a + b, 0) / raw.length;
  return (
    <div className="changes">
      <h2>What changed</h2>
      <ul>
        {raw.map((v, i) => {
          const d = v - mean;
          const size = Math.min(1, Math.abs(d) / 6);
          return (
            <li key={BANDS[i]}>
              <span className="meter" aria-hidden="true">
                <i className={d >= 0 ? 'up' : 'down'} style={{ transform: `scaleY(${size})` }} />
              </span>
              <strong>{signed(d)} dB</strong>
              <span>{BANDS[i]}</span>
            </li>
          );
        })}
      </ul>
      <p className="muted">
        Peak-to-average {before.crest.toFixed(1)} to {after.crest.toFixed(1)} dB (lower is denser). Stereo width{' '}
        {before.width.toFixed(0)}% to {after.width.toFixed(0)}%.
      </p>
    </div>
  );
}
