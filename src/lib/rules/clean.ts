import type { LoanOffer } from './offer'

/** Raw terms from a form or an AI reply. Any field may be null, blank or unreadable. */
export type LoanInput = { [Field in keyof LoanOffer]?: unknown } | null | undefined

type Raw = Record<string, unknown>

const NUMBER_FIELDS = [
  'amountBorrowed',
  'amountReceived',
  'paidSeparately',
  'totalRepayment',
  'termDays',
  'installmentAmount',
  'installmentCount',
  'daysBetweenInstallments',
  'daysToFirstPayment',
  'labelledInterest',
  'labelledFees',
  'latePenaltyPesoPerDay',
  'latePenaltyPesoOnce',
] as const satisfies readonly (keyof LoanOffer)[]

function isBlank(value: unknown): value is null | undefined | '' {
  return value === null || value === undefined || value === ''
}

function asObject(value: unknown): Raw {
  return typeof value === 'object' && value !== null ? (value as Raw) : {}
}

function oneOf<Option extends string>(value: unknown, options: readonly Option[]): Option | undefined {
  return options.find((option) => option === value)
}

/**
 * Drops everything that is blank or not one of the allowed options, so the rest
 * of the engine only sees real answers. Bad numbers are kept: findProblems
 * reports them, because guessing at a number could change the verdict.
 */
export function cleanOffer(input: LoanInput): LoanOffer {
  const raw = asObject(input)
  const offer: LoanOffer = {}

  for (const field of NUMBER_FIELDS) {
    if (!isBlank(raw[field])) offer[field] = raw[field] as number
  }

  const repaymentType = oneOf(raw.repaymentType, ['one', 'equal', 'different'])
  if (repaymentType) offer.repaymentType = repaymentType
  const scopeAnswer = oneOf(raw.scopeAnswer, ['yes', 'no', 'not-sure'])
  if (scopeAnswer) offer.scopeAnswer = scopeAnswer

  const stated = asObject(raw.statedRate)
  if (!isBlank(stated.value)) {
    const period = oneOf(stated.period, ['day', 'week', 'month', 'term', 'year']) ?? 'not-clear'
    const kind = oneOf(stated.kind, ['nominal', 'effective']) ?? 'not-clear'
    offer.statedRate = { value: stated.value as number, kind, period }
  }

  const late = asObject(raw.latePenaltyRate)
  const unit = oneOf(late.unit, ['day', 'week', 'month'])
  if (raw.latePenaltyUnclear === true) offer.latePenaltyUnclear = true
  if (!isBlank(late.value)) {
    if (unit) {
      const base = oneOf(late.base, ['overdue', 'loan'])
      offer.latePenaltyRate = { value: late.value as number, unit, ...(base && { base }) }
    } else {
      offer.latePenaltyUnclear = true
    }
  }

  return offer
}
