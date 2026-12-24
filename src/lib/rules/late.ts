import { isCostOver, isOver, SEC_CAPS } from './caps'
import { cleanOffer, type LoanInput } from './clean'
import { findProblems, loanCost, missingAnswers, schedule, type LoanOffer } from './offer'
import { DAYS_PER_MONTH } from './rates'

export interface LateCheck {
  result: 'within' | 'over' | 'unclear' | 'not-checked'
  reason?: 'not-stated' | 'cannot-convert' | 'base-not-stated' | 'different-payments'
  /** Share of the overdue payment charged per 30 days. The two differ only when the base is not stated. */
  monthly: { low: number; high: number } | null
}

const UNIT_DAYS = { day: 1, week: 7, month: DAYS_PER_MONTH } as const

function hasConvertiblePenalty(offer: LoanOffer): boolean {
  return (
    offer.latePenaltyRate !== undefined ||
    offer.latePenaltyPesoPerDay !== undefined ||
    offer.latePenaltyPesoOnce !== undefined
  )
}

/** Pesos charged for being `days` late, with the percentage applied to `base` pesos. */
function lateCost(offer: LoanOffer, days: number, base: number): number {
  const { latePenaltyRate: rate, latePenaltyPesoPerDay = 0, latePenaltyPesoOnce = 0 } = offer
  const percentage = rate ? (rate.value * base * days) / UNIT_DAYS[rate.unit] : 0
  return percentage + latePenaltyPesoPerDay * days + latePenaltyPesoOnce
}

function baseIsUnknown(offer: LoanOffer): boolean {
  return offer.repaymentType === 'equal' && offer.latePenaltyRate !== undefined && !offer.latePenaltyRate.base
}

/** Expects a valid offer with no missing answers. */
export function checkLatePenalty(offer: LoanOffer): LateCheck {
  if (!hasConvertiblePenalty(offer)) {
    return {
      result: 'not-checked',
      reason: offer.latePenaltyUnclear ? 'cannot-convert' : 'not-stated',
      monthly: null,
    }
  }

  const overdue = schedule(offer).payment
  const onOverdue = lateCost(offer, DAYS_PER_MONTH, overdue) / overdue
  const onLoan = lateCost(offer, DAYS_PER_MONTH, offer.amountBorrowed!) / overdue
  const readings = baseIsUnknown(offer)
    ? [onOverdue, onLoan]
    : [offer.latePenaltyRate?.base === 'loan' ? onLoan : onOverdue]
  const monthly = { low: Math.min(...readings), high: Math.max(...readings) }

  if (isOver(monthly.low, SEC_CAPS.lateMonthly)) return { result: 'over', monthly }
  // The overdue amount is unknown here, so a penalty short of "over" proves nothing.
  if (offer.repaymentType === 'different' && monthly.high > 0) return { result: 'not-checked', reason: 'different-payments', monthly }
  if (isOver(monthly.high, SEC_CAPS.lateMonthly)) return { result: 'unclear', reason: 'base-not-stated', monthly }
  if (offer.latePenaltyUnclear) return { result: 'not-checked', reason: 'cannot-convert', monthly }
  return { result: 'within', monthly }
}

export interface LateScenario {
  lateCost: number
  /** The most a lender could charge under the 5% cap, prorated by day and for a full month. */
  capProrated: number
  capFullMonth: number
  totalCost: number
  overTotalCostCap: boolean
  /** The offer did not say what the percentage applies to; the overdue payment was used. */
  baseAssumed: boolean
  /** The offer states more penalties than could be counted, so the real cost may be higher. */
  partial: boolean
}

/** One payment, `daysLate` days late. Display only: it never changes the verdict. */
export function lateScenario(input: LoanInput, daysLate: number): LateScenario | null {
  const offer = cleanOffer(input)
  if (!Number.isFinite(daysLate) || daysLate < 0) return null
  if (missingAnswers(offer).length > 0 || findProblems(offer).length > 0) return null
  if (!hasConvertiblePenalty(offer) || offer.repaymentType === 'different') return null

  const overdue = schedule(offer).payment
  const base = offer.latePenaltyRate?.base === 'loan' ? offer.amountBorrowed! : overdue
  const late = lateCost(offer, daysLate, base)
  const totalCost = loanCost(offer) + late
  const capFullMonth = overdue * SEC_CAPS.lateMonthly
  return {
    lateCost: late,
    capProrated: (capFullMonth * daysLate) / DAYS_PER_MONTH,
    capFullMonth,
    totalCost,
    overTotalCostCap: isCostOver(totalCost, offer.amountBorrowed!),
    baseAssumed: offer.latePenaltyRate !== undefined && !offer.latePenaltyRate.base,
    partial: offer.latePenaltyUnclear === true,
  }
}
