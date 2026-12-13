import { cookies, headers } from 'next/headers';
import { isLang, translator, type Lang } from '@/lib/i18n';

// The switch stores a cookie. First-time visitors get their browser's language if we have it.
export async function getLang(): Promise<Lang> {
  const saved = (await cookies()).get('lang')?.value;
  if (isLang(saved)) return saved;
  const browser = (await headers()).get('accept-language')?.slice(0, 2).toLowerCase();
  return isLang(browser) ? browser : 'en';
}

export const getT = async () => translator(await getLang());
