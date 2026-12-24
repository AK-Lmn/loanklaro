import { describe, expect, test } from 'vitest'
import { emptyForm, type FormValues } from './form'
import type { Sources } from './paste/fill-form'
import { answeredRows, checkedRows, paymentRows, readRows, rowsFor, rowValue } from './rows'
import { TEXT } from './text'

const filled: FormValues = { ...emptyForm, amountBorrowed: '5,000', amountReceived: '3,100', totalRepayment: '5,000', termDays: '7' }

describe('the rows shown after an offer is read', () => {
  test('are what was found, in reading order', () => {
    expect(readRows(filled, { lateStated: { note: { id: 'notInText' } }, paidSeparately: { note: { id: 'feesNotInText' } } }))
      .toEqual({ rows: ['amountBorrowed', 'amountReceived', 'totalRepayment', 'termDays'], missing: [] })
  })
  test('the loan amount and the cash are always there, as boxes to fill when blank', () => {
    expect(readRows({ ...emptyForm, totalRepayment: '9,200' }, { amountReceived: { note: { id: 'cashNotInText' } } }))
      .toEqual({ rows: ['amountBorrowed', 'amountReceived', 'totalRepayment'], missing: ['amountBorrowed', 'amountReceived'] })
  })
  test('a payment that contradicts the total is a box to fill', () => {
    const sources: Sources = { installmentAmount: { quote: 'P1,000 weekly', note: { id: 'sumConflict', amounts: ['4', '₱1,000', '₱4,000', '₱5,000'] } } }
    expect(readRows(filled, sources)).toMatchObject({ rows: expect.arrayContaining(['installmentAmount']), missing: ['installmentAmount'] })
  })
  test('one payment is not listed twice under two names', () => {
    const once = { ...filled, installmentAmount: '5,000', daysToFirstPayment: '7' }
    expect(readRows(once, {}).rows).toEqual(['amountBorrowed', 'amountReceived', 'totalRepayment', 'termDays'])
    const cases: [Partial<FormValues>, Sources, string][] = [
      [{ installmentCount: '4' }, {}, 'installmentAmount'],
      [{ installmentEvery: '7' }, {}, 'installmentAmount'],
      [{ installmentAmount: '1,250' }, {}, 'installmentAmount'],
      [{ termDays: '' }, {}, 'daysToFirstPayment'],
      [{ daysToFirstPayment: '5' }, {}, 'daysToFirstPayment'],
      [{}, { installmentAmount: { note: { id: 'notClear' } } }, 'installmentAmount'],
    ]
    for (const [changes, sources, row] of cases) expect(readRows({ ...once, ...changes }, sources).rows).toContain(row)
  })
  test('separate fees we could not add up are asked for, but extension fees are not', () => {
    expect(readRows(filled, { paidSeparately: { quote: 'P100 fee / P100 fee', note: { id: 'listedTwice' } } }).missing).toEqual(['paidSeparately'])
    const extend = readRows(filled, { paidSeparately: { quote: 'P500 to extend', note: { id: 'forExtending' } } })
    expect(extend.rows).toContain('paidSeparately')
    expect(extend.missing).toEqual([])
  })
  test('a number the AI gave that is not in the text is shown, never dropped', () => {
    expect(readRows(filled, { labelledFees: { note: { id: 'noMatch', amounts: ['300'] } } }).rows).toContain('labelledFees')
  })
  test('a late penalty in any of its boxes is one row', () => {
    expect(readRows({ ...filled, lateStated: 'yes', lateRate: '3', latePerDay: '50' }, { lateRate: { quote: '3% daily' } }).rows.filter((row) => row === 'late')).toHaveLength(1)
  })
})

test('the payment answers depend on how it is paid', () => {
  expect(paymentRows('')).toEqual([])
  expect(paymentRows('one')).toEqual(['totalRepayment', 'termDays'])
  expect(paymentRows('equal')).toEqual(['installmentAmount', 'installmentCount', 'installmentEvery', 'daysToFirstPayment'])
})

test('beside a result, only the answers it used are listed', () => {
  expect(answeredRows({ ...filled, repaymentType: 'one', installmentCount: '4', lender: 'company', lateStated: 'not-stated' }))
    .toEqual(['amountBorrowed', 'amountReceived', 'totalRepayment', 'termDays', 'repaymentType', 'lender'])
  expect(answeredRows({ ...filled, repaymentType: 'one', lender: 'company', paidSeparately: '0', lateStated: 'none' })).toEqual(expect.arrayContaining(['paidSeparately', 'late']))
})

describe('an answer in words', () => {
  const say = (row: Parameters<typeof rowValue>[0], changes: Partial<FormValues>, lang: 'en' | 'fil' = 'en') => rowValue(row, { ...emptyForm, ...changes }, TEXT[lang])
  test.each([
    ['amountBorrowed', { amountBorrowed: '5000' }, '₱5,000', '₱5,000'],
    ['amountBorrowed', { amountBorrowed: 'five' }, 'five', 'five'],
    ['termDays', { termDays: '1' }, '1 day', '1 araw'],
    ['termDays', { termDays: '30 days' }, '30 days', '30 araw'],
    ['installmentCount', { installmentCount: '4' }, '4', '4'],
    ['installmentEvery', { installmentEvery: '7' }, 'Every week', 'Linggo-linggo'],
    ['installmentEvery', { installmentEvery: 'other', customGap: '10' }, 'Every 10 days', 'Tuwing 10 araw'],
    ['installmentEvery', { installmentEvery: 'other', customGap: '10 days' }, 'Every 10 days', 'Tuwing 10 araw'],
    ['installmentEvery', { installmentEvery: 'other', customGap: '10 araw' }, 'Every 10 days', 'Tuwing 10 araw'],
    ['installmentEvery', { installmentEvery: 'other', customGap: '1' }, 'Every day', 'Araw-araw'],
    ['installmentEvery', { installmentEvery: 'other', customGap: 'ten' }, 'ten', 'ten'],
    ['statedRate', { statedRate: '5', statedPeriod: 'month' }, '5% a month', '5% bawat buwan'],
    ['statedRate', { statedRate: '5%' }, '5%', '5%'],
    ['late', { lateStated: 'none' }, 'None', 'Wala'],
    ['late', { lateStated: 'yes' }, 'Not clear', 'Di malinaw'],
    ['late', { lateStated: 'yes', lateRate: '3', lateUnit: 'day', latePerDay: '50', lateOnce: '100' }, '3% a day, ₱50 a day, ₱100 once', '3% bawat araw, ₱50 bawat araw, ₱100 isang beses'],
    ['late', { repaymentType: 'equal', lateStated: 'yes', lateRate: '4', lateUnit: 'month', lateBase: 'loan' }, '4% a month of the loan amount', '4% bawat buwan ng halagang inutang'],
    ['late', { repaymentType: 'equal', lateStated: 'yes', lateRate: '4', lateUnit: 'month', lateBase: 'overdue' }, '4% a month', '4% bawat buwan'],
    ['late', { lateStated: 'yes', lateRate: '4', lateUnit: 'month', lateBase: 'loan' }, '4% a month of the loan amount', '4% bawat buwan ng halagang inutang'],
    ['repaymentType', { repaymentType: 'one' }, 'One', 'Isa'],
    ['lender', { lender: 'company' }, 'Lending or financing company', 'Lending o financing company'],
    ['labelledFees', {}, 'Not clear', 'Di malinaw'],
  ] as const)('%s %j', (row, changes, en, fil) => {
    expect(say(row, changes)).toBe(en)
    expect(say(row, changes, 'fil')).toBe(fil)
  })
})

test('once the way to pay is chosen, only its own payment rows stay', () => {
  const all = readRows({ ...filled, installmentAmount: '1,250', installmentCount: '4' }, { installmentAmount: { quote: 'up to P1,500', note: { id: 'notExact' } } }).rows
  expect(rowsFor('', all)).toEqual(all)
  expect(rowsFor('one', all)).toEqual(['amountBorrowed', 'amountReceived', 'totalRepayment', 'termDays'])
  // The offer's total stays, to compare with the payments. The days until one payment say nothing here.
  expect(rowsFor('equal', all)).toEqual(['amountBorrowed', 'amountReceived', 'totalRepayment', 'installmentAmount', 'installmentCount'])
})

test('a total typed for one payment does not come back as the total the offer states', () => {
  expect(checkedRows(filled, {})).toEqual(['amountBorrowed', 'amountReceived', 'termDays'])
  expect(checkedRows(filled, { totalRepayment: { quote: 'Total P5,000' } })).toContain('totalRepayment')
})
