import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Privacy Policy | Naga Master' };

export default function PrivacyPolicy() {
  return (
    <article className="legal">
      <h1>Privacy Policy</h1>
      <p className="muted">Last updated: 13 December 2026</p>
      <p>This policy explains what Naga Master collects, why, and what you can ask us to do with it.</p>

      <h2>Who is responsible</h2>
      <p>
        Maurice Holda, Bei Schuldts Stift 2, 20355 Hamburg, Germany.<br />
        <a href="mailto:chosenfewrecords@hotmail.de">chosenfewrecords@hotmail.de</a> · <Link href="/impressum">Impressum</Link>
      </p>

      <h2>Your songs</h2>
      <ul>
        <li><strong>We keep a finished master for only 5 minutes.</strong> Then it is deleted automatically, so download it straight away.</li>
        <li>A source file sent to the API is deleted after 30 minutes.</li>
        <li>In the studio your track is mastered inside your browser and is never uploaded to us.</li>
        <li>Your music stays yours. We do not listen to it, share it or use it to train anything.</li>
      </ul>

      <h2>What we collect</h2>
      <ul>
        <li><strong>Account:</strong> your name and email address, used to sign you in.</li>
        <li><strong>Purchases:</strong> what you bought and your billing details. Card data goes directly to our payment processor and is never stored on our servers.</li>
        <li><strong>Audio:</strong> only what you send to the API. See “Your songs” below.</li>
        <li><strong>API records:</strong> your keys (stored only as a hash), usage, job details and webhook addresses.</li>
        <li><strong>Technical data:</strong> IP address, browser type and time of request, which our hosting providers log to run and protect the service.</li>
      </ul>

      <h2>Why, and on what legal basis</h2>
      <p>
        We use this data to provide the service you asked for and to process your orders (Art. 6(1)(b) GDPR), to keep
        invoices as tax law requires (Art. 6(1)(c)), and to keep the service secure (Art. 6(1)(f)). We do not sell, trade
        or rent your data, and we do not use it for advertising.
      </p>

      <h2>Who processes it for us</h2>
      <ul>
        <li><strong>Clerk</strong>: sign-in and accounts</li>
        <li><strong>Stripe</strong>: payments and invoices</li>
        <li><strong>Supabase</strong>: database and temporary file storage, hosted in Ireland</li>
        <li><strong>Render</strong>: website hosting, in Frankfurt</li>
      </ul>
      <p>Some of these companies are based in the United States and may process data there under the safeguards the GDPR requires.</p>

      <h2>Cookies</h2>
      <p>
        We only use cookies and browser storage that are needed to run the site: keeping you signed in, protecting
        sign-in and payments from abuse, and remembering that you closed the cookie notice. We use no analytics or
        advertising cookies.
      </p>

      <h2>How long we keep it</h2>
      <p>Account data is kept while your account exists. Invoices and purchase records are kept for as long as German tax law requires.</p>

      <h2>Your rights</h2>
      <p>
        You can ask for access to your data, correction, deletion, restriction or a copy you can take elsewhere, and you
        can object to processing based on legitimate interests. Write to the address above. You can also complain to a
        data protection authority, such as the Hamburg Commissioner for Data Protection and Freedom of Information.
      </p>

      <h2>Children</h2>
      <p>The service is not intended for children under 13 and we do not knowingly collect their data.</p>

      <h2>Changes</h2>
      <p>We may update this policy. The current version is always on this page.</p>
    </article>
  );
}
