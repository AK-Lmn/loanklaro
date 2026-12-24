import { isOver, SEC_CAPS } from './caps'
import { schedule, type LoanOffer } from './offer'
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

/** Pesos charged for being 30 days late, with the percentage applied to `base` pesos. */
function monthLateCost(offer: LoanOffer, base: number): number {
  const { latePenaltyRate: rate, latePenaltyPesoPerDay = 0, latePenaltyPesoOnce = 0 } = offer
  const percentage = rate ? (rate.value * base * DAYS_PER_MONTH) / UNIT_DAYS[rate.unit] : 0
  return percentage + latePenaltyPesoPerDay * DAYS_PER_MONTH + latePenaltyPesoOnce
}

/** The offer does not say what the percentage is taken from, and it matters. */
function isBaseOpen(offer: LoanOffer, onOverdue: number, onLoan: number): boolean {
  if (offer.latePenaltyRate === undefined || offer.latePenaltyRate.base) return false
  // With one payment the two are close, so the plain meaning holds unless the other one would pass.
  if (offer.repaymentType === 'one') return isOver(onOverdue, SEC_CAPS.lateMonthly) && !isOver(onLoan, SEC_CAPS.lateMonthly)
  return offer.repaymentType === 'equal'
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
  const onOverdue = monthLateCost(offer, overdue) / overdue
  const onLoan = monthLateCost(offer, offer.amountBorrowed!) / overdue
  const readings = isBaseOpen(offer, onOverdue, onLoan)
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
