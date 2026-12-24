import { isCostOver, isOver, SEC_CAPS } from './caps'
import { cleanOffer, type LoanInput } from './clean'
import { checkLatePenalty, type LateCheck } from './late'
import {
  findProblems,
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
  /** Null when payments are uneven. */
  rates: Rates | null
  /** Null when the loan is out of scope. */
  checks: CapChecks | null
}

export type LoanCheck =
  { status: 'needs-answers'; missing: (keyof LoanOffer)[] } | { status: 'invalid'; problems: Problem[] } | CheckedLoan

function statedPeriodDays(offer: LoanOffer, termDays: number): number | null {
  const days = { day: 1, week: 7, month: DAYS_PER_MONTH, term: termDays, year: 12 * DAYS_PER_MONTH, 'not-clear': null }
  return offer.statedRate ? days[offer.statedRate.period] : null
}

/** The interest rate the offer states, per 30 days. Null unless its kind and period are both clear. */
export function statedNominalMonthly(offer: LoanOffer, termDays: number): number | null {
  const days = statedPeriodDays(offer, termDays)
  if (offer.statedRate?.kind !== 'nominal' || days === null) return null
  return straightMonthly(offer.statedRate.value, days)
}

/** The offer states a rate without its kind or period, and one fair reading breaks the interest cap. */
function mayStateInterestOverCap(offer: LoanOffer, termDays: number): boolean {
  if (!offer.statedRate || offer.statedRate.kind === 'effective') return false
  const { value, period } = offer.statedRate
  const days = statedPeriodDays(offer, termDays)
  // With no period, read it as per month or for the whole loan, the two usual meanings.
  const readings = period === 'not-clear' ? [value, straightMonthly(value, termDays)] : [straightMonthly(value, days!)]
  return isOver(Math.max(...readings), SEC_CAPS.nominalMonthly)
}

/** The offer itself states a rate that breaks the effective cap however it is read. */
export function statesRateOverCap(offer: LoanOffer, termDays: number): boolean {
  const days = statedPeriodDays(offer, termDays)
  if (!offer.statedRate || offer.statedRate.kind === 'nominal' || days === null) return false
  const { value } = offer.statedRate
  const lowest = Math.min(straightMonthly(value, days), compoundedMonthly(value, days))
  return isOver(lowest, SEC_CAPS.effectiveMonthly)
}

function computeRates(offer: LoanOffer, plan: Schedule): Rates {
  const borrowed = offer.amountBorrowed!
  const { count, daysPerPeriod, payment, termDays } = plan
  const enteredTermDays = plan.entered.daysToFirst + plan.entered.daysPerPeriod * (count - 1)

  const possibleInterest = Math.max(0, loanCost(offer) - (offer.labelledFees ?? 0))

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
  const rounded = ratesFor(daysPerPeriod, daysPerPeriod)
  const entered = ratesFor(plan.entered.daysPerPeriod, plan.entered.daysToFirst)
  const effectiveReadings = [rounded.straight, rounded.compounded, entered.straight, entered.compounded]
  const effectiveStraight = rounded.straight

  return {
    periodRate: rounded.period,
    effectiveStraight,
    effectiveCompounded: rounded.compounded,
    effectiveLow: Math.min(...effectiveReadings),
    effectiveHigh: Math.max(...effectiveReadings),
    capMultiple: effectiveStraight / SEC_CAPS.effectiveMonthly,
    nominalLow: ((offer.labelledInterest ?? 0) / borrowed) * (DAYS_PER_MONTH / Math.max(termDays, enteredTermDays)),
    nominalHigh: Math.max(rounded.nominal, entered.nominal),
    statedNominalMonthly: statedNominalMonthly(offer, termDays),
  }
}

function checkEffective(rates: Rates, statedOverCap: boolean): CapResult {
  if (isOver(rates.effectiveLow, SEC_CAPS.effectiveMonthly)) return 'over'
  // The pesos may have been entered wrong, so a stated rate that contradicts them blocks a pass.
  if (statedOverCap || isOver(rates.effectiveHigh, SEC_CAPS.effectiveMonthly)) return 'unclear'
  return 'within'
}

function checkNominal(offer: LoanOffer, rates: Rates | null, termDays: number): CapResult {
  // A stated interest rate is the contract rate, so it counts even when no rate can be worked out.
  const atLeast = Math.max(rates?.nominalLow ?? 0, statedNominalMonthly(offer, termDays) ?? 0)
  if (isOver(atLeast, SEC_CAPS.nominalMonthly)) return 'over'
  if (!rates) return 'not-checked'
  const maybeOver = isOver(rates.nominalHigh, SEC_CAPS.nominalMonthly) || mayStateInterestOverCap(offer, termDays)
  return maybeOver ? 'unclear' : 'within'
}

function decide(checks: CapChecks, even: boolean): Verdict {
  const results = [checks.effective, checks.nominal, checks.totalCost, checks.latePenalty.result]
  if (results.includes('over')) return 'over-cap'
  if (!even) return 'rate-not-checked'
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
  const rates = plan.even ? computeRates(offer, plan) : null
  const outOfScope = outOfScopeReasons(offer)
  const statedOverCap = statesRateOverCap(offer, plan.termDays)
  const checks: CapChecks | null =
    outOfScope.length > 0
      ? null
      : {
          effective: rates ? checkEffective(rates, statedOverCap) : 'not-checked',
          nominal: checkNominal(offer, rates, plan.termDays),
          totalCost: isCostOver(cost, offer.amountBorrowed!) ? 'over' : 'within',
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
    rates,
    checks,
  }
}
