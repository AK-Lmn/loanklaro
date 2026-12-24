import { cookies, headers } from 'next/headers'
import { LANG_COOKIE, pickLang } from '../lib/lang'

/** The language this visitor chose, or the one their phone asks for. */
export async function requestLang() {
  const [cookieJar, headerList] = await Promise.all([cookies(), headers()])
  return pickLang(cookieJar.get(LANG_COOKIE)?.value, headerList.get('accept-language'))
}
