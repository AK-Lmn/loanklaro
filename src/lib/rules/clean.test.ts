// Offers arrive from a form or an AI reply, so blanks and unknown words are normal input.
import { describe, expect, test } from 'vitest'
import { checkLoan } from './check'
import { cleanOffer } from './clean'

const fair = {
  amountBorrowed: 10000, amountReceived: 9800,
  repaymentType: 'one', totalRepayment: 10500, termDays: 30,
  labelledFees: 200, labelledInterest: 500,
  latePenaltyRate: { value: 0.05, unit: 'month', base: 'overdue' },
  scopeAnswer: 'yes',
}
const verdict = (changes: object) => {
  const result = checkLoan({ ...fair, ...changes })
  return result.status === 'checked' ? result.verdict : result
}

describe('a blank or unreadable late penalty is never a pass', () => {
  test.each<[string, object, string]>([
    ['null', { latePenaltyRate: null }, 'not-stated'],
    ['only the unit chosen', { latePenaltyRate: { unit: 'month' } }, 'not-stated'],
    ['empty value', { latePenaltyRate: { value: '', unit: 'month' } }, 'not-stated'],
    ['unknown unit', { latePenaltyRate: { value: 0.03, unit: 'daily' } }, 'cannot-convert'],
    ['no unit', { latePenaltyRate: { value: 0.03, unit: null } }, 'cannot-convert'],
    ['empty peso fields', { latePenaltyRate: null, latePenaltyPesoPerDay: '', latePenaltyPesoOnce: null }, 'not-stated'],
  ])('%s', (_name, changes, reason) => {
    expect(checkLoan({ ...fair, ...changes })).toMatchObject({
      verdict: 'within-caps-so-far', checks: { latePenalty: { result: 'not-checked', reason } },
    })
  })
  test('a half-filled percentage does not hide the daily pesos', () => {
    expect(verdict({ latePenaltyRate: { unit: 'day' }, latePenaltyPesoPerDay: 500 })).toBe('over-cap')
  })
})

test.each(['not-stated', null, '', 'principal'])('a late penalty base of %j means not stated', (base) => {
  expect(verdict({
    repaymentType: 'equal', totalRepayment: null, termDays: null, installmentAmount: 2800, installmentCount: 4, daysBetweenInstallments: 30, daysToFirstPayment: 30,
    labelledInterest: null, latePenaltyRate: { value: 0.0015, unit: 'day', base },
  })).toBe('may-be-over-cap')
})

describe('an unanswered question never gets a verdict', () => {
  test.each([null, '', 'No', 'maybe'])('scope answer %j', (scopeAnswer) => {
    expect(verdict({ scopeAnswer })).toEqual({ status: 'needs-answers', missing: ['scopeAnswer'] })
  })
  test.each([null, '', 'monthly'])('repayment type %j', (repaymentType) => {
    expect(verdict({ repaymentType })).toEqual({ status: 'needs-answers', missing: ['repaymentType'] })
  })
  test('a null amount is missing, not invalid', () => {
    expect(verdict({ amountBorrowed: null })).toEqual({ status: 'needs-answers', missing: ['amountBorrowed'] })
  })
  test('nothing at all', () => {
    expect(checkLoan({})).toMatchObject({ status: 'needs-answers' })
    expect(checkLoan(null)).toMatchObject({ status: 'needs-answers' })
  })
})

test('null in every optional field means not stated', () => {
  expect(verdict({ paidSeparately: null, labelledFees: null, labelledInterest: null, statedRate: null, latePenaltyUnclear: null, latePenaltyPesoOnce: null }))
    .toBe('may-be-over-cap') // 700 unlabelled on 10,000 may be 7% interest
})

test('a stated rate with an unknown kind is kept but marked not clear', () => {
  expect(cleanOffer({ statedRate: { value: 0.01, kind: 'flat', period: 'month' } }).statedRate)
    .toEqual({ value: 0.01, kind: 'not-clear', period: 'month' })
})
test('a stated rate with no value is dropped', () => {
  expect(cleanOffer({ statedRate: { kind: 'nominal', period: 'month' } })).toEqual({})
})
test('a stated rate with an unreadable period is kept, marked not clear and never converted', () => {
  const statedRate = { value: 0.1, kind: 'nominal', period: 'cutoff' }
  expect(cleanOffer({ statedRate }).statedRate).toEqual({ value: 0.1, kind: 'nominal', period: 'not-clear' })
  expect(checkLoan({ ...fair, statedRate })).toMatchObject({ verdict: 'may-be-over-cap', rates: { statedNominalMonthly: null } })
  expect(checkLoan({ ...fair, statedRate: { ...statedRate, kind: 'effective' } })).toMatchObject({ verdict: 'within-caps' })
})
test('text in a number field is reported, never read as a number', () => {
  expect(verdict({ totalRepayment: '10500' })).toMatchObject({ status: 'invalid' })
})
test('unknown extra fields are ignored', () => {
  expect(cleanOffer({ lender: 'x', termDays: 30 } as object)).toEqual({ termDays: 30 })
})
