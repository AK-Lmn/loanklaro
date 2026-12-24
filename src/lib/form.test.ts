import { describe, expect, test } from 'vitest'
import { emptyForm, fieldErrors, parseNumber, scopeReasons, toLoanInput, type FormValues } from './form'
import { checkLoan } from './rules/check'
import { TEXT } from './text'

const fair: FormValues = {
  ...emptyForm,
  amountBorrowed: '10,000', amountReceived: '₱9,800', repaymentType: 'one', totalRepayment: '10500', termDays: '30',
  labelledFees: '200', labelledInterest: '500',
  lateStated: 'yes', lateRate: '5', lateUnit: 'month', lender: 'company',
}

describe('parseNumber', () => {
  test.each([
    ['10,000', 'pesos', 10000], ['₱ 9,800.50', 'pesos', 9800.5], ['P5,000', 'pesos', 5000], ['PHP 1,200', 'pesos', 1200],
    [' 0 ', 'pesos', 0], ['3%', 'percent', 3], ['0.15 %', 'percent', 0.15], ['30', 'days', 30], ['30 days', 'days', 30],
    ['1 day', 'days', 1], ['30 araw', 'days', 30], ['4', 'count', 4],
  ] as const)('reads %j as %s', (text, unit, expected) => expect(parseNumber(text, unit)).toBe(expected))
  test.each([['1%', 'pesos'], ['₱50', 'percent'], ['₱30', 'days'], ['30%', 'days'], ['4 days', 'count'], ['5 days', 'pesos'],
    ['Php.50', 'pesos'], ['P.500', 'pesos'], ['₱.500', 'pesos'], ['.50', 'pesos'], ['1.500', 'pesos'], ['50.000', 'pesos']] as const)(
    'refuses %j in a box for %s', (text, unit) => expect(parseNumber(text, unit)).toBeNaN(),
  )
  test('a blank is not a zero', () => {
    expect(parseNumber('', 'pesos')).toBeUndefined()
    expect(parseNumber('  ', 'pesos')).toBeUndefined()
  })
  test.each(['abc', '5k', '1.2.3', '10 000 or so', '-', '₱', '1e3', '1,5', '10,00'])('does not guess at %j', (text) => {
    expect(parseNumber(text, 'pesos')).toBeNaN()
  })
})

describe('toLoanInput', () => {
  test('percentages become fractions', () => {
    expect(toLoanInput(fair).latePenaltyRate).toMatchObject({ value: 0.05, unit: 'month' })
    expect(toLoanInput({ ...fair, statedRate: '1', statedKind: 'nominal', statedPeriod: 'day' }).statedRate)
      .toEqual({ value: 0.01, kind: 'nominal', period: 'day' })
  })
  test('only the fields of the chosen repayment type are sent', () => {
    const input = toLoanInput({
      ...fair, repaymentType: 'equal', installmentAmount: '2800', installmentCount: '4', installmentEvery: '30', daysToFirstPayment: '30',
    })
    expect(input).toMatchObject({ installmentAmount: 2800, installmentCount: 4, daysBetweenInstallments: 30, daysToFirstPayment: 30 })
    expect(input.totalRepayment).toBeUndefined()
    expect(input.termDays).toBeUndefined()
    expect(toLoanInput({ ...fair, installmentCount: '4' }).installmentCount).toBeUndefined()
  })
  test('a custom gap is read from its own field', () => {
    expect(toLoanInput({ ...fair, repaymentType: 'equal', installmentEvery: 'other', customGap: '10' }).daysBetweenInstallments).toBe(10)
  })
  test('an offer that says there is no late penalty counts as a zero penalty', () => {
    expect(checkLoan(toLoanInput({ ...fair, lateStated: 'none', lateRate: '5' }))).toMatchObject({ verdict: 'within-caps' })
  })
  test('an offer that is silent on late payment never gets a full pass', () => {
    for (const lateStated of ['', 'not-stated'] as const) {
      expect(checkLoan(toLoanInput({ ...fair, lateStated }))).toMatchObject({ verdict: 'within-caps-so-far' })
    }
  })
  test('a penalty with no amounts filled in is unreadable, not missing', () => {
    expect(checkLoan(toLoanInput({ ...fair, lateRate: '' })))
      .toMatchObject({ checks: { latePenalty: { result: 'not-checked', reason: 'cannot-convert' } } })
  })
  test('the penalty base is only sent when it changes the answer', () => {
    expect(toLoanInput({ ...fair, lateBase: 'loan' }).latePenaltyRate).toMatchObject({ base: 'loan' })
    expect(toLoanInput({ ...fair, totalRepayment: '10,000', lateBase: 'loan' }).latePenaltyRate).toMatchObject({ base: undefined })
    expect(toLoanInput({ ...fair, repaymentType: 'different', lateBase: 'loan' }).latePenaltyRate).toMatchObject({ base: undefined })
    expect(toLoanInput({ ...fair, repaymentType: 'equal', lateBase: 'loan' }).latePenaltyRate).toMatchObject({ base: 'loan' })
  })
  test('text that is not a number is passed on as invalid, never dropped', () => {
    expect(checkLoan(toLoanInput({ ...fair, labelledFees: 'two hundred' })))
      .toEqual({ status: 'invalid', problems: [{ code: 'invalid-number', fields: ['labelledFees'] }] })
  })
})

describe('who is lending', () => {
  const scope = (changes: Partial<FormValues>) => toLoanInput({ ...fair, ...changes }).scopeAnswer
  test('a lending company is covered when nothing is ticked', () => expect(scope({ lender: 'company' })).toBe('yes'))
  test.each(['collateral', 'singleUse', 'takenBefore'] as const)('a tick on %s takes it out', (tick) => {
    expect(scope({ lender: 'company', [tick]: 'yes' })).toBe('no')
    expect(scope({ lender: 'not-sure', [tick]: 'yes' })).toBe('no')
  })
  test('not sure stays not sure when nothing is ticked', () => expect(scope({ lender: 'not-sure' })).toBe('not-sure'))
  test('ticks that are not on screen are ignored', () => {
    expect(scope({ lender: '', collateral: 'yes' })).toBeUndefined()
  })
  test('banks, co-ops and people are not covered', () => expect(scope({ lender: 'other' })).toBe('no'))
  test('the reasons are named, in screen order', () => {
    expect(scopeReasons({ ...fair, takenBefore: 'yes', collateral: 'yes' })).toEqual(['collateral', 'takenBefore'])
    expect(scopeReasons({ ...fair, lender: 'other', collateral: 'yes' })).toEqual(['company'])
    expect(scopeReasons({ ...fair, lender: 'not-sure', collateral: 'yes' })).toEqual(['collateral'])
    expect(scopeReasons(fair)).toEqual([])
  })
})

describe('fieldErrors', () => {
  const errorsFor = (values: FormValues) =>
    Object.fromEntries(
      Object.entries(fieldErrors(checkLoan(toLoanInput(values)), values)).map(([box, key]) => [box, TEXT.en.errors[key]]),
    )
  test('an empty form asks for each required answer', () => {
    const errors = errorsFor(emptyForm)
    expect(Object.keys(errors)).toEqual(['amountBorrowed', 'amountReceived', 'repaymentType', 'lender'])
  })
  test('engine fields are mapped to the boxes on screen', () => {
    const installments: FormValues = { ...fair, repaymentType: 'equal', installmentAmount: '2800', installmentCount: '4' }
    expect(Object.keys(errorsFor(installments))).toEqual(['installmentEvery', 'daysToFirstPayment'])
    expect(Object.keys(errorsFor({ ...installments, daysToFirstPayment: '9', installmentEvery: 'other' }))).toEqual(['customGap'])
    expect(Object.keys(errorsFor({ ...fair, lateRate: 'x' }))).toEqual(['lateRate'])
  })
  test('a conflict is reported once, on the box most likely to be wrong', () => {
    const errors = errorsFor({ ...fair, amountReceived: '12000', totalRepayment: '13000' })
    expect(Object.keys(errors)).toEqual(['amountReceived'])
  })
  test('the missing separate payment is explained', () => {
    expect(errorsFor({ ...fair, amountReceived: '10000', totalRepayment: '11000' }).paidSeparately).toMatch(/fee/i)
  })
  test('bad text is still reported while another answer is missing', () => {
    const errors = errorsFor({ ...fair, amountBorrowed: '', labelledFees: 'x', lateRate: '₱5' })
    expect(Object.keys(errors)).toEqual(['amountBorrowed', 'lateRate', 'labelledFees'])
  })
  test('errors come in the order the boxes appear on screen', () => {
    expect(Object.keys(errorsFor({ ...fair, labelledFees: 'x', lateRate: 'x' }))).toEqual(['lateRate', 'labelledFees'])
  })
  test('the example in a message suits the box', () => {
    const errors = errorsFor({ ...fair, termDays: 'soon', lateRate: 'x', totalRepayment: 'x' })
    expect(errors.termDays).toMatch(/days/)
    expect(errors.lateRate).toMatch(/percentage/)
    expect(errors.totalRepayment).toMatch(/pesos/)
  })
  test('a percentage in a peso box is refused, never read as pesos', () => {
    expect(Object.keys(errorsFor({ ...fair, latePerDay: '1%', lateOnce: '20%', paidSeparately: '15%' })))
      .toEqual(['paidSeparately', 'latePerDay', 'lateOnce'])
  })
  test('labels above the cost are reported on the box that was filled in', () => {
    expect(Object.keys(errorsFor({ ...fair, labelledFees: '', labelledInterest: '5000' }))).toEqual(['labelledInterest'])
  })
  test('a period or base with no percentage asks for the percentage', () => {
    const installments: FormValues = {
      ...fair, repaymentType: 'equal', installmentAmount: '2800', installmentCount: '4', installmentEvery: '30', daysToFirstPayment: '30', labelledInterest: '',
    }
    expect(errorsFor({ ...fair, lateRate: '', lateUnit: 'day', lateOnce: '50' }).lateRate).toMatch(/percentage/)
    expect(errorsFor({ ...installments, lateRate: '', lateUnit: '', lateBase: 'loan', lateOnce: '50' }).lateRate).toMatch(/percentage/)
    expect(errorsFor({ ...fair, lateRate: '', lateUnit: '', lateOnce: '50' })).toEqual({})
    expect(errorsFor({ ...fair, statedPeriod: 'day' }).statedRate).toMatch(/percentage/)
    expect(errorsFor({ ...fair, statedKind: 'nominal' }).statedRate).toMatch(/percentage/)
  })
  test('an answer that is no longer on screen asks for nothing', () => {
    expect(errorsFor({ ...fair, lateStated: 'none', lateRate: '', lateUnit: 'day' })).toEqual({})
    // With the same amount to pay back as borrowed, the form does not ask what the percentage applies to.
    const same: Partial<FormValues> = { amountReceived: '9500', totalRepayment: '10000', labelledInterest: '', labelledFees: '' }
    expect(errorsFor({ ...fair, ...same, lateRate: '', lateUnit: '', lateBase: 'loan', lateOnce: '50' })).toEqual({})
  })
  test('one payment that names the base needs the percentage too', () => {
    expect(errorsFor({ ...fair, lateRate: '', lateUnit: '', lateBase: 'overdue', latePerDay: '10' }).lateRate).toMatch(/percentage/)
  })
  test('the engine never passes a penalty whose percentage is missing', () => {
    expect(checkLoan(toLoanInput({ ...fair, lateRate: '', lateUnit: 'day', lateOnce: '50' })))
      .toMatchObject({ verdict: 'within-caps-so-far' })
  })
  test('the advice for separate fees always leads to a valid form', () => {
    expect(errorsFor({ ...fair, amountReceived: '10000', totalRepayment: '10700', paidSeparately: '200 pesos' }).paidSeparately)
      .toMatch(/Enter 0 if there is none/)
  })
  test('a checked loan has no errors', () => {
    expect(errorsFor(fair)).toEqual({})
  })
})
