import { statedNominalMonthly, statesRateOverCap, type CapResult, type CheckedLoan, type Rates } from './rules/check'
import { isOver, SEC_CAPS } from './rules/caps'
import { checkLatePenalty, type LateCheck } from './rules/late'
import type { LoanOffer } from './rules/offer'
import { compoundedMonthly, DAYS_PER_MONTH, straightMonthly } from './rules/rates'
import type { ScopeReason } from './form'
import type { Text } from './text'

export type LimitId = 'effective' | 'nominal' | 'total' | 'late'

export interface LimitLine {
  id: LimitId
  name: string
  result: CapResult
  /** One line for the list. Left out when every limit passes. */
  short?: string
  /** The full reason. */
  why: string
}

export interface Questions {
  /** Whether the answers are missing from the offer, or there but not clear. */
  kind: 'missing' | 'unclear'
  items: string[]
}

export interface Explanation {
  title: string
  /** On a pass it also says this is no licence, so a pass is never read as "this lender is safe". */
  summary: string
  /** Broken limits first. Empty when the limits may not cover the loan. */
  limits: LimitLine[]
  /** What we took to be true because nobody said otherwise. */
  assumed?: string
  /** The rate the offer states, set beside what the borrower's amounts come to. */
  statedRate?: string
  questions: Questions | null
  /** Days until the last payment, on the dates entered. */
  lastPaymentDay: number
}

export function formatPeso(amount: number): string {
  const cents = Math.round(amount * 100)
  const digits = cents % 100 === 0 ? 0 : 2
  return `₱${(cents / 100).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`
}

export function formatPercent(fraction: number, t: Text): string {
  if (fraction > 1000) return t.explain.huge
  return `${(fraction * 100).toLocaleString('en-US', { maximumFractionDigits: 2 })}%`
}

/** For a label beside a drawing. Far over the limit, the decimals say nothing. */
export const formatRoughPercent = (fraction: number, t: Text) =>
  formatPercent(fraction >= 1 ? Math.round(fraction * 100) / 100 : fraction, t)

/** As typed. Rounding "0.067%" to "0.07%" would misquote the offer. */
function formatStated(fraction: number, t: Text): string {
  if (fraction > 1000) return t.explain.huge
  return `${(fraction * 100).toLocaleString('en-US', { maximumFractionDigits: 6 })}%`
}

function capitalize(sentence: string): string {
  return sentence.charAt(0).toUpperCase() + sentence.slice(1)
}

function list(items: string[], t: Text): string {
  if (items.length < 2) return items.join('')
  return `${items.slice(0, -1).join(', ')} ${t.and} ${items.at(-1)}`
}

/** "3 times the 6% limit", or "above the 6% limit" when that is close to 1. */
function timesLimit(rate: number, limit: number, t: Text): string {
  const times = rate / limit
  const shown = formatPercent(limit, t)
  if (times < 2) return t.explain.above(shown)
  if (times > 10_000) return t.explain.hugeTimes(shown)
  return t.explain.times(times.toLocaleString('en-US', { maximumFractionDigits: 1 }), shown)
}

/** The same without a rate beside it, so a rate close to the limit is named. */
function howFarOver(rate: number, limit: number, t: Text): string {
  const over = timesLimit(rate, limit, t)
  return rate / limit < 2 ? `${formatPercent(rate, t)}, ${over}` : over
}

/** Why there is no monthly rate. The start of a sentence. */
function unevenReason(offer: LoanOffer, t: Text): string {
  return offer.repaymentType === 'equal' ? t.explain.oddFirst : t.explain.unequal
}

function statedText(offer: LoanOffer, t: Text): string {
  const { value, period } = offer.statedRate!
  const rate = formatStated(value, t)
  return period === 'not-clear' ? rate : t.per[period](rate)
}

type Lines = Pick<LimitLine, 'why' | 'short'>

function effectiveLines(result: CapResult, rates: Rates | null, offer: LoanOffer, t: Text): Lines {
  const say = t.explain
  if (!rates) return { why: say.noRate(unevenReason(offer, t)) }
  const cap = SEC_CAPS.effectiveMonthly
  const limit = formatPercent(cap, t)
  const real = formatPercent(rates.effectiveStraight, t)
  const short = t.result.perMonth
  if (result === 'over') return { why: say.effectiveOver(real, timesLimit(rates.effectiveStraight, cap, t)), short }
  if (result === 'within') return { why: say.effectiveWithin(real, limit), short }
  if (!isOver(rates.effectiveHigh, cap)) return { why: say.effectiveConflict(real, statedText(offer, t)) }
  const [low, high] = [formatPercent(rates.effectiveLow, t), formatPercent(rates.effectiveHigh, t)]
  return { why: say.effectiveRange(low, high, limit), short: say.shortRange(low, high, limit) }
}

function unlabelledCost(cost: number, offer: LoanOffer): number {
  return cost - (offer.labelledInterest ?? 0) - (offer.labelledFees ?? 0)
}

/** Pesos below this are rounding, not a charge to ask about. Each payment may be rounded. */
const roundingPesos = (offer: LoanOffer) => (hasInstallments(offer) ? offer.installmentCount! : 1)

/** Part of the cost is called neither interest nor fees. */
const hasUnlabelled = (cost: number, offer: LoanOffer) => unlabelledCost(cost, offer) > roundingPesos(offer)

const hasInstallments = (offer: LoanOffer) => offer.repaymentType === 'equal' && offer.installmentCount! > 1

/** How long a lender may say the loan is: by its exact days, or in whole months or payments. */
function possibleDays(loan: CheckedLoan, offer: LoanOffer): number[] {
  const last = lastPaymentDay(loan, offer)
  // The first payment may be a few days early or late, but the lender still charges for each period.
  if (hasInstallments(offer)) {
    return [loan.termDays, last, loan.termDays - offer.daysToFirstPayment! + offer.daysBetweenInstallments!]
  }
  const months = Math.round(last / 30.5)
  const isWholeMonths = Math.abs(last - months * 30.5) <= 1.5
  return [loan.termDays, last, ...(isWholeMonths ? [months * DAYS_PER_MONTH] : [])]
}

/** The rate the offer states already accounts for every peso that is not a fee, in one of the usual ways to charge it. */
function isInterestStated(loan: CheckedLoan, offer: LoanOffer): boolean {
  const owed = loan.cost - (offer.labelledFees ?? 0)
  const borrowed = offer.amountBorrowed!
  const count = hasInstallments(offer) ? offer.installmentCount! : 1
  return possibleDays(loan, offer).some((days) => {
    const monthly = statedNominalMonthly(offer, days)
    if (!monthly) return false
    const total = (monthly * days) / DAYS_PER_MONTH
    const onWholeLoan = borrowed * total
    const onBalance = (borrowed * total) / -Math.expm1(-count * Math.log1p(total / count)) - borrowed
    return [onWholeLoan, onBalance].some((interest) => Math.abs(interest - owed) <= roundingPesos(offer))
  })
}

/** The numbers are complete, and only the way of counting decides which side of the limit they are on. */
function isCountingOnly(id: LimitId, loan: CheckedLoan, offer: LoanOffer): boolean {
  const { rates, cost, termDays } = loan
  if (!rates) return false
  if (id === 'effective') {
    if (statesRateOverCap(offer, termDays)) return false
    return !isOver(rates.effectiveLow, SEC_CAPS.effectiveMonthly) && isOver(rates.effectiveHigh, SEC_CAPS.effectiveMonthly)
  }
  if (id !== 'nominal' || !isOver(rates.nominalHigh, SEC_CAPS.nominalMonthly)) return false
  if (offer.statedRate?.kind === 'not-clear' || offer.statedRate?.period === 'not-clear') return false
  if (!hasInstallments(offer) && termDays === lastPaymentDay(loan, offer)) return false
  return !hasUnlabelled(cost, offer) || isInterestStated(loan, offer)
}

/** The interest check is unclear only because nobody said which pesos are interest. */
function isLabelProblem(loan: CheckedLoan, offer: LoanOffer): boolean {
  const { rates, cost } = loan
  if (!rates || !isOver(rates.nominalHigh, SEC_CAPS.nominalMonthly)) return false
  return hasUnlabelled(cost, offer) && !isInterestStated(loan, offer)
}

function nominalLines(result: CapResult, loan: CheckedLoan, offer: LoanOffer, t: Text): Lines {
  const say = t.explain
  const { rates, cost } = loan
  const cap = SEC_CAPS.nominalMonthly
  const limit = formatPercent(cap, t)
  const percent = (rate: number) => formatPercent(rate, t)
  const stated = statedNominalMonthly(offer, loan.termDays) ?? 0
  const low = Math.max(rates?.nominalLow ?? 0, stated)

  if (result === 'over') {
    const over = low === stated ? say.statedOver : say.pesosOver
    return { why: over(percent(low), timesLimit(low, cap, t)), short: say.shortRate(percent(low), limit) }
  }
  if (!rates) return { why: say.noRate(unevenReason(offer, t)) }
  if (result === 'within') {
    if (stated > rates.nominalHigh) return { why: say.statedWithin(percent(stated), limit) }
    if (rates.nominalHigh === 0) return { why: cost > 0 ? say.allFees : say.noInterest }
    return { why: say.interestAtMost(percent(rates.nominalHigh), limit) }
  }

  if (!isOver(rates.nominalHigh, cap)) {
    // The pesos pass, so a stated rate with a part missing is what blocks it.
    const { value, kind } = offer.statedRate!
    if (kind === 'nominal') return { why: say.noPeriod(formatStated(value, t), limit) }
    return { why: say.noKind(statedText(offer, t), limit) }
  }

  const high = percent(rates.nominalHigh)
  let range = low > 0 ? say.between(percent(low), high) : say.upTo(high)
  if (stated > rates.nominalLow) range = say.statedUpTo(percent(stated), high)

  let why = say.labels(range, limit)
  if (hasInstallments(offer)) {
    const both = hasUnlabelled(cost, offer) && !isInterestStated(loan, offer)
    why = both ? say.labelsAndCounting(range, limit) : say.counting(range, limit)
  } else if (isCountingOnly('nominal', loan, offer)) {
    why = say.countingDays(range, limit)
  }
  if (low > 0) return { why, short: say.shortRange(percent(low), high, limit) }
  return { why, short: say.interestUpTo(high, limit) }
}

function totalLines(result: CapResult, loan: CheckedLoan, offer: LoanOffer, t: Text): Lines {
  const [cost, borrowed] = [formatPeso(loan.cost), formatPeso(offer.amountBorrowed!)]
  if (result === 'over') {
    return { why: t.explain.totalOver(cost, borrowed), short: t.explain.shortTotalOver(cost, borrowed) }
  }
  return { why: t.explain.totalWithin(cost, borrowed), short: t.explain.shortTotal(cost, borrowed) }
}

/** The real penalty may be higher than the one worked out. */
function isLateMinimum({ monthly }: LateCheck, offer: LoanOffer): boolean {
  // Different payments are measured against their total, which understates the penalty on each one.
  return (
    monthly!.high > monthly!.low || offer.repaymentType === 'different' || offer.latePenaltyUnclear === true
  )
}

function lateLines(late: LateCheck, offer: LoanOffer, t: Text): Lines {
  const say = t.explain
  const { result, reason, monthly } = late
  const cap = SEC_CAPS.lateMonthly
  const limit = formatPercent(cap, t)
  if (result === 'over') {
    const rate = formatPercent(monthly!.low, t)
    const shown = isLateMinimum(late, offer) ? say.atLeast(rate) : rate
    return { why: say.lateOver(shown, timesLimit(monthly!.low, cap, t)) }
  }
  if (result === 'within') {
    if (monthly!.high === 0) return { why: say.lateNone }
    const rate = formatPercent(monthly!.high, t)
    return { why: say.lateWithin(monthly!.high > monthly!.low ? say.atMost(rate) : rate, limit) }
  }
  switch (reason) {
    case 'base-not-stated':
      return { why: say.lateBase(formatPercent(monthly!.low, t), formatPercent(monthly!.high, t), limit) }
    case 'different-payments':
      return { why: say.lateDifferent }
    case 'cannot-convert':
      return { why: say.lateCannot }
    default:
      return { why: say.lateMissing, short: say.lateMissingShort }
  }
}

/** Names the worst news first: how far over, then every other broken limit. */
function overSummary(loan: CheckedLoan, limits: LimitLine[], offer: LoanOffer, t: Text): string {
  const say = t.explain
  const [first, ...others] = limits.filter((limit) => limit.result === 'over')
  const lead = () => {
    switch (first!.id) {
      case 'effective':
        return say.overEffective(howFarOver(loan.rates!.effectiveStraight, SEC_CAPS.effectiveMonthly, t))
      case 'nominal': {
        const low = Math.max(loan.rates?.nominalLow ?? 0, statedNominalMonthly(offer, loan.termDays) ?? 0)
        return say.overNominal(howFarOver(low, SEC_CAPS.nominalMonthly, t))
      }
      case 'total':
        return say.overTotal
      case 'late': {
        const late = loan.checks!.latePenalty
        const how = howFarOver(late.monthly!.low, SEC_CAPS.lateMonthly, t)
        return say.overLate(isLateMinimum(late, offer) ? say.atLeast(how) : how)
      }
    }
  }
  if (others.length === 0) return lead()
  return `${lead()} ${say.alsoOver(listNames(others, t))}`
}

const listNames = (limits: LimitLine[], t: Text) => list(limits.map((limit) => limit.name.toLowerCase()), t)

function summaryFor(
  loan: CheckedLoan,
  limits: LimitLine[],
  offer: LoanOffer,
  reasons: ScopeReason[],
  t: Text,
): string {
  const say = t.explain
  switch (loan.verdict) {
    case 'over-cap':
      return overSummary(loan, limits, offer, t)
    case 'may-be-over-cap': {
      const unclear = limits.filter((limit) => limit.result === 'unclear')
      const onlyInterest = unclear.length === 1 && unclear[0]!.id === 'nominal'
      if (onlyInterest && isLabelProblem(loan, offer)) return say.interestUnknown
      if (unclear.every(({ id }) => isCountingOnly(id, loan, offer))) return say.countingOnly(listNames(unclear, t))
      return say.notClear(listNames(unclear, t))
    }
    case 'rate-not-checked':
      return say.notRated(unevenReason(offer, t))
    case 'within-caps-so-far':
      return `${say.threePass} ${say.notLicence}`
    case 'within-caps':
      return `${say.allPass} ${say.notLicence}`
    case 'caps-may-not-apply': {
      const named = reasons.map((reason) => say.reasons[reason])
      if (loan.outOfScope.includes('amount-too-large')) named.push(say.reasons.amount)
      if (loan.outOfScope.includes('term-too-long')) named.push(say.reasons.term)
      return capitalize(say.notCovered(list(named, t)))
    }
  }
}

function assumedFor(loan: CheckedLoan, t: Text): string | undefined {
  if (loan.checks) return t.explain.assumed(loan.separateFeesAssumedZero, loan.scopeAssumed)
  return loan.separateFeesAssumedZero ? t.explain.noFeesCounted : undefined
}

/** What to ask before signing: first what nobody stated, then what is stated but not clear. */
function questionsFor(loan: CheckedLoan, offer: LoanOffer, t: Text): Questions | null {
  const say = t.explain
  const { rates, checks, cost } = loan
  const late = checks?.latePenalty ?? checkLatePenalty(offer)

  const missing: string[] = []
  if (hasUnlabelled(cost, offer) && !isInterestStated(loan, offer)) missing.push(say.askSplit(formatPeso(cost)))
  if (loan.separateFeesAssumedZero) missing.push(say.askFees)
  if (late.reason === 'not-stated') missing.push(say.askLate)

  const unclear: string[] = []
  if (late.reason === 'base-not-stated') unclear.push(say.askLateBase)
  if (late.reason === 'different-payments') unclear.push(say.askLateEach)
  else if (offer.latePenaltyUnclear) unclear.push(say.askLateDay)
  if (offer.statedRate) {
    const { value, period, kind } = offer.statedRate
    if (period === 'not-clear') unclear.push(say.askPeriod(formatStated(value, t)))
    if (kind === 'not-clear') unclear.push(say.askKind(formatStated(value, t)))
  }
  const interestMayBeOver = checks?.nominal === 'unclear' && isOver(rates!.nominalHigh, SEC_CAPS.nominalMonthly)
  // An answer that is already in would change nothing.
  const isRateStated = statedNominalMonthly(offer, loan.termDays) !== null
  const isEffectiveStated = offer.statedRate?.kind === 'effective' && offer.statedRate.period !== 'not-clear'
  if (interestMayBeOver && hasInstallments(offer) && !isRateStated) unclear.push(say.askCounting)
  if (isEffectiveStated && checks?.effective === 'unclear' && statesRateOverCap(offer, loan.termDays)) {
    unclear.push(say.askWhich(statedText(offer, t), formatPercent(rates!.effectiveStraight, t)))
  }
  if ((!rates || checks?.effective === 'unclear') && !isEffectiveStated) unclear.push(say.askRate)

  const items = [...missing, ...unclear]
  if (items.length === 0) return null
  return { kind: unclear.length > 0 ? 'unclear' : 'missing', items }
}

const PERIOD_DAYS = { day: 1, week: 7, month: DAYS_PER_MONTH, year: 12 * DAYS_PER_MONTH }

/** 0.01 percentage point, the same rounding the limits allow. */
const isSame = (a: number, b: number) => Math.abs(a - b) <= 0.0001 + 1e-9

function statedRateSentence(loan: CheckedLoan, offer: LoanOffer, t: Text): string | undefined {
  const say = t.explain
  const { rates, checks } = loan
  if (!offer.statedRate) return undefined
  const { value, kind, period } = offer.statedRate
  const says = (period === 'not-clear' ? say.saysNoPeriod : say.says)(statedText(offer, t))
  if (!rates) return say.noCompare(says)

  const real = formatPercent(rates.effectiveStraight, t)
  if (period === 'not-clear') return say.comesTo(says, real)
  // The line for this limit already explains the conflict.
  if (checks?.effective === 'unclear' && !isOver(rates.effectiveHigh, SEC_CAPS.effectiveMonthly)) return undefined

  const days = period === 'term' ? loan.termDays : PERIOD_DAYS[period]
  const straight = straightMonthly(value, days)
  // An effective rate may be stated straight or compounded, so either one counts.
  const compounded = kind === 'nominal' ? straight : compoundedMonthly(value, days)
  const matches =
    isSame(straight, rates.effectiveStraight) || (kind !== 'nominal' && isSame(compounded, rates.effectiveCompounded))
  if (matches) return say.matches(says)
  if (Math.max(straight, compounded) < rates.effectiveLow) return say.reallyPay(says, real)
  if (Math.min(straight, compounded) > rates.effectiveHigh && !isInterestStated(loan, offer)) return say.checkAmounts(says, real)
  return say.comesTo(says, real)
}

function lastPaymentDay(loan: CheckedLoan, offer: LoanOffer): number {
  if (offer.repaymentType !== 'equal') return offer.termDays!
  return offer.daysToFirstPayment! + offer.daysBetweenInstallments! * (offer.installmentCount! - 1)
}

const ORDER: CapResult[] = ['over', 'unclear', 'not-checked', 'within']

/**
 * Turns a result into fixed sentences. `offer` must be the one the result came from,
 * and `reasons` what the borrower ticked that puts the loan outside the limits.
 */
export function explain(loan: CheckedLoan, offer: LoanOffer, reasons: ScopeReason[], t: Text): Explanation {
  const { checks, rates } = loan
  const allPass = loan.verdict === 'within-caps'
  const line = (id: LimitId, result: CapResult, { why, short = why }: Lines): LimitLine => ({
    id,
    name: t.explain.names[id],
    result,
    short: allPass && id !== 'effective' ? undefined : capitalize(short),
    why: capitalize(why),
  })
  const limits = checks
    ? [
        line('effective', checks.effective, effectiveLines(checks.effective, rates, offer, t)),
        line('nominal', checks.nominal, nominalLines(checks.nominal, loan, offer, t)),
        line('total', checks.totalCost, totalLines(checks.totalCost, loan, offer, t)),
        line('late', checks.latePenalty.result, lateLines(checks.latePenalty, offer, t)),
      ].sort((a, b) => ORDER.indexOf(a.result) - ORDER.indexOf(b.result))
    : []

  const statedRate = statedRateSentence(loan, offer, t)
  return {
    title: t.explain.titles[loan.verdict],
    summary: summaryFor(loan, limits, offer, reasons, t),
    limits,
    assumed: assumedFor(loan, t),
    statedRate: statedRate && capitalize(statedRate),
    questions: questionsFor(loan, offer, t),
    lastPaymentDay: lastPaymentDay(loan, offer),
  }
}
