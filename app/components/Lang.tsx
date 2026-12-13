'use client';

import { useRouter } from 'next/navigation';
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { LANGS, translator, type Lang } from '@/lib/i18n';

const LangContext = createContext<Lang>('en');

export function LangProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  return <LangContext.Provider value={lang}>{children}</LangContext.Provider>;
}

export const useLang = () => useContext(LangContext);

export function useT() {
  const lang = useLang();
  return useMemo(() => translator(lang), [lang]);
}

export function LangSwitch() {
  const lang = useLang();
  const t = useT();
  const router = useRouter();
  return (
    <div className="langs" role="group" aria-label={t('Language')}>
      {LANGS.map((l) => (
        <button
          key={l}
          lang={l}
          aria-pressed={lang === l}
          onClick={() => {
            document.cookie = `lang=${l}; path=/; max-age=31536000; samesite=lax`;
            router.refresh(); // re-renders in the new language and keeps a loaded track
          }}
        >
          {l.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
