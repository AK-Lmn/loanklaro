import { describe, expect, test } from 'vitest'
import { checkLoan, type CheckedLoan } from './check'
import type { LoanOffer } from './offer'

const fair: LoanOffer = {
  amountBorrowed: 10000, amountReceived: 9800,
  repaymentType: 'one', totalRepayment: 10500, termDays: 30,
  labelledFees: 200, labelledInterest: 500,
  latePenaltyRate: { value: 0.05, unit: 'month', base: 'overdue' },
  scopeAnswer: 'yes',
}
const check = (changes: Partial<LoanOffer> = {}): CheckedLoan => {
  // A form only sends the fields of the chosen repayment type.
  const single = changes.repaymentType === 'equal' ? { totalRepayment: undefined, termDays: undefined } : {}
  const result = checkLoan({ ...fair, ...single, ...changes })
  if (result.status !== 'checked') throw new Error(`not checked: ${JSON.stringify(result)}`)
  return result
}

describe('before any verdict', () => {
  test('unanswered questions are returned instead of a verdict', () => {
    const { scopeAnswer: _removed, ...rest } = fair
    expect(checkLoan(rest)).toEqual({ status: 'needs-answers', missing: ['scopeAnswer'] })
  })
  test('impossible numbers are returned instead of a verdict', () => {
    expect(checkLoan({ ...fair, amountReceived: 12000 }))
      .toMatchObject({ status: 'invalid', problems: expect.arrayContaining([{ code: 'received-more-than-borrowed', fields: ['amountBorrowed', 'amountReceived'] }]) })
  })
})

describe('effective rate', () => {
  test('is measured on the cash received, not the amount borrowed', () => {
    expect(check().rates?.effectiveStraight).toBeCloseTo(0.071429, 6) // 700 / 9,800
  })
  test('exactly 12% is within, 12.02% is over', () => {
    const base = { amountReceived: 10000, paidSeparately: 0, labelledFees: 1200, labelledInterest: 0 }
    expect(check({ ...base, totalRepayment: 11200 }).checks?.effective).toBe('within')
    expect(check({ ...base, totalRepayment: 11202 }).checks?.effective).toBe('over')
  })
  test('is unclear when straight and compounded scaling disagree', () => {
    const result = check({ amountReceived: 9860, totalRepayment: 10130, termDays: 7, labelledFees: 140, labelledInterest: 0 })
    expect(result.checks?.effective).toBe('unclear')
    expect(result.verdict).toBe('may-be-over-cap')
  })
  test('counts fees paid separately', () => {
    const result = check({ amountReceived: 10000, paidSeparately: 1500, labelledFees: 1500 })
    expect(result.cost).toBe(2000)
    expect(result.rates?.effectiveStraight).toBeCloseTo(0.235294, 6) // 2,000 / 8,500
    expect(result.verdict).toBe('over-cap')
  })
  test('reports how many times over the cap it is', () => {
    const result = check({ amountBorrowed: 5000, amountReceived: 3100, totalRepayment: 5000, termDays: 7, labelledFees: 0, labelledInterest: 0 })
    expect(result.rates?.capMultiple).toBeCloseTo(21.89, 2) // 262.67 / 12
  })
})

describe('nominal rate', () => {
  test('exactly 6% labelled interest is within, 6.02% is over', () => {
    expect(check({ totalRepayment: 10600, labelledInterest: 600 }).checks?.nominal).toBe('within')
    expect(check({ totalRepayment: 10602, labelledInterest: 602 }).checks?.nominal).toBe('over')
  })
  test('charges with no label are never assumed to be fees', () => {
    const result = check({ totalRepayment: 10800, labelledInterest: undefined })
    expect(result.checks?.nominal).toBe('unclear')
    expect(result.rates?.nominalHigh).toBeCloseTo(0.08, 9)
    expect(result.verdict).toBe('may-be-over-cap')
  })
  test('interest deducted upfront equals the same interest added to the repayment', () => {
    const upfront = check({ amountReceived: 9500, totalRepayment: 10000, labelledFees: 0 })
    const added = check({ amountReceived: 10000, totalRepayment: 10500, labelledFees: 0 })
    expect(upfront.rates?.nominalLow).toBeCloseTo(0.05, 9)
    expect(added.rates?.nominalLow).toBeCloseTo(0.05, 9)
    expect(upfront.rates?.nominalHigh).toBeCloseTo(0.05, 9)
    expect(added.rates?.nominalHigh).toBeCloseTo(0.05, 9)
  })
  test.each([
    ['day', 0.002, 0.06], ['week', 0.014, 0.06], ['month', 0.05, 0.05], ['term', 0.1, 0.05], ['year', 0.73, 0.06],
  ] as const)('a stated nominal rate per %s is converted to 30 days', (period, value, expected) => {
    const result = check({ termDays: 60, statedRate: { value, kind: 'nominal', period } })
    expect(result.rates?.statedNominalMonthly).toBeCloseTo(expected, 9)
  })
  test('a stated nominal rate above 6% is over even when the pesos look fine', () => {
    expect(check({ statedRate: { value: 0.01, kind: 'nominal', period: 'day' } }).checks?.nominal).toBe('over')
  })
  test('a stated effective rate is not held to the interest limit', () => {
    const result = check({ statedRate: { value: 0.09, kind: 'effective', period: 'month' } })
    expect(result.checks?.nominal).toBe('within')
    expect(result.rates?.statedNominalMonthly).toBeNull()
  })
  test.each([
    ['no kind', { value: 0.08, kind: 'not-clear', period: 'month' }, 'unclear'],
    ['no kind, per day', { value: 0.003, kind: 'not-clear', period: 'day' }, 'unclear'],
    ['no period', { value: 0.1, kind: 'nominal', period: 'not-clear' }, 'unclear'],
    ['neither', { value: 0.1, kind: 'not-clear', period: 'not-clear' }, 'unclear'],
    ['no kind, but low enough either way', { value: 0.05, kind: 'not-clear', period: 'month' }, 'within'],
    ['no period, but low enough', { value: 0.05, kind: 'nominal', period: 'not-clear' }, 'within'],
  ] as const)('a stated rate with %s blocks a pass if it could break the interest limit', (_name, statedRate, expected) => {
    expect(check({ statedRate }).checks?.nominal).toBe(expected)
  })
})

describe('rounding tolerance of 0.01 percentage point', () => {
  const base = { amountReceived: 10000, paidSeparately: 0, labelledInterest: undefined }
  test.each([['12.009%', 11200.9, 'within'], ['12.011%', 11201.1, 'over']] as const)('effective %s', (_name, totalRepayment, expected) => {
    expect(check({ ...base, totalRepayment, labelledFees: totalRepayment - 10000 }).checks?.effective).toBe(expected)
  })
  test.each([['6.009%', 600.9, 'within'], ['6.011%', 601.1, 'over']] as const)('nominal %s', (_name, interest, expected) => {
    expect(check({ ...base, totalRepayment: 10000 + interest, labelledFees: undefined, labelledInterest: interest }).checks?.nominal).toBe(expected)
  })
  test.each([['of exactly 100%', 20000, 'within'], ['a centavo over', 20000.01, 'over']] as const)('total cost %s', (_name, totalRepayment, expected) => {
    expect(check({ ...base, totalRepayment, labelledFees: undefined }).checks?.totalCost).toBe(expected)
  })
  test.each([['5.009%', 0.05009, 'within'], ['5.011%', 0.05011, 'over']] as const)('late penalty %s', (_name, value, expected) => {
    expect(check({ latePenaltyRate: { value, unit: 'month', base: 'overdue' } }).checks?.latePenalty.result).toBe(expected)
  })
})

test('a rate exactly on the tolerance is within on every check', () => {
  const base = { amountReceived: 10000, paidSeparately: 0, labelledInterest: undefined }
  expect(check({ ...base, totalRepayment: 11201, labelledFees: 1201 }).checks?.effective).toBe('within')
  expect(check({ ...base, totalRepayment: 10601, labelledFees: undefined, labelledInterest: 601 }).checks?.nominal).toBe('within')
})

test('a blank "paid separately" is marked as assumed to be zero', () => {
  expect(check().separateFeesAssumedZero).toBe(true)
  expect(check({ paidSeparately: 0 }).separateFeesAssumedZero).toBe(false)
})

test('the 31-day installment trap is caught, unless a late first payment makes the loan longer than four months', () => {
  const trap = (daysToFirstPayment: number) => check({
    amountReceived: 10000, repaymentType: 'equal', installmentAmount: 3500, installmentCount: 4,
    daysBetweenInstallments: 31, daysToFirstPayment, labelledFees: undefined, labelledInterest: undefined,
  }).verdict
  expect(trap(31)).toBe('over-cap')
  expect(trap(34)).toBe('caps-may-not-apply') // The last payment is on day 127.
})

describe('charges the offer does not label', () => {
  test('are not taken as fees just because interest is labelled', () => {
    const result = check({ amountReceived: 10000, totalRepayment: 10800, labelledFees: undefined, labelledInterest: 500 })
    expect(result.rates?.nominalHigh).toBeCloseTo(0.08, 9)
    expect(result.verdict).toBe('may-be-over-cap')
  })
  test('are not taken as fees just because they were paid separately', () => {
    const result = check({ amountReceived: 10000, paidSeparately: 1000, totalRepayment: 10000, labelledFees: undefined, labelledInterest: undefined })
    expect(result.rates?.nominalHigh).toBeCloseTo(0.1, 9)
    expect(result.verdict).toBe('may-be-over-cap')
  })
})

test('a rate stated for the whole term uses the full installment schedule', () => {
  // 20% over 120 days is 5% a month
  const result = check({
    repaymentType: 'equal', installmentAmount: 2800, installmentCount: 4, daysBetweenInstallments: 30, daysToFirstPayment: 30,
    labelledInterest: undefined, statedRate: { value: 0.2, kind: 'nominal', period: 'term' },
  })
  expect(result.rates?.statedNominalMonthly).toBeCloseTo(0.05, 9)
})
test('a centavo of rounding is never shown as a negative cost', () => {
  expect(check({
    amountReceived: 10000, repaymentType: 'equal', installmentAmount: 3333.33, installmentCount: 3,
    daysBetweenInstallments: 30, daysToFirstPayment: 30, labelledFees: undefined, labelledInterest: undefined,
  }).cost).toBe(0)
})

describe('terms that contradict each other', () => {
  const missing = (changes: Partial<LoanOffer>) => checkLoan({ ...fair, ...changes })
  test('a fee with no trace in the cash received has to be explained first', () => {
    const offer = { amountReceived: 10000, totalRepayment: 11100, labelledFees: 1000, labelledInterest: undefined }
    expect(missing(offer)).toEqual({ status: 'needs-answers', missing: ['paidSeparately'] })
    // Added to the repayment: a real answer of zero.
    expect(check({ ...offer, paidSeparately: 0 }).verdict).toBe('within-caps')
    // Paid from the borrower's own pocket: 2,100 / 9,000
    expect(check({ ...offer, paidSeparately: 1000 }).rates?.effectiveStraight).toBeCloseTo(0.233333, 6)
  })
  test('a stated rate on a loan that costs nothing is reported, not passed', () => {
    const offer = { amountReceived: 10000, totalRepayment: 10000, labelledFees: undefined, labelledInterest: undefined }
    expect(missing({ ...offer, statedRate: { value: 0.2, kind: 'not-clear', period: 'month' } }))
      .toMatchObject({ status: 'invalid' })
    expect(check({ ...offer, statedRate: { value: 0, kind: 'nominal', period: 'month' } }).verdict).toBe('within-caps')
  })
  test.each([
    ['effective', 0.15, 'month'], ['not-clear', 0.01, 'day'], ['not-clear', 0.3, 'term'],
  ] as const)('a stated %s rate of %d per %s above every cap blocks a pass', (kind, value, period) => {
    const result = check({ statedRate: { value, kind, period } })
    expect(result.checks?.effective).toBe('unclear')
    expect(result.verdict).toBe('may-be-over-cap')
  })
  test('a yearly effective rate gets the benefit of compounding', () => {
    // 180% a year is 15% a month straight, but 2.8^(1/12) - 1 = 8.96% compounded
    expect(check({ statedRate: { value: 1.8, kind: 'effective', period: 'year' } }).verdict).toBe('within-caps')
  })
  test('a real over-cap rate stays over whatever the offer states', () => {
    expect(check({ totalRepayment: 11300, statedRate: { value: 0.2, kind: 'effective', period: 'month' } }).checks?.effective).toBe('over')
  })
})

describe('total cost', () => {
  test('may equal the amount borrowed but not exceed it', () => {
    expect(check({ amountReceived: 10000, paidSeparately: 0, totalRepayment: 20000 }).checks?.totalCost).toBe('within')
    expect(check({ amountReceived: 10000, paidSeparately: 0, totalRepayment: 20002 }).checks?.totalCost).toBe('over')
  })
  test('is measured against the amount borrowed, not the cash received', () => {
    // 5,500 is 55% of 10,000 borrowed but 110% of 5,000 received
    expect(check({ amountReceived: 5000, totalRepayment: 10500, labelledFees: undefined }).checks?.totalCost).toBe('within')
  })
})

describe('verdict order', () => {
  test('all four checks within', () => {
    const result = check()
    expect(result.checks).toMatchObject({ effective: 'within', nominal: 'within', totalCost: 'within', latePenalty: { result: 'within' } })
    expect(result.verdict).toBe('within-caps')
  })
  test('one failed check decides, whatever else passes', () => {
    expect(check({ latePenaltyRate: { value: 0.03, unit: 'day' } }).verdict).toBe('over-cap')
  })
  test('over wins over unclear', () => {
    expect(check({ totalRepayment: 10800, labelledInterest: undefined, latePenaltyRate: { value: 0.03, unit: 'day' } }).verdict).toBe('over-cap')
  })
  test('unclear wins over an unchecked late penalty', () => {
    expect(check({ totalRepayment: 10800, labelledInterest: undefined, latePenaltyRate: undefined }).verdict).toBe('may-be-over-cap')
  })
  test('an unchecked late penalty holds back a full pass', () => {
    expect(check({ latePenaltyRate: undefined }).verdict).toBe('within-caps-so-far')
  })
  test('out of scope gives the cost and the rate but no cap checks', () => {
    const result = check({ amountBorrowed: 50000, amountReceived: 20000, totalRepayment: 60000 })
    expect(result).toMatchObject({ verdict: 'caps-may-not-apply', cost: 40000, checks: null, outOfScope: ['amount-too-large'] })
    expect(result.rates?.effectiveStraight).toBe(2)
  })
  test('not sure about scope still gets a verdict, marked as assumed', () => {
    expect(check({ scopeAnswer: 'not-sure' })).toMatchObject({ verdict: 'within-caps', scopeAssumed: true })
    expect(check().scopeAssumed).toBe(false)
  })
})

describe('uneven payments', () => {
  const uneven: Partial<LoanOffer> = {
    amountReceived: 9500, repaymentType: 'equal', installmentAmount: 2800, installmentCount: 4,
    daysBetweenInstallments: 30, daysToFirstPayment: 7, labelledFees: 500, labelledInterest: undefined,
  }
  test('that are not over give the true cost but no rate', () => {
    const result = check(uneven)
    expect(result).toMatchObject({ verdict: 'rate-not-checked', cost: 1700, rates: null })
    expect(result.checks).toMatchObject({ effective: 'not-checked', nominal: 'not-checked', totalCost: 'within' })
  })
  test('come before an unclear late penalty', () => {
    const result = check({ ...uneven, latePenaltyRate: { value: 0.0015, unit: 'day' } })
    expect(result.checks?.latePenalty.result).toBe('unclear')
    expect(result.verdict).toBe('rate-not-checked')
  })
  test('can still be over on the late penalty or the total cost', () => {
    expect(check({ ...uneven, latePenaltyRate: { value: 0.03, unit: 'day', base: 'overdue' } }).verdict).toBe('over-cap')
    expect(check({ ...uneven, installmentAmount: 5000 }).verdict).toBe('over-cap') // cost 11,000
  })
})

describe('dates that are rounded for the headline rate', () => {
  const installments = (count: number, amount: number, gap: number, first: number, fees: number) => check({
    amountReceived: 10000, paidSeparately: 0, repaymentType: 'equal', installmentCount: count, installmentAmount: amount,
    daysBetweenInstallments: gap, daysToFirstPayment: first, labelledFees: fees, labelledInterest: undefined,
  })
  test('a first payment 3 days early cannot turn 12.53% into a pass', () => {
    const result = installments(4, 3290, 30, 27, 3160)
    expect(result.rates?.effectiveHigh).toBeCloseTo(0.1253, 4)
    expect(result.verdict).toBe('may-be-over-cap')
  })
  test('payments every 4 weeks cannot turn 12.82% into a pass', () => {
    const result = installments(4, 3290, 28, 28, 3160)
    expect(result.rates?.effectiveStraight).toBeCloseTo(0.1197, 4)
    // 11.97% x 30 / 28 = 12.82% straight, or 1.1197^(30/28) - 1 = 12.87% compounded
    expect(result.rates?.effectiveHigh).toBeCloseTo(0.1287, 4)
    expect(result.verdict).toBe('may-be-over-cap')
  })
  test('31-day gaps that pass on real dates are not called over', () => {
    // 12.2% as months, 11.8% on real dates
    expect(installments(4, 3305, 31, 31, 3220).verdict).toBe('may-be-over-cap')
  })
  test('the nominal rate also counts the real dates', () => {
    // 5.9% per 28-day period is 6.32% per 30 days
    const result = installments(2, 5446.7, 28, 28, 0)
    expect(result.rates?.nominalHigh).toBeCloseTo(0.0632, 4)
    expect(result.checks?.nominal).toBe('unclear')
  })
  test('labelled interest just over 6% by rounding alone is not called over', () => {
    // 2,440 is 6.1% a month over 120 days, 5.9% over the real 124
    const result = check({
      amountReceived: 10000, repaymentType: 'equal', installmentCount: 4, installmentAmount: 3110, labelledFees: undefined,
      daysBetweenInstallments: 31, daysToFirstPayment: 31, labelledInterest: 2440,
    })
    expect(result.rates?.nominalLow).toBeCloseTo(0.059032, 6)
    expect(result.checks?.nominal).toBe('unclear')
  })
  test('one installment is checked on its own due date', () => {
    // 1,200 / 10,000 x 30 / 27
    const result = installments(1, 11200, 30, 27, 1200)
    expect(result.rates?.effectiveStraight).toBeCloseTo(0.133333, 6)
    expect(result.verdict).toBe('over-cap')
    // Due in 31 days: 12.4% as one month, 12% over 30 of the 31 days. The two disagree.
    const month = installments(1, 11240, 31, 31, 1240)
    expect(month.rates?.effectiveStraight).toBeCloseTo(0.124, 9)
    expect(month.rates?.effectiveLow).toBeLessThan(0.1201)
    expect(month.checks?.effective).toBe('unclear')
  })
})

test('one installment gives the same rates as a single payment', () => {
  const installment = check({
    repaymentType: 'equal', installmentAmount: 10500, installmentCount: 1,
    daysBetweenInstallments: 30, daysToFirstPayment: 30, totalRepayment: undefined, termDays: undefined,
  })
  expect(installment.rates).toEqual(check().rates)
})

test('28-day gaps are not stretched past the four-month limit', () => {
  const loan = (gap: number, first: number) => checkLoan({
    amountBorrowed: 5000, amountReceived: 3000, repaymentType: 'equal', installmentAmount: 1500, installmentCount: 4,
    daysBetweenInstallments: gap, daysToFirstPayment: first, latePenaltyRate: { value: 0, unit: 'month' }, scopeAnswer: 'yes',
  })
  expect(loan(28, 32)).toMatchObject({ verdict: 'over-cap', outOfScope: [] })
  expect(loan(31, 31)).toMatchObject({ outOfScope: [] })
  expect(loan(30, 34)).toMatchObject({ outOfScope: ['term-too-long'] })
})

describe('a stated interest rate needs no payment schedule', () => {
  const different: Partial<LoanOffer> = {
    amountReceived: 10000, paidSeparately: 0, repaymentType: 'different', totalRepayment: 12000, termDays: 60,
    labelledFees: undefined, labelledInterest: undefined,
  }
  const stated = (value: number) => check({ ...different, statedRate: { value, kind: 'nominal', period: 'month' } })
  test('above 6% it is over even with uneven payments', () => {
    expect(stated(0.1)).toMatchObject({ verdict: 'over-cap', checks: { nominal: 'over', effective: 'not-checked' } })
  })
  test('below 6% it proves nothing about uneven payments', () => {
    expect(stated(0.05)).toMatchObject({ verdict: 'rate-not-checked', checks: { nominal: 'not-checked' } })
  })
})

describe('one payment due in a calendar month', () => {
  const single = (days: number, interest: number, fees: number) => check({
    amountReceived: 10000, paidSeparately: 0, totalRepayment: 10000 + interest + fees, termDays: days,
    labelledInterest: interest, labelledFees: fees,
  })
  test('6% for a 28-day month is unclear, not over', () => {
    expect(single(28, 600, 0).checks?.nominal).toBe('unclear')
    expect(single(28, 602, 0).checks?.nominal).toBe('over')
  })
  test('6.2% for a 31-day month is unclear, not a pass', () => {
    expect(single(31, 620, 0).checks?.nominal).toBe('unclear')
  })
  test('the rate with fees is treated the same way', () => {
    expect(single(28, 500, 700).checks?.effective).toBe('unclear')
    expect(single(31, 500, 730).checks?.effective).toBe('unclear')
    expect(single(30, 500, 700).checks?.effective).toBe('within')
  })
  test('one installment gives the same answer', () => {
    const one = check({
      amountReceived: 10000, paidSeparately: 0, repaymentType: 'equal', installmentAmount: 10600, installmentCount: 1,
      daysBetweenInstallments: 30, daysToFirstPayment: 28, labelledInterest: 600, labelledFees: 0,
    })
    expect(one.checks?.nominal).toBe('unclear')
  })
})

test('the total cost limit has no rounding allowance beyond a centavo', () => {
  const total = (totalRepayment: number) => check({ amountReceived: 10000, paidSeparately: 0, totalRepayment, labelledFees: undefined }).checks?.totalCost
  expect(total(20000)).toBe('within')
  expect(total(20001)).toBe('over')
})

describe('payments on odd dates', () => {
  const odd = (count: number, amount: number, gap: number, first: number, changes: Partial<LoanOffer> = {}) => check({
    amountBorrowed: 10000, amountReceived: 10000, paidSeparately: 0, repaymentType: 'equal', installmentCount: count, installmentAmount: amount,
    daysBetweenInstallments: gap, daysToFirstPayment: first, labelledFees: undefined, labelledInterest: undefined, ...changes,
  })
  test('a rate over the limit on the real dates is over', () => {
    const result = odd(3, 2500, 7, 8, { amountBorrowed: 5000, amountReceived: 5000 })
    expect(result).toMatchObject({ verdict: 'over-cap', checks: { effective: 'over', nominal: 'not-checked' } })
    expect(result.rates?.effectiveStraight).toBeCloseTo(0.92339, 4)
    expect(odd(4, 1500, 15, 17, { amountBorrowed: 5000, amountReceived: 5000 }).checks?.effective).toBe('over')
  })
  test('a rate that is not over is never a pass', () => {
    expect(odd(3, 3400, 30, 40)).toMatchObject({ verdict: 'rate-not-checked', rates: null, checks: { effective: 'not-checked', nominal: 'not-checked' } })
  })
  test('a rate over in only one way of counting is not called over', () => {
    // First payment after 59 days: over 12% on those days, under it as two months.
    const result = odd(2, 6143, 30, 59)
    expect(result).toMatchObject({ verdict: 'rate-not-checked', rates: null })
  })
  test('interest called interest is over whatever the dates', () => {
    // 2,600 on 10,000 over 100 days
    expect(odd(3, 4200, 30, 40, { labelledInterest: 2600 })).toMatchObject({ verdict: 'over-cap', checks: { nominal: 'over' } })
  })
  test('a stated effective rate over the limit is not hidden', () => {
    const result = odd(3, 3600, 30, 40, { amountReceived: 9500, statedRate: { value: 0.2, kind: 'effective', period: 'month' } })
    expect(result).toMatchObject({ verdict: 'may-be-over-cap', checks: { effective: 'unclear' } })
  })
})

describe('payments of different sizes', () => {
  const different = (totalRepayment: number, termDays: number, changes: Partial<LoanOffer> = {}) => check({
    amountReceived: 10000, paidSeparately: 0, repaymentType: 'different', totalRepayment, termDays, labelledFees: undefined, labelledInterest: undefined, ...changes,
  })
  test('are over when even one payment on the last day would be', () => {
    const result = different(14000, 60)
    expect(result).toMatchObject({ verdict: 'over-cap', rates: null, checks: { effective: 'over' } })
    expect(result.effectiveAtLeast).toBeCloseTo(0.1832, 4) // 1.4^(1/2) - 1, below 40% / 2
  })
  test('are not checked when that would not be', () => {
    expect(different(11200, 30)).toMatchObject({ verdict: 'rate-not-checked', checks: { effective: 'not-checked' } })
    // 12.22% straight, 11.55% compounded
    expect(different(11200, 60, { amountReceived: 9000 }).verdict).toBe('rate-not-checked')
  })
  test('are over on interest that is called interest', () => {
    expect(different(8000, 30, { amountBorrowed: 5000, amountReceived: 4000, labelledInterest: 3000, labelledFees: 1000 }).checks?.nominal).toBe('over')
  })
})

test.each([[0.2, 'unclear'], [0.05, 'within']] as const)('a stated effective rate of %d with no period', (value, expected) => {
  expect(check({ statedRate: { value, kind: 'effective', period: 'not-clear' } }).checks?.effective).toBe(expected)
})

describe('the same interest stated per day, week or year', () => {
  const days28 = (interest: number, statedRate?: LoanOffer['statedRate']) =>
    check({ amountReceived: 10000, paidSeparately: 0, totalRepayment: 10000 + interest, termDays: 28, labelledInterest: interest, labelledFees: undefined, statedRate }).checks?.nominal
  test.each([[600, 0.015, 'week'], [588, 0.0021, 'day'], [575.34, 0.75, 'year']] as const)('%d pesos as %d a %s', (interest, value, period) => {
    expect(days28(interest)).toBe('unclear')
    expect(days28(interest, { value, kind: 'nominal', period })).toBe('unclear')
  })
  test('6% for a whole loan of 28 days may be 6.43% a month, even when the pesos are lower', () => {
    expect(days28(500, { value: 0.06, kind: 'nominal', period: 'term' })).toBe('unclear')
    expect(days28(500, { value: 0.056, kind: 'nominal', period: 'term' })).toBe('within')
  })
  test('is still over when every reading is', () => {
    expect(days28(640, { value: 0.016, kind: 'nominal', period: 'week' })).toBe('over')
  })
})

describe('interest rounded to a whole peso', () => {
  const rounded = (interest: number, changes: Partial<LoanOffer> = {}) => check({
    amountBorrowed: 1025, amountReceived: 1025, paidSeparately: 0, totalRepayment: 1025 + interest, labelledFees: undefined, labelledInterest: interest,
    statedRate: { value: 0.06, kind: 'nominal', period: 'month' }, ...changes,
  }).checks?.nominal
  test('is not over when the offer states the rate behind it', () => {
    // 6% of 1,025 is 61.50
    expect(rounded(62)).toBe('within')
    expect(rounded(62, { labelledInterest: undefined })).toBe('within')
  })
  test('is over without that rate, or by more than rounding', () => {
    expect(rounded(62, { statedRate: undefined })).toBe('over')
    expect(rounded(63)).toBe('over')
    expect(rounded(61.9)).toBe('over')
    expect(rounded(62, { statedRate: { value: 0.05, kind: 'nominal', period: 'month' } })).toBe('over')
  })
  test.each([[0.002, 'day'], [0.014, 'week'], [0.72, 'year'], [0.73, 'year'], [0.06, 'term']] as const)('is not over when the rate is stated as %d per %s', (value, period) => {
    expect(rounded(62, { statedRate: { value, kind: 'nominal', period } })).toBe('within')
    expect(rounded(63, { statedRate: { value, kind: 'nominal', period } })).toBe('over')
  })
  const three = (amountBorrowed: number, installmentAmount: number, daysToFirstPayment: number, labelledInterest: number) => check({
    amountBorrowed, amountReceived: amountBorrowed, paidSeparately: 0, repaymentType: 'equal', installmentAmount, installmentCount: 3,
    daysBetweenInstallments: 30, daysToFirstPayment, labelledFees: undefined, labelledInterest, statedRate: { value: 0.06, kind: 'nominal', period: 'month' },
  }).checks?.nominal
  test('is not over when the interest is charged for the real days', () => {
    expect(three(525, 207.67, 33, 98)).toBe('unclear') // 6% a month for 93 days is 97.65
    expect(three(1025, 413.67, 45, 216)).toBe('not-checked') // 215.25 for 105 days
    expect(three(1025, 414.33, 45, 218)).toBe('over')
  })
  test('is no pass when a longer way to count the days also comes to these pesos', () => {
    // 6% of 100 is 6 for a month and 5.60 for 28 days. 6 pesos for 28 days is 6.43%.
    expect(rounded(6, { amountBorrowed: 100, amountReceived: 100, totalRepayment: 106, termDays: 28 })).toBe('unclear')
  })
})

test.each([[0.0025, 'day'], [0.0175, 'week'], [0.9125, 'year']] as const)('%d per %s is over 6 percent a month, however early the first payment is', (value, period) => {
  const early = (daysToFirstPayment: number) => check({
    amountReceived: 10000, paidSeparately: 0, repaymentType: 'equal', installmentAmount: 5562.5, installmentCount: 2, daysBetweenInstallments: 30,
    daysToFirstPayment, labelledFees: undefined, labelledInterest: 1125, statedRate: { value, kind: 'nominal', period },
  }).checks?.nominal
  expect(early(15)).toBe('over')
  expect(early(1)).toBe('over')
})

test('rounding each payment to a centavo does not break the total cost limit', () => {
  const total = (installmentAmount: number) => check({
    amountReceived: 10000, paidSeparately: 0, repaymentType: 'equal', installmentAmount, installmentCount: 3,
    daysBetweenInstallments: 30, daysToFirstPayment: 60, labelledFees: undefined, labelledInterest: undefined,
  }).checks?.totalCost
  expect(total(6666.67)).toBe('within')
  expect(total(6666.68)).toBe('over')
})
