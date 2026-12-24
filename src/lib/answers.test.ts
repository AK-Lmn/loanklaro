import { describe, expect, test } from 'vitest'
import { checkAnswers, type Answers } from './answers'
import { emptyForm, type FormValues } from './form'
import type { Sources } from './paste/fill-form'
import { readRows } from './rows'

const one: FormValues = { ...emptyForm, amountBorrowed: '5,000', amountReceived: '5,000', repaymentType: 'one', totalRepayment: '5,200', termDays: '30', lender: 'company' }
const equal: FormValues = {
  ...one, repaymentType: 'equal', totalRepayment: '6,000', installmentAmount: '1,500', installmentCount: '4', installmentEvery: '30', daysToFirstPayment: '30',
}
const pasted = (values: FormValues, sources: Sources = {}): Answers => ({ values, sources, rows: readRows(values, sources).rows, isPasted: true })

describe('a separate fee the offer states but we could not add up', () => {
  const fee: Sources = { paidSeparately: { quote: 'collection fee P150 per week', note: { id: 'cannotAdd' } } }
  test('must be entered, because a blank one would be missing from the cost', () => {
    expect(checkAnswers(pasted(one, fee)).errors).toEqual({ paidSeparately: 'needStatedFee' })
    expect(checkAnswers(pasted({ ...one, paidSeparately: '600' }, fee)).errors).toEqual({})
    expect(checkAnswers(pasted({ ...one, paidSeparately: '0' }, fee)).errors).toEqual({})
  })
  test('is not needed when it is only for extending, or when the offer is silent', () => {
    expect(checkAnswers(pasted(one, { paidSeparately: { quote: 'P500 to extend', note: { id: 'forExtending' } } })).errors).toEqual({})
    expect(checkAnswers(pasted(one, { paidSeparately: { note: { id: 'feesNotInText' } } })).errors).toEqual({})
    expect(checkAnswers({ ...pasted(one), isPasted: false }).errors).toEqual({})
  })
  test('is reported together with the other missing answers', () => {
    expect(checkAnswers(pasted({ ...one, lender: '' }, fee)).errors).toEqual({ paidSeparately: 'needStatedFee', lender: 'needLender' })
  })
})

describe('a total shown beside equal payments', () => {
  test('must agree with them', () => {
    expect(checkAnswers(pasted(equal)).errors).toEqual({})
    expect(checkAnswers(pasted({ ...equal, totalRepayment: '9,000' })).errors).toEqual({ repaymentType: 'sumMismatch' })
  })
  test('may be blank, or one payment read as the total', () => {
    expect(checkAnswers(pasted({ ...equal, totalRepayment: '' })).errors).toEqual({})
    expect(checkAnswers(pasted({ ...equal, totalRepayment: '1500' })).errors).toEqual({})
  })
  test('must be a number', () => {
    expect(checkAnswers(pasted({ ...equal, totalRepayment: '6000 or so' })).errors).toEqual({ totalRepayment: 'badPesos' })
  })
  test('is ignored when it is not on screen', () => {
    expect(checkAnswers({ ...pasted({ ...equal, totalRepayment: '9,000' }), rows: [], isPasted: false }).errors).toEqual({})
  })
})
