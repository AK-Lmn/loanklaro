export type Lang = 'en' | 'fil'

export const LANG_COOKIE = 'lang'

const isLang = (value: string | undefined): value is Lang => value === 'en' || value === 'fil'

/** The remembered choice, then the first language of the phone that we have, then English. */
export function pickLang(remembered: string | undefined, acceptLanguage: string | null): Lang {
  if (isLang(remembered)) return remembered
  // Browsers list languages from most to least wanted.
  for (const entry of (acceptLanguage ?? '').toLowerCase().split(',')) {
    const [language] = entry.trim().split(/[-;]/)
    if (language === 'fil' || language === 'tl') return 'fil'
    if (language === 'en') return 'en'
  }
  return 'en'
}

export const langCookie = (lang: Lang, secure: boolean) =>
  `${LANG_COOKIE}=${lang}; Path=/; Max-Age=31536000; SameSite=Lax${secure ? '; Secure' : ''}`
