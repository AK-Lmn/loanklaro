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
const SCALE = String.raw`(?:(\s?k|m)(?:(?=php|pesos?|piso)|(?![\p{L}\d]))|\s*(?:na\s+)?(thousand|thou|libo|mil|million|milyon)(?:n?g)?(?!\p{L}))?`
const NUMBER = new RegExp(`(${DIGITS}|${WORDS})${SCALE}`, 'giu')

// Number words this file cannot add up. A number that touches one is only part of the amount.
// The Spanish ones are common too: 5 mil kinyentos, 1 libo singkwenta.
const SPANISH = String.raw`(?:\p{L}*[sy][iy]?entos|kinyentos|(?:bente|be[iy]nte|trenta|t?reynta|kwarenta|singkwenta|sisenta|sitenta|setenta|otsenta|nobenta|kinse|katorse|trese|dose|onse)(?!\s+(?:days?|araw|dias)))`
const HARD = String.raw`(?:${SPANISH}|hundred|\p{L}*(?:daan|raan)|\p{L}+libo|\p{L}+mpu|kalahati|half(?![\s-]?month)|eleven|\p{L}+teen|(?:twen|thir|for|fif|six|seven|eigh|nine)ty)(?:n?g|'t)?(?!\p{L})`
const CONTINUES = new RegExp(
  // five hundred, 5 libo at limang daan, isang buwan at kalahati, 2 1/2, 5,OOO
  String.raw`^(?:'t|[\s-](?:third|fourth|quarter|fifth|tenth)s?(?!\p{L})|\s+and\s+a\s+half|[\s-]*(?:(?:\p{L}+\s+)?(?:at|and|&)\s+(?:a\s+)?)?(?:(?:${SMALL}|dos|tres|kwatro|singko|sais|siyete|syete|otso|nwebe)\s+)?(?:na\s+)?${HARD}|\s*[/⁄]\s*\d|\s+\d+\s*[/⁄]\s*\d|[,.]?o+(?!\p{L}))`,
  'iu',
)
// "Labing dalawang linggo" is 12 weeks, and "dalawampu at limang libo" is 25,000.
const CONTINUED = new RegExp(String.raw`(?:\p{L}['-]|'t\s+|(?<!\p{L})labi(?:ng|n|m)\s+|(?<!\p{L})${HARD}[\s-]+(?:(?:at|and)\s+)?)$`, 'iu')
const AFTER_SLASH = /\d\s*[/⁄]\s*$/
// "P5,000/30 days" is an amount and a term, not a fraction. "1/2 month" is one.
const TERM_AFTER_SLASH = /^\s*[/⁄]\s*\d+\s*(?:days?|weeks?|months?|araw|linggo|buwan)(?!\p{L})/u
const AMOUNT_BEFORE_SLASH = /\d{3}(?:\.\d+)?\s*[/⁄]\s*$/
const TIME_AFTER = /^[\s-]*(?:na\s+)?(?:days?|weeks?|months?|araw|linggo|buwan)(?!\p{L})/u
// "P33,000.00 sixty (60) days from release": the words belong to the days.
const COUNT_IN_WORDS = /^\s+(?:\p{L}+[\s-]+){1,4}\(\d+\)/u
// "1/10 of 1%" is a tenth of the number that is written.
const PART_OF = /(?:\d\s*[/⁄]\s*\d+|half|quarter|third|fourth|fifth|tenth)\s+(?:of|ng)\s+$/u

/** One way to write the same text, so a copied quote can be found again. Keeps line breaks. */
export function tidy(text: string): string {
  return text
    // The sign some phones offer for percent. NFKC would turn it into "c/o".
    .replaceAll('℅', '%')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[‘’‛`´]/g, "'")
    .replace(/[“”„«»]/g, '"')
    .replace(/[‐-―−]/g, '-')
    // "Loan amount.........10,000.00"
    .replace(/(?<!\.)\.{3,}(?=\s?(?:₱|php|p)?\s?\d)/g, (dots) => ' '.repeat(dots.length))
}

export interface Mention {
  /** NaN when it could mean two amounts, such as 5.000, or is only part of one, such as the "lima" in "limang daan". */
  value: number
  start: number
  end: number
  /** True for 5k and 5 thousand. */
  isScaled: boolean
  /** The words just before and after it. */
  before: string
  after: string
  previous?: Mention
  next?: Mention
}

/** Every number in a tidied text, in order. */
function mentions(tidied: string): Mention[] {
  const found = [...tidied.matchAll(NUMBER)].map((match): Mention => {
    const [whole, written = '', letter, word] = match
    const before = tidied.slice(Math.max(0, match.index - 40), match.index)
    const after = tidied.slice(match.index + whole.length, match.index + whole.length + 60)
    const small = SMALL_NUMBERS[written.replace(/ng$/, '')]
    const digits = small ?? Number(written.replaceAll(',', ''))
    const scale = (letter ?? word ?? '').trim()
    const unclear =
      (small === undefined ? /^[1-9]\d*\.\d{3}$/.test(written) && !/^\s*(?:%|per ?cent)/.test(after) : CONTINUED.test(before)) ||
      (scale === 'k' && digits >= 1_000) ||
      (CONTINUES.test(after) && !(digits >= 100 && (TERM_AFTER_SLASH.test(after) || COUNT_IN_WORDS.test(after)))) ||
      PART_OF.test(before) ||
      (AFTER_SLASH.test(before) && !(AMOUNT_BEFORE_SLASH.test(before) && TIME_AFTER.test(after)))
    const factor = scale === '' ? 1 : /^(k|thousand|thou|libo|mil)$/.test(scale) ? 1_000 : 1_000_000
    const value = unclear ? NaN : Math.round(digits * factor * 1e6) / 1e6
    return { value, start: match.index, end: match.index + whole.length, isScaled: scale !== '', before, after }
  })
  found.forEach((mention, at) => Object.assign(mention, { previous: found[at - 1], next: found[at + 1] }))
  return found
}

let latest = { text: '', tidied: '', numbers: [] as Mention[] }

/** Every question is about the same pasted text, so it is tidied and searched for numbers only once. */
export function readOnce(text: string): typeof latest {
  if (text !== latest.text) {
    const tidied = tidy(text)
    latest = { text, tidied, numbers: mentions(tidied) }
  }
  return latest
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

// Only the first places count, so the same words again and again cannot slow this down.
const MANY = 20

/** The places of a quote in a tidied text. */
export function placesOf(quote: string, tidied: string): Place[] {
  const words = tidy(quote).trim()
  if (!/[\p{L}\d]/u.test(words)) return []
  const pattern = words.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&').replace(/\s+/g, '\\s+')
  // "5%" is not in "15%", and "15" is not in "15,000".
  const from = /^\d/.test(words) ? String.raw`(?<!\d|\d[.,])` : ''
  const to = /\d$/.test(words) ? String.raw`(?![.,]?\d)` : ''
  const places: Place[] = []
  for (const { index, 0: found } of tidied.matchAll(new RegExp(from + pattern + to, 'g'))) {
    places.push({ start: index, end: index + found.length })
    if (places.length === MANY) break
  }
  return places
}

const joinDifferent = (words: string[]) => [...new Set(words)].join('\n')

export function quoteIsIn(quote: string, text: string): boolean {
  return placesOf(quote, readOnce(text).tidied).length > 0
}

/** Each time the quoted part of the text states this number, with the words around it. */
export function mentionsIn(quote: string, text: string, value: number): Mention[] {
  const { tidied, numbers } = readOnce(text)
  const places = placesOf(quote, tidied)
  if (places.length === 0) return []
  const isQuoted = ({ start: at }: Mention) => places.some(({ start, end }) => at >= start && at < end)
  return numbers.filter((mention) => mention.value === value && isQuoted(mention)).slice(0, MANY)
}

/** The quote and the rest of its clause, since "₱100 fee" may go on "per week". Empty if it is not in the text. */
export function inContext(quote: string, text: string): string {
  const { tidied } = readOnce(text)
  const inPlaces = placesOf(quote, tidied).map(({ start, end }) => {
    const [rest = ''] = tidied.slice(end, end + 60).split(/[.!?,;:\n\d]|(?<!\p{L})(?:and|at|plus|then|kaya|tapos)(?!\p{L})/u)
    return tidied.slice(start, end) + rest
  })
  return joinDifferent(inPlaces)
}

const lastIndex = (text: string, pattern: RegExp) =>
  [...text.matchAll(pattern)].reduce((at, { index, 0: found }) => Math.max(at, index + found.length), 0)
const firstIndex = (text: string, pattern: RegExp) => {
  const at = text.search(pattern)
  return at === -1 ? text.length : at
}

const SENTENCE_END = /[.!?](?=\s|$)|\n/g
// The comma in 5,000 does not end a clause.
const CLAUSE_END = /[;:()+]|,(?!\d{3}(?!\d))|\s-\s|(?<!\p{L})(?:and|at|plus|or|o|but|pero|then|kaya|tapos|while|whereas|samantalang|habang)(?!\p{L})/gu

/** Widens a place in the text to the nearest ends on both sides. */
function widen(tidied: string, { start, end }: Place, ends: RegExp): Place {
  return {
    start: lastIndex(tidied.slice(0, start), ends),
    end: end + firstIndex(tidied.slice(end), ends),
  }
}

const cut = (tidied: string, { start, end }: Place) => tidied.slice(start, end)

/** Every sentence or line, exactly as written. */
export const sentencesIn = (text: string): string[] => text.split(/(?<=[.!?])\s+|\n+/).map((sentence) => sentence.trim())

/** The whole sentence or line around the quote. Empty if the quote is not in the text. */
export function sentenceOf(quote: string, text: string): string {
  const { tidied } = readOnce(text)
  return joinDifferent(placesOf(quote, tidied).map((place) => cut(tidied, widen(tidied, place, SENTENCE_END))))
}

/** The sentence around the quote, cut into its clauses. */
export function clausesOf(quote: string, text: string): string[] {
  return sentenceOf(quote, text).split(CLAUSE_END)
}

function clauseAround(tidied: string, place: Place): Place {
  const sentence = widen(tidied, place, SENTENCE_END)
  const inside = { start: place.start - sentence.start, end: place.end - sentence.start }
  const { start, end } = widen(cut(tidied, sentence), inside, CLAUSE_END)
  return { start: start + sentence.start, end: end + sentence.start }
}

function previousClause(tidied: string, place: Place): string {
  const sentence = widen(tidied, place, SENTENCE_END)
  const before = tidied.slice(sentence.start, place.start)
  return before.slice(0, lastIndex(before, CLAUSE_END)).split(CLAUSE_END).at(-2) ?? ''
}

/** For each place of the quote: its own clause, and the one just before it, as in "Kapag na-late, 2% kada linggo". */
export function clausesAt(quote: string, text: string): { own: string; previous: string }[] {
  const { tidied } = readOnce(text)
  return placesOf(quote, tidied).map((place) => ({
    own: cut(tidied, clauseAround(tidied, place)),
    previous: previousClause(tidied, place),
  }))
}

/** The clause around the quote: in "no late fee, release today" they are two. */
export const clauseOf = (quote: string, text: string): string => joinDifferent(clausesAt(quote, text).map(({ own }) => own))

/** Every clause of the text, with its sentence and the clause before it. */
export function allClauses(text: string): { own: string; previous: string; sentence: string }[] {
  return tidy(text)
    .split(SENTENCE_END)
    .flatMap((sentence) => {
      const clauses = sentence.split(CLAUSE_END).filter((words) => words.trim() !== '')
      return clauses.map((own, at) => ({ own, previous: clauses[at - 1] ?? '', sentence }))
    })
}

// "₱200, charged weekly" and "₱200 (per week)" go on after a stop. "₱200, weekly payments of ₱900" starts something new.
const GOES_ON =
  /^\s*(?:(?:is|na)\s+)?(?:(?:charged|applied|billed|collected|singil)\s+)?(?:per|every|each|kada|bawat|tuwing|hourly|daily|weekly|monthly|yearly|araw-araw|arawang?|lingguhang?|linggo-linggo|buwanang?|buwan-buwan)(?!\p{L})/iu
// "For every day of delay, ₱250" says how often before it says how much.
const LEADS_IN = /^\s*(?:(?:for|sa)\s+)?(?:every|each|per|kada|bawat|tuwing)(?!\p{L})\D*$/iu
const PAYMENT = /payment|instal|hulog|bayad|gives?|amorti/i

// "Weekly late fee: ₱150", "Interest (monthly): ₱300", but not "Loan 5,000: ₱300".
const LABEL = /(?:^|[,;])([^,;\d]{1,60}):\s*$/u

/** The words before a colon name what comes after it. */
function labelBefore(tidied: string, start: number): string {
  const line = tidied.slice(Math.max(0, start - 80), start)
  return LABEL.exec(line.slice(lastIndex(line, SENTENCE_END)))?.[1] ?? ''
}

/** The clause around the number itself. In "₱5 per day plus ₱300 one-time" each number has its own. */
export function clauseOfNumber(quote: string, text: string, value: number): string {
  const { tidied } = readOnce(text)
  const clauses = mentionsIn(quote, text, value).map((place) => {
    const { start, end } = clauseAround(tidied, place)
    const { next: amount } = place
    // Without a stop, "service fee 500 late fee 50/day" goes on with the next amount. The 2 of "every 2 weeks" is not one.
    const isFollowed = amount && !TIME_AFTER.test(amount.after)
    const clause = cut(tidied, { start, end: isFollowed ? Math.min(end, amount.start) : end })
    const rest = tidied.slice(place.end).split(SENTENCE_END, 1)[0]?.split(CLAUSE_END)
    const next = rest?.slice(1).find((words) => words.trim() !== '') ?? ''
    const previous = previousClause(tidied, place)
    return [labelBefore(tidied, start), LEADS_IN.test(previous) ? previous : '', clause, GOES_ON.test(next) && !PAYMENT.test(next) ? next : ''].filter(Boolean).join(' ')
  })
  return joinDifferent(clauses)
}

/** What stands around one number, between the numbers and stops beside it, with the whole clause it is in. */
export function aroundNumber({ start, end }: Mention, text: string): { near: string; clause: string; quote: string } {
  const { tidied } = readOnce(text)
  const clause = clauseAround(tidied, { start, end })
  const before = tidied.slice(clause.start, start)
  const after = tidied.slice(end, clause.end)
  const near = { start: start - (before.split(/\d/).at(-1) ?? '').length, end: end + (after.split(/\d/)[0] ?? '').length }
  // As the offer wrote it, when both texts have the same places.
  const quote = cut(tidied.length === text.length ? text : tidied, clause).trim()
  return { near: `${labelBefore(tidied, clause.start)} ${cut(tidied, near)}`, clause: cut(tidied, clause), quote }
}

/** The sentences and lines after the quote's own, in order. */
export function sentencesAfter(quote: string, text: string): string[] {
  const { tidied } = readOnce(text)
  const [place] = placesOf(quote, tidied)
  return place ? sentencesIn(tidied.slice(widen(tidied, place, SENTENCE_END).end).replace(/^[.!?]/, '')).filter(Boolean) : []
}

/** The sentence before the quote's own, since "Early payment? No penalty" is said in two. */
export function sentenceBefore(quote: string, text: string): string {
  const { tidied } = readOnce(text)
  const before = placesOf(quote, tidied).map((place) => {
    const words = tidied.slice(0, widen(tidied, place, SENTENCE_END).start).replace(/[\s.!?]+$/, '')
    return words.slice(lastIndex(words, SENTENCE_END))
  })
  return joinDifferent(before)
}

/** The words that lead up to the quote, back to the last number or stop: "effective rate: " before "9% per month". */
export function leadInto(quote: string, text: string): string {
  const { tidied } = readOnce(text)
  return joinDifferent(placesOf(quote, tidied).map(({ start }) => tidied.slice(Math.max(0, start - 60), start).split(/[.!?,;\n\d]/).at(-1) ?? ''))
}

const EVERY = String.raw`(?:every|each|tuwing|kada|bawat|sa|on the)\s(?:the\s)?`
// "15th", "end of the month", and the bare numbers of "tuwing 15 at 30".
const DATE = new RegExp(
  String.raw`(?<![\d.,])(\d{1,2})(?:st|nd|rd|th)(?!\p{L})|(?<!\p{L})(?:end|last day|katapusan)(?!\p{L})|(?<=${EVERY})(\d{1,2})(?=\s?(?:and|at|&|\/|-)\s?\d{1,2}(?!\d|\s?(?:days?|araw)))|(?<=${EVERY}\d{1,2}\s?(?:and|at|&|\/|-)\s?)(\d{1,2})(?!\d|\s?(?:days?|araw))`,
  'giu',
)
const datesIn = (quote: string) =>
  new Set([...quote.matchAll(DATE)].map(([, ordinal, first, second]) => Math.min(30, Number(ordinal ?? first ?? second ?? 30))))

// "Every cut-off (15/30)", "15th and last day". Not "15-30 days".
const HALF_MONTHS = /(?<![\d.,])15(?:th)?\s?(?:\/|&|-|and|at)\s?(?:the\s)?(?:30|31|last day|end|katapusan)(?:th|st)?(?![\d%]|[\s-]?(?:days?|araw|k)(?!\p{L}))/iu
const EITHER_DATE = /\d(?:st|nd|rd|th)?\s(?:or|o)\s(?:\p{L}+\s)*\d/iu

/** "15th and 30th", "tuwing 5 at 20": two dates about half a month apart. */
export function isTwiceAMonth(quote: string): boolean {
  if (HALF_MONTHS.test(quote)) return true
  if (EITHER_DATE.test(quote)) return false
  const [first, second, ...more] = datesIn(quote)
  if (first === undefined || second === undefined || more.length > 0) return false
  const apart = Math.abs(first - second)
  return apart >= 14 && apart <= 16
}

const WEEKDAY = String.raw`(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|lunes|martes|miyerkules|huwebes|biyernes|sabado)`
const EACH_WEEKDAY = String.raw`(?:every|each|kada|bawat|tuwing)\s+${WEEKDAY}`
export const SEVERAL_WEEKDAYS = new RegExp(String.raw`(?<!\p{L})${WEEKDAY}\s*(?:,|&|\/|-|and|at|to|hanggang)\s*(?:(?:every|tuwing)\s+)?${WEEKDAY}`, 'iu')

/** "Every 15th" may go on with "and last day", and "every Monday" with "and Thursday". */
export function goesOnWith(quote: string, text: string): 'half-month' | 'several-weekdays' | undefined {
  const { tidied } = readOnce(text)
  for (const { start, end } of placesOf(quote, tidied)) {
    const words = cut(tidied, { start, end: end + firstIndex(tidied.slice(end), SENTENCE_END) })
    // "Every cut-off" goes on with "(15/30)".
    const startsInQuote = (pattern: RegExp) => pattern.test(words) && words.search(pattern) < end - start + 3
    if (startsInQuote(HALF_MONTHS)) return 'half-month'
    if (startsInQuote(SEVERAL_WEEKDAYS)) return 'several-weekdays'
  }
  return undefined
}

const UNIT_WORDS: Record<Exclude<Period, 'not-stated'>, RegExp> = {
  day: /(?<!\p{L})(days?|daily|araw|arawang?)(?!\p{L})/iu,
  week: new RegExp(String.raw`(?<!\p{L})(?:weeks?|wks?|weekly|wkly|linggo|lingguhang?|${EACH_WEEKDAY})(?!\p{L})`, 'iu'),
  'half-month':
    /kinsena|semi-?\s?monthly|bi-?monthly|(?<!\d)(twice|two times|2 ?x|2 times|(2|dalawang) beses)(\s(a|per|every|kada|bawat|sa( isang)?)\s|\s?\/\s?)(month|buwan)|(?<!\p{L})half[- ]month/iu,
  month: /(?<!\p{L})(months?|monthly|mthly|(?<=(\d|\/|per) ?)mos?|buwan|buwanang?|p\.?m)(?!\p{L})/iu,
  year: /(?<!\p{L})(years?|yearly|annual(ly)?|annum|taon|taunan|p\.?a|apr)(?!\p{L})/iu,
  term: /(?<!\p{L})(whole|entire|total|term|flat|buong?|kabuuan)(?!\p{L})/iu,
}

/** A unit the AI names counts only if the offer's own words name it too. */
export function hasUnit(quote: string, unit: Period): boolean {
  if (unit === 'not-stated') return false
  if (unit === 'half-month' && isTwiceAMonth(quote)) return true
  return UNIT_WORDS[unit].test(quote.replace(/araw-araw/gi, 'araw').replace(/buwan-buwan/gi, 'buwan'))
}

const EACH = String.raw`(?:every|each|per|a|kada|bawat|tuwing|\/)\s?`
const ONE_UNIT: Partial<Record<Period, RegExp>> = {
  day: new RegExp(String.raw`(?<![\p{L}-])(?:daily|arawang?|araw(?:[- ]araw|2)|${EACH}(?:day|araw))(?!\p{L})`, 'iu'),
  week: new RegExp(String.raw`(?<![\p{L}-]|(?<!\p{L})bi\s)(?:weekly|wkly|lingguhang?|linggo(?:[- ]linggo|2)|${EACH}(?:week|linggo)|${EACH_WEEKDAY})(?!\p{L})`, 'iu'),
  month: new RegExp(String.raw`(?<![\p{L}-])(?:monthly|mthly|buwanang?|buwan(?:[- ]buwan|2)|${EACH}(?:month|mo|buwan)|(?:every|each)\s\d{1,2}(?:st|nd|rd|th) of (?:the|each|every) (?:calendar )?month)(?!\p{L})`, 'iu'),
}

/** "Monthly" or "kada linggo": one unit apart, whatever other number stands beside it. */
export function isEachUnit(quote: string, unit: Period): boolean {
  if (unit === 'month' && datesIn(quote).size > 1) return false
  return ONE_UNIT[unit]?.test(quote) ?? false
}

/** Whether the unit belongs to the number before these words, as in "30 (thirty) days" or "apat na buwan". */
export function startsWithUnit(after: string, unit: Period): boolean {
  const words = after
    .replace(/^(?:st|nd|rd|th)(?!\p{L})/u, '')
    .replace(/^\s*\([\p{L}\s-]+\)/u, '')
    .replace(/^[\s)-]*(?:(?:na|calendar)\s+)?/, '')
  // "120 araw-araw" is 120 every day, not 120 days.
  if (/^(\p{L}+)(?:[\s-]\1|2)(?!\p{L})/u.test(words)) return false
  return hasUnit(`1 ${words.split(/[\s,;:.!?]/)[0]}`, unit)
}

const UNIT_FIRST = /(?:(?:(?:number|no\.?)\s+of|bilang\s+ng)\s+(?:mga\s+)?|\(|(?<!\p{L})in\s+|(?:^|\n)[ \t]*(?=\p{L}+s\s*[:=|]))(\p{L}+)\)?\s*[:=|\t-]?\s*$/iu
const DAY_NUMBER = /(?<!(?:every|each|per|kada|bawat|tuwing|isang)\s|\p{L}|-)(?:day|araw)\s*$/iu

/** Whether the unit stands before the number, as in "Term (months): 12" or "on day 62". "Month 1" is only a label. */
export function endsWithUnit(before: string, unit: Period): boolean {
  const [, name] = UNIT_FIRST.exec(before) ?? []
  return (name !== undefined && hasUnit(name, unit)) || (unit === 'day' && DAY_NUMBER.test(before))
}

export const SIGN_JUST_BEFORE = /(?:₱|php|(?<!\p{L})p)\s?$/u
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
  const { tidied } = readOnce(text)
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
      start: start - (SIGN_JUST_BEFORE.exec(before)?.[0].length ?? 0),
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
