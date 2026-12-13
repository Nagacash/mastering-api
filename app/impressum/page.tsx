import type { Metadata } from 'next';
import { getLang } from '../lang';

export const metadata: Metadata = { title: 'Impressum | Naga Master' };

const TEXT = {
  en: {
    title: 'Impressum', law: 'Information according to § 5 DDG.', provider: 'Provider', country: 'Germany', contact: 'Contact', email: 'Email', tax: 'Tax number',
    disputes: 'Consumer dispute resolution', stance: 'We are not willing or obliged to take part in dispute resolution proceedings before a consumer arbitration board.',
  },
  de: {
    title: 'Impressum', law: 'Angaben gemäß § 5 DDG.', provider: 'Anbieter', country: 'Deutschland', contact: 'Kontakt', email: 'E-Mail', tax: 'Steuernummer',
    disputes: 'Verbraucherstreitbeilegung', stance: 'Wir sind nicht bereit oder verpflichtet, an Streitbeilegungsverfahren vor einer Verbraucherschlichtungsstelle teilzunehmen.',
  },
  fr: {
    title: 'Mentions légales', law: 'Informations selon le § 5 DDG (loi allemande sur les services numériques).', provider: 'Éditeur', country: 'Allemagne', contact: 'Contact', email: 'E-mail', tax: 'Numéro fiscal',
    disputes: 'Règlement des litiges de consommation', stance: 'Nous ne sommes ni disposés ni tenus de participer à une procédure de règlement des litiges devant un organisme de médiation de la consommation.',
  },
};

export default async function Impressum() {
  const x = TEXT[await getLang()];
  return (
    <article className="legal">
      <h1>{x.title}</h1>
      <p>{x.law}</p>
      <h2>{x.provider}</h2>
      <p>
        Maurice Holda<br />
        Bei Schuldts Stift 2<br />
        20355 Hamburg<br />
        {x.country}
      </p>
      <h2>{x.contact}</h2>
      <p>{x.email}: <a href="mailto:maurice@nagacodex.cloud">maurice@nagacodex.cloud</a></p>
      <h2>{x.tax}</h2>
      <p>48/098/00224</p>
      <h2>{x.disputes}</h2>
      <p>{x.stance}</p>
    </article>
  );
}
