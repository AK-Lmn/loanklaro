import { FLOAT_NOISE, SEC_CAPS } from './caps'
import { DAYS_PER_MONTH } from './rates'

export type RatePeriod = 'day' | 'week' | 'month' | 'term' | 'year'

/**
 * The terms the borrower confirmed. Leave a field out when it was not stated:
 * a zero is a real answer. Rates are fractions, so 5% is 0.05.
 */
export interface LoanOffer {
  amountBorrowed?: number
  amountReceived?: number
  /** Paid outside the deduction and the repayments, to get or extend the loan. */
  paidSeparately?: number
  repaymentType?: 'one' | 'equal' | 'different'

  // One payment, or several different payments.
  totalRepayment?: number
  termDays?: number

  // Several equal payments.
  installmentAmount?: number
  installmentCount?: number
  daysBetweenInstallments?: number
  daysToFirstPayment?: number

  // Pesos the offer itself calls interest or fees.
  labelledInterest?: number
  labelledFees?: number
  statedRate?: { value: number; kind: 'nominal' | 'effective' | 'not-clear'; period: RatePeriod | 'not-clear' }

  latePenaltyRate?: { value: number; unit: 'day' | 'week' | 'month'; base?: 'overdue' | 'loan' }
  latePenaltyPesoPerDay?: number
  latePenaltyPesoOnce?: number
  /** The offer states a penalty, or part of one, that fits none of the fields above. */
  latePenaltyUnclear?: boolean

  /**
   * Lending or financing company loan for any purpose, taken, renewed or restructured
   * since 1 April 2026, no collateral?
   * A guarantor does not matter: the 2025 circular dropped "or guarantee" from the 2022 definition.
   */
  scopeAnswer?: 'yes' | 'no' | 'not-sure'
}

export interface Problem {
  code:
    | 'invalid-number'
    | 'received-more-than-borrowed'
    | 'nothing-received'
    | 'repays-less-than-received'
    | 'labels-exceed-cost'
    | 'stated-rate-without-cost'
    | 'conflicting-schedule'
  /** The answers to point at in the form. */
  fields: (keyof LoanOffer)[]
}

export type OutOfScopeReason = 'amount-too-large' | 'term-too-long' | 'answered-no'

const PESO_ROUNDING = 1 + FLOAT_NOISE

const SINGLE_FIELDS = ['totalRepayment', 'termDays'] as const
const INSTALLMENT_FIELDS = [
  'installmentAmount',
  'installmentCount',
  'daysBetweenInstallments',
  'daysToFirstPayment',
] as const

function scheduleFields(offer: LoanOffer) {
  if (!offer.repaymentType) return []
  return offer.repaymentType === 'equal' ? INSTALLMENT_FIELDS : SINGLE_FIELDS
}

export function missingAnswers(offer: LoanOffer): (keyof LoanOffer)[] {
  const required: (keyof LoanOffer)[] = [
    'amountBorrowed',
    'amountReceived',
    'repaymentType',
    ...scheduleFields(offer),
    'scopeAnswer',
  ]
  // A fee that shows up in neither the cash received nor a separate payment was
  // either added to the repayment (answer 0) or left out by mistake. Ask which.
  const feeUnexplained =
    (offer.labelledFees ?? 0) > 0 && Math.abs(offer.amountBorrowed! - offer.amountReceived!) <= PESO_ROUNDING
  if (feeUnexplained) required.push('paidSeparately')

  return required.filter((field) => offer[field] === undefined)
}

export interface Schedule {
  totalRepayment: number
  payment: number
  count: number
  /** Days between payments, with 28 to 31 days counted as a 30-day month. */
  daysPerPeriod: number
  /** Days until the last payment, on the same rounded gap. */
  termDays: number
  /** The dates as entered, before rounding. */
  entered: { daysPerPeriod: number; daysToFirst: number }
  /** Payments are equal and evenly spaced. Only then can a rate pass. */
  even: boolean
}

/** A payment due in 28 to 31 days is a monthly payment, whatever the month. */
const asMonth = (days: number) => (days >= 28 && days <= 31 ? DAYS_PER_MONTH : days)

// The shortest and longest that 1 to 12 calendar months can be.
const CALENDAR_MONTHS = [
  [28, 31], [59, 62], [89, 92], [120, 123], [150, 153], [181, 184], [212, 215], [242, 245], [273, 276], [303, 306], [334, 337], [365, 366],
] as const

/** One payment after two calendar months is due in 59 to 62 days, and a lender may charge for exactly two months. */
export function asWholeMonths(days: number): number {
  const months = CALENDAR_MONTHS.findIndex(([shortest, longest]) => days >= shortest && days <= longest) + 1
  return months > 0 ? months * DAYS_PER_MONTH : days
}

function singlePayment(amount: number, days: number, even: boolean): Schedule {
  return {
    totalRepayment: amount,
    payment: amount,
    count: 1,
    daysPerPeriod: asWholeMonths(days),
    termDays: asWholeMonths(days),
    entered: { daysPerPeriod: days, daysToFirst: days },
    even,
  }
}

/** Expects an offer with no missing answers. */
export function schedule(offer: LoanOffer): Schedule {
  if (offer.repaymentType !== 'equal') {
    return singlePayment(offer.totalRepayment!, offer.termDays!, offer.repaymentType === 'one')
  }

  const payment = offer.installmentAmount!
  const count = offer.installmentCount!
  if (count === 1) return singlePayment(payment, offer.daysToFirstPayment!, true)

  const gap = offer.daysBetweenInstallments!
  const daysPerPeriod = asMonth(gap)
  const first = offer.daysToFirstPayment!
  const isNear = (interval: number) => Math.abs(first - interval) <= interval / 10
  const even = isNear(gap) || isNear(daysPerPeriod)
  return {
    totalRepayment: payment * count,
    payment,
    count,
    daysPerPeriod,
    termDays: daysPerPeriod * count + (first - gap),
    entered: { daysPerPeriod: gap, daysToFirst: first },
    even,
  }
}

/** Days until the last payment, on the dates entered. */
export function lastPaymentDay({ entered, count }: Schedule): number {
  return entered.daysToFirst + entered.daysPerPeriod * (count - 1)
}

export function netReceived(offer: LoanOffer): number {
  return offer.amountReceived! - (offer.paidSeparately ?? 0)
}

/** Everything the borrower pays on top of the cash they received. */
export function loanCost(offer: LoanOffer): number {
  return Math.max(0, schedule(offer).totalRepayment - netReceived(offer))
}

function invalidNumbers(offer: LoanOffer): (keyof LoanOffer)[] {
  const mustBePositive = (['amountBorrowed', 'amountReceived', ...scheduleFields(offer)] as const).filter((field) => {
    const value = offer[field]!
    return !Number.isFinite(value) || value <= 0 || (field === 'installmentCount' && !Number.isInteger(value))
  })
  const mayBeZero = Object.entries({
    paidSeparately: offer.paidSeparately,
    labelledInterest: offer.labelledInterest,
    labelledFees: offer.labelledFees,
    statedRate: offer.statedRate?.value,
    latePenaltyRate: offer.latePenaltyRate?.value,
    latePenaltyPesoPerDay: offer.latePenaltyPesoPerDay,
    latePenaltyPesoOnce: offer.latePenaltyPesoOnce,
  } satisfies Partial<Record<keyof LoanOffer, number | undefined>>)
    .filter(([, value]) => value !== undefined && (!Number.isFinite(value) || value < 0))
    .map(([field]) => field as keyof LoanOffer)
  return [...mustBePositive, ...mayBeZero]
}

function scheduleConflict(offer: LoanOffer): (keyof LoanOffer)[] | null {
  const { installmentCount: count, totalRepayment: total } = offer
  if (offer.repaymentType === 'one' && count !== undefined && count > 1) return ['repaymentType', 'installmentCount']
  if (offer.repaymentType === 'equal' && total !== undefined) {
    const difference = Math.abs(total - schedule(offer).totalRepayment)
    if (difference > PESO_ROUNDING * count!) return ['totalRepayment', 'installmentAmount', 'installmentCount']
  }
  return null
}

/**
 * Expects an offer with no missing answers. A form must send only the fields of
 * the chosen repayment type, or old values will be reported as a conflict.
 */
export function findProblems(offer: LoanOffer): Problem[] {
  const invalid = invalidNumbers(offer)
  if (invalid.length > 0) return [{ code: 'invalid-number', fields: invalid }]
  const conflict = scheduleConflict(offer)
  if (conflict) return [{ code: 'conflicting-schedule', fields: conflict }]
  if (netReceived(offer) <= 0) return [{ code: 'nothing-received', fields: ['amountReceived', 'paidSeparately'] }]

  const problems: Problem[] = []
  const cost = loanCost(offer)
  const labelled = (offer.labelledInterest ?? 0) + (offer.labelledFees ?? 0)
  const repayment = offer.repaymentType === 'equal' ? 'installmentAmount' : 'totalRepayment'
  const { totalRepayment, count } = schedule(offer)
  // Each payment may be rounded.
  const rounding = PESO_ROUNDING * count
  if (offer.amountReceived! > offer.amountBorrowed! + PESO_ROUNDING) {
    problems.push({ code: 'received-more-than-borrowed', fields: ['amountBorrowed', 'amountReceived'] })
  }
  if (totalRepayment < offer.amountReceived! - rounding) {
    problems.push({ code: 'repays-less-than-received', fields: ['amountReceived', repayment] })
  } else if (labelled > cost + rounding) {
    problems.push({ code: 'labels-exceed-cost', fields: ['labelledInterest', 'labelledFees'] })
  }
  if ((offer.statedRate?.value ?? 0) > 0 && cost < PESO_ROUNDING) {
    problems.push({ code: 'stated-rate-without-cost', fields: ['statedRate', repayment] })
  }
  return problems
}

/** The real last day decides, but four payments 31 days apart are four months, not 124 days. */
function isTermTooLong(offer: LoanOffer): boolean {
  const plan = schedule(offer)
  if (lastPaymentDay(plan) <= SEC_CAPS.maxTermDays) return false
  const toFirst = asWholeMonths(plan.entered.daysToFirst)
  const inWholeMonths = plan.daysPerPeriod % DAYS_PER_MONTH === 0 && toFirst % DAYS_PER_MONTH === 0
  return !inWholeMonths || toFirst + plan.daysPerPeriod * (plan.count - 1) > SEC_CAPS.maxTermDays
}

/** Why the caps may not apply. Empty means the loan is in scope. */
export function outOfScopeReasons(offer: LoanOffer): OutOfScopeReason[] {
  const reasons: OutOfScopeReason[] = []
  if (offer.amountBorrowed! > SEC_CAPS.maxAmount) reasons.push('amount-too-large')
  if (isTermTooLong(offer)) reasons.push('term-too-long')
  if (offer.scopeAnswer === 'no') reasons.push('answered-no')
  return reasons
}
