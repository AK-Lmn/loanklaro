import { formatPeso } from '../explain'
import { emptyForm, type FormValues } from '../form'
import type { Text } from '../text'
import {
  gapIn, goesOnWithMore, HAS_PERCENT, hasNoLateUnit, HAS_PESOS, isAllReceived, isCashNotLoan, isForEachRoundAmount, isInRange, isInterestRepeated, isLatePenalty, isLimit, isListNumber,
  isLoanNotCash, isNamed, isOfSomethingElse, isOldLoan, isOneOfSeveral, isOneOfTwo, isOnlyALimit, isOnlyForNow, isOnTopOfEachPayment, isOtherCost, isPaidBack, isPartOfCharge, isPercentage, isUnnamedPenalty, isWaived, labelOf, LATE,
  lateBaseOf, lateFeeTiming, latePenaltiesIn, lateUnitOf, mayBeLatePenalty, missedFeeIn, missedInterestIn, nothingTakenOff, saysNoLatePenalty, saysRepeated,
  SEVERAL_PER, THEN_PERCENT_FOR, whenPaid,
} from './clues'
import type { Charge, ExtractedOffer, Period, Quoted, Timed } from './extracted'
import { inOwnWords } from './quotes'
import {
  clauseOf, clausesAt, endsWithUnit, goesOnWith, hasUnit, inContext, isEachUnit, leadInto, mentionsIn, numbersIn, quoteIsIn, sentenceOf, soleNumber, startsWithUnit,
  type Mention,
} from './words'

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
const UNTIMED: Note = { id: 'chargeUntimed' }
const MISSED: Note = { id: 'missedCharge' }

const number = (value: number) => value.toLocaleString('en-US', { maximumFractionDigits: 2 })
const toCentavos = (value: number) => Math.round(value * 100) / 100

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
  if (mentions.every(isListNumber)) return { quote, note: NOT_CLEAR }
  if (mentions.some(isLimit)) return { quote, note: NOT_EXACT }
  if (mentions.some(isInRange) || isOneOfTwo(quote, text)) return { quote, note: NOT_CLEAR }
  const percents = mentions.filter(isPercentage).length
  // A percent sign that only the AI wrote does not count.
  const isPercent = percents === mentions.length || (percents > 0 && !HAS_PESOS.test(value))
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

// "In a month", but not "in a month and a half".
const IN_A = /(?<!\p{L})(?:in|after|within)\s+an?\s+(\p{L}+)(?!\p{L}|\s+(?:and|or|to)(?!\p{L}))/iu

const A_TIME = String.raw`(?:days?|weeks?|months?|mos?|araw|linggo|buwan)`
const COUNT = String.raw`(?:\d+|an?|one|two|three|isang|dalawang|tatlong|limang|sampung)`
const THEN_MORE_TIME = new RegExp(String.raw`^\s*(?:na\s+)?${A_TIME}\s*(?:,|and|at|&|\s)\s*${COUNT}\s+(?:na\s+)?${A_TIME}(?!\p{L})`, 'iu')
const MORE_TIME_BEFORE = new RegExp(String.raw`(?<!\p{L})${COUNT}[ \t]*(?:na\s+)?(?:days?|weeks?|months?|araw|linggo|buwan)[ \t]*(?:,|and|at|&|[ \t])[ \t]*$`, 'iu')

// "60 pesos a day, 40 days" pays 60 each day.
const AMOUNT_A_TIME = new RegExp(String.raw`\d\s?(?:k|pesos?|piso|php)?\s+(?:po\s+)?an?\s+${A_TIME}`, 'giu')

function readDays(timed: Timed, text: string): Reading {
  const [, single = ''] = IN_A.exec(timed.quote) ?? []
  if (/^(?:an?|one|1)?$/i.test(timed.value.trim()) && hasUnit(single, timed.unit) && quoteIsIn(timed.quote, text)) {
    return { number: DAYS[timed.unit], quote: timed.quote }
  }
  const { number: count, ...source } = readAmount(timed, text)
  if (count === undefined) return source
  // The unit beside the number in the offer, whatever the AI called it.
  const mentions = mentionsIn(timed.quote, text, count)
  // "1 month and 15 days", "2 months & 2 weeks"
  if (mentions.some(({ before, after }) => THEN_MORE_TIME.test(after) || MORE_TIME_BEFORE.test(before.replace(AMOUNT_A_TIME, '')))) return { ...source, note: NOT_DAYS }
  const unit = (['day', 'week', 'half-month', 'month'] as const).find((name) =>
    mentions.some(({ before, after }) => startsWithUnit(after, name) || endsWithUnit(before, name)),
  )
  return unit ? { number: count * DAYS[unit]!, ...source } : { ...source, note: NOT_DAYS }
}

const EVERY = /(?<!\p{L})(?:every|each|per|kada|bawat|tuwing)\s*$/iu
const ON_PAYDAY = /(?<!\p{L})(?:every|each|per|kada|bawat|tuwing)\s+(?:sahod|su?weldo|payday|cut-?\s?off)/iu
const APART = /apart|interval|pagitan/i

/** Time between payments. When the AI's own quote does not settle it, the rest of the offer may. */
function readGap(timed: Timed, payment: number | undefined, text: string): Reading {
  const quoted = readQuotedGap(timed, text)
  // "Kada sahod" does say how often. Only the borrower knows how many days that is.
  const isOnPayday = quoteIsIn(timed.quote, text) && ON_PAYDAY.test(timed.quote)
  const stated = quoted.number === undefined && !isOnPayday ? gapIn(text, payment) : undefined
  const fits = stated && stated.days % (DAYS[timed.unit] ?? 1) === 0
  return fits ? { number: stated.days, quote: stated.quote } : quoted
}

function readQuotedGap(timed: Timed, text: string): Reading {
  const { quote, unit } = timed
  if (!quoteIsIn(quote, text)) return readDays(timed, text)
  // "₱200 kada linggo ang penalty" is not how often to pay the loan.
  if (isLatePenalty(quote, text)) return {}
  // The quote may be only the "a month" of "2x a month".
  const clause = clauseOf(quote, text)
  const more = goesOnWith(quote, text)
  if (more === 'half-month' || hasUnit(quote, 'half-month') || hasUnit(clause, 'half-month')) return { number: 15, quote }
  if (more === 'several-weekdays' || SEVERAL_PER.test(clause)) return { quote, note: NOT_DAYS }
  // "Interest 4% monthly" is about the interest.
  const isAboutRate = clausesAt(quote, text).every(({ own }) => HAS_PERCENT.test(own) && !/pay|instal|hul[ou]g|bayad|gives?|amorti/i.test(own))
  if (isEachUnit(quote, unit) && isAboutRate) return { quote, note: NOT_DAYS }
  if (isEachUnit(quote, unit)) return { number: DAYS[unit], quote }
  if (timed.value.trim() === '') return { quote, note: NOT_DAYS }
  const gap = readDays(timed, text)
  // "12 months" alone is how long the loan runs.
  const isGap = APART.test(clause) || mentionsIn(quote, text, soleNumber(timed.value) ?? NaN).some(({ before }) => EVERY.test(before))
  return gap.number === undefined || isGap ? gap : { quote, note: NOT_DAYS }
}

const MONTH_BEFORE = /(?<!\p{L})(?:jan|feb|peb|mar|apr|abr|may|jun|hun|jul|hul|aug|ago|sep|set|oct|okt|nov|dec|dis)\p{L}*\.?\s*$/iu
const NUMBER_OF = /(?:number|no\.?|bilang)\s+(?:of|ng)\s+\p{L}+\s*[:=|-]?\s*$/iu
const isDate = ({ before, after }: Mention) => MONTH_BEFORE.test(before) || (endsWithUnit(before, 'day') && !NUMBER_OF.test(before)) || /^(?:st|nd|rd|th)(?!\p{L})/iu.test(after)

const TWICE_A_MONTH = /^\s*(?:semi|bi|half)[\s-]*(?:a\s+)?month/iu

/** How many payments. "6 months" is how long, so with a payment every 15 days it makes 12. */
function readCount(counted: Quoted, gap: number | undefined, isWholeTotal: (count: number) => boolean, text: string): Reading {
  const reading = readAmount(counted, text)
  if (reading.number === undefined) return reading
  const unclear: Reading = { quote: reading.quote, note: NOT_CLEAR }
  const mentions = mentionsIn(counted.quote, text, reading.number)
  if (mentions.some(isDate)) return unclear
  const unit = (['day', 'week', 'month'] as const).find((name) => mentions.every(({ after }) => startsWithUnit(after, name)))
  // "24 semi-monthly payments" are 24.
  if (!unit || mentions.every(({ after }) => TWICE_A_MONTH.test(after))) return reading
  if (mentions.some(({ before }) => EVERY.test(before))) return unclear
  if (gap === undefined) return isWholeTotal(reading.number) ? reading : unclear
  const count = (reading.number * DAYS[unit]!) / gap
  if (count === reading.number) return reading
  return Number.isInteger(count) ? { number: count, quote: reading.quote, note: { id: 'countFromTerm' } } : unclear
}

// "The credit extended to you" and "for every new loan or renewal" are about this loan, and so is a fee paid before the release.
const EXTENDS =
  /^(?!.*(?:extended to|(?:new|bagong|every|each)\s+(?:loan|utang)|releas|deduct|kaltas|bawas)).*(?:exten|renew|roll ?over|palugit|restructur)/isu

interface ReadCharge {
  charge: Charge
  /** What the offer itself calls it. Never the AI's opinion. */
  label?: 'interest' | 'fee'
  isPercent?: boolean
  pesos?: number
}

/** "10% (₱700)" says the same charge twice. */
function inPesos(value: string, borrowed: number | undefined): string {
  const [, percent = '', amount = ''] = /^\s*([\d.]+)\s?%\D*?([\d.,]+k?)\s*\)?\s*$/i.exec(value) ?? []
  const share = ((borrowed ?? NaN) * Number(percent)) / 100
  return amount !== '' && Math.abs(share - (soleNumber(amount) ?? NaN)) <= 1 ? amount : value
}

/** A charge we cannot read keeps no pesos, so no sum is made from the rest. One we leave out is looked for again in missedFeeIn. */
function readCharges(charges: Charge[], borrowed: number | undefined, text: string): ReadCharge[] {
  return charges.flatMap((listed): ReadCharge[] => {
    if (!quoteIsIn(listed.quote, text)) return listed.value.trim() ? [{ charge: { ...listed, quote: '' } }] : []
    // Penalties have their own boxes.
    if (isLatePenalty(listed.quote, text) || isOtherCost(listed.quote, text) || isOldLoan(listed.quote, text)) return []
    const charge = { ...listed, value: inPesos(listed.value, borrowed), paid: whenPaid(listed, text) }
    const { number: amount, isPercent } = read(charge, text)
    const label = labelOf(charge.quote, text)
    if (amount !== undefined && isWaived(charge.quote, text, amount)) return []
    if (amount === undefined || charge.charged === 'repeated' || isPartOfCharge(charge.quote, text, amount)) {
      return [{ charge, label }]
    }
    if (!isPercent) return [{ charge, label, pesos: amount }]
    if (isOfSomethingElse(charge.quote, text, amount)) return [{ charge, label, isPercent }]
    return [{ charge, label, isPercent, pesos: borrowed && toCentavos((borrowed * amount) / 100) }]
  })
}

/** Cash that is already less a fee shows that the fee was taken off, whatever else was said about it. */
function takenOff(charges: ReadCharge[], borrowed: number | undefined, received: number | undefined): ReadCharge[] {
  if (borrowed === undefined || received === undefined || received >= borrowed) return charges
  const explains = (some: ReadCharge[]) =>
    some.length > 0 && Math.abs(some.reduce((sum, { pesos: amount }) => sum + (amount ?? NaN), received) - borrowed) <= 1
  const early = charges.filter(({ charge }) => charge.paid !== 'added')
  const deducted = early.filter(({ charge }) => charge.paid === 'deducted')
  if (explains(deducted)) return charges
  const others = early.filter((item) => !deducted.includes(item))
  const missed = [others, ...others.map((item) => [item])].find((some) => explains([...deducted, ...some])) ?? []
  return charges.map((item) => (missed.includes(item) ? { ...item, charge: { ...item.charge, paid: 'deducted' } } : item))
}

const joinQuotes = (charges: ReadCharge[]) =>
  [...new Set(charges.map(({ charge }) => charge.quote).filter(Boolean))].join(' / ') || undefined

/** The offer calls it the total, or puts it before its parts. */
function saysSum(sum: ReadCharge, charges: ReadCharge[], text: string): boolean {
  const { quote } = sum.charge
  if (/total|kabuuan|lahat|(?<!\p{L})all(?!\p{L})/iu.test(leadInto(quote, text) + quote)) return true
  const starts = charges.map(({ charge, pesos: amount }) => mentionsIn(charge.quote, text, amount!)[0]?.start ?? Infinity)
  return !isNamed(quote, text, sum.pesos!) && Math.min(...starts) === mentionsIn(quote, text, sum.pesos!)[0]?.start
}

function addUp(charges: ReadCharge[], text: string): Reading {
  if (charges.length === 0) return {}
  const quote = joinQuotes(charges)
  if (charges.some(({ pesos: amount }) => amount === undefined)) return { quote, note: CANNOT_ADD }
  const amounts = charges.map(({ pesos: amount }) => amount!)
  const total = amounts.reduce((sum, amount) => sum + amount)
  // "Bring ₱650: ₱400 for the notary and ₱250 for the check" lists the sum as well as its parts.
  const sum = charges.length > 2 ? charges.find(({ pesos: amount }) => Math.abs(total - 2 * amount!) <= 1) : undefined
  if (sum && saysSum(sum, charges, text)) return { number: sum.pesos, quote: sum.charge.quote }
  // "Membership 300, notarial 200, share capital 500" may be three fees, or two and their sum.
  if (sum && !isNamed(sum.charge.quote, text, sum.pesos!)) return { quote, note: CANNOT_ADD }
  if (new Set(amounts).size < amounts.length) return { quote, note: LISTED_TWICE }
  return {
    number: toCentavos(total),
    quote,
    workedOut: charges.some(({ isPercent }) => isPercent),
  }
}

function cashReceived(stated: Reading, borrowed: number | undefined, charges: ReadCharge[], text: string): Reading {
  const deductions = addUp(charges.filter(({ charge }) => charge.paid === 'deducted'), text)
  const left =
    borrowed !== undefined && deductions.number !== undefined ? toCentavos(borrowed - deductions.number) : undefined
  if (stated.number !== undefined) {
    if (left === undefined || Math.abs(left - stated.number) <= 1) return stated
    return {
      quote: stated.quote,
      note: { id: 'cashConflict', amounts: [formatPeso(stated.number), formatPeso(left)] },
    }
  }
  const whole = nothingTakenOff(text)
  if (whole !== undefined && borrowed !== undefined && !charges.some(({ charge }) => charge.paid === 'deducted')) {
    return { number: borrowed, quote: whole, note: { id: 'nothingTakenOff' }, workedOut: true }
  }
  // The AI's own sum is not in the text. Ours below replaces it.
  const madeUp = stated.note === NOT_FOUND && !stated.quote
  if (stated.note && !madeUp) return stated
  const untimed = charges.filter(({ charge }) => charge.paid === 'not-stated')
  if (untimed.length > 0) {
    return { quote: joinQuotes(untimed), note: UNTIMED }
  }
  if (left !== undefined && left > 0) {
    return {
      number: left,
      quote: deductions.quote,
      note: { id: 'lessDeducted', amounts: [formatPeso(borrowed!), formatPeso(deductions.number!)] },
      workedOut: true,
    }
  }
  if (deductions.note) return { quote: deductions.quote, note: { id: 'takeOff' } }
  return { note: { id: 'cashNotInText' } }
}

/** "Less old loan balance 3,000": that part of the loan pays a debt the borrower already had, so it came back to them. */
function lessOldLoan(charges: Charge[], borrowed: number | undefined, text: string): Reading | undefined {
  const old = charges.find((charge) => quoteIsIn(charge.quote, text) && isOldLoan(charge.quote, text) && whenPaid(charge, text) === 'deducted')
  const { number: amount, quote } = old ? readAmount(old, text) : {}
  if (amount === undefined || borrowed === undefined || amount >= borrowed) return undefined
  return { quote, note: { id: 'oldLoan', amounts: [formatPeso(amount)] } }
}

function totalToRepay(
  offer: ExtractedOffer,
  stated: Reading,
  borrowed: number | undefined,
  charges: ReadCharge[],
  text: string,
): Reading {
  if (stated.number !== undefined || stated.note) return stated
  const added = addUp(charges.filter(({ charge }) => charge.paid === 'added'), text)
  const canAdd =
    offer.payments.type === 'one' &&
    offer.statedRate.value === '' &&
    charges.every(({ charge }) => charge.paid !== 'not-stated')
  if (added.note) return { quote: added.quote, note: added.note }
  if (!canAdd || borrowed === undefined || added.number === undefined) return {}
  return {
    number: toCentavos(borrowed + added.number),
    quote: added.quote,
    note: { id: 'plusAdded', amounts: [formatPeso(borrowed), formatPeso(added.number)] },
    workedOut: true,
  }
}

function readIfLate<Q extends Quoted>(quoted: Q, text: string, readIt: (quoted: Q, text: string) => Reading): Reading {
  if (mayBeLatePenalty(quoted.quote, text) || !quoteIsIn(quoted.quote, text)) return readIt(quoted, text)
  const isAsked = readIt(quoted, text).number !== undefined && isUnnamedPenalty(quoted.quote, text)
  return isAsked ? { quote: quoted.quote, note: NOT_CLEAR } : {}
}

function readLatePesos(quoted: Quoted, paid: Quoted, text: string, box: 'day' | 'once'): Reading {
  const reading = readIfLate(quoted, text, readAmount)
  if (reading.number === undefined) return reading
  // "5,250 kung on time, 5,500 kung late" is the whole payment.
  if (reading.number > (soleNumber(paid.value) ?? Infinity)) return { quote: reading.quote, note: NOT_CLEAR }
  if (lateFeeTiming(quoted.quote, text, reading.number) === box && !isForEachRoundAmount(quoted.quote, text, reading.number)) return reading
  // In the wrong box it would make the penalty look far smaller or larger.
  return { quote: reading.quote, note: NOT_CLEAR }
}

/** "Net cash to you 10,500" is not the loan. Taking it for the loan would hide what was taken off. */
function readBorrowed({ amountBorrowed }: ExtractedOffer, text: string): Reading {
  const reading = readAmount(amountBorrowed, text)
  return reading.number !== undefined && (isCashNotLoan(amountBorrowed.quote, text) || isOnlyALimit(amountBorrowed.quote, text, reading.number)) ? { quote: reading.quote, note: NOT_CLEAR } : reading
}

/** Whether both answers were copied from the same number in the text. */
function isSameMention(one: Quoted, other: Quoted, value: number, text: string): boolean {
  const starts = mentionsIn(other.quote, text, value).map(({ start }) => start)
  return mentionsIn(one.quote, text, value).every(({ start }) => starts.includes(start))
}

const isInstallmentMention = (charge: Quoted, installment: Quoted, value: number, text: string) =>
  mentionsIn(charge.quote, text, value).length > 0 && isSameMention(charge, installment, value, text)

/** "Pautang 3k" states the loan, not the cash. Taking one for the other would hide a deduction. */
function readReceived({ amountReceived, amountBorrowed }: ExtractedOffer, text: string): Reading {
  const reading = readAmount(amountReceived, text)
  if (reading.number === undefined) return reading
  if (!isSameMention(amountReceived, amountBorrowed, reading.number, text)) return isLoanNotCash(amountReceived.quote, text) ? {} : reading
  return isAllReceived(reading.number, text) ? reading : {}
}

/** An amount to pay, unless the offer adds something to it right after. */
function readWhole(quoted: Quoted, text: string): Reading {
  const reading = readAmount(quoted, text)
  const isMore = reading.number !== undefined && goesOnWithMore(quoted.quote, text, reading.number)
  return isMore ? { quote: reading.quote, note: NOT_CLEAR } : reading
}

/** Nor is it the total to pay back, which would hide the interest. */
function readTotal({ totalRepayment, amountBorrowed }: ExtractedOffer, text: string): Reading {
  const reading = readWhole(totalRepayment, text)
  if (reading.number === undefined || !isSameMention(totalRepayment, amountBorrowed, reading.number, text)) return reading
  return isPaidBack(totalRepayment.quote, text) ? reading : {}
}

function rateKind(quote: string): FormValues['statedKind'] {
  // "8% monthly (EIR 9.1%)" names another rate, and "effective this month" is a date.
  const [own = ''] = quote.split('(')
  if (/effective\s+(?:\p{L}+\s+)?(?:rate|interest|cost|yield)|effective\s+(?:monthly|annual|yearly)|(?<!\p{L})(eir|apr)(?!\p{L})/iu.test(own)) return 'effective'
  return /interest|interes|nominal|tubo/i.test(quote) ? 'nominal' : ''
}

const HOW_LONG = /\d+\s*(?:\([\p{L}\d\s-]+\)\s*)?-?(?:days?|weeks?|months?|mos?|years?|araw|linggo|buwan|taon)(?!\p{L})/giu

/** The time the offer names for a rate: right beside it, or else anywhere in the quote if the AI read it the same way. */
function rateUnit({ value, quote, unit }: Timed, text: string): FormValues['statedPeriod'] {
  const periods = ['day', 'week', 'month', 'year', 'term'] as const
  const beside = mentionsIn(quote, text, soleNumber(value) ?? NaN).map(({ after }) => THEN_PERCENT_FOR.exec(after)?.[1] ?? '')
  const named = periods.find((name) => name !== 'term' && beside.some((words) => hasUnit(words, name)))
  if (named) return named
  // "6% flat for 6 months" is not 6% a month.
  const words = quote.replace(HOW_LONG, ' ')
  if (unit !== 'not-stated') return periods.find((name) => name === unit && hasUnit(words, name)) ?? ''
  const [only, ...others] = periods.filter((name) => name !== 'term' && hasUnit(words, name))
  return only && others.length === 0 ? only : ''
}

/** Every sum of the charges that were read, since the offer may give it too. */
const sumsOf = (charges: ReadCharge[]) =>
  (['deducted', 'separately', 'added'] as const)
    .map((paid) => charges.filter(({ charge }) => charge.paid === paid))
    .concat([charges])
    .map((some) => toCentavos(some.reduce((sum, { pesos: amount }) => sum + (amount ?? 0), 0)))

/** "₱1,200, of which ₱1,000 is principal and ₱200 is interest": the interest of one payment, not of the whole loan. */
function isInOnePayment(interest: ReadCharge[], payment: number | undefined, borrowed: number | undefined, text: string): boolean {
  const amounts = numbersIn(text)
  return interest.some(({ pesos: amount }) =>
    amounts.some((rest) => rest !== borrowed && payment !== undefined && amount !== undefined && Math.abs(rest + amount - payment) <= 1),
  )
}

/** Part of the fees must not look like all of them: the rest would be taken for interest. */
function areAllFees(charges: ReadCharge[], borrowed: number | undefined, received: number | undefined): boolean {
  const early = charges.filter(({ charge }) => charge.paid !== 'added')
  const amounts = early.flatMap(({ label, pesos: amount }) => (label && amount !== undefined ? [amount] : []))
  const known = amounts.reduce((sum, amount) => sum + amount, 0)
  // "Total deductions: ₱700" and "2% fee, ₱200" are no other fees.
  const hasOther = early.some(({ label, pesos: amount, charge }) => !label && amount !== known && !amounts.includes(amount ?? NaN) && !/total|kabuuan/i.test(charge.quote))
  return !hasOther && (borrowed === undefined || received === undefined || borrowed - received - known <= 1)
}

/** The cash the offer states already has every deduction in it. Any other fee we missed must be asked about. */
function askAboutMissed({ quote, isDeducted }: { quote: string; isDeducted: boolean }, values: FormValues, sources: Sources, isCashStated: boolean) {
  if (values.labelledFees !== '') {
    values.labelledFees = ''
    // The cash we worked out may have used them.
    sources.labelledFees = { quote, note: CANNOT_ADD, wasRead: true }
  }
  if (isDeducted && isCashStated) return
  const box = isDeducted ? 'amountReceived' : 'paidSeparately'
  // It is asked about already.
  if (values[box] === '' && sources[box]?.quote && sources[box]?.note?.id !== 'forExtending') return
  if (values[box] === '' && sources[box]?.note?.id === 'cannotAdd') return
  values[box] = ''
  sources[box] = { quote, note: isDeducted ? { id: 'takeOff' } : MISSED }
}

const mainAmounts = ({ amountBorrowed, amountReceived, totalRepayment, installmentAmount }: FormValues) =>
  [amountBorrowed, amountReceived, totalRepayment, installmentAmount].flatMap((amount) => soleNumber(amount) ?? [])

export function fillForm(reply: ExtractedOffer, text: string): Filled {
  if (reply.severalOffers) return { status: 'several-offers' }
  const offer = inOwnWords(reply, text)

  const values: FormValues = { ...emptyForm }
  const sources: Sources = {}
  const put = (name: keyof FormValues, { number: found, quote, note, workedOut }: Reading, format = number) => {
    if (found !== undefined) Object.assign(values, { [name]: format(found) })
    if (quote || note) {
      sources[name] = { ...(quote && { quote }), ...(note && { note }), ...(workedOut && { workedOut }) }
    }
  }

  const borrowed = readBorrowed(offer, text)
  const isToExtend = ({ quote }: Charge) => EXTENDS.test(inContext(quote, text)) && EXTENDS.test(sentenceOf(quote, text))
  const toExtend = offer.charges.filter(isToExtend)
  const received = readReceived(offer, text)
  // "6 gives 1,800, kaltas sa sahod" is a payment, not a fee.
  const isInstallment = (charge: Charge) => {
    const value = soleNumber(charge.value) ?? NaN
    return value === soleNumber(offer.installmentAmount.value) && isInstallmentMention(charge, offer.installmentAmount, value, text)
  }
  const listed = offer.charges.filter((charge) => !isToExtend(charge) && !isInstallment(charge))
  const charges = takenOff(readCharges(listed, borrowed.number, text), borrowed.number, received.number)
  put('amountBorrowed', borrowed)
  put('amountReceived', lessOldLoan(offer.charges, borrowed.number, text) ?? cashReceived(received, borrowed.number, charges, text))
  put('paidSeparately', addUp(charges.filter(({ charge }) => charge.paid === 'separately'), text))
  if (toExtend[0]) sources.paidSeparately ??= { quote: toExtend[0].quote, note: FOR_EXTENDING }
  const untimed = charges.filter(({ charge }) => charge.paid === 'not-stated')
  if (untimed.length > 0) sources.paidSeparately ??= { quote: joinQuotes(untimed), note: UNTIMED }

  const total = totalToRepay(offer, readTotal(offer, text), borrowed.number, charges, text)
  put('totalRepayment', total)
  put('termDays', readDays(offer.term, text), String)

  const amount = readWhole(offer.installmentAmount, text)
  // The AI often fills in these boxes for a loan with one payment, with "1" and "after 7 days".
  // Asking for them again would only confuse. Words like "monthly" stay, so a wrong guess of one payment shows.
  const { type } = offer.payments
  const { value: countWords, quote: countQuote } = offer.installmentCount
  const isOneInWords = type === 'one' && soleNumber(countWords) === undefined && !/\d/.test(countWords + countQuote)
  const isCountedAsOne = soleNumber(countWords) === 1 || isOneInWords
  const isSingle = type === 'one' || (type === 'not-stated' && isCountedAsOne)
  const { quote: gapWords } = offer.installmentEvery
  const isRepeated = saysRepeated(gapWords) || hasUnit(gapWords, 'half-month')
  const { number: gap, ...gapSource }: Reading = isSingle && !isRepeated ? {} : readGap(offer.installmentEvery, amount.number, text)
  // Each payment may be rounded by up to a peso.
  const isWholeTotal = (times: number) => Math.abs(amount.number! * times - total.number!) <= times
  const count = isSingle && isCountedAsOne ? {} : readCount(offer.installmentCount, gap, isWholeTotal, text)
  const onTop = isSingle ? undefined : charges.find(({ charge, label }) => charge.paid === 'added' && label !== 'interest' && isOnTopOfEachPayment(charge.quote, text))
  put('installmentAmount', onTop && amount.number !== undefined ? { quote: `${amount.quote} / ${onTop.charge.quote}`, note: NOT_CLEAR } : amount)
  put('installmentCount', count, String)
  if (values.installmentAmount !== '' && amount.number !== undefined && total.number !== undefined && !isSingle) {
    const times = count.number ?? Math.max(1, Math.round(total.number / amount.number))
    if (!isWholeTotal(times)) {
      values.installmentAmount = ''
      const sum = toCentavos(amount.number * times)
      const amounts = [String(times), formatPeso(amount.number), formatPeso(sum), formatPeso(total.number)]
      sources.installmentAmount = { ...sources.installmentAmount, note: { id: 'sumConflict', amounts } }
    }
  }

  put('installmentEvery', gapSource)
  if (gap === 7 || gap === 15 || gap === 30) values.installmentEvery = `${gap}`
  else if (gap !== undefined) Object.assign(values, { installmentEvery: 'other', customGap: String(gap) })
  const first = readDays(offer.firstPayment, text)
  // The AI often gives the length of the whole loan here.
  const wholeLoan = Math.max(gap !== undefined && count.number !== undefined ? gap * count.number : 0, Number(values.termDays))
  const isWholeLoan = !isSingle && wholeLoan > (gap ?? 0) && first.number === wholeLoan && !/first|start|begin|unang?|simula|umpisa/iu.test(sentenceOf(offer.firstPayment.quote, text))
  put('daysToFirstPayment', isWholeLoan ? {} : first, String)

  const interest = charges.filter(({ label }) => label === 'interest')
  put('labelledInterest', interest.length > 0 && (isInterestRepeated(text) || isInOnePayment(interest, amount.number, borrowed.number, text)) ? { quote: joinQuotes(interest), note: CANNOT_ADD } : addUp(interest, text))
  const fees = charges.filter(({ label }) => label === 'fee')
  put('labelledFees', fees.length > 0 && !areAllFees(charges, borrowed.number, received.number) ? { quote: joinQuotes(fees), note: CANNOT_ADD } : addUp(fees, text))
  for (const name of ['labelledInterest', 'labelledFees'] as const) {
    if (values[name] !== '') sources[name] = { ...sources[name], wasRead: true }
  }
  const { statedRate, lateRate } = offer
  const isOther = isLatePenalty(statedRate.quote, text) || labelOf(statedRate.quote, text) === 'fee'
  const stated = isOther ? {} : readPercent(statedRate, text)
  put('statedRate', stated, String)
  if (stated.number !== undefined && stated.quote) {
    values.statedPeriod = rateUnit(statedRate, text)
    values.statedKind = rateKind(leadInto(stated.quote, text) + inContext(stated.quote, text))
  }

  const penalty = hasNoLateUnit(lateRate, text) ? { quote: lateRate.quote, note: NOT_CLEAR } : readIfLate(lateRate, text, readPercent)
  let perDay = readLatePesos(offer.latePerDay, offer.totalRepayment, text, 'day')
  let once = readLatePesos(offer.lateOnce, offer.totalRepayment, text, 'once')
  const misplaced = read(lateRate, text)
  const isInPesos = misplaced.number !== undefined && !misplaced.isPercent && LATE.test(lateRate.quote)
  if (isInPesos && !offer.latePerDay.value && !offer.lateOnce.value) {
    if (lateFeeTiming(lateRate.quote, text, misplaced.number!) === 'day') perDay = misplaced
    else once = readLatePesos(lateRate, offer.totalRepayment, text, 'once')
  }
  put('lateRate', penalty, String)
  put('latePerDay', perDay)
  put('lateOnce', once)
  if (penalty.number !== undefined && penalty.quote) {
    values.lateUnit = lateUnitOf(lateRate, text)
    values.lateBase = lateBaseOf(penalty.quote, text, lateRate.base)
  }
  const lateReadings: Reading[] = [penalty, perDay, once]
  const [leftOut] = latePenaltiesIn(text)
  const lateNumbers = lateReadings.flatMap(({ number: found }) => found ?? [])
  const isPart = lateNumbers.some((found) => isOneOfSeveral(found, text, [...lateNumbers, ...mainAmounts(values)]))
  if (isPart) {
    for (const name of ['lateRate', 'lateUnit', 'lateBase', 'latePerDay', 'lateOnce'] as const) {
      Object.assign(values, { [name]: '' })
      delete sources[name]
    }
    values.lateStated = 'yes'
    sources.lateStated = { quote: leftOut, note: NOT_CLEAR }
  } else if (lateReadings.some(({ number: found, quote }) => found !== undefined || quote)) {
    values.lateStated = 'yes'
  } else if (leftOut === undefined && lateReadings.some(({ note }) => note)) {
    sources.lateStated = { note: NOT_FOUND }
  } else if (leftOut === undefined && saysNoLatePenalty(offer.noLatePenalty, text)) {
    values.lateStated = 'none'
    sources.lateStated = { quote: offer.noLatePenalty }
  } else if (quoteIsIn(offer.noLatePenalty, text) && isOnlyForNow(offer.noLatePenalty)) {
    values.lateStated = 'yes'
    sources.lateStated = { quote: offer.noLatePenalty, note: NOT_CLEAR }
  } else if (leftOut !== undefined) {
    // The AI has no box for "₱200 a week", and sometimes it misses one.
    values.lateStated = 'yes'
    sources.lateStated = { quote: leftOut, note: NOT_CLEAR }
  } else {
    sources.lateStated = { note: NOT_IN_TEXT }
  }

  if (Object.values(values).every((value) => value === '')) return { status: 'nothing-found' }

  const known = [...mainAmounts(values), ...listed.flatMap(({ value }) => numbersIn(value)), ...toExtend.flatMap(({ value }) => numbersIn(value))]
  const explained = [stated.number, received.number, borrowed.number, total.number].flatMap((value) => value ?? [])
  const answers = { used: [...known, ...explained, ...sumsOf(charges)], borrowed: borrowed.number, toExtend: EXTENDS }
  const missed = missedFeeIn(text, answers)
  if (missed) askAboutMissed(missed, values, sources, received.number !== undefined)
  // Our own total has only the charges we know of.
  const notInTotal = missed?.quote ?? missedInterestIn(text, answers)
  if (notInTotal && sources.totalRepayment?.note?.id === 'plusAdded') {
    values.totalRepayment = ''
    sources.totalRepayment = { quote: notInTotal, note: CANNOT_ADD }
  }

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
