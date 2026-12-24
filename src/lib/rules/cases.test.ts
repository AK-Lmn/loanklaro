// The samples and regression cases from the project plan.
// Expected figures are percentages copied from the plan, not computed here.
import { describe, expect, test } from 'vitest'
import { checkLoan, type Verdict } from './check'
import type { LoanOffer } from './offer'

const one = (amountBorrowed: number, amountReceived: number, totalRepayment: number, termDays: number): LoanOffer =>
  ({ amountBorrowed, amountReceived, repaymentType: 'one', totalRepayment, termDays, scopeAnswer: 'yes', ...LATE_5 })

const equal = (amountBorrowed: number, amountReceived: number, count: number, amount: number, gap = 30, first = gap): LoanOffer => ({
  amountBorrowed, amountReceived, repaymentType: 'equal', scopeAnswer: 'yes', ...LATE_5,
  installmentCount: count, installmentAmount: amount, daysBetweenInstallments: gap, daysToFirstPayment: first,
})

const LATE_5: LoanOffer = { latePenaltyRate: { value: 0.05, unit: 'month', base: 'overdue' } }
const NO_LATE: LoanOffer = { latePenaltyRate: undefined }
const LATE_3_DAILY: LoanOffer = { latePenaltyRate: { value: 0.03, unit: 'day', base: 'overdue' } }
const labels = (labelledFees?: number, labelledInterest?: number): LoanOffer => ({ labelledFees, labelledInterest })

interface Expected {
  verdict: Verdict
  cost?: number
  effective?: number
  compounded?: number
  atLeast?: number
  nominalLow?: number
  nominalHigh?: number
  stated?: number
  late?: number
  lateHigh?: number
}

const cases: [string, LoanOffer, Expected][] = [
  // Samples
  ['sample: predatory', { ...one(5000, 3100, 5000, 7), ...NO_LATE }, { verdict: 'over-cap', cost: 1900, effective: 262.67 }],
  ['sample: within caps', { ...one(10000, 9800, 10500, 30), ...labels(200, 500) }, { verdict: 'within-caps', cost: 700, effective: 7.14, nominalLow: 5, nominalHigh: 5 }],
  ['sample: late trap', { ...one(5000, 4850, 5000, 30), ...labels(150), ...LATE_3_DAILY, latePenaltyPesoPerDay: 50 }, { verdict: 'over-cap', cost: 150, effective: 3.09, late: 120 }],

  // Regression cases
  ['single payment, very high', one(5000, 4200, 6500, 14), { verdict: 'over-cap', effective: 117.35 }],
  ['nominal trap', { ...one(10000, 9800, 10800, 30), ...labels(200) }, { verdict: 'may-be-over-cap', effective: 10.2, nominalHigh: 8 }],
  ['nominal trap, labelled', { ...one(10000, 9800, 10800, 30), ...labels(200, 800) }, { verdict: 'over-cap', nominalLow: 8 }],
  ['upfront interest', { ...one(10000, 9000, 10000, 30), ...labels(undefined, 1000) }, { verdict: 'over-cap', effective: 11.11, nominalLow: 10 }],
  ['upfront, blank', one(10000, 9000, 10000, 30), { verdict: 'may-be-over-cap', nominalLow: 0, nominalHigh: 10 }],
  ['upfront, called a fee', { ...one(10000, 9000, 10000, 30), ...labels(1000) }, { verdict: 'within-caps', effective: 11.11 }],
  ['fee paid separately', { ...one(10000, 10000, 10500, 30), paidSeparately: 1500, ...labels(1500, 500) }, { verdict: 'over-cap', effective: 23.53 }],
  ['extension fee', { ...one(5000, 5000, 5000, 7), paidSeparately: 1000, ...labels(1000) }, { verdict: 'over-cap', effective: 107.14 }],
  ['installment trap', equal(10000, 10000, 4, 3500), { verdict: 'over-cap', effective: 14.96 }],
  ['installment trap, 31-day gaps', equal(10000, 10000, 4, 3500, 31), { verdict: 'over-cap', effective: 14.96 }],
  ['installment pass', equal(10000, 9800, 4, 2800), { verdict: 'within-caps', effective: 5.56, nominalHigh: 5.46 }],
  ['flat-rate installments', { ...equal(10000, 10000, 4, 3000), ...labels(undefined, 2000) }, { verdict: 'may-be-over-cap', nominalLow: 5, nominalHigh: 7.71 }],
  ['early first payment', { ...equal(10000, 9000, 4, 2800, 30, 7), ...labels(1000) }, { verdict: 'over-cap', cost: 2200, effective: 14.17 }],
  ['early first payment, late 3%/day', { ...equal(10000, 9000, 4, 2800, 30, 7), ...labels(1000), ...LATE_3_DAILY }, { verdict: 'over-cap', late: 90 }],
  ['different payments', { ...one(2500, 1500, 2500, 90), repaymentType: 'different', ...NO_LATE }, { verdict: 'over-cap', cost: 1000, atLeast: 18.56 }],
  ['method matters, 7 days', { ...one(10000, 9860, 10130, 7), ...labels(140) }, { verdict: 'may-be-over-cap', effective: 11.74, compounded: 12.27 }],
  ['method matters, 60 days', { ...one(10000, 9000, 11200, 60), ...labels(1000) }, { verdict: 'may-be-over-cap', effective: 12.22, compounded: 11.55 }],
  ['cash received', { ...one(10000, 9000, 10150, 30), ...labels(1000) }, { verdict: 'over-cap', effective: 12.78 }],
  ['late penalty only', { ...one(10000, 9800, 10500, 30), ...labels(200, 500), ...LATE_3_DAILY, latePenaltyPesoPerDay: 50 }, { verdict: 'over-cap', late: 104.29 }],
  ['late penalty blank', { ...one(10000, 9800, 10500, 30), ...labels(200, 500), ...NO_LATE }, { verdict: 'within-caps-so-far' }],
  ['late penalty on whole loan', { ...equal(10000, 9800, 4, 2800), ...labels(200), latePenaltyRate: { value: 0.0015, unit: 'day', base: 'loan' } }, { verdict: 'over-cap', late: 16.07 }],
  ['late penalty, base not stated', { ...equal(10000, 9800, 4, 2800), ...labels(200), latePenaltyRate: { value: 0.0015, unit: 'day' } }, { verdict: 'may-be-over-cap', late: 4.5, lateHigh: 16.07 }],
  ['one-time late fee', { ...equal(10000, 9800, 4, 2800), ...labels(200), ...NO_LATE, latePenaltyPesoOnce: 500 }, { verdict: 'over-cap', late: 17.86 }],
  ['stated rate for the term', { ...one(10000, 10000, 11000, 60), ...labels(undefined, 1000), statedRate: { value: 0.1, kind: 'nominal', period: 'term' } }, { verdict: 'within-caps', stated: 5 }],
  ['stated daily rate', { ...one(10000, 10000, 10500, 30), statedRate: { value: 0.01, kind: 'nominal', period: 'day' } }, { verdict: 'over-cap', stated: 30 }],
  ['outside figure: Pinoy Peso', { ...one(100, 62, 100, 7), ...NO_LATE }, { verdict: 'over-cap', effective: 262.67 }],
  ['outside figure: Mocasa', { ...equal(10000, 9467, 3, 3741.1), ...labels(533), ...NO_LATE, statedRate: { value: 0.09017, kind: 'effective', period: 'month' } }, { verdict: 'within-caps-so-far', effective: 9.02, nominalHigh: 6 }],
]

describe('plan cases', () => {
  test.each(cases)('%s', (_name, offer, expected) => {
    const result = checkLoan(offer)
    if (result.status !== 'checked') throw new Error(JSON.stringify(result))
    const { rates, checks } = result
    const actual: Record<keyof Expected, number | string | null | undefined> = {
      verdict: result.verdict,
      cost: result.cost,
      effective: rates && rates.effectiveStraight * 100,
      compounded: rates && rates.effectiveCompounded * 100,
      atLeast: result.effectiveAtLeast && result.effectiveAtLeast * 100,
      nominalLow: rates && rates.nominalLow * 100,
      nominalHigh: rates && rates.nominalHigh * 100,
      stated: rates?.statedNominalMonthly && rates.statedNominalMonthly * 100,
      late: checks?.latePenalty.monthly && checks.latePenalty.monthly.low * 100,
      lateHigh: checks?.latePenalty.monthly && checks.latePenalty.monthly.high * 100,
    }
    for (const [key, value] of Object.entries(expected)) {
      const got = actual[key as keyof Expected]
      if (typeof value === 'number') expect(got, key).toBeCloseTo(value, 2)
      else expect(got, key).toBe(value)
    }
  })
})

test('the Mocasa rate matches the lender\'s own published figure', () => {
  const result = checkLoan({ ...equal(10000, 9467, 3, 3741.1), ...labels(533) })
  if (result.status !== 'checked') throw new Error('not checked')
  expect(result.rates!.effectiveStraight * 100).toBeCloseTo(9.017, 3)
})
