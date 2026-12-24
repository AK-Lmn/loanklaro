import { FLOAT_NOISE, isCostOver, isOver, SEC_CAPS } from './caps'
import { cleanOffer, type LoanInput } from './clean'
import { checkLatePenalty, type LateCheck } from './late'
import {
  asWholeMonths,
  findProblems,
  lastPaymentDay,
  loanCost,
  missingAnswers,
  netReceived,
  outOfScopeReasons,
  schedule,
  type LoanOffer,
  type OutOfScopeReason,
  type Problem,
  type Schedule,
} from './offer'
import { compoundedMonthly, DAYS_PER_MONTH, periodRate, straightMonthly } from './rates'

export type CapResult = 'within' | 'over' | 'unclear' | 'not-checked'

export type Verdict =
  'caps-may-not-apply' | 'over-cap' | 'rate-not-checked' | 'may-be-over-cap' | 'within-caps-so-far' | 'within-caps'

export interface Rates {
  /** On cash received, per payment period. */
  periodRate: number
  /** The headline: the rate per period on cash received, scaled straight to 30 days. */
  effectiveStraight: number
  /** Cross-check only. */
  effectiveCompounded: number
  /**
   * The lowest and highest effective rate across both scaling methods, on the
   * rounded and the entered payment dates. Show both when the check is unclear.
   */
  effectiveLow: number
  effectiveHigh: number
  capMultiple: number
  /** Lowest fair reading: only pesos labelled interest, as a flat rate. */
  nominalLow: number
  /** Highest fair reading: every peso not labelled a fee, on the declining balance. */
  nominalHigh: number
  statedNominalMonthly: number | null
}

export interface CapChecks {
  effective: CapResult
  nominal: CapResult
  totalCost: CapResult
  latePenalty: LateCheck
}

export interface CheckedLoan {
  status: 'checked'
  verdict: Verdict
  cost: number
  netReceived: number
  totalRepayment: number
  termDays: number
  outOfScope: OutOfScopeReason[]
  /** The borrower was not sure the caps cover this loan. Say so beside the verdict. */
  scopeAssumed: boolean
  /** Nobody said whether fees were paid separately. Say so beside the verdict. */
  separateFeesAssumedZero: boolean
  /** Null when payments are uneven, unless they are equal and the rate is over the limit however it is counted. */
  rates: Rates | null
  /** For payments of different sizes: the rate if every peso were paid on the last day. The real one is no lower. */
  effectiveAtLeast: number | null
  /** Null when the loan is out of scope. */
  checks: CapChecks | null
}

export type LoanCheck =
  { status: 'needs-answers'; missing: (keyof LoanOffer)[] } | { status: 'invalid'; problems: Problem[] } | CheckedLoan

/**
 * Days until the first payment, on the rounded gap. A first payment on an odd date
 * is counted the longest fair way: a longer loan has a lower rate.
 */
function roundedFirst({ even, daysPerPeriod, entered }: Schedule): number {
  if (even) return daysPerPeriod
  const { daysToFirst } = entered
  return Math.max(daysToFirst, asWholeMonths(daysToFirst), (daysToFirst * daysPerPeriod) / entered.daysPerPeriod)
}

/**
 * The longest fair length of the loan, so interest is called over only when every reading is.
 * Interest may be charged for full periods even when the first payment comes early.
 */
function longestTerm(plan: Schedule, shortestFirst = plan.daysPerPeriod): number {
  const { daysPerPeriod, count } = plan
  const toFirst = Math.max(shortestFirst, roundedFirst(plan))
  return Math.max(plan.termDays, lastPaymentDay(plan), toFirst + daysPerPeriod * (count - 1))
}

function statedPeriodDays(offer: LoanOffer): number | null {
  if (!offer.statedRate) return null
  const term = longestTerm(schedule(offer))
  return { day: 1, week: 7, month: DAYS_PER_MONTH, term, year: 365, 'not-clear': null }[offer.statedRate.period]
}

/** The interest rate the offer states, per 30 days. Null unless its kind and period are both clear. */
export function statedNominalMonthly(offer: LoanOffer): number | null {
  const days = statedPeriodDays(offer)
  if (offer.statedRate?.kind !== 'nominal' || days === null) return null
  return straightMonthly(offer.statedRate.value, days)
}

/** The lowest fair reading of the interest rate the offer states, per 30 days. Zero when it states none. */
function lowestStated(offer: LoanOffer, plan: Schedule): number {
  const stated = statedNominalMonthly(offer) ?? 0
  if (!['day', 'week', 'year'].includes(offer.statedRate?.period ?? '')) return stated
  // These charge for the real days, and those may count as whole months. A first payment
  // far too early is no short month, so there the wait is not stretched to a full period.
  const longest = longestTerm(plan, plan.even ? plan.daysPerPeriod : 0)
  return (stated * lastPaymentDay(plan)) / longest
}

/**
 * The interest in pesos, before the lender rounded it. Only when the offer states a rate within the limit
 * and that rate comes to these pesos: 6% of 1,025 is 61.50, charged as 62.
 * More than one amount when several ways to count the days fit.
 */
function unroundedInterest(interest: number, offer: LoanOffer, plan: Schedule): number[] {
  const cap = SEC_CAPS.nominalMonthly + FLOAT_NOISE
  const monthly = statedNominalMonthly(offer)
  const isWholePesos = Math.abs(interest - Math.round(interest)) < FLOAT_NOISE
  if (monthly === null || lowestStated(offer, plan) > cap || !isWholePesos) return [interest]

  const { value, period } = offer.statedRate!
  // A year may also be counted as 12 months of 30 days.
  const rates = period === 'year' && value / 12 <= cap ? [monthly, value / 12] : [monthly]
  const possibleDays = [plan.daysPerPeriod * plan.count, lastPaymentDay(plan), longestTerm(plan)]
  const shares = period === 'term' ? [value] : possibleDays.flatMap((days) => rates.map((rate) => (rate * days) / DAYS_PER_MONTH))
  // Each payment may be rounded by half a peso.
  const exact = shares
    .map((share) => offer.amountBorrowed! * share)
    .filter((pesos) => Math.abs(interest - pesos) <= plan.count / 2 + FLOAT_NOISE)
  return exact.length > 0 ? exact : [interest]
}

/**
 * The lowest fair reading of the interest rate, from the pesos the offer calls interest
 * and from the rate it states. Neither needs a payment schedule.
 */
export function lowestNominal(offer: LoanOffer): { pesos: number; stated: number } {
  const plan = schedule(offer)
  const interest = Math.min(...unroundedInterest(offer.labelledInterest ?? 0, offer, plan))
  return {
    pesos: (interest / offer.amountBorrowed!) * (DAYS_PER_MONTH / longestTerm(plan)),
    stated: lowestStated(offer, plan),
  }
}

/** The shortest fair length of the loan, for the highest reading of a rate for the whole loan. */
function shortestTerm(plan: Schedule): number {
  return Math.min(plan.termDays, lastPaymentDay(plan))
}

/** With no period, a rate is read as per month or for the whole loan, the two usual meanings. */
const usualPeriods = (offer: LoanOffer) => [DAYS_PER_MONTH, shortestTerm(schedule(offer))]

/** The highest fair reading of the stated rate per 30 days, taken as interest unless the offer calls it effective. */
export function highestStatedNominal(offer: LoanOffer): number {
  if (!offer.statedRate || offer.statedRate.kind === 'effective') return 0
  const { value, period } = offer.statedRate
  const days = period === 'term' ? shortestTerm(schedule(offer)) : statedPeriodDays(offer)
  return Math.max(...(days === null ? usualPeriods(offer) : [days]).map((each) => straightMonthly(value, each)))
}

/** The offer itself states a rate that breaks the effective cap, for at least one period it may be meant for. */
export function statesRateOverCap(offer: LoanOffer): boolean {
  if (!offer.statedRate || offer.statedRate.kind === 'nominal') return false
  const { value } = offer.statedRate
  const days = statedPeriodDays(offer)
  return (days === null ? usualPeriods(offer) : [days]).some((period) =>
    isOver(Math.min(straightMonthly(value, period), compoundedMonthly(value, period)), SEC_CAPS.effectiveMonthly),
  )
}

function computeRates(offer: LoanOffer, plan: Schedule): Rates {
  const borrowed = offer.amountBorrowed!
  const { count, daysPerPeriod, payment } = plan
  const notFees = Math.max(0, loanCost(offer) - (offer.labelledFees ?? 0))
  const possibleInterest = Math.max(...unroundedInterest(notFees, offer, plan))

  const ratesFor = (gap: number, first: number) => {
    const effective = periodRate(netReceived(offer), payment, count, first / gap)
    const nominal = periodRate(borrowed, (borrowed + possibleInterest) / count, count, first / gap)
    return {
      period: effective,
      straight: straightMonthly(effective, gap),
      compounded: compoundedMonthly(effective, gap),
      nominal: straightMonthly(nominal, gap),
    }
  }
  const rounded = ratesFor(daysPerPeriod, roundedFirst(plan))
  const entered = ratesFor(plan.entered.daysPerPeriod, plan.entered.daysToFirst)
  const effectiveReadings = [rounded.straight, rounded.compounded, entered.straight, entered.compounded]
  // Odd dates are not whole months, so the headline is on the real dates.
  const headline = plan.even ? rounded : entered

  return {
    periodRate: headline.period,
    effectiveStraight: headline.straight,
    effectiveCompounded: headline.compounded,
    effectiveLow: Math.min(...effectiveReadings),
    effectiveHigh: Math.max(...effectiveReadings),
    capMultiple: headline.straight / SEC_CAPS.effectiveMonthly,
    nominalLow: lowestNominal(offer).pesos,
    nominalHigh: Math.max(rounded.nominal, entered.nominal),
    statedNominalMonthly: statedNominalMonthly(offer),
  }
}

function checkEffective(offer: LoanOffer, rates: Rates, even: boolean): CapResult {
  if (isOver(rates.effectiveLow, SEC_CAPS.effectiveMonthly)) return 'over'
  // The pesos may have been entered wrong, so a stated rate that contradicts them blocks a pass.
  if (statesRateOverCap(offer)) return 'unclear'
  if (!even) return 'not-checked'
  return isOver(rates.effectiveHigh, SEC_CAPS.effectiveMonthly) ? 'unclear' : 'within'
}

function checkNominal(offer: LoanOffer, rates: Rates, even: boolean): CapResult {
  const { pesos, stated } = lowestNominal(offer)
  if (isOver(Math.max(pesos, stated), SEC_CAPS.nominalMonthly)) return 'over'
  if (!even) return 'not-checked'
  // The stated rate counts too, even without its kind or period: one fair reading over the cap blocks a pass.
  return isOver(Math.max(rates.nominalHigh, highestStatedNominal(offer)), SEC_CAPS.nominalMonthly) ? 'unclear' : 'within'
}

function decide(checks: CapChecks, even: boolean): Verdict {
  const results = [checks.effective, checks.nominal, checks.totalCost, checks.latePenalty.result]
  if (results.includes('over')) return 'over-cap'
  if (!even && checks.effective !== 'unclear') return 'rate-not-checked'
  if (results.includes('unclear')) return 'may-be-over-cap'
  if (results.includes('not-checked')) return 'within-caps-so-far'
  return 'within-caps'
}

/** Checks confirmed loan terms against the SEC caps. Judges the terms, never the lender. */
export function checkLoan(input: LoanInput): LoanCheck {
  const offer = cleanOffer(input)
  const missing = missingAnswers(offer)
  if (missing.length > 0) return { status: 'needs-answers', missing }
  const problems = findProblems(offer)
  if (problems.length > 0) return { status: 'invalid', problems }

  const plan = schedule(offer)
  const cost = loanCost(offer)
  const rates = computeRates(offer, plan)
  const isDifferent = offer.repaymentType === 'different'
  const isRateSure = plan.even || (!isDifferent && isOver(rates.effectiveLow, SEC_CAPS.effectiveMonthly))
  const outOfScope = outOfScopeReasons(offer)
  const checks: CapChecks | null =
    outOfScope.length > 0
      ? null
      : {
          effective: checkEffective(offer, rates, plan.even),
          nominal: checkNominal(offer, rates, plan.even),
          totalCost: isCostOver(cost, offer.amountBorrowed!, plan.count) ? 'over' : 'within',
          latePenalty: checkLatePenalty(offer),
        }

  return {
    status: 'checked',
    verdict: checks ? decide(checks, plan.even) : 'caps-may-not-apply',
    cost,
    netReceived: netReceived(offer),
    totalRepayment: plan.totalRepayment,
    termDays: plan.termDays,
    outOfScope,
    scopeAssumed: offer.scopeAnswer === 'not-sure',
    separateFeesAssumedZero: offer.paidSeparately === undefined,
    rates: isRateSure ? rates : null,
    effectiveAtLeast: isDifferent ? rates.effectiveLow : null,
    checks,
  }
}
