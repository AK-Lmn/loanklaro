const DASH = String.raw`\u2010-\u2015\u2212-`
const BETWEEN = String.raw`[\s().${DASH}]{0,3}`
// 0917 123 4567, (0917) 123-4567, +63 917.123.4567 and the like, but not a date with a 09 in it before an amount.
const PHONE = new RegExp(
  [
    String.raw`(?<!\d|20[2-9]\d[-. ](?=09[-. ])|20[2-9]\d[-.]\d\d[-.](?=09\s)|(?<!\d)\d{1,2}[-.](?=09[-.][2-9]\d\s))`,
    String.raw`(?!09[-. ](?:(?:0?[1-9]|[12]\d|3[01])[-. ])?(?:20[2-9]\d|(?<=09[-. ]\d{1,2}[-. ])[2-9]\d)(?!\d))`,
    String.raw`\(?(?:\+?(?:00)?63${BETWEEN}0?|0)${BETWEEN}(?:9(?:${BETWEEN}\d){9}|89[5-8](?:${BETWEEN}\d){7})(?!\d)`,
  ].join(''),
  'g',
)
// In groups of 3, 3 and 4, more signs are safe between them, and the 0 or 63 may be left out: 917/123/4567.
// Three round amounts look the same, so 950/950/1000 stays.
const PHONE_IN_GROUPS =
  /(?<!\d[.,]?|₱\s?|(?<!\p{L})(?:P|PHP)\s?)(?!9\d0\D\d\d0\D\d{3}0(?!\d))(?:\+?63|0)?9\d{2}[\s.\/_*\u2010-\u2015\u2212-]?\d{3}[\s.\/_*\u2010-\u2015\u2212-]?\d{4}(?![\d%]|[.,]\d)/giu
// Almost any sign between the groups counts, but only in a full number that starts with 0 or 63: 0917 | 123 | 4567.
const GAP = String.raw`(?:[\s•·|~:;.,\/\\+${DASH}]{0,3}|[ \t]{0,6}[•·|~:;.,\/\\+${DASH}]{0,3}[ \t]{0,6})`
const PHONE_WITH_SIGNS = new RegExp(
  String.raw`(?<![\d,.])(?!63\d{3},\s)[[(]?(?:\+?63[\])]?${GAP}|0)(?:9\d{2}|89[5-8])[\])]?${GAP}[[(]?(?:\d{3}[\])]?${GAP}\d{4}|\d{2}${GAP}\d{5}|\d{4}${GAP}\d{3})(?![\d%]|[.,]\d)`,
  'g',
)
// Some type the letter O for a zero.
const PHONE_WITH_LETTERS = /(?<![\p{L}\d])[0o]9[\do]{2}[\s.-]?[\do]{3}[\s.-]?[\do]{4}(?![\p{L}\d])/giu
// Principal, interest and total in a payment table: 925 100 1025.
const ADDS_UP = /^(\d{3})\D(\d{3})\D(\d{4})$/

// Chat apps can put these inside a number, where nobody sees them.
const INVISIBLE = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g
// Bold and wide digits, common in loan ads, and the wide @ and dot.
const STYLED = /[\uff0c\uff10-\uff19\uff20\ufe6b\uff0e\u{1d7ce}-\u{1d7ff}]/gu
// A number in emoji digits. Shorter ones are bullets, as in "1️⃣5,000 loan".
const KEYCAPS = /(?:\d\ufe0f?\u20e3[\s.-]{0,2}){7,}/gu

const ENDING = String.raw`(?:com|net|org|edu|gov|ph|co|io|info|biz|me|app|xyz|online|site|loan|cash|shop|dev|asia)`
const EMAIL = /([^\s@,;:<>()]{1,64})@[^\s@,;:<>()%]+\.[a-z]{2,}/gi
// "juan @ gmail . com", "juan [at] yahoo [dot] com". For other websites the at or the dot must be written as a word.
const AT_WORD = String.raw`\s{0,2}[[({<]\s?(?:at|@)\s?[\])}>]\s{0,2}`
const DOT_WORD = String.raw`(?:\s{0,2}[[({<]\s?(?:dot|\.)\s?[\])}>]\s{0,2}|\s{1,2}dot\s{1,2})`
const AT = String.raw`(?:\s{0,2}@\s{0,2}|${AT_WORD}|\s{1,2}at\s{1,2})`
const DOT = String.raw`(?:\s{0,2}\.\s{0,2}|${DOT_WORD})`
const SITE = String.raw`[a-z][a-z0-9-]*`
const EMAIL_WITH_SPACES = new RegExp(
  String.raw`([^\s@,;:<>()[\]]{1,64})(?:${[
    String.raw`${AT}(?:gmail|yahoo|ymail|hotmail|outlook|icloud|proton(?:mail)?|rocketmail)${DOT}(?:com|ph|me)(?:${DOT}ph)?`,
    String.raw`\s{0,2}@\s{0,2}${SITE}(?:\.[a-z0-9-]+)*\.${ENDING}(?:\.ph)?`,
    String.raw`${AT_WORD}${SITE}${DOT}${ENDING}(?:${DOT}ph)?`,
    String.raw`\s{1,2}at\s{1,2}${SITE}${DOT_WORD}${ENDING}(?:${DOT_WORD}ph)?`,
    // Without the dot or the ending it still names a person: juan@gmail, juan@gmail,com.
    String.raw`\s{0,2}@\s{0,2}(?:gmail|yahoo|ymail|hotmail|outlook|icloud)(?:[\s,]{0,2}com)?`,
  ].join('|')})(?![\p{L}\d])`,
  'giu',
)
const HAS_ENDING = new RegExp(String.raw`\.${ENDING}$`, 'i')
// "Release Php 5,000 @ GCash.com" is an amount.
const AMOUNT = /^(?:₱|php|p)?\d[\d.]*k?$/i
// "P5,000@30days.net 4,500"
const THEN_DAYS = /@\d+\s?(?:days?|weeks?|months?|mos?|gives?|araw|linggo|buwan)\./i

export const withoutInvisible = (text: string) => text.replace(INVISIBLE, '')

// Never longer than what it replaces, so a text within the limit stays within it.
const REMOVED = '[...]'

const firstOf = (line = '') => Number(/^\s*(\d{1,2})\s/.exec(line)?.[1] ?? NaN)

const DATED = /^\s*\d{1,2}[-.]\d{1,2}[ \t]+\d/
const DATED_ROW = /^09[-.](?:0?[1-9]|[12]\d|30)[ \t]+\d{3}[ \t]+\d{4}$/

/** "09-15 950 2850" above or below another row that starts with a date. */
function isDatedRow(found: string, at: number, text: string): boolean {
  const [, below = ''] = text.slice(at).split('\n', 2)
  return DATED_ROW.test(found) && (DATED.test(text.slice(0, at).split('\n').at(-2) ?? '') || DATED.test(below))
}

/** "09 804 90 2271" right under "08 804 110 2985" is a row of a payment table. */
function isNumberedRow(at: number, text: string): boolean {
  const above = text.slice(0, at).split('\n')
  const [line = '', below] = text.slice(at).split('\n', 2)
  const isWholeLine = above.at(-1)!.trim() === ''
  return isWholeLine && (firstOf(above.at(-2)) + 1 === firstOf(line) || firstOf(line) + 1 === firstOf(below))
}

/** A bare 925 100 4075 after another number on its line, or over two lines, is a row of a payment table. "Agent 1 917 123 4567" is not. */
function isInTable(found: string, at: number, text: string): boolean {
  if (!found.startsWith('9')) return false
  const before = text.slice(Math.max(0, at - 60), at).split('\n').at(-1) ?? ''
  // Amounts in a numbered list are mostly round: "1. 925 100 4075".
  const isListed = /^\s*\d{1,2}[.)]\s*$/.test(before) && (found.match(/\d+/g) ?? []).every((amount) => Number(amount) % 5 === 0)
  return isListed || found.includes('\n') || (/\d[ \t|]+$/.test(before) && !/(?:agent|text|call|tawag|viber|contact|no|number)\D{0,3}\d[ \t|]+$/i.test(before))
}

/** Runs in the browser, and again on the server, before the text goes to the AI provider. */
export function removeContacts(text: string): string {
  const unlessRow = (found: string, at: number, whole: string) => {
    // 639 639 639 639 is one payment, again and again.
    const isRepeated = new Set(found.split(/\D+/).filter(Boolean)).size === 1 && /\d\D+\d/.test(found)
    return isRepeated || isNumberedRow(at, whole) || isDatedRow(found, at, whole) ? found : REMOVED
  }
  return withoutInvisible(text)
    .replace(STYLED, (sign) => sign.normalize('NFKC'))
    .replace(KEYCAPS, (digits) => digits.replace(/\ufe0f?\u20e3/g, ''))
    .replace(EMAIL, (found, name: string) => (AMOUNT.test(name) && (!HAS_ENDING.test(found) || THEN_DAYS.test(found)) ? found : REMOVED))
    .replace(EMAIL_WITH_SPACES, (found, name: string) => (AMOUNT.test(name) ? found : REMOVED))
    .replace(PHONE, unlessRow)
    .replace(PHONE_WITH_SIGNS, unlessRow)
    .replace(PHONE_WITH_LETTERS, REMOVED)
    .replace(PHONE_IN_GROUPS, (found, at: number, whole: string) => {
      const [, principal, interest, total] = ADDS_UP.exec(found) ?? []
      const isRow = total !== undefined && Number(principal) + Number(interest) === Number(total)
      return isRow || isInTable(found, at, whole) ? found : unlessRow(found, at, whole)
    })
}
