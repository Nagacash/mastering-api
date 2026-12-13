import type { Metadata } from 'next';
import Link from 'next/link';
import { getLang } from '../lang';
import { POLICY } from './text';

export const metadata: Metadata = { title: 'Privacy Policy | Naga Master' };

export default async function PrivacyPolicy() {
  const x = POLICY[await getLang()];
  return (
    <article className="legal">
      <h1>{x.title}</h1>
      <p className="muted">{x.updated}</p>
      <p>{x.intro}</p>

      <h2>{x.who}</h2>
      <p>
        Maurice Holda, Bei Schuldts Stift 2, 20355 Hamburg, {x.country}.<br />
        <a href="mailto:maurice@nagacodex.cloud">maurice@nagacodex.cloud</a> · <Link href="/impressum">Impressum</Link>
      </p>

      {x.sections.map((s) => (
        <section key={s.h}>
          <h2>{s.h}</h2>
          {s.li && (
            <ul>
              {s.li.map(([lead, rest]) => (
                <li key={rest}>
                  {lead && <strong>{lead} </strong>}
                  {rest}
                </li>
              ))}
            </ul>
          )}
          {s.p?.map((text) => <p key={text}>{text}</p>)}
        </section>
      ))}
    </article>
  );
}
