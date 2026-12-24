import { highestStatedNominal, lowestNominal, statedNominalMonthly, statesRateOverCap, type CapResult, type CheckedLoan, type Rates } from './rules/check'
import { isOver, SEC_CAPS } from './rules/caps'
import { checkLatePenalty, type LateCheck } from './rules/late'
import { lastPaymentDay, schedule, type LoanOffer } from './rules/offer'
import { compoundedMonthly, DAYS_PER_MONTH, periodRate, straightMonthly } from './rules/rates'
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

function effectiveLines(result: CapResult, { rates, effectiveAtLeast }: CheckedLoan, offer: LoanOffer, t: Text): Lines {
  const say = t.explain
  const cap = SEC_CAPS.effectiveMonthly
  const limit = formatPercent(cap, t)
  // Read one way, a rate with no period may be just what the amounts come to, so it is not called a conflict.
  const noPeriod = offer.statedRate?.period === 'not-clear' ? say.effectiveNoPeriod(statedText(offer, t), limit) : null
  if (!rates) {
    if (result === 'over') {
      return { why: say.effectiveOver(say.atLeast(formatPercent(effectiveAtLeast!, t)), timesLimit(effectiveAtLeast!, cap, t)) }
    }
    if (result === 'unclear') return { why: noPeriod ?? say.effectiveStated(statedText(offer, t), limit) }
    return { why: say.noRate(unevenReason(offer, t)) }
  }
  const real = formatPercent(rates.effectiveStraight, t)
  const short = t.result.perMonth
  if (result === 'over') return { why: say.effectiveOver(real, timesLimit(rates.effectiveStraight, cap, t)), short }
  if (result === 'within') return { why: say.effectiveWithin(real, limit), short }
  if (!isOver(rates.effectiveHigh, cap)) return { why: noPeriod ?? say.effectiveConflict(real, statedText(offer, t)) }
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
  const last = lastPaymentDay(schedule(offer))
  // The first payment may be a few days early or late, but the lender still charges for each period.
  if (hasInstallments(offer)) {
    return [loan.termDays, last, loan.termDays - offer.daysToFirstPayment! + offer.daysBetweenInstallments!]
  }
  return [loan.termDays, last]
}

/** The rate the offer states already accounts for every peso that is not a fee, in one of the usual ways to charge it. */
function isInterestStated(loan: CheckedLoan, offer: LoanOffer): boolean {
  const owed = loan.cost - (offer.labelledFees ?? 0)
  const borrowed = offer.amountBorrowed!
  const count = hasInstallments(offer) ? offer.installmentCount! : 1
  const monthly = statedNominalMonthly(offer)
  if (!monthly) return false
  const { value, period } = offer.statedRate!
  // A year may be counted as 365 days or as 12 months of 30.
  const rates = period === 'year' ? [monthly, value / 12] : [monthly]
  const totals = possibleDays(loan, offer).flatMap((days) => rates.map((rate) => (rate * days) / DAYS_PER_MONTH))
  // 20% for the whole loan is 20% of the amount borrowed, however the payments are spread.
  if (period === 'term') return Math.abs(borrowed * value - owed) <= roundingPesos(offer)
  return totals.some((total) => {
    const onWholeLoan = borrowed * total
    const onBalance = (borrowed * total) / -Math.expm1(-count * Math.log1p(total / count)) - borrowed
    return [onWholeLoan, onBalance].some((interest) => Math.abs(interest - owed) <= roundingPesos(offer))
  })
}

/** The highest fair reading of the interest rate. A stated rate may come to more than the pesos do. */
function highestNominal(rates: Rates, offer: LoanOffer): number {
  return Math.max(rates.nominalHigh, statedNominalMonthly(offer) === null ? 0 : highestStatedNominal(offer))
}

/** The numbers are complete, and only the way of counting decides which side of the limit they are on. */
function isCountingOnly(id: LimitId, loan: CheckedLoan, offer: LoanOffer): boolean {
  const { rates, cost, termDays } = loan
  if (!rates) return false
  if (id === 'effective') {
    if (statesRateOverCap(offer)) return false
    return !isOver(rates.effectiveLow, SEC_CAPS.effectiveMonthly) && isOver(rates.effectiveHigh, SEC_CAPS.effectiveMonthly)
  }
  if (id !== 'nominal' || !isOver(highestNominal(rates, offer), SEC_CAPS.nominalMonthly)) return false
  if (offer.statedRate?.kind === 'not-clear' || offer.statedRate?.period === 'not-clear') return false
  if (!hasInstallments(offer) && termDays === lastPaymentDay(schedule(offer))) return false
  return !hasUnlabelled(cost, offer) || isInterestStated(loan, offer)
}

/** The interest check is unclear only because nobody said which pesos are interest. */
function isLabelProblem(loan: CheckedLoan, offer: LoanOffer): boolean {
  const { rates, cost } = loan
  if (!rates || !isOver(rates.nominalHigh, SEC_CAPS.nominalMonthly)) return false
  return hasUnlabelled(cost, offer) && !isInterestStated(loan, offer)
}

/**
 * The lowest interest rate to show. The lowest reading of a stated rate decides the result, but readers expect
 * 0.3% a day to be 9% a month. The lowest one is shown only when the two are on different sides of the limit.
 */
function lowestInterest(offer: LoanOffer): number {
  const { pesos, stated } = lowestNominal(offer)
  if (stated < pesos) return pesos
  const usual = statedNominalMonthly(offer) ?? 0
  return isOver(usual, SEC_CAPS.nominalMonthly) && !isOver(stated, SEC_CAPS.nominalMonthly) ? stated : usual
}

function nominalLines(result: CapResult, loan: CheckedLoan, offer: LoanOffer, t: Text): Lines {
  const say = t.explain
  const { rates, cost } = loan
  const cap = SEC_CAPS.nominalMonthly
  const limit = formatPercent(cap, t)
  const percent = (rate: number) => formatPercent(rate, t)
  const { pesos, stated } = lowestNominal(offer)
  const low = lowestInterest(offer)

  if (result === 'over') {
    const over = stated >= pesos ? say.statedOver : say.pesosOver
    return { why: over(percent(low), timesLimit(low, cap, t)), short: say.shortRate(percent(low), limit) }
  }
  if (!rates || result === 'not-checked') return { why: say.noRate(unevenReason(offer, t)) }
  const highest = highestNominal(rates, offer)
  if (result === 'within') {
    if (highest > rates.nominalHigh) return { why: say.statedWithin(percent(highest), limit) }
    if (rates.nominalHigh === 0) return { why: cost > 0 ? say.allFees : say.noInterest }
    return { why: say.interestAtMost(percent(rates.nominalHigh), limit) }
  }

  if (!isOver(highest, cap)) {
    // The pesos pass, so a stated rate with a part missing is what blocks it.
    const { value, kind } = offer.statedRate!
    if (kind === 'nominal') return { why: say.noPeriod(formatStated(value, t), limit) }
    return { why: say.noKind(statedText(offer, t), limit) }
  }

  const high = percent(highest)
  let range = low > 0 ? say.between(percent(low), high) : say.upTo(high)
  // Not when both come to the same rate.
  if (isOver(stated, pesos)) range = say.statedUpTo(percent(low), high)

  let why = say.labels(range, limit)
  if (!isOver(rates.nominalHigh, cap)) {
    // The pesos pass. Only the days a stated rate is charged for decide it.
    why = say.countingDays(range, limit)
  } else if (hasInstallments(offer)) {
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
        if (!loan.rates) return say.overEffective(say.atLeast(howFarOver(loan.effectiveAtLeast!, SEC_CAPS.effectiveMonthly, t)))
        return say.overEffective(howFarOver(loan.rates.effectiveStraight, SEC_CAPS.effectiveMonthly, t))
      case 'nominal':
        return say.overNominal(howFarOver(lowestInterest(offer),SEC_CAPS.nominalMonthly, t))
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
  const isRateStated = statedNominalMonthly(offer) !== null
  const isEffectiveStated = offer.statedRate?.kind === 'effective' && offer.statedRate.period !== 'not-clear'
  if (interestMayBeOver && hasInstallments(offer) && !isRateStated) unclear.push(say.askCounting)
  if (rates && isEffectiveStated && checks?.effective === 'unclear' && statesRateOverCap(offer)) {
    unclear.push(say.askWhich(statedText(offer, t), formatPercent(rates.effectiveStraight, t)))
  }
  const isRateOpen = checks?.effective === 'unclear' || (!rates && checks?.effective !== 'over')
  if (isRateOpen && !isEffectiveStated) unclear.push(say.askRate)

  const items = [...missing, ...unclear]
  if (items.length === 0) return null
  return { kind: unclear.length > 0 ? 'unclear' : 'missing', items }
}

const PERIOD_DAYS = { day: [1], week: [7], month: [DAYS_PER_MONTH], year: [365, 12 * DAYS_PER_MONTH] }

/** Half of the last decimal the offer gives, so 9.05% may be stated as 9.1%. A whole number is taken as exact. */
function statedRounding(value: number): number {
  const decimals = String(Number((value * 100).toFixed(6))).split('.')[1]?.length ?? 0
  return decimals > 0 ? 0.5 / 10 ** (decimals + 2) : 0
}

/** The rate really paid per period, if each payment were `pesos` higher. */
function paidPerPeriod(loan: CheckedLoan, offer: LoanOffer, pesos: number): number {
  const { payment, count, even, entered } = schedule(offer)
  const firstAfter = even ? 1 : entered.daysToFirst / entered.daysPerPeriod
  return periodRate(loan.netReceived, payment + pesos, count, firstAfter)
}

/**
 * A stated rate beside the one really paid, both per month, once for each fair way to count.
 * A pair always counts the same days on both sides: 28% for 28 days is not 30%, although both can be called 30% a month.
 */
function ratePairs(loan: CheckedLoan, offer: LoanOffer, value: number, perPeriod: number): [stated: number, paid: number][] {
  const { effectiveStraight, effectiveCompounded } = loan.rates!
  const { kind, period } = offer.statedRate!
  const plan = schedule(offer)
  // An effective rate may be stated straight or compounded, so either one counts.
  const compare = (statedDays: number, paid: { straight: number; compounded: number }): [number, number][] => [
    [straightMonthly(value, statedDays), paid.straight],
    ...(kind === 'nominal' ? [] : [[compoundedMonthly(value, statedDays), paid.compounded] as [number, number]]),
  ]
  if (period === 'term' && hasInstallments(offer)) {
    return possibleDays(loan, offer).flatMap((days) => compare(days, { straight: effectiveStraight, compounded: effectiveCompounded }))
  }
  return [plan.daysPerPeriod, plan.entered.daysPerPeriod].flatMap((gap) => {
    const paid = { straight: straightMonthly(perPeriod, gap), compounded: compoundedMonthly(perPeriod, gap) }
    return (period === 'term' || period === 'not-clear' ? [gap] : PERIOD_DAYS[period]).flatMap((days) => compare(days, paid))
  })
}

/** How the rate the offer states compares with the amounts. Null when the way of counting or rounding could explain the gap. */
function compareStated(loan: CheckedLoan, offer: LoanOffer): 'same' | 'lower' | 'higher' | null {
  const { effectiveLow, effectiveHigh, periodRate: perPeriod } = loan.rates!
  const { value, kind, period } = offer.statedRate!
  if (period === 'term' && hasInstallments(offer)) {
    // The plain meaning is pesos: 20% of 10,000 is 2,000, however the payments are spread.
    const extra = value * offer.amountBorrowed! - loan.cost
    if (Math.abs(extra) <= roundingPesos(offer)) return 'same'
    if (extra < 0) return 'lower'
    // Any other kind of rate may count what is still owed, and then it comes to more than its pesos.
    if (kind === 'nominal') return 'higher'
  } else {
    // Each payment may be rounded by a peso. isOver also allows the 0.01 point it allows for a limit.
    const lowest = ratePairs(loan, offer, value, paidPerPeriod(loan, offer, -1))
    const highest = ratePairs(loan, offer, value, paidPerPeriod(loan, offer, 1))
    if (lowest.some(([stated, low], index) => !isOver(low, stated) && !isOver(stated, highest[index]![1]))) return 'same'
  }
  const pairs = ratePairs(loan, offer, value, perPeriod)
  const rounded = ratePairs(loan, offer, value - statedRounding(value), perPeriod)
  // With several payments, the dates of the payments also decide what is really paid.
  if (hasInstallments(offer)) {
    if (isOver(effectiveLow, Math.max(...pairs.map(([stated]) => stated)))) return 'lower'
    return isOver(Math.min(...rounded.map(([stated]) => stated)), effectiveHigh) ? 'higher' : null
  }
  if (pairs.every(([stated, paid]) => isOver(paid, stated))) return 'lower'
  return rounded.every(([stated, paid]) => isOver(stated, paid)) ? 'higher' : null
}

/** The loan is over a limit that the stated rate keeps to. Then even a gap of one peso is worth showing. */
function isOverStatedLimit({ checks }: CheckedLoan, offer: LoanOffer): boolean {
  const { kind } = offer.statedRate!
  if (kind !== 'nominal' && checks?.effective === 'over' && !statesRateOverCap(offer)) return true
  if (kind === 'effective' || checks?.nominal !== 'over') return false
  const { stated } = lowestNominal({ ...offer, statedRate: { ...offer.statedRate!, kind: 'nominal' } })
  return !isOver(stated, SEC_CAPS.nominalMonthly)
}

function statedRateSentence(loan: CheckedLoan, offer: LoanOffer, t: Text): string | undefined {
  const say = t.explain
  const { rates, checks } = loan
  if (!offer.statedRate) return undefined
  const { period } = offer.statedRate
  const says = (period === 'not-clear' ? say.saysNoPeriod : say.says)(statedText(offer, t))
  if (!rates) return say.noCompare(says)

  const real = formatPercent(rates.effectiveStraight, t)
  if (period === 'not-clear') return say.comesTo(says, real)
  // The line for this limit already explains the conflict.
  if (checks?.effective === 'unclear' && !isOver(rates.effectiveHigh, SEC_CAPS.effectiveMonthly)) return undefined

  const compared = compareStated(loan, offer)
  if (compared === 'same' && !isOverStatedLimit(loan, offer)) return say.matches(says)
  if (compared === 'same' || compared === 'lower') return say.reallyPay(says, real)
  if (compared === 'higher' && !isInterestStated(loan, offer)) {
    if (period !== 'term' || !hasInstallments(offer)) return say.checkAmounts(says, real)
    // These were compared in pesos. The rates per month may look the same.
    return say.checkPesos(says, formatPeso(offer.statedRate.value * offer.amountBorrowed!), formatPeso(loan.cost))
  }
  return say.comesTo(says, real)
}

const ORDER: CapResult[] = ['over', 'unclear', 'not-checked', 'within']

/**
 * Turns a result into fixed sentences. `offer` must be the one the result came from,
 * and `reasons` what the borrower ticked that puts the loan outside the limits.
 */
export function explain(loan: CheckedLoan, offer: LoanOffer, reasons: ScopeReason[], t: Text): Explanation {
  const { checks } = loan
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
        line('effective', checks.effective, effectiveLines(checks.effective, loan, offer, t)),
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
    lastPaymentDay: lastPaymentDay(schedule(offer)),
  }
}
