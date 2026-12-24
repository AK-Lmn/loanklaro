import { describe, expect, test } from 'vitest'
import { findProblems, missingAnswers, outOfScopeReasons, schedule, type LoanOffer } from './offer'

const single: LoanOffer = {
  amountBorrowed: 10000, amountReceived: 9800,
  repaymentType: 'one', totalRepayment: 10500, termDays: 30,
  scopeAnswer: 'yes',
}
const monthly: LoanOffer = {
  amountBorrowed: 10000, amountReceived: 9800,
  repaymentType: 'equal', installmentAmount: 2800, installmentCount: 4,
  daysBetweenInstallments: 30, daysToFirstPayment: 30,
  scopeAnswer: 'yes',
}
const without = (offer: LoanOffer, key: keyof LoanOffer): LoanOffer => {
  const { [key]: _removed, ...rest } = offer
  return rest
}

describe('missingAnswers', () => {
  test('a complete offer needs nothing more', () => {
    expect(missingAnswers(single)).toEqual([])
    expect(missingAnswers(monthly)).toEqual([])
  })
  test('the scope question is never assumed', () => {
    expect(missingAnswers(without(single, 'scopeAnswer'))).toEqual(['scopeAnswer'])
  })
  test('the first payment date is never assumed for installments', () => {
    expect(missingAnswers(without(monthly, 'daysToFirstPayment'))).toEqual(['daysToFirstPayment'])
  })
  test('without a repayment type, it asks for that before any schedule field', () => {
    expect(missingAnswers({ amountBorrowed: 5000 })).toEqual(['amountReceived', 'repaymentType', 'scopeAnswer'])
  })
  test('different payments need the total and the last due date', () => {
    expect(missingAnswers({ amountBorrowed: 1, amountReceived: 1, repaymentType: 'different', scopeAnswer: 'no' }))
      .toEqual(['totalRepayment', 'termDays'])
  })
})

describe('findProblems', () => {
  test.each<[string, LoanOffer, string[]]>([
    ['received more than borrowed', { ...single, amountReceived: 10002 }, ['received-more-than-borrowed']],
    ['separate fees swallow the cash received', { ...single, paidSeparately: 9800 }, ['nothing-received']],
    ['repaying less than was received', { ...single, totalRepayment: 9700 }, ['repays-less-than-received']],
    ['labels add up to more than the cost', { ...single, labelledFees: 200, labelledInterest: 502 }, ['labels-exceed-cost']],
    ['zero term', { ...single, termDays: 0 }, ['invalid-number']],
    ['negative penalty', { ...single, latePenaltyPesoPerDay: -50 }, ['invalid-number']],
    ['not a number', { ...single, labelledFees: NaN }, ['invalid-number']],
    ['endless stated rate', { ...single, statedRate: { value: Infinity, kind: 'nominal', period: 'month' } }, ['invalid-number']],
    ['negative late rate', { ...single, latePenaltyRate: { value: -0.05, unit: 'month' } }, ['invalid-number']],
    ['negative separate fee', { ...single, paidSeparately: -1 }, ['invalid-number']],
    ['negative one-time late fee', { ...single, latePenaltyPesoOnce: -1 }, ['invalid-number']],
    ['more than one peso over', { ...single, amountReceived: 10001.5 }, ['received-more-than-borrowed']],
    ['part of an installment', { ...monthly, installmentCount: 2.5 }, ['invalid-number']],
  ])('%s', (_name, offer, expected) => {
    expect(findProblems(offer).map((problem) => problem.code)).toEqual(expected)
  })

  test('bad numbers are named so a form can point at them', () => {
    expect(findProblems({ ...monthly, installmentCount: 2.5, labelledFees: -1 }))
      .toEqual([{ code: 'invalid-number', fields: ['installmentCount', 'labelledFees'] }])
  })
  test('valid offers have no problems', () => {
    expect(findProblems(single)).toEqual([])
    expect(findProblems(monthly)).toEqual([])
  })
  test('a zero late penalty is a real answer, not an error', () => {
    expect(findProblems({ ...single, latePenaltyRate: { value: 0, unit: 'month' } })).toEqual([])
  })
  test('up to one peso of rounding is accepted', () => {
    expect(findProblems({ ...monthly, amountReceived: 10000, installmentAmount: 3333.33, installmentCount: 3 })).toEqual([])
    expect(findProblems({ ...single, labelledFees: 200, labelledInterest: 501 })).toEqual([])
  })
  test('one payment that also lists several installments is a conflict', () => {
    expect(findProblems({ ...single, installmentCount: 4 }))
      .toEqual([{ code: 'conflicting-schedule', fields: ['repaymentType', 'installmentCount'] }])
    expect(findProblems({ ...single, installmentCount: 1 })).toEqual([])
  })
  test('installments that do not add up to the stated total are a conflict', () => {
    expect(findProblems({ ...monthly, totalRepayment: 14000 }))
      .toEqual([{ code: 'conflicting-schedule', fields: ['totalRepayment', 'installmentAmount', 'installmentCount'] }])
    // Off by up to a peso per installment is rounding.
    expect(findProblems({ ...monthly, totalRepayment: 11204 })).toEqual([])
    expect(findProblems({ ...monthly, totalRepayment: 11205 })).toHaveLength(1)
  })
  test('exactly one peso over is still rounding when centavos are involved', () => {
    // Cost 700.20, labels 701.20
    expect(findProblems({ ...single, amountReceived: 9800.1, totalRepayment: 10500.3, labelledFees: 701.2 })).toEqual([])
  })
})

describe('schedule', () => {
  test('gaps of 28 to 31 days count as monthly', () => {
    for (const gap of [28, 31]) {
      expect(schedule({ ...monthly, daysBetweenInstallments: gap, daysToFirstPayment: gap }))
        .toMatchObject({ daysPerPeriod: 30, termDays: 120, even: true })
    }
  })
  test('27 and 32 day gaps are kept as entered', () => {
    expect(schedule({ ...monthly, daysBetweenInstallments: 27, daysToFirstPayment: 27 }).daysPerPeriod).toBe(27)
    expect(schedule({ ...monthly, daysBetweenInstallments: 32, daysToFirstPayment: 32 }).daysPerPeriod).toBe(32)
  })
  test('a first payment within 10% of the gap is even, beyond it is not', () => {
    expect(schedule({ ...monthly, daysToFirstPayment: 27 }).even).toBe(true)
    expect(schedule({ ...monthly, daysToFirstPayment: 26 }).even).toBe(false)
    expect(schedule({ ...monthly, daysToFirstPayment: 33 }).even).toBe(true)
    expect(schedule({ ...monthly, daysToFirstPayment: 34 }).even).toBe(false)
  })
  test('the 10% allowance scales with the gap', () => {
    // 10% of 18 days is 1.8, so a first payment 2 days off is uneven.
    expect(schedule({ ...monthly, daysBetweenInstallments: 18, daysToFirstPayment: 20 }).even).toBe(false)
  })
  test('the 10% allowance is measured from the gap as entered or as a month', () => {
    const even = (gap: number, first: number) =>
      schedule({ ...monthly, daysBetweenInstallments: gap, daysToFirstPayment: first }).even
    expect(even(31, 34)).toBe(true)
    expect(even(28, 26)).toBe(true)
    expect(even(31, 27)).toBe(true) // 3 days off a 30-day month
    expect(even(28, 25)).toBe(false)
    expect(even(31, 35)).toBe(false)
  })
  test('the term runs to the last due date for even schedules too', () => {
    // 45 + 2 x 41
    expect(schedule({ ...monthly, installmentCount: 3, daysBetweenInstallments: 41, daysToFirstPayment: 45 }).termDays).toBe(127)
    expect(schedule({ ...monthly, daysBetweenInstallments: 31, daysToFirstPayment: 34 }).termDays).toBe(123)
  })
  test('a late first payment pushes the last due date out', () => {
    // 60 + 3 x 30
    expect(schedule({ ...monthly, daysToFirstPayment: 60 }).termDays).toBe(150)
  })
  test('one installment is a single payment on its own due date', () => {
    expect(schedule({ ...monthly, installmentCount: 1, daysToFirstPayment: 12 }))
      .toMatchObject({ count: 1, daysPerPeriod: 12, termDays: 12, even: true })
  })
  test('installments add up to the total repayment', () => {
    expect(schedule(monthly).totalRepayment).toBe(11200)
  })
  test('different payments are never treated as even', () => {
    expect(schedule({ ...single, repaymentType: 'different' }).even).toBe(false)
  })
})

describe('outOfScopeReasons', () => {
  test('the size and term limits are inclusive', () => {
    expect(outOfScopeReasons({ ...single, termDays: 123 })).toEqual([])
    expect(outOfScopeReasons({ ...single, termDays: 124 })).toEqual(['term-too-long'])
    expect(outOfScopeReasons({ ...single, amountBorrowed: 10000.01 })).toEqual(['amount-too-large'])
  })
  test('4 monthly payments entered 31 days apart stay in scope', () => {
    expect(outOfScopeReasons({ ...monthly, daysBetweenInstallments: 31, daysToFirstPayment: 31 })).toEqual([])
  })
  test('the real last day decides, unless every wait is in whole months', () => {
    const reasons = (gap: number, first: number, count = 4) =>
      outOfScopeReasons({ ...monthly, installmentCount: count, daysBetweenInstallments: gap, daysToFirstPayment: first })
    expect(reasons(31, 28)).toEqual([])
    expect(reasons(31, 62, 3)).toEqual([])
    expect(reasons(31, 33)).toEqual(['term-too-long']) // Day 126.
    expect(reasons(30, 33)).toEqual([]) // Day 123.
    expect(reasons(28, 32)).toEqual([])
  })
  test('only a clear no takes a loan out of scope', () => {
    expect(outOfScopeReasons({ ...single, scopeAnswer: 'no' })).toEqual(['answered-no'])
    expect(outOfScopeReasons({ ...single, scopeAnswer: 'not-sure' })).toEqual([])
  })
})
