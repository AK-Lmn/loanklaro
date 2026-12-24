import { describe, expect, test } from 'vitest'
import { emptyForm } from '../form'
import { afterEdit } from './after-edit'
import type { Sources } from './fill-form'

const pasted = { ...emptyForm, amountBorrowed: '10,000', amountReceived: '9,500', labelledFees: '500', totalRepayment: '11,000' }
const sources: Sources = {
  amountBorrowed: { quote: 'Loan ₱10,000' },
  amountReceived: { quote: '5% fee', note: { id: 'lessDeducted', amounts: ['₱10,000', '₱500'] }, workedOut: true },
  labelledFees: { quote: '5% fee', workedOut: true },
  installmentAmount: { quote: '4 x 1,500', note: { id: 'sumConflict' } },
  termDays: { note: { id: 'notInText' } },
}

describe('changing an answer', () => {
  test('drops its note and keeps the words of the offer', () => {
    const next = afterEdit({ values: pasted, sources }, 'amountReceived', '9,000')
    expect(next.values.amountReceived).toBe('9,000')
    expect(next.sources.amountReceived).toEqual({ quote: '5% fee' })
  })
  test('removes a source that has nothing left to say', () => {
    expect(afterEdit({ values: pasted, sources }, 'termDays', '30').sources).not.toHaveProperty('termDays')
  })
  test('of the loan amount clears what was worked out from it', () => {
    const next = afterEdit({ values: pasted, sources }, 'amountBorrowed', '20,000')
    expect(next.values).toMatchObject({ amountBorrowed: '20,000', amountReceived: '', labelledFees: '', totalRepayment: '11,000' })
    expect(next.sources.amountReceived).toEqual({ quote: '5% fee', note: { id: 'loanChanged' } })
  })
  test('of the payment count drops the old "do not add up" note', () => {
    expect(afterEdit({ values: pasted, sources }, 'installmentCount', '3').sources.installmentAmount).toEqual({ quote: '4 x 1,500' })
  })
  test('keeps an amount the borrower already corrected', () => {
    const corrected = afterEdit({ values: pasted, sources }, 'amountReceived', '9,000')
    expect(afterEdit(corrected, 'amountBorrowed', '20,000').values.amountReceived).toBe('9,000')
  })
})

describe('correcting a fee or interest', () => {
  const less: Sources = { amountReceived: { quote: '5% fee', note: { id: 'lessDeducted', amounts: ['₱10,000', '₱500'] }, workedOut: true } }
  const plus: Sources = { totalRepayment: { quote: '₱500 interest', note: { id: 'plusAdded', amounts: ['₱10,000', '₱500'] }, workedOut: true } }
  test('clears the sums we made from it', () => {
    const cash = afterEdit({ values: pasted, sources: { ...less, labelledFees: { quote: '5% fee', wasRead: true } } }, 'labelledFees', '1,900')
    expect(cash.values).toMatchObject({ amountReceived: '', totalRepayment: '11,000' })
    expect(cash.sources.amountReceived).toEqual({ quote: '5% fee', note: { id: 'feesChanged' } })
    const total = afterEdit({ values: { ...pasted, labelledInterest: '500' }, sources: { ...plus, labelledInterest: { quote: '₱500 interest', wasRead: true } } }, 'labelledInterest', '700')
    expect(total.values).toMatchObject({ totalRepayment: '', amountReceived: '9,500' })
  })
  test('keeps them when it only fills in a blank, and keeps what the offer states itself', () => {
    const uncounted: Sources = { labelledFees: { quote: 'P150 per week', note: { id: 'cannotAdd' } } }
    for (const labelled of [{}, uncounted]) {
      let answers = { values: { ...pasted, labelledFees: '' }, sources: { ...less, ...labelled } }
      for (const typed of ['5', '50', '500', '50', '']) answers = afterEdit(answers, 'labelledFees', typed)
      expect(answers.values.amountReceived).toBe('9,500')
    }
    expect(afterEdit({ values: pasted, sources: { amountReceived: { quote: 'You get ₱9,500' } } }, 'labelledFees', '1,900').values.amountReceived).toBe('9,500')
  })
})

test('the cash stays when it came from "no deductions", not from the fees', () => {
  const sources: Sources = { amountReceived: { quote: 'no deductions', note: { id: 'nothingTakenOff' }, workedOut: true }, labelledFees: { quote: 'fee ₱500', wasRead: true } }
  expect(afterEdit({ values: pasted, sources }, 'labelledFees', '600').values.amountReceived).toBe('9,500')
})
test('words we joined are still known to be joined', () => {
  const sources: Sources = { labelledFees: { quote: '₱300 fee / ₱200 stamp', joined: true } }
  expect(afterEdit({ values: pasted, sources }, 'labelledFees', '600').sources.labelledFees).toEqual({ quote: '₱300 fee / ₱200 stamp', joined: true })
})

test('a read fee is still known to be read after several key presses', () => {
  const sources: Sources = { labelledFees: { quote: '5% fee', wasRead: true } }
  const once = afterEdit({ values: pasted, sources }, 'labelledFees', '1')
  expect(afterEdit(once, 'labelledFees', '19').sources.labelledFees).toEqual({ quote: '5% fee', wasRead: true })
})

test('the advice on a fee for extending stays while it is typed and cleared', () => {
  const sources: Sources = { paidSeparately: { quote: 'P800 to extend', note: { id: 'forExtending' } } }
  expect(afterEdit(afterEdit({ values: pasted, sources }, 'paidSeparately', '800'), 'paidSeparately', '').sources).toEqual(sources)
})
