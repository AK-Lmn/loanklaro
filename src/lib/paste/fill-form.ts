import { emptyForm, type FormValues } from '../form'
import type { Text } from '../text'
import type { Charge, ExtractedOffer, Period, Quoted, Timed } from './extracted'
import { hasUnit, inContext, isEachUnit, leadInto, mentionsIn, numbersIn, quoteIsIn, sentenceOf, soleNumber, startsWithUnit } from './words'

/** What to check about an answer, by name, so it can be shown in either language. */
export interface Note {
  id: keyof Text['notes']
  /** Numbers for the sentence, already formatted. */
  amounts?: string[]
}

export function noteText({ id, amounts = [] }: Note, t: Text): string {
  const say: (...amounts: string[]) => string = t.notes[id]
  return say(...amounts)
}

/** Shown beside an answer: the offer's own words, and what to check. */
export interface Source {
  quote?: string
  /** True when we put the quote together from several places in the offer, with a slash between them. */
  joined?: boolean
  note?: Note
  /** True when our own arithmetic used the loan amount, so a new loan amount makes it wrong. */
  workedOut?: boolean
  /** True for fees or interest whose amount was read from the offer, so our own sums may have used it. */
  wasRead?: boolean
}

export type Sources = Partial<Record<keyof FormValues, Source>>

export type Filled =
  | { status: 'filled'; values: FormValues; sources: Sources }
  | { status: 'several-offers' }
  | { status: 'nothing-found' }

/** A number the offer really states, or the reason there is none. */
interface Reading extends Source {
  number?: number
  isPercent?: boolean
}

const DAYS: Partial<Record<Period, number>> = { day: 1, week: 7, 'half-month': 15, month: 30 }

const NOT_FOUND: Note = { id: 'notFound' }
const NOT_CLEAR: Note = { id: 'notClear' }
const NOT_EXACT: Note = { id: 'notExact' }
const NOT_PESOS: Note = { id: 'notPesos' }
const NOT_DAYS: Note = { id: 'notDays' }
const LISTED_TWICE: Note = { id: 'listedTwice' }
const FOR_EXTENDING: Note = { id: 'forExtending' }
const NOT_IN_TEXT: Note = { id: 'notInText' }
const CANNOT_ADD: Note = { id: 'cannotAdd' }

const number = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 2 })
const pesos = (value: number) => `₱${number(value)}`
const toCentavos = (value: number) => Math.round(value * 100) / 100

const PERCENT = String.raw`(?:%|percent|per ?cent|pct|pors(?:i?y|i)ento|por ?ciento)`
const HAS_PERCENT = new RegExp(PERCENT, 'i')
const THEN_PERCENT = new RegExp(String.raw`^\s*${PERCENT}`, 'i')
const HAS_PESOS = /₱|php|peso|piso/i
// "Up to 25,000" and "as low as 1%" advertise. They are not this borrower's terms.
const LIMIT_BEFORE =
  /(?<!\p{L})(?:up ?to|hanggang|as (?:low|high|little|much) as|kasing ?baba|(?<!(?:deducted|taken|less|kaltas|bawas) )from|start(?:s|ing)?(?: (?:at|from))?|mula|min(?:imum)?|max(?:imum)?|at (?:least|most))\.?\s*(?:ng|na|sa|of|is|:)?\s*(?:₱|php|p)?\s*$/iu
const RANGE_AFTER = /^\s*(?:-|to\s|hanggang\s)\s*(?:₱|php|p)?\s*\d[\d,.]*(?!\s*(?:days?|weeks?|months?|araw|linggo|buwan))/i

/** Nothing the AI returns is used unless the pasted text says it, in the place it was quoted from. */
function read({ value, quote }: Quoted, text: string): Reading {
  if (value.trim() === '') return {}
  const quoted = quoteIsIn(quote, text)
  const found = soleNumber(value)
  if (found === undefined) return quoted ? { quote, note: NOT_CLEAR } : { note: NOT_FOUND }
  const mentions = mentionsIn(quote, text, found)
  if (mentions.length === 0) {
    if (!numbersIn(text).includes(found)) return { ...(quoted && { quote }), note: NOT_FOUND }
    const note: Note = { id: 'noMatch', amounts: [number(found)] }
    return { ...(quoted && { quote }), note }
  }
  if (mentions.some(({ before }) => LIMIT_BEFORE.test(before))) return { quote, note: NOT_EXACT }
  if (mentions.some(({ after }) => RANGE_AFTER.test(after))) return { quote, note: NOT_CLEAR }
  const percents = mentions.filter(({ after }) => THEN_PERCENT.test(after)).length
  const isPercent =
    HAS_PERCENT.test(value) || percents === mentions.length || (percents > 0 && !HAS_PESOS.test(value))
  return { number: found, quote, isPercent }
}

/** For every box that is not a percentage. "3% per day" must never become 3 pesos a day. */
function readAmount(quoted: Quoted, text: string): Reading {
  const reading = read(quoted, text)
  return reading.isPercent ? { quote: reading.quote, note: NOT_PESOS } : reading
}

function readPercent(timed: Timed, text: string): Reading {
  const reading = read(timed, text)
  const isPercent = reading.number === undefined ? HAS_PERCENT.test(timed.value + timed.quote) : reading.isPercent
  return isPercent ? reading : {}
}

function readDays(timed: Timed, text: string): Reading {
  const { number: count, ...source } = readAmount(timed, text)
  if (count === undefined) return source
  const perUnit = DAYS[timed.unit]
  const named = mentionsIn(timed.quote, text, count).some(({ after }) => startsWithUnit(after, timed.unit))
  return perUnit && named ? { number: count * perUnit, ...source } : { ...source, note: NOT_DAYS }
}

const TIMES_PER = /(?:\d\s?x|times|beses|twice|thrice)\s+(?:an?|per|every|each|in a|kada|bawat|sa(?: isang)?)\s/i

/** Time between payments, where "monthly" has no number and "2x a month" has a misleading one. */
function readGap(timed: Timed, text: string): Reading {
  const { quote, unit } = timed
  if (!quoteIsIn(quote, text)) return readDays(timed, text)
  if (hasUnit(quote, 'half-month')) return { number: 15, quote }
  if (TIMES_PER.test(quote)) return { quote, note: NOT_DAYS }
  if (isEachUnit(quote, unit)) return { number: DAYS[unit], quote }
  return timed.value.trim() === '' ? { quote, note: NOT_DAYS } : readDays(timed, text)
}

const REPEATS =
  /(?<!\p{L})(?:(?:per|kada|bawat)(?! ?cent| loan| transaction)|every|each|daily|weekly|monthly|yearly|annual(?:ly)?|araw-araw|lingguhan|linggo-linggo|buwanan|buwan-buwan|an? (?:day|week|month|year))(?!\p{L})|\/\s?(?:day|week|mo|month|araw|linggo|buwan|hulog)/iu
const EXTENDS = /exten|renew|roll ?over|palugit|restructur/i
const INTEREST_WORDS = /interest|interes|tubo|patong/i
const FEE_WORDS = /(?<!\p{L})fees?(?!\p{L})|charge|insurance|singil|processing|documentary|notar/iu

const LATE = /penal|multa|overdue|past due|(?<!\p{L})late(?!\p{L})/iu
const DEDUCTED = /deduct|kaltas|bawas|(?<!\p{L})(?:less|minus|net|withh[eo]ld|up ?front|in advance)(?!\p{L})/iu
const PAID_FIRST =
  /(?<!\p{L})(?:muna|separate(?:ly)?|hiwalay|bukod|bago|first(?! (?:payment|installment|due|hulog)))(?!\p{L})|before .{0,30}releas/iu

/** The models mix these up, and it changes the cash the borrower gets. So the offer's own sentence decides. */
function whenPaid({ paid, quote }: Charge, text: string): Charge['paid'] {
  if (paid !== 'deducted' && paid !== 'separately') return paid
  const sentence = sentenceOf(quote, text)
  const deducted = DEDUCTED.test(sentence)
  const first = PAID_FIRST.test(sentence)
  if (deducted && first) return paid
  return deducted ? 'deducted' : first ? 'separately' : 'not-stated'
}

interface ReadCharge {
  charge: Charge
  /** What the offer itself calls it. Never the AI's opinion. */
  label?: 'interest' | 'fee'
  isPercent?: boolean
  pesos?: number
}

/** A charge is never dropped quietly: one we cannot read keeps no pesos, so no sum is made from the rest. */
function readCharges(charges: Charge[], borrowed: number | undefined, text: string): ReadCharge[] {
  return charges.flatMap((listed): ReadCharge[] => {
    if (!quoteIsIn(listed.quote, text)) return listed.value.trim() ? [{ charge: { ...listed, quote: '' } }] : []
    // Penalties have their own boxes.
    if (LATE.test(inContext(listed.quote, text))) return []
    const charge = { ...listed, paid: whenPaid(listed, text) }
    const { number: amount, isPercent } = read(charge, text)
    const interest = INTEREST_WORDS.test(charge.quote)
    const fee = FEE_WORDS.test(charge.quote)
    const label = interest === fee ? undefined : interest ? 'interest' : 'fee'
    if (amount === undefined || charge.charged === 'repeated' || REPEATS.test(inContext(charge.quote, text))) {
      return [{ charge, label }]
    }
    if (!isPercent) return [{ charge, label, pesos: amount }]
    return [{ charge, label, isPercent, pesos: borrowed && toCentavos((borrowed * amount) / 100) }]
  })
}

const joinQuotes = (charges: ReadCharge[]) =>
  [...new Set(charges.map(({ charge }) => charge.quote).filter(Boolean))].join(' / ') || undefined

function addUp(charges: ReadCharge[]): Reading {
  if (charges.length === 0) return {}
  const quote = joinQuotes(charges)
  if (charges.some(({ pesos: amount }) => amount === undefined)) return { quote, note: CANNOT_ADD }
  const amounts = charges.map(({ pesos: amount }) => amount!)
  if (new Set(amounts).size < amounts.length) return { quote, note: LISTED_TWICE }
  return {
    number: toCentavos(amounts.reduce((sum, amount) => sum + amount)),
    quote,
    workedOut: charges.some(({ isPercent }) => isPercent),
  }
}

function cashReceived(stated: Reading, borrowed: number | undefined, charges: ReadCharge[]): Reading {
  const deductions = addUp(charges.filter(({ charge }) => charge.paid === 'deducted'))
  const left =
    borrowed !== undefined && deductions.number !== undefined ? toCentavos(borrowed - deductions.number) : undefined
  if (stated.number !== undefined) {
    if (left === undefined || Math.abs(left - stated.number) <= 1) return stated
    return {
      quote: stated.quote,
      note: { id: 'cashConflict', amounts: [pesos(stated.number), pesos(left)] },
    }
  }
  // The AI's own sum is not in the text. Ours below replaces it.
  const madeUp = stated.note === NOT_FOUND && !stated.quote
  if (stated.note && !madeUp) return stated
  const untimed = charges.filter(({ charge }) => charge.paid === 'not-stated')
  if (untimed.length > 0) {
    return { quote: joinQuotes(untimed), note: { id: 'chargeUntimed' } }
  }
  if (left !== undefined && left > 0) {
    return {
      number: left,
      quote: deductions.quote,
      note: { id: 'lessDeducted', amounts: [pesos(borrowed!), pesos(deductions.number!)] },
      workedOut: true,
    }
  }
  if (deductions.note) return { quote: deductions.quote, note: { id: 'takeOff' } }
  return { note: { id: 'cashNotInText' } }
}

function totalToRepay(
  offer: ExtractedOffer,
  stated: Reading,
  borrowed: number | undefined,
  charges: ReadCharge[],
): Reading {
  if (stated.number !== undefined || stated.note) return stated
  const added = addUp(charges.filter(({ charge }) => charge.paid === 'added'))
  const canAdd =
    offer.payments.type === 'one' &&
    offer.statedRate.value === '' &&
    charges.every(({ charge }) => charge.paid !== 'not-stated')
  if (added.note) return { quote: added.quote, note: added.note }
  if (!canAdd || borrowed === undefined || added.number === undefined) return {}
  return {
    number: toCentavos(borrowed + added.number),
    quote: added.quote,
    note: { id: 'plusAdded', amounts: [pesos(borrowed), pesos(added.number)] },
    workedOut: true,
  }
}

const NO_PENALTY =
  /(?<!\p{L})(?:no|without|wala(?:ng|y)?|zero)\s+(?:(?:late|overdue|extra|additional|any|na|pong?|kaming)\s+){0,2}(?:penalt|penalidad|multa|late (?:payment )?(?:fee|charge|interest))/iu
// "No penalty for early payment" and "for the first 3 days" leave the late penalty open.
const NOT_ABOUT_LATE =
  /early|advance|pre-?pay|maaga|release|first|unang|grace|within|until|unless|as long|on ?time|(?<!\p{L})(?:if|kung|kapag|pag|basta)(?!\p{L})/iu

const OF_THE = String.raw`(?<!\p{L})(?:of|on|ng|sa)\s+(?:(?:the|your|any|each|total|entire|whole|ang|iyong|buong|bawat|kabuuang)\s+)*`
// "Late payment" and "kapag hindi nabayaran" say when it applies, not what it is taken from.
// "Outstanding balance" could mean either amount.
const OVERDUE_BASE = new RegExp(
  String.raw`${OF_THE}(?:overdue|past due|amount due|(?:unpaid|missed|late|delayed) (?:amount|installment|hulog))`,
  'iu',
)
const LOAN_BASE = new RegExp(
  String.raw`${OF_THE}(?:original\s+)?(?:loan|principal|utang|inutang|hiniram|borrowed|amount borrowed)(?!\p{L})(?! balance)`,
  'iu',
)

function rateKind(quote: string): FormValues['statedKind'] {
  if (/effective|(?<!\p{L})(eir|apr)(?!\p{L})/iu.test(quote)) return 'effective'
  return /interest|interes|nominal|tubo/i.test(quote) ? 'nominal' : ''
}

/** The models sometimes add a peso sign to words they copied. The quote shown must be the offer's own. */
function withoutAddedSigns(offer: ExtractedOffer, text: string): ExtractedOffer {
  const clean = (part: unknown): unknown => {
    if (Array.isArray(part)) return part.map(clean)
    if (typeof part !== 'object' || part === null) return part
    return Object.fromEntries(
      Object.entries(part).map(([key, value]) => {
        if (key !== 'quote' || typeof value !== 'string' || quoteIsIn(value, text)) return [key, clean(value)]
        const plain = value.replace(/₱\s*/g, '')
        return [key, quoteIsIn(plain, text) ? plain : value]
      }),
    )
  }
  return clean(offer) as ExtractedOffer
}

export function fillForm(reply: ExtractedOffer, text: string): Filled {
  if (reply.severalOffers) return { status: 'several-offers' }
  const offer = withoutAddedSigns(reply, text)

  const values: FormValues = { ...emptyForm }
  const sources: Sources = {}
  const put = (name: keyof FormValues, { number: found, quote, note, workedOut }: Reading, format = number) => {
    if (found !== undefined) Object.assign(values, { [name]: format(found) })
    if (quote || note) {
      sources[name] = { ...(quote && { quote }), ...(note && { note }), ...(workedOut && { workedOut }) }
    }
  }

  const borrowed = readAmount(offer.amountBorrowed, text)
  const isToExtend = ({ quote }: Charge) => quoteIsIn(quote, text) && EXTENDS.test(inContext(quote, text))
  const toExtend = offer.charges.filter(isToExtend)
  const charges = readCharges(
    offer.charges.filter((charge) => !isToExtend(charge)),
    borrowed.number,
    text,
  )
  put('amountBorrowed', borrowed)
  put('amountReceived', cashReceived(readAmount(offer.amountReceived, text), borrowed.number, charges))
  put('paidSeparately', addUp(charges.filter(({ charge }) => charge.paid === 'separately')))
  if (toExtend[0]) sources.paidSeparately ??= { quote: toExtend[0].quote, note: FOR_EXTENDING }

  const total = totalToRepay(offer, readAmount(offer.totalRepayment, text), borrowed.number, charges)
  put('totalRepayment', total)
  put('termDays', readDays(offer.term, text), String)

  const amount = readAmount(offer.installmentAmount, text)
  // The AI often fills in these boxes for a loan with one payment, with "1" and "after 7 days".
  // Asking for them again would only confuse. Words like "monthly" stay, so a wrong guess of one payment shows.
  const isCountedAsOne = soleNumber(offer.installmentCount.value) === 1
  const { type } = offer.payments
  const isSingle = type === 'one' || (type === 'not-stated' && isCountedAsOne)
  const count = isSingle && isCountedAsOne ? {} : readAmount(offer.installmentCount, text)
  put('installmentAmount', amount)
  put('installmentCount', count, String)
  if (amount.number !== undefined && count.number !== undefined && total.number !== undefined) {
    const sum = toCentavos(amount.number * count.number)
    // Each payment may be rounded by up to a peso.
    if (Math.abs(sum - total.number) > count.number) {
      values.installmentAmount = ''
      sources.installmentAmount = {
        ...sources.installmentAmount,
        note: {
          id: 'sumConflict',
          amounts: [String(count.number), pesos(amount.number), pesos(sum), pesos(total.number)],
        },
      }
    }
  }

  const { quote: gapWords } = offer.installmentEvery
  const isRepeated = REPEATS.test(gapWords) || hasUnit(gapWords, 'half-month')
  const { number: gap, ...gapSource }: Reading = isSingle && !isRepeated ? {} : readGap(offer.installmentEvery, text)
  put('installmentEvery', gapSource)
  if (gap === 7 || gap === 15 || gap === 30) values.installmentEvery = `${gap}`
  else if (gap !== undefined) Object.assign(values, { installmentEvery: 'other', customGap: String(gap) })
  put('daysToFirstPayment', readDays(offer.firstPayment, text), String)

  put('labelledInterest', addUp(charges.filter(({ label }) => label === 'interest')))
  put('labelledFees', addUp(charges.filter(({ label }) => label === 'fee')))
  for (const name of ['labelledInterest', 'labelledFees'] as const) {
    if (values[name] !== '') sources[name] = { ...sources[name], wasRead: true }
  }
  const { statedRate, lateRate } = offer
  const stated = readPercent(statedRate, text)
  put('statedRate', stated, String)
  if (stated.number !== undefined && stated.quote) {
    if (
      statedRate.unit !== 'half-month' &&
      statedRate.unit !== 'not-stated' &&
      hasUnit(stated.quote, statedRate.unit)
    ) {
      values.statedPeriod = statedRate.unit
    }
    values.statedKind = rateKind(leadInto(stated.quote, text) + inContext(stated.quote, text))
  }

  const penalty = readPercent(lateRate, text)
  let perDay = readAmount(offer.latePerDay, text)
  let once = readAmount(offer.lateOnce, text)
  const inPesos = read(lateRate, text)
  const isMisplaced = inPesos.number !== undefined && !inPesos.isPercent && LATE.test(lateRate.quote)
  if (isMisplaced && !offer.latePerDay.value && !offer.lateOnce.value) {
    const words = inContext(lateRate.quote, text)
    if (isEachUnit(words, 'day')) perDay = inPesos
    else once = REPEATS.test(words) ? { quote: lateRate.quote, note: NOT_CLEAR } : inPesos
  }
  put('lateRate', penalty, String)
  put('latePerDay', perDay)
  put('lateOnce', once)
  if (penalty.number !== undefined && penalty.quote) {
    const { unit, base } = lateRate
    if ((unit === 'day' || unit === 'week' || unit === 'month') && hasUnit(penalty.quote, unit)) values.lateUnit = unit
    const baseWords = base === 'loan' ? LOAN_BASE : OVERDUE_BASE
    if (base !== 'not-stated' && baseWords.test(penalty.quote)) values.lateBase = base
  }
  const lateReadings: Reading[] = [penalty, perDay, once]
  const noPenalty = inContext(offer.noLatePenalty, text)
  if (lateReadings.some(({ number: found, quote }) => found !== undefined || quote)) {
    values.lateStated = 'yes'
  } else if (lateReadings.some(({ note }) => note)) {
    sources.lateStated = { note: NOT_FOUND }
  } else if (NO_PENALTY.test(noPenalty) && !NOT_ABOUT_LATE.test(noPenalty)) {
    values.lateStated = 'none'
    sources.lateStated = { quote: offer.noLatePenalty }
  } else {
    sources.lateStated = { note: NOT_IN_TEXT }
  }

  if (Object.values(values).every((value) => value === '')) return { status: 'nothing-found' }

  const { quote } = offer.payments
  if (quoteIsIn(quote, text)) sources.repaymentType = { quote }
  sources.paidSeparately ??= { note: { id: 'feesNotInText' } }
  const needed = [
    'amountBorrowed',
    'totalRepayment',
    'termDays',
    'installmentAmount',
    'installmentCount',
    'installmentEvery',
    'daysToFirstPayment',
  ] as const
  for (const name of needed) if (values[name] === '') sources[name] ??= { note: NOT_IN_TEXT }

  // Every quote of the offer's own was found in it word for word.
  for (const source of Object.values(sources)) if (source.quote && !quoteIsIn(source.quote, text)) source.joined = true

  return { status: 'filled', values, sources }
}
