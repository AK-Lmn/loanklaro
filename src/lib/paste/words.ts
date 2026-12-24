import type { Period } from './extracted'

const SMALL_NUMBERS: Record<string, number> = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  twelve: 12,
  isa: 1,
  dalawa: 2,
  tatlo: 3,
  apat: 4,
  lima: 5,
  anim: 6,
  pito: 7,
  walo: 8,
  siyam: 9,
  sampu: 10,
}

// 5,000 or 5000 or 1.5, never part of a longer number such as 10,00.
const DIGITS = String.raw`(?<![\d.,])(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?![,.]?\d)`
const SMALL = `(?:${Object.keys(SMALL_NUMBERS).join('|')})(?:ng)?`
const WORDS = String.raw`(?<!\p{L})${SMALL}(?!\p{L})`
const SCALE = String.raw`(?:(\s?k|m)(?:(?=php|pesos?|piso)|(?![\p{L}\d]))|\s*(?:na\s+)?(thousand|libo|million|milyon)(?:n?g)?(?!\p{L}))?`
const NUMBER = new RegExp(`(${DIGITS}|${WORDS})${SCALE}`, 'giu')

// Number words this file cannot add up. A number that touches one is only part of the amount.
const HARD = String.raw`(?:hundred|\p{L}*(?:daan|raan)|\p{L}+libo|\p{L}+mpu|kalahati|half(?![\s-]?month)|eleven|\p{L}+teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty)(?:n?g|'t)?(?!\p{L})`
const CONTINUES = new RegExp(
  // five hundred, 5 libo at limang daan, isang buwan at kalahati, 2 1/2, 5,OOO
  String.raw`^(?:'t|\s+and\s+a\s+half|[\s-]*(?:(?:\p{L}+\s+)?(?:at|and|&)\s+(?:a\s+)?)?(?:${SMALL}\s+)?(?:na\s+)?${HARD}|\s*[/⁄]\s*\d|\s+\d+\s*[/⁄]\s*\d|[,.]?o+(?!\p{L}))`,
  'iu',
)
const CONTINUED = new RegExp(String.raw`(?:\p{L}['-]|'t\s+|(?<!\p{L})${HARD}[\s-]+)$`, 'iu')
const AFTER_SLASH = /\d\s*[/⁄]\s*$/

/** One way to write the same text, so a copied quote can be found again. Keeps line breaks. */
function tidy(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’‛`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[‐-―−]/g, '-')
}

export interface Mention {
  /** NaN when it could mean two amounts, such as 5.000, or is only part of one, such as the "lima" in "limang daan". */
  value: number
  start: number
  end: number
  /** The words just before and after it. */
  before: string
  after: string
}

function mentions(tidied: string): Mention[] {
  return [...tidied.matchAll(NUMBER)].map((match) => {
    const [whole, written = '', letter, word] = match
    const before = tidied.slice(Math.max(0, match.index - 40), match.index)
    const after = tidied.slice(match.index + whole.length, match.index + whole.length + 60)
    const small = SMALL_NUMBERS[written.replace(/ng$/, '')]
    const digits = small ?? Number(written.replaceAll(',', ''))
    const scale = (letter ?? word ?? '').trim()
    const unclear =
      (small === undefined ? /^[1-9]\d*\.\d{3}$/.test(written) && !/^\s*(?:%|per ?cent)/.test(after) : CONTINUED.test(before)) ||
      (scale === 'k' && digits >= 1_000) ||
      CONTINUES.test(after) ||
      AFTER_SLASH.test(before)
    const factor = scale === '' ? 1 : /^(k|thousand|libo)$/.test(scale) ? 1_000 : 1_000_000
    return { value: unclear ? NaN : Math.round(digits * factor * 1e6) / 1e6, start: match.index, end: match.index + whole.length, before, after }
  })
}

/** Every number written in the text. NaN marks one that is not clear. */
export function numbersIn(text: string): number[] {
  return mentions(tidy(text)).map(({ value }) => value)
}

/** The number, if there is exactly one and it is clear. A range such as 1-3% gives undefined. */
export function soleNumber(text: string): number | undefined {
  const [first, ...others] = numbersIn(text)
  return first === undefined || others.length > 0 || Number.isNaN(first) ? undefined : first
}

interface Place {
  start: number
  end: number
}

function placesOf(quote: string, tidied: string): Place[] {
  const words = tidy(quote).trim()
  if (!/[\p{L}\d]/u.test(words)) return []
  const pattern = words.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&').replace(/\s+/g, '\\s+')
  // "5%" is not in "15%", and "15" is not in "15,000".
  const from = /^\d/.test(words) ? String.raw`(?<!\d|\d[.,])` : ''
  const to = /\d$/.test(words) ? String.raw`(?![.,]?\d)` : ''
  return [...tidied.matchAll(new RegExp(from + pattern + to, 'g'))].map(({ index, 0: found }) => ({
    start: index,
    end: index + found.length,
  }))
}

export function quoteIsIn(quote: string, text: string): boolean {
  return placesOf(quote, tidy(text)).length > 0
}

/** Each time the quoted part of the text states this number, with the words around it. */
export function mentionsIn(quote: string, text: string, value: number): Mention[] {
  const tidied = tidy(text)
  const places = placesOf(quote, tidied)
  if (places.length === 0) return []
  return mentions(tidied).filter(
    (mention) =>
      mention.value === value && places.some(({ start, end }) => mention.start >= start && mention.start < end),
  )
}

/** The quote and the rest of its clause, since "₱100 fee" may go on "per week". Empty if it is not in the text. */
export function inContext(quote: string, text: string): string {
  const tidied = tidy(text)
  return placesOf(quote, tidied)
    .map(({ start, end }) => {
      const [rest = ''] = tidied.slice(end, end + 60).split(/[.!?,;:\n\d]|(?<!\p{L})(?:and|at|plus|then|kaya|tapos)(?!\p{L})/u)
      return tidied.slice(start, end) + rest
    })
    .join('\n')
}

/** The whole sentence or line around the quote. Empty if the quote is not in the text. */
export function sentenceOf(quote: string, text: string): string {
  const tidied = tidy(text)
  return placesOf(quote, tidied)
    .map(({ start, end }) => {
      const before = tidied.slice(0, start).split(/[.!?](?=\s)|\n/).at(-1) ?? ''
      const [after = ''] = tidied.slice(end).split(/[.!?](?=\s|$)|\n/)
      return before + tidied.slice(start, end) + after
    })
    .join('\n')
}

/** The words that lead up to the quote, back to the last number or stop: "effective rate: " before "9% per month". */
export function leadInto(quote: string, text: string): string {
  const tidied = tidy(text)
  return placesOf(quote, tidied)
    .map(({ start }) => tidied.slice(Math.max(0, start - 60), start).split(/[.!?,;\n\d]/).at(-1) ?? '')
    .join('\n')
}

const UNIT_WORDS: Record<Exclude<Period, 'not-stated'>, RegExp> = {
  day: /(?<!\p{L})(days?|daily|araw)(?!\p{L})/iu,
  week: /(?<!\p{L})(weeks?|weekly|linggo|lingguhan)(?!\p{L})/iu,
  'half-month':
    /kinsena|semi-?\s?monthly|bi-?monthly|(twice|two times|2 ?x|2 times|(2|dalawang) beses) (a|per|every|kada|bawat|sa( isang)?) (month|buwan)|15th|(?<!\p{L})half[- ]month/iu,
  month: /(?<!\p{L})(months?|monthly|(?<=(\d|\/|per) ?)mos?|buwan|buwanan|p\.?m)(?!\p{L})/iu,
  year: /(?<!\p{L})(years?|yearly|annual(ly)?|annum|taon|taunan|p\.?a|apr)(?!\p{L})/iu,
  term: /(?<!\p{L})(whole|entire|total|term|flat|buong?|kabuuan)(?!\p{L})/iu,
}

/** A unit the AI names counts only if the offer's own words name it too. */
export function hasUnit(quote: string, unit: Period): boolean {
  return (
    unit !== 'not-stated' &&
    UNIT_WORDS[unit].test(quote.replace(/araw-araw/gi, 'araw').replace(/buwan-buwan/gi, 'buwan'))
  )
}

const EACH = String.raw`(?:every|each|per|a|kada|bawat|\/)\s?`
const ONE_UNIT: Partial<Record<Period, RegExp>> = {
  day: new RegExp(String.raw`(?<![\p{L}-])(?:daily|araw-araw|${EACH}(?:day|araw))(?!\p{L})`, 'iu'),
  week: new RegExp(String.raw`(?<![\p{L}-])(?:weekly|lingguhan|linggo-linggo|${EACH}(?:week|linggo))(?!\p{L})`, 'iu'),
  month: new RegExp(String.raw`(?<![\p{L}-])(?:monthly|buwanan|buwan-buwan|${EACH}(?:month|mo|buwan))(?!\p{L})`, 'iu'),
}

/** "Monthly" or "kada linggo": one unit apart, whatever other number stands beside it. */
export function isEachUnit(quote: string, unit: Period): boolean {
  return ONE_UNIT[unit]?.test(quote) ?? false
}

/** Whether the unit belongs to the number before these words, as in "30 (thirty) days" or "apat na buwan". */
export function startsWithUnit(after: string, unit: Period): boolean {
  const [next = ''] = after
    .replace(/^(?:st|nd|rd|th)(?!\p{L})/u, '')
    .replace(/^\s*\([\p{L}\s-]+\)/u, '')
    .replace(/^[\s)-]*(?:(?:na|calendar)\s+)?/, '')
    .split(/[\s,;:.!?]/)
  return hasUnit(`1 ${next}`, unit)
}

const SIGN_BEFORE = /(?:₱|php|(?<!\p{L})p)\s?$/u
const UNIT_AFTER = /^(?:\s?%|[\s-]?(?:percent|days?|weeks?|months?|(?:na\s+)?(?:araw|linggo|buwan))(?!\p{L}))/u

export interface Part {
  text: string
  marked: boolean
}

/**
 * Cuts the text into parts and marks the number each quote was read for, with its sign and unit.
 * When our number was converted from the offer's, as in "2 months", the only number there is marked.
 * Quotes that we joined with a slash are looked at one by one, and a slash of the offer's own is not.
 */
export function markNumbers(text: string, reads: { quote: string; value?: number; joined?: boolean }[]): Part[] {
  const tidied = tidy(text)
  const all = [{ text, marked: false }]
  // The places found would point at the wrong letters.
  if (tidied.length !== text.length) return all

  const numbers = mentions(tidied)
  const spans = reads
    .flatMap(({ quote, value, joined }) => {
      const quotes = !joined && quoteIsIn(quote, text) ? [quote] : quote.split(' / ')
      return quotes.flatMap((part) => placesOf(part, tidied).map((place) => ({ ...place, value })))
    })
    .flatMap(({ start, end, value }) => {
      const inside = numbers.filter((number) => number.start >= start && number.start < end)
      const exact = inside.filter((number) => number.value === value)
      return exact.length > 0 ? exact : inside.length === 1 ? inside : []
    })
    .map(({ start, end, before, after }) => ({
      start: start - (SIGN_BEFORE.exec(before)?.[0].length ?? 0),
      end: end + (UNIT_AFTER.exec(after)?.[0].length ?? 0),
    }))
    .sort((a, b) => a.start - b.start)

  const parts: Part[] = []
  let at = 0
  for (const { start, end } of spans) {
    if (start < at) continue
    if (start > at) parts.push({ text: text.slice(at, start), marked: false })
    parts.push({ text: text.slice(start, end), marked: true })
    at = end
  }
  if (at < text.length) parts.push({ text: text.slice(at), marked: false })
  return parts.length > 0 ? parts : all
}

// 0917 123 4567, (0917) 123-4567, +63 917.123.4567 and the like, but not a date with a 09 in it before an amount.
const PHONE =
  /(?<!\d|20[2-9]\d[-. ](?=09[-. ])|20[2-9]\d[-.]\d\d[-.](?=09\s)|(?<!\d)\d{1,2}[-.](?=09[-.][2-9]\d\s))(?!09[-. ](?:(?:0?[1-9]|[12]\d|3[01])[-. ])?(?:20[2-9]\d|(?<=09[-. ]\d{1,2}[-. ])[2-9]\d)(?!\d))\(?(?:\+?(?:00)?63[\s().\u2010-\u2015\u2212-]{0,3}0?|0)[\s().\u2010-\u2015\u2212-]{0,3}9(?:[\s().\u2010-\u2015\u2212-]{0,3}\d){9}(?!\d)/g
// In groups of 3, 3 and 4, more signs are safe between them, and the 0 or 63 may be left out: 917/123/4567.
// Three round amounts look the same, so 950/950/1000 stays.
const PHONE_IN_GROUPS =
  /(?<!\d[.,]?|₱\s?|(?<!\p{L})(?:P|PHP)\s?)(?!9\d0\D\d\d0\D\d{3}0(?!\d))(?:\+?63|0)?9\d{2}[\s.\/_*\u2010-\u2015\u2212-]?\d{3}[\s.\/_*\u2010-\u2015\u2212-]?\d{4}(?![\d%]|[.,]\d)/giu
// Chat apps can put these inside a number, where nobody sees them.
const INVISIBLE = /[\u200b-\u200d\u2060\ufeff]/g
const EMAIL = /[^\s@,;:<>()]+@[^\s@,;:<>()]+\.[a-z]{2,}/gi

export const withoutInvisible = (text: string) => text.replace(INVISIBLE, '')

// Never longer than what it replaces, so a text within the limit stays within it.
const REMOVED = '[...]'

/** Runs in the browser, and again on the server, before the text goes to the AI provider. */
export function removeContacts(text: string): string {
  return withoutInvisible(text)
    .replace(EMAIL, REMOVED)
    .replace(PHONE, REMOVED)
    .replace(PHONE_IN_GROUPS, REMOVED)
}
