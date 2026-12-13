import type { Metadata } from 'next';

export const metadata: Metadata = { title: 'Impressum | Naga Master' };

export default function Impressum() {
  return (
    <article className="legal">
      <h1>Impressum</h1>
      <p>Information according to § 5 DDG.</p>
      <h2>Provider</h2>
      <p>
        Maurice Holda<br />
        Bei Schuldts Stift 2<br />
        20355 Hamburg<br />
        Germany
      </p>
      <h2>Contact</h2>
      <p>Email: <a href="mailto:chosenfewrecords@hotmail.de">chosenfewrecords@hotmail.de</a></p>
      <h2>Tax number</h2>
      <p>48/098/00224</p>
      <h2>Consumer dispute resolution</h2>
      <p>We are not willing or obliged to take part in dispute resolution proceedings before a consumer arbitration board.</p>
    </article>
  );
}
