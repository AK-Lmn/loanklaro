import { describe, expect, test } from 'vitest'
import { compoundedMonthly, periodRate, straightMonthly } from './rates'

describe('periodRate', () => {
  test('a single payment costs its extra pesos divided by the cash received', () => {
    // 1,900 / 3,100
    expect(periodRate(3100, 5000, 1)).toBeCloseTo(0.612903, 6)
  })

  test('installments count the principal already paid back', () => {
    // 10,000 = 3,500/1.1496 + 3,500/1.1496^2 + 3,500/1.1496^3 + 3,500/1.1496^4
    expect(periodRate(10000, 3500, 4)).toBeCloseTo(0.1496, 4)
  })

  test('two payments match the hand-solved quadratic', () => {
    // 100 = 60/x + 60/x^2 gives x = (60 + sqrt(27600)) / 200
    expect(periodRate(100, 60, 2)).toBeCloseTo(0.130662, 6)
  })

  test('repaying exactly what was received costs nothing', () => {
    expect(periodRate(9000, 3000, 3)).toBe(0)
  })

  test('a centavo of rounding below the cash received is not a negative rate', () => {
    expect(periodRate(10000, 3333.33, 3)).toBe(0)
  })

  test('a first payment before a full period raises the rate', () => {
    // One payment of 121 on 100 after half a period: 1.21^2 - 1
    expect(periodRate(100, 121, 1, 0.5)).toBeCloseTo(0.4641, 6)
    // The same payment after two periods: 1.21^0.5 - 1
    expect(periodRate(100, 121, 1, 2)).toBeCloseTo(0.1, 6)
  })

  test('installments with an early first payment discount from the real dates', () => {
    // At 21% per period, first payment at half a period:
    // 100/1.21^0.5 + 100/1.21^1.5 = 90.909091 + 75.131480
    expect(periodRate(166.040571, 100, 2, 0.5)).toBeCloseTo(0.21, 6)
  })

  test('an extreme short loan still solves', () => {
    // 1 = 100/x + 100/x^2 gives x = 50 + sqrt(2600)
    expect(periodRate(1, 100, 2)).toBeCloseTo(99.990195, 5)
  })
})

describe('scaling a period rate to 30 days', () => {
  test('straight scaling reproduces the SEC figure for the Pinoy Peso case', () => {
    expect(straightMonthly(0.6129032, 7)).toBeCloseTo(2.6267, 4)
  })

  test('compounding is higher than straight for terms under a month', () => {
    // 1.027383^(30/7) - 1
    expect(compoundedMonthly(0.0273834, 7)).toBeCloseTo(0.1227, 4)
  })

  test('compounding is lower than straight for terms over a month', () => {
    // sqrt(1.2444444) - 1
    expect(compoundedMonthly(0.2444444, 60)).toBeCloseTo(0.115547, 5)
  })
})
