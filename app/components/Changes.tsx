import { useT } from './Lang';
import type { Analysis } from '@/lib/master.worker';

const BANDS = ['Sub and bass', 'Low mids', 'Mids', 'Presence', 'Highs', 'Air'];
const signed = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)}`;

// What mastering did to this excerpt, with overall loudness taken out so only the shape is compared.
export default function Changes({ before, after }: { before: Analysis; after: Analysis }) {
  const t = useT();
  const raw = after.bands.map((v, i) => v - before.bands[i]);
  const mean = raw.reduce((a, b) => a + b, 0) / raw.length;
  return (
    <div className="changes">
      <h2>{t('What changed')}</h2>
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
              <span>{t(BANDS[i])}</span>
            </li>
          );
        })}
      </ul>
      <p className="muted">
        {t('Peak-to-average {before} to {after} dB (lower is denser). Stereo width {widthBefore}% to {widthAfter}%.', {
          before: before.crest.toFixed(1),
          after: after.crest.toFixed(1),
          widthBefore: before.width.toFixed(0),
          widthAfter: after.width.toFixed(0),
        })}
      </p>
    </div>
  );
}
