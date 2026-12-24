import { describe, expect, test } from 'vitest'
import { checkLatePenalty, lateScenario } from './late'
import type { LoanOffer } from './offer'

const single: LoanOffer = {
  amountBorrowed: 5000, amountReceived: 4850,
  repaymentType: 'one', totalRepayment: 5000, termDays: 30, scopeAnswer: 'yes',
}
const monthly: LoanOffer = {
  amountBorrowed: 10000, amountReceived: 9800,
  repaymentType: 'equal', installmentAmount: 2800, installmentCount: 4,
  daysBetweenInstallments: 30, daysToFirstPayment: 30, scopeAnswer: 'yes',
}

describe('checkLatePenalty', () => {
  test('daily percent and daily pesos add up over a month', () => {
    // 3% x 30 = 90%, plus 1,500 / 5,000 = 30%
    const check = checkLatePenalty({ ...single, latePenaltyRate: { value: 0.03, unit: 'day' }, latePenaltyPesoPerDay: 50 })
    expect(check.result).toBe('over')
    expect(check.monthly?.low).toBeCloseTo(1.2, 9)
  })
  test('5% a month is exactly at the cap', () => {
    expect(checkLatePenalty({ ...single, latePenaltyRate: { value: 0.05, unit: 'month' } }).result).toBe('within')
  })
  test('5.02% a month is over the cap', () => {
    expect(checkLatePenalty({ ...single, latePenaltyRate: { value: 0.0502, unit: 'month' } }).result).toBe('over')
  })
  test('a weekly penalty is scaled to 30 days', () => {
    // 1.4% x 30 / 7 = 6%
    const check = checkLatePenalty({ ...single, latePenaltyRate: { value: 0.014, unit: 'week' } })
    expect(check.monthly?.low).toBeCloseTo(0.06, 9)
    expect(check.result).toBe('over')
  })
  test('a penalty that was not stated is never a pass', () => {
    expect(checkLatePenalty(single)).toEqual({ result: 'not-checked', reason: 'not-stated', monthly: null })
  })
  test('a stated zero penalty passes', () => {
    expect(checkLatePenalty({ ...single, latePenaltyRate: { value: 0, unit: 'month' } }).result).toBe('within')
  })
  test('a penalty that cannot be converted is never a pass', () => {
    expect(checkLatePenalty({ ...single, latePenaltyUnclear: true }))
      .toEqual({ result: 'not-checked', reason: 'cannot-convert', monthly: null })
    expect(checkLatePenalty({ ...single, latePenaltyUnclear: true, latePenaltyPesoOnce: 100 }).result).toBe('not-checked')
  })
  test('the readable part alone can already be over', () => {
    expect(checkLatePenalty({ ...single, latePenaltyUnclear: true, latePenaltyPesoOnce: 300 }).result).toBe('over')
  })
  test('a percentage of the whole loan is measured against one payment', () => {
    // 0.15% x 30 x 10,000 = 450, over 2,800
    const check = checkLatePenalty({ ...monthly, latePenaltyRate: { value: 0.0015, unit: 'day', base: 'loan' } })
    expect(check.result).toBe('over')
    expect(check.monthly?.low).toBeCloseTo(0.160714, 6)
  })
  test('installments with no stated base are unclear when the two readings disagree', () => {
    const check = checkLatePenalty({ ...monthly, latePenaltyRate: { value: 0.0015, unit: 'day' } })
    expect(check).toMatchObject({ result: 'unclear', reason: 'base-not-stated' })
    expect(check.monthly?.low).toBeCloseTo(0.045, 9)
    expect(check.monthly?.high).toBeCloseTo(0.160714, 6)
  })
  test('a penalty over on both readings is over without knowing the base', () => {
    expect(checkLatePenalty({ ...monthly, latePenaltyRate: { value: 0.03, unit: 'day' } }).result).toBe('over')
  })
  test('a single payment with no stated base uses the overdue payment', () => {
    // On the 10,000 borrowed this would read 4.78% and look unclear.
    const offer: LoanOffer = { ...single, amountBorrowed: 10000, amountReceived: 9800, totalRepayment: 10500 }
    expect(checkLatePenalty({ ...offer, latePenaltyRate: { value: 0.0502, unit: 'month' } }).result).toBe('over')
  })
  test('for different payments only an over result counts', () => {
    const different: LoanOffer = { ...single, repaymentType: 'different' }
    expect(checkLatePenalty({ ...different, latePenaltyRate: { value: 0.03, unit: 'day' } }).result).toBe('over')
    expect(checkLatePenalty({ ...different, latePenaltyRate: { value: 0.05, unit: 'month' } }))
      .toMatchObject({ result: 'not-checked', reason: 'different-payments' })
    // No penalty is no penalty, whatever the payments are.
    expect(checkLatePenalty({ ...different, latePenaltyRate: { value: 0, unit: 'month' } }).result).toBe('within')
  })
})

describe('lateScenario', () => {
  test('ten days late on the late trap sample', () => {
    const scenario = lateScenario(
      { ...single, latePenaltyRate: { value: 0.03, unit: 'day' }, latePenaltyPesoPerDay: 50 }, 10)
    expect(scenario?.lateCost).toBeCloseTo(2000, 6)
    expect(scenario?.capFullMonth).toBeCloseTo(250, 6)
    expect(scenario?.capProrated).toBeCloseTo(83.33, 2)
    expect(scenario?.totalCost).toBeCloseTo(2150, 6) // 150 + 2,000
    expect(scenario?.overTotalCostCap).toBe(false)
  })
  test('enough days late pushes the total past the amount borrowed', () => {
    // 150 + 200 x 25 = 5,150 on 5,000
    expect(lateScenario(
      { ...single, latePenaltyRate: { value: 0.03, unit: 'day' }, latePenaltyPesoPerDay: 50 }, 25)?.overTotalCostCap).toBe(true)
  })
  test('no scenario when the penalty or the overdue payment is unknown', () => {
    expect(lateScenario(single, 10)).toBeNull()
    expect(lateScenario({ ...single, repaymentType: 'different', latePenaltyPesoPerDay: 50 }, 10)).toBeNull()
  })
  test('a penalty on the whole loan is charged on the amount borrowed', () => {
    const scenario = lateScenario({ ...monthly, latePenaltyRate: { value: 0.0015, unit: 'day', base: 'loan' } }, 10)
    expect(scenario?.lateCost).toBeCloseTo(150, 6) // 0.15% x 10 x 10,000
    expect(scenario?.baseAssumed).toBe(false)
  })
  test('a penalty that is only partly readable is marked as partial', () => {
    expect(lateScenario({ ...single, latePenaltyPesoOnce: 100, latePenaltyUnclear: true }, 10)?.partial).toBe(true)
    expect(lateScenario({ ...single, latePenaltyPesoOnce: 100 }, 10)?.partial).toBe(false)
  })
  test('no scenario for incomplete terms, impossible terms or impossible days', () => {
    const offer: LoanOffer = { ...single, latePenaltyPesoPerDay: 50 }
    expect(lateScenario({ ...offer, totalRepayment: undefined }, 10)).toBeNull()
    expect(lateScenario({ ...offer, amountReceived: 9000 }, 10)).toBeNull()
    expect(lateScenario({ ...offer, latePenaltyRate: null }, 10)?.lateCost).toBe(500)
    for (const days of [-1, NaN, Infinity]) expect(lateScenario(offer, days)).toBeNull()
  })
  test('an unstated base uses the overdue payment and says so', () => {
    const scenario = lateScenario({ ...monthly, latePenaltyRate: { value: 0.0015, unit: 'day' } }, 10)
    expect(scenario?.lateCost).toBeCloseTo(42, 6) // 0.15% x 10 x 2,800
    expect(scenario?.baseAssumed).toBe(true)
    expect(lateScenario({ ...single, latePenaltyRate: { value: 0.03, unit: 'day' } }, 10)?.baseAssumed).toBe(true)
    expect(lateScenario({ ...single, latePenaltyPesoPerDay: 50 }, 10)?.baseAssumed).toBe(false)
  })
})
