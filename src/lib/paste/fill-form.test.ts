import { describe, expect, test } from 'vitest'
import { fieldErrors, toLoanInput, type FormValues } from '../form'
import { checkLoan } from '../rules/check'
import type { Charge, ExtractedOffer } from './extracted'
import { en } from '../text/en'
import { readRows } from '../rows'
import { fillForm, noteText } from './fill-form'

const none = { value: '', quote: '' }
const noTime = { ...none, unit: 'not-stated' } as const
const empty: ExtractedOffer = {
  severalOffers: false,
  amountBorrowed: none, amountReceived: none, totalRepayment: none,
  payments: { type: 'not-stated', quote: '' },
  term: noTime, installmentAmount: none, installmentCount: none, installmentEvery: noTime, firstPayment: noTime,
  charges: [], statedRate: noTime, lateRate: { ...noTime, base: 'not-stated' }, latePerDay: none, lateOnce: none,
  noLatePenalty: '',
}
const q = (value: string, quote = value) => ({ value, quote })
const charge = (value: string, quote: string, changes: Partial<Charge> = {}): Charge =>
  ({ value, quote, paid: 'deducted', charged: 'once', ...changes })
const fill = (text: string, changes: Partial<ExtractedOffer>) => {
  const result = fillForm({ ...empty, ...changes }, text)
  if (result.status !== 'filled') throw new Error(result.status)
  // The notes as an English reader sees them.
  const sources = Object.fromEntries(
    Object.entries(result.sources).map(([name, { note, ...source }]) => [
      name,
      note ? { ...source, note: noteText(note, en) } : source,
    ]),
  ) as Partial<Record<keyof FormValues, { quote?: string; note?: string }>>
  return { ...result, sources }
}

const TEXT = 'Borrow ₱10,000. Kaltas agad ang 5% processing fee. Bayaran ng ₱11,000 after 30 days. Late penalty 3% per day.'
const READ: Partial<ExtractedOffer> = {
  amountBorrowed: q('₱10,000', 'Borrow ₱10,000'),
  totalRepayment: q('₱11,000', 'Bayaran ng ₱11,000'),
  payments: { type: 'one', quote: 'Bayaran ng ₱11,000 after 30 days' },
  term: { ...q('30', 'after 30 days'), unit: 'day' },
  charges: [charge('5%', 'Kaltas agad ang 5% processing fee')],
  lateRate: { ...q('3%', 'Late penalty 3% per day'), unit: 'day', base: 'not-stated' },
}

describe('a clear offer', () => {
  const { values, sources } = fill(TEXT, READ)
  test('fills in what the text states', () => {
    expect(values).toMatchObject({
      amountBorrowed: '10,000', amountReceived: '9,500', totalRepayment: '11,000', termDays: '30',
      labelledFees: '500', labelledInterest: '', lateStated: 'yes', lateRate: '3', lateUnit: 'day', lateBase: '',
    })
  })
  test('shows the words behind each answer', () => {
    expect(sources.amountBorrowed).toEqual({ quote: 'Borrow ₱10,000' })
    expect(sources.amountReceived?.note).toBe('Worked out: ₱10,000 less ₱500 deducted.')
    expect(sources.amountReceived?.quote).toBe('Kaltas agad ang 5% processing fee')
  })
  test('leaves the borrower to choose the payments and the scope', () => {
    expect(values.repaymentType).toBe('')
    expect(values.lender).toBe('')
    expect(sources.repaymentType?.quote).toBe('Bayaran ng ₱11,000 after 30 days')
    expect(sources.lender).toBeUndefined()
  })
  test('asks about separate fees instead of assuming none', () => {
    expect(values.paidSeparately).toBe('')
    expect(sources.paidSeparately?.note).toBe('Not in your text. Ask the lender, or enter 0 if there is none.')
  })
  test('is ready to check once those are answered', () => {
    const done = { ...values, repaymentType: 'one', lender: 'company' } as const
    const result = checkLoan(toLoanInput(done))
    expect(fieldErrors(result, done)).toEqual({})
    expect(result).toMatchObject({ status: 'checked', verdict: 'over-cap' })
  })
})

describe('an answer the text does not support', () => {
  test('is left blank when the number is nowhere in the text', () => {
    const { values, sources } = fill(TEXT, { ...READ, totalRepayment: q('₱10,500', 'Bayaran ng ₱10,500') })
    expect(values.totalRepayment).toBe('')
    expect(sources.totalRepayment).toEqual({ note: 'We could not find this in your text. Enter it yourself.' })
  })
  test('is left blank when the quote is wrong, even if the number is there', () => {
    const { values, sources } = fill(TEXT, { ...READ, totalRepayment: q('₱11,000', 'You pay ₱11,000') })
    expect(values.totalRepayment).toBe('')
    expect(sources.totalRepayment).toEqual({ note: 'We read 11,000 here but could not match it to your text. Enter it if it is right.' })
  })
  test('is left blank when it is not one clear number', () => {
    const { values, sources } = fill('Loan of 5,000 to 10,000, 4 payments', { amountBorrowed: q('5,000 to 10,000', 'Loan of 5,000 to 10,000'), term: { ...q('7', '7'), unit: 'day' } , installmentCount: q('4', '4 payments') })
    expect(values.amountBorrowed).toBe('')
    expect(sources.amountBorrowed).toEqual({ quote: 'Loan of 5,000 to 10,000', note: 'This is not one clear number. Enter it yourself.' })
  })
  test('has no length when the unit is not in the quote', () => {
    const { values } = fill('Loan 5,000 payable in 14', { amountBorrowed: q('5,000', 'Loan 5,000'), term: { ...q('14', 'payable in 14'), unit: 'day' } })
    expect(values.termDays).toBe('')
  })
})

describe('time', () => {
  const text = 'Loan 5k. Payable in 2 weeks. Loan 3 months. Hulog monthly. Hulog every 10 days. First payment after 1 month'
  const base = { amountBorrowed: q('5k', 'Loan 5k') }
  test('is converted to days by code', () => {
    expect(fill(text, { ...base, term: { ...q('2', 'Payable in 2 weeks'), unit: 'week' } }).values.termDays).toBe('14')
    expect(fill(text, { ...base, term: { ...q('3', 'Loan 3 months'), unit: 'month' } }).values.termDays).toBe('90')
    expect(fill(text, { ...base, firstPayment: { ...q('1', 'First payment after 1 month'), unit: 'month' } }).values.daysToFirstPayment).toBe('30')
  })
  test('between payments picks the matching choice', () => {
    expect(fill(text, { ...base, installmentEvery: { ...q('', 'Hulog monthly'), unit: 'month' } }).values.installmentEvery).toBe('30')
    expect(fill(text, { ...base, installmentEvery: { ...q('10', 'Hulog every 10 days'), unit: 'day' } }).values)
      .toMatchObject({ installmentEvery: 'other', customGap: '10' })
  })
})

describe('charges', () => {
  const text = 'Loan ₱10,000. Service fee ₱300 deducted. Interest 6% deducted. You get ₱9,100. Pay ₱150 first to release. Insurance ₱200. Fee ₱50 weekly.'
  const base = { amountBorrowed: q('₱10,000', 'Loan ₱10,000') }
  const service = charge('₱300', 'Service fee ₱300 deducted')
  const interest = charge('6%', 'Interest 6% deducted')
  test('deducted from the loan are added up by code', () => {
    const { values, sources } = fill('Loan ₱10,000. Service fee ₱300 deducted. Interest 6% deducted.', { ...base, charges: [service, interest] })
    expect(values).toMatchObject({ amountReceived: '9,100', labelledFees: '300', labelledInterest: '600' })
    expect(sources).toMatchObject({ labelledFees: { wasRead: true }, labelledInterest: { wasRead: true } })
  })
  test('that disagree with the stated cash leave it blank', () => {
    const { values, sources } = fill(text, { ...base, amountReceived: q('₱9,100', 'You get ₱9,100'), charges: [service] })
    expect(values.amountReceived).toBe('')
    expect(sources.amountReceived?.note).toBe('The offer says you get ₱9,100, but its deductions leave ₱9,700. Ask the lender which is right.')
  })
  test('paid first go under separate fees', () => {
    const { values } = fill(text, { ...base, charges: [charge('₱150', 'Pay ₱150 first to release', { paid: 'separately' })] })
    expect(values).toMatchObject({ paidSeparately: '150', amountReceived: '', labelledFees: '' })
  })
  test('with no timing never become cash you get', () => {
    const { values, sources } = fill('Loan ₱10,000. Insurance ₱200.', { ...base, charges: [charge('₱200', 'Insurance ₱200', { paid: 'not-stated' })] })
    expect(values).toMatchObject({ amountReceived: '', paidSeparately: '', labelledFees: '200' })
    expect(sources.amountReceived?.note).toBe('The offer does not say when you pay this charge. Ask if it is taken from the cash.')
  })
  test('that we joined say so, and a quote of the offer does not', () => {
    const slash = 'Loan ₱5,000. Less ₱100 fee. Less ₱50 service fee. Pay ₱5,000 / 30 days.'
    const { sources } = fill(slash, {
      amountBorrowed: q('₱5,000', 'Loan ₱5,000'), term: { ...q('30', '₱5,000 / 30 days'), unit: 'day' },
      charges: [charge('₱100', 'Less ₱100 fee'), charge('₱50', 'Less ₱50 service fee')],
    })
    expect(sources.labelledFees).toMatchObject({ quote: 'Less ₱100 fee / Less ₱50 service fee', joined: true })
    expect(sources.amountReceived).toMatchObject({ joined: true })
    expect(sources.termDays).toMatchObject({ quote: '₱5,000 / 30 days' })
    expect(sources.termDays).not.toHaveProperty('joined')
  })
  test('that repeat are not added up', () => {
    const { values, sources } = fill(text, { ...base, charges: [service, charge('₱50', 'Fee ₱50 weekly', { charged: 'repeated', paid: 'added' })] })
    expect(values.labelledFees).toBe('')
    expect(sources.labelledFees?.note).toBe('We could not add these up. Enter the total for the whole loan.')
    expect(values.amountReceived).toBe('9,700')
  })
  test('with a wrong quote are asked about, not dropped', () => {
    const { values, sources } = fill(text, { ...base, charges: [charge('₱150', 'You must pay ₱150', { paid: 'separately' }), charge('₱300', 'less ₱300')] })
    expect(values).toMatchObject({ paidSeparately: '', amountReceived: '', labelledFees: '' })
    expect(sources.paidSeparately).toEqual({ note: 'We could not add these up. Enter the total for the whole loan.' })
    expect(sources.amountReceived).toEqual({ note: 'Take these deductions off the loan amount.' })
  })
  test('that are not in the text are never used', () => {
    const { values } = fill(text, { ...base, charges: [charge('₱999', 'Fee ₱999')] })
    expect(values).toMatchObject({ amountReceived: '', labelledFees: '' })
  })
})

describe('total to repay', () => {
  const text = 'Loan ₱5,000 plus ₱500 interest, one payment in 14 days. 10% interest per month'
  const base = { amountBorrowed: q('₱5,000', 'Loan ₱5,000'), payments: { type: 'one', quote: 'one payment in 14 days' } as const }
  const added = charge('₱500', 'plus ₱500 interest', { paid: 'added' })
  test('is worked out from pesos added on top', () => {
    const { values, sources } = fill(text, { ...base, charges: [added] })
    expect(values.totalRepayment).toBe('5,500')
    expect(sources.totalRepayment?.note).toBe('Worked out: ₱5,000 plus ₱500 added.')
  })
  test('is never worked out from a percentage rate', () => {
    const { values } = fill(text, { ...base, charges: [added], statedRate: { ...q('10%', '10% interest per month'), unit: 'month' } })
    expect(values.totalRepayment).toBe('')
  })
  test('that differs from the installments leaves them blank', () => {
    const { values, sources } = fill('Loan ₱5,000. 4 payments of ₱1,500. Total ₱5,500', {
      amountBorrowed: q('₱5,000', 'Loan ₱5,000'), payments: { type: 'equal', quote: '4 payments of ₱1,500' },
      installmentCount: q('4', '4 payments of ₱1,500'), installmentAmount: q('₱1,500', '4 payments of ₱1,500'), totalRepayment: q('₱5,500', 'Total ₱5,500'),
    })
    expect(values.installmentAmount).toBe('')
    expect(sources.installmentAmount?.note).toBe('4 payments of ₱1,500 make ₱6,000, but the offer says ₱5,500 in total. Ask the lender which is right.')
  })
})

describe('a single payment', () => {
  const text = 'Loan ₱5,000. Matatanggap mo ₱3,100. Bayaran ₱5,000 after 7 days.'
  const once: Partial<ExtractedOffer> = {
    amountBorrowed: q('₱5,000', 'Loan ₱5,000'), amountReceived: q('₱3,100', 'Matatanggap mo ₱3,100'), totalRepayment: q('₱5,000', 'Bayaran ₱5,000'),
    payments: { type: 'one', quote: 'Bayaran ₱5,000 after 7 days' }, term: { ...q('7', 'after 7 days'), unit: 'day' },
  }
  const missing = (offer: string, changes: Partial<ExtractedOffer>) => {
    const result = fillForm({ ...empty, ...once, ...changes }, offer)
    if (result.status !== 'filled') throw new Error(result.status)
    return readRows(result.values, result.sources).missing
  }
  test('is not asked for again when the AI counts it as 1', () => {
    expect(missing(text, { installmentCount: q('1', 'Bayaran ₱5,000 after 7 days') })).toEqual([])
    expect(missing(text, { installmentCount: q('1', '') })).toEqual([])
    expect(missing(`${text} Offer 1 of the week.`, { installmentCount: q('1', 'Bayaran ₱5,000 after 7 days') })).toEqual([])
    expect(missing(text, { payments: { type: 'not-stated', quote: '' }, installmentCount: q('1', 'after 7 days') })).toEqual([])
  })
  test('has no time between payments, even when the AI gives one', () => {
    const gaps = [{ ...q('7', 'after 7 days'), unit: 'day' }, { ...q('', 'after 7 days'), unit: 'day' }, { ...q('1', 'Bayaran ₱5,000 after 7 days'), unit: 'week' }] as const
    for (const installmentEvery of gaps) {
      for (const installmentCount of [none, q('1', 'one payment')]) {
        expect(missing(text, { installmentCount, installmentEvery })).toEqual([])
        expect(fill(text, { ...once, installmentCount, installmentEvery }).values.installmentEvery).toBe('')
      }
    }
  })
  test('keeps "monthly" from the offer, so a wrong guess of one payment shows', () => {
    const offer = 'Loan ₱5,000. Matatanggap mo ₱3,100. Bayaran ₱5,000. Pay ₱1,000 monthly.'
    expect(fill(offer, { ...once, term: noTime, payments: { type: 'one', quote: '' }, installmentEvery: { ...q('', 'monthly'), unit: 'month' } }).values.installmentEvery).toBe('30')
  })
  test('is not listed as a number of payments when the offer says 1 payment', () => {
    expect(fill(`${text} 1 payment only.`, { ...once, installmentCount: q('1', '1 payment only') }).values.installmentCount).toBe('')
  })
  test('is still asked for when the AI also says there are several', () => {
    expect(missing('Loan ₱5,000. Matatanggap mo ₱3,100. 12 gives', { payments: { type: 'equal', quote: '12 gives' }, totalRepayment: none, term: noTime, installmentCount: q('1', '12 gives') }))
      .toEqual(['installmentCount'])
  })
})

describe('the stated rate', () => {
  const rate = (quote: string, value: string, unit: ExtractedOffer['statedRate']['unit']) =>
    fill(`Loan 5,000. ${quote}.`, { amountBorrowed: q('5,000', 'Loan 5,000'), statedRate: { value, quote, unit } }).values
  test('keeps its kind and period only when the words are there', () => {
    expect(rate('10% interest per month', '10%', 'month')).toMatchObject({ statedRate: '10', statedPeriod: 'month', statedKind: 'nominal' })
    expect(rate('EIR 12% monthly', '12%', 'month')).toMatchObject({ statedKind: 'effective', statedPeriod: 'month' })
    expect(rate('Low 10% rate', '10%', 'month')).toMatchObject({ statedRate: '10', statedPeriod: '', statedKind: '' })
    expect(rate('0.5% tubo araw-araw', '0.5%', 'day')).toMatchObject({ statedRate: '0.5', statedPeriod: 'day', statedKind: 'nominal' })
  })
  test('must be a percentage', () => {
    expect(rate('interest 500', '500', 'month').statedRate).toBe('')
  })
})

describe('late penalties', () => {
  const late = (text: string, changes: Partial<ExtractedOffer>) =>
    fill(`Loan 5,000. ${text}`, { amountBorrowed: q('5,000', 'Loan 5,000'), ...changes }).values
  test('in pesos are filled in', () => {
    expect(late('Multa ₱50 per day at ₱300 late fee', {
      latePerDay: q('₱50', 'Multa ₱50 per day'), lateOnce: q('₱300', '₱300 late fee'),
    })).toMatchObject({ lateStated: 'yes', latePerDay: '50', lateOnce: '300' })
  })
  test('need words for what the percentage applies to', () => {
    const rate = (quote: string) => late(quote, { lateRate: { value: '1%', quote, unit: 'day', base: 'overdue' } })
    expect(rate('1% per day of the overdue amount').lateBase).toBe('overdue')
    expect(rate('1% late penalty per day').lateBase).toBe('')
  })
  test('are "none" only when the offer says so about late payment', () => {
    expect(late('No late penalty', { noLatePenalty: 'No late penalty' }).lateStated).toBe('none')
    expect(late('No hidden charges', { noLatePenalty: 'No hidden charges' }).lateStated).toBe('')
    expect(late('', {}).lateStated).toBe('')
  })
  test('that cannot be read still count as stated', () => {
    expect(late('Late fee 1-3% per day', { lateRate: { value: '1-3%', quote: 'Late fee 1-3% per day', unit: 'day', base: 'not-stated' } }))
      .toMatchObject({ lateStated: 'yes', lateRate: '' })
  })
})

test('several offers in one text are not mixed', () => {
  expect(fillForm({ ...empty, ...READ, severalOffers: true }, TEXT)).toEqual({ status: 'several-offers' })
})
test('a text with no loan in it fills nothing', () => {
  expect(fillForm(empty, 'Hello')).toEqual({ status: 'nothing-found' })
})

// From the independent review: replies a model could plausibly give, on offers that must not pass.
describe('a costly loan never looks cheap because of one bad reading', () => {
  const B = 'Loan ₱10,000. Bayaran ₱10,000 after 30 days. No late penalty.'
  const readB: Partial<ExtractedOffer> = {
    amountBorrowed: q('₱10,000', 'Loan ₱10,000'), totalRepayment: q('₱10,000', 'Bayaran ₱10,000'),
    payments: { type: 'one', quote: 'Bayaran ₱10,000 after 30 days' }, term: { ...q('30', 'after 30 days'), unit: 'day' },
    noLatePenalty: 'No late penalty',
  }
  const withB = (extra: string, changes: Partial<ExtractedOffer>) => fill(`${B} ${extra}`, { ...readB, ...changes }).values

  test.each([['15', 'Kaltas ang 15% processing fee'], ['15 porsiyento', 'Kaltas ang 15 porsiyento processing fee'], ['15', 'Kaltas ang 15 per cent processing fee'], ['15', 'Kaltas ang 15']])(
    'a percentage read as %s is not pesos', (value, quote) => {
      const text = quote.endsWith('15') ? `${quote}% processing fee` : quote
      expect(withB(text, { charges: [charge(value, quote)] }).amountReceived).toBe('8,500')
    })
  test('percentages never land in peso boxes', () => {
    expect(withB('One-time late penalty of 20%', { noLatePenalty: '', lateOnce: q('20%', 'One-time late penalty of 20%') }))
      .toMatchObject({ lateStated: 'yes', lateOnce: '' })
    expect(withB('Multa 3% per day', { noLatePenalty: '', latePerDay: q('3%', 'Multa 3% per day') })).toMatchObject({ lateStated: 'yes', latePerDay: '' })
    expect(withB('Makukuha mo 90%', { amountReceived: q('90%', 'Makukuha mo 90%') }).amountReceived).toBe('')
  })
  test('number words we cannot read leave a blank', () => {
    const quote = 'Multa tatlong daan piso kada araw'
    expect(withB(quote, { noLatePenalty: '', latePerDay: q('tatlong daan', quote) })).toMatchObject({ lateStated: 'yes', latePerDay: '' })
    expect(withB('sa loob ng isang buwan at kalahati', { term: { ...q('1', 'sa loob ng isang buwan at kalahati'), unit: 'month' } }).termDays).toBe('')
  })
  test('a real charge we cannot read blocks the worked-out amounts', () => {
    expect(withB('Kaltas ang ₱300 service fee at sanlibong processing fee', {
      charges: [charge('₱300', '₱300 service fee'), charge('₱1,000', 'sanlibong processing fee')],
    })).toMatchObject({ amountReceived: '', labelledFees: '' })
    expect(fill('Loan ₱5,000 plus ₱250 interest plus limandaang pisong service fee, one payment after 30 days', {
      amountBorrowed: q('₱5,000', 'Loan ₱5,000'), payments: { type: 'one', quote: 'one payment after 30 days' },
      charges: [charge('₱250', 'plus ₱250 interest', { paid: 'added' }), charge('₱500', 'limandaang pisong service fee', { paid: 'added' })],
    }).values.totalRepayment).toBe('')
  })
  test.each(['No penalty for early payment', 'Walang delay ang release', 'No late penalty for the first 3 days', 'Late fees apply', 'No penalty if you pay on time'])(
    '"%s" does not mean there is no late penalty', (quote) => {
      expect(withB(quote, { noLatePenalty: quote }).lateStated).toBe('')
    })
  test.each(['No late penalty', 'Walang multa kahit late', 'No penalty for late payment'])('"%s" does', (quote) => {
    expect(withB(quote, { noLatePenalty: quote }).lateStated).toBe('none')
  })
  test.each([
    ['₱150', 'service fee na ₱150 per ₱1,000', 'service fee na ₱150 per ₱1,000'],
    ['₱100', 'Kaltas ₱100 service fee per week', 'Kaltas ₱100 service fee per week'],
    ['₱100', 'Kaltas ₱100 service fee', 'Kaltas ₱100 service fee per week for 4 weeks'],
    ['5%', 'Plus 5% interest', 'Plus 5% interest per month'],
  ])('%s in "%s" from "%s" is not a one-time charge', (value, quote, text) => {
    expect(withB(text, { charges: [charge(value, quote)] })).toMatchObject({ amountReceived: '', labelledFees: '', labelledInterest: '' })
  })
  test('a deduction with no name is not called a fee', () => {
    expect(withB('Kaltas ₱900', { charges: [charge('₱900', 'Kaltas ₱900')] })).toMatchObject({ amountReceived: '9,100', labelledFees: '', labelledInterest: '' })
    expect(withB('Kaltas agad ang ₱900 interest', { charges: [charge('₱900', 'Kaltas agad ang ₱900 interest')] })).toMatchObject({ labelledFees: '', labelledInterest: '900' })
  })
  test('the late base needs words that say so', () => {
    const base = (quote: string) => withB(quote, { noLatePenalty: '', lateRate: { value: '4%', quote, unit: 'month', base: 'overdue' } }).lateBase
    expect(base('Late payment penalty: 4% per month')).toBe('')
    expect(base('4% per month kapag hindi nabayaran')).toBe('')
    expect(base('4% per month of the outstanding balance')).toBe('')
    expect(base('4% per month of the overdue installment')).toBe('overdue')
  })
  test('the loan amount as the base needs words that mean the original loan', () => {
    const base = (quote: string) => withB(quote, { noLatePenalty: '', lateRate: { ...q('4%', quote), unit: 'month', base: 'loan' } }).lateBase
    expect(base('4% per month of the loan amount')).toBe('loan')
    expect(base('4% per month ng inutang')).toBe('loan')
    for (const words of ['principal and interest due', 'loan amount due', 'loan outstanding', 'outstanding loan', 'loan balance', 'unpaid principal', 'remaining loan amount', 'loan payment', 'principal + interest']) {
      expect(base(`4% per month of the ${words}`)).toBe('')
    }
  })
  test.each(['Loan up to ₱25,000', 'Loan hanggang ₱25,000', 'Loan from ₱25,000'])('"%s" is not a loan amount', (quote) => {
    expect(fill(`${quote}! Bayaran ₱6,000 after 14 days`, { amountBorrowed: q('₱25,000', quote), totalRepayment: q('₱6,000', 'Bayaran ₱6,000') }).values.amountBorrowed).toBe('')
    expect(fill(`${quote}! Bayaran ₱6,000 after 14 days`, { amountBorrowed: q('₱25,000', '₱25,000'), totalRepayment: q('₱6,000', 'Bayaran ₱6,000') }).values.amountBorrowed).toBe('')
  })
  test('an advertised lowest rate is not the rate', () => {
    expect(withB('Interest as low as 1% per month', { statedRate: { ...q('1%', 'Interest as low as 1% per month'), unit: 'month' } }).statedRate).toBe('')
  })
  test('a number cut out of a bigger one is not used', () => {
    expect(withB('Late penalty: 15% per month', { noLatePenalty: '', lateRate: { ...q('5%', '5% per month'), unit: 'month', base: 'not-stated' } }).lateRate).toBe('')
  })
})

describe('payment timing from the review', () => {
  const every = (quote: string, value: string, unit: ExtractedOffer['installmentEvery']['unit']) =>
    fill(`Loan 10,000. ${quote}.`, { amountBorrowed: q('10,000', 'Loan 10,000'), installmentEvery: { value, quote, unit } }).values
  test.each([
    ['2x a month', '2', 'month'], ['2x a month', '2x', 'half-month'], ['every 15th and 30th', '15', 'half-month'],
    ['kinsenas (15 days)', '15', 'half-month'], ['2 beses sa isang buwan', '2', 'month'],
  ] as const)('%s with value %s and unit %s is every 15 days', (quote, value, unit) => {
    expect(every(quote, value, unit)).toMatchObject({ installmentEvery: '15', customGap: '' })
  })
  test('other frequencies are asked about', () => {
    expect(every('3x a week', '3', 'week').installmentEvery).toBe('')
  })
  test('"monthly" says nothing about the first payment', () => {
    expect(fill('Loan 10,000. Hulog monthly.', { amountBorrowed: q('10,000', 'Loan 10,000'), firstPayment: { ...q('', 'Hulog monthly'), unit: 'month' } }).values.daysToFirstPayment).toBe('')
  })
  test('the unit is the one beside the number', () => {
    const quote = '₱2,900 monthly, 4 hulog, sa loob ng 16 weeks'
    const term = (unit: 'month' | 'week') => fill(`Loan 10,000. ${quote}`, { amountBorrowed: q('10,000', 'Loan 10,000'), term: { value: '16', quote, unit } }).values.termDays
    expect([term('month'), term('week')]).toEqual(['112', '112'])
  })
  test('"on the 30th day" is 30 days', () => {
    expect(fill('Loan 10,000. Pay on the 30th day', { amountBorrowed: q('10,000', 'Loan 10,000'), term: { ...q('30th', 'on the 30th day'), unit: 'day' } }).values.termDays).toBe('30')
  })
})

describe('charges that would make a loan look worse', () => {
  const base = { amountBorrowed: q('₱10,000', 'Loan ₱10,000') }
  test('an extension fee is shown, not added', () => {
    const quote = 'Extension fee ₱800 for 7 more days'
    const { values, sources } = fill(`Loan ₱10,000. ${quote}`, { ...base, charges: [charge('₱800', quote, { paid: 'separately' })] })
    expect(values).toMatchObject({ paidSeparately: '', labelledFees: '' })
    expect(sources.paidSeparately).toEqual({ quote, note: 'This is for extending the loan. Add it only if you plan to extend.' })
  })
  test('the same charge listed twice is not counted twice', () => {
    const { values, sources } = fill('Loan ₱10,000. 5% processing fee. Processing fee: ₱500', { ...base, charges: [charge('5%', '5% processing fee'), charge('₱500', 'Processing fee: ₱500')] })
    expect(values).toMatchObject({ amountReceived: '', labelledFees: '' })
    expect(sources.labelledFees?.note).toBe('Two of these are the same amount. Check if it is one charge listed twice, then enter the total.')
  })
})

// Replies the real models gave on 24 Dec 2026.
describe('real replies', () => {
  const kinsenas = 'Loan 7k payable in 6 gives, every kinsenas, 1,400 per hulog. Magbayad muna ng 350 insurance bago ma-release ang 7k.'
  test('a fee paid before release is not deducted, whatever the AI says', () => {
    const { values } = fill(kinsenas, { amountBorrowed: q('7k'), charges: [charge('350', '350 insurance')] })
    expect(values).toMatchObject({ paidSeparately: '350', amountReceived: '', labelledFees: '350' })
  })
  test('a charge is only deducted when the offer says so', () => {
    const { values, sources } = fill('Loan 7k. Insurance 350.', { amountBorrowed: q('7k'), charges: [charge('350', 'Insurance 350')] })
    expect(values).toMatchObject({ amountReceived: '', paidSeparately: '' })
    expect(sources.amountReceived?.note).toBe('The offer does not say when you pay this charge. Ask if it is taken from the cash.')
    expect(fill('Loan 7k. Insurance 350.', { amountBorrowed: q('7k'), charges: [charge('350', 'Insurance 350', { paid: 'separately' })] }).values.paidSeparately).toBe('')
  })
  const low = 'Low interest only 0.5% per day! Loan up to 10 days. Loan amount P3,000, total due P3,150. Flat penalty of P200 for overdue accounts.'
  test('a late penalty is never a fee', () => {
    const { values } = fill(low, {
      amountBorrowed: q('P3,000', 'Loan amount P3,000'), lateOnce: q('P200', 'Flat penalty of P200'),
      charges: [charge('P200', 'Flat penalty of P200', { paid: 'separately' })],
    })
    expect(values).toMatchObject({ paidSeparately: '', labelledFees: '', lateOnce: '200' })
  })
  test('the kind of rate may stand just before the quote', () => {
    const kind = (text: string, value: string, quote: string) =>
      fill(`${text} Loan 5k`, { amountBorrowed: q('5k', 'Loan 5k'), statedRate: { value, quote, unit: 'month' } }).values.statedKind
    expect(kind('Low interest only 0.5% per month!', '0.5%', '0.5% per month')).toBe('nominal')
    expect(kind('Effective interest rate: 9.017% per month.', '9.017%', '9.017% per month')).toBe('effective')
    expect(kind('Effective rate 9%, fee 2% per month.', '2%', '2% per month')).toBe('')
  })
  test('a peso sign the AI added to the quote is taken out again', () => {
    const { values, sources } = fill('Loan 5k, kaya 4,250 ang matatanggap nyo', { amountBorrowed: q('5k', 'Loan 5k'), amountReceived: q('₱4,250', '₱4,250 ang matatanggap nyo') })
    expect(values.amountReceived).toBe('4,250')
    expect(sources.amountReceived?.quote).toBe('4,250 ang matatanggap nyo')
  })
  test('cash the AI worked out itself is replaced by our own sum', () => {
    const { values, sources } = fill('Utang ng ₱10,000. Service fee ₱500 ibabawas sa loan.', {
      amountBorrowed: q('₱10,000'), amountReceived: q('₱9,500'), charges: [charge('₱500', 'Service fee ₱500 ibabawas sa loan')],
    })
    expect(values.amountReceived).toBe('9,500')
    expect(sources.amountReceived?.note).toBe('Worked out: ₱10,000 less ₱500 deducted.')
  })
  test('a peso penalty in the percentage box goes to the right one', () => {
    const late = (text: string, value: string) =>
      fill(`Loan 5k. ${text}`, { amountBorrowed: q('5k', 'Loan 5k'), lateRate: { value, quote: text, unit: 'not-stated', base: 'overdue' } }).values
    expect(late('Flat penalty of P200 for overdue accounts', 'P200')).toMatchObject({ lateStated: 'yes', lateOnce: '200', latePerDay: '', lateRate: '' })
    expect(late('Late fee 100/day', '100')).toMatchObject({ lateStated: 'yes', latePerDay: '100', lateOnce: '', lateRate: '' })
    expect(late('Penalty P300 every week', 'P300')).toMatchObject({ lateStated: 'yes', latePerDay: '', lateOnce: '', lateRate: '' })
  })
})

// Found on 25 Dec 2026 by trying to break the reading with made-up offers.
describe('offers that were read wrongly', () => {
  const LOAN = 'Loan ₱10,000.'
  const base = { amountBorrowed: q('₱10,000', 'Loan ₱10,000') }
  const read = (words: string, changes: Partial<ExtractedOffer>) => fill(`${LOAN} ${words}`, { ...base, ...changes })
  const equal = { payments: { type: 'equal', quote: '' } } as const
  const gapOf = (quote: string, unit: 'week' | 'month', value = '') => {
    const { values, sources } = read(`4 gives, ${quote}.`, { ...equal, installmentCount: q('4', '4 gives'), installmentEvery: { value, quote, unit } })
    return { gap: values.installmentEvery, note: sources.installmentEvery?.note }
  }

  test.each([
    '2 payments per month', '2 hulog kada buwan', '2 gives a month', 'dalawang hulog kada buwan', 'twice monthly', '2x monthly', '4 hulog kada buwan',
    '3x/month', '2 payments/month', '2 hulog/buwan', '2 gives/month', '2 installments per month', '2 hulugan kada buwan', '2 na hulog kada buwan',
    '2 equal payments per month', '2 payments in a month', '2 deductions per month', '2 times monthly', 'every 5th of the month and 25th of the month',
  ])('"%s" is not one payment a month', (quote) => {
    expect(gapOf(quote, 'month', '2').gap).toBe('')
    expect(gapOf(quote, 'month')).toEqual({ gap: '', note: noteText({ id: 'notDays' }, en) })
  })
  test.each(['2 payments per week', '2x/week', '2 collections a week'])('"%s" is not one payment a week', (quote) => {
    expect(gapOf(quote, 'week', '2').gap).toBe('')
    expect(gapOf(quote, 'week').gap).toBe('')
  })
  test.each([
    ['₱2,700 hulog kada buwan', 'month', '30'],
    ['1 payment per month', 'month', '30'],
    ['every 15th of the month', 'month', '30'],
    ['monthly every 15th', 'month', '30'],
    ['every 15th and 30th', 'month', '15'],
    ['every 30th and 15th of the month', 'month', '15'],
    ['every 15th of the month and 30th of the month', 'month', '15'],
    ['every 15th of the month at katapusan', 'month', '15'],
    ['every 15th of the month and every end of the month', 'month', '15'],
    ['each 15th of the month & 30th', 'month', '15'],
    ['every 1st and 15th of the month', 'month', '15'],
    ['2x/month', 'month', '15'],
    ['2 beses/buwan', 'month', '15'],
    ['every 15th of the calendar month', 'month', '30'],
    ['3 monthly payments', 'month', '30'],
    ['tuwing linggo', 'week', '7'],
    ['linggo linggo', 'week', '7'],
    ['tuwing buwan', 'month', '30'],
    ['buwan buwan', 'month', '30'],
  ] as const)('"%s" is still read', (quote, unit, days) => expect(gapOf(quote, unit).gap).toBe(days))

  test.each([
    ['lateOnce', 'Late fee ₱200 per week', '₱200'],
    ['lateOnce', 'Late fee ₱200/month', '₱200'],
    ['lateOnce', 'Late fee ₱100 per day', '₱100'],
    ['lateOnce', 'Late fee ₱100 a day', '₱100'],
    ['latePerDay', 'Multa ₱50 kada linggo', '₱50'],
    ['latePerDay', 'Multa ₱50 monthly', '₱50'],
    ['lateOnce', 'Late fee ₱100/3 days', '₱100'],
    ['latePerDay', 'Late fee ₱100/3 days', '₱100'],
    ['latePerDay', 'Late fee ₱200/30 days', '₱200'],
    ...[' per week late', '/mo', '/wk', ' a week', ' linggo-linggo', ' buwan-buwan', ' kada 7 araw', ' every 7 days', ' every 2 weeks', ' kada kinsenas', ' per hour', ' bawat isang linggo', ' kada cut-off'].flatMap((each) => [
      ['lateOnce', `Penalty 200 pesos${each}`, '200'],
      ['latePerDay', `Penalty 200 pesos${each}`, '200'],
    ] as const),
    ['lateOnce', 'Penalty ₱100 per day late', '₱100'],
    ['lateOnce', 'Penalty 100 pesos a day', '100'],
  ] as const)('%s does not take "%s"', (box, words, value) => {
    for (const quote of [words, words.slice(0, words.indexOf(value) + value.length)]) {
      const { values, sources } = read(`${words}.`, { [box]: q(value, quote) })
      expect(values).toMatchObject({ lateStated: 'yes', lateOnce: '', latePerDay: '' })
      expect(sources[box]?.note).toBe(noteText({ id: 'notClear' }, en))
    }
  })
  test.each([
    ['lateOnce', 'Late fee ₱300 per late installment', '₱300', '300'],
    ['lateOnce', 'Late fee ₱300 after a week', '₱300', '300'],
    ['lateOnce', 'Late fee ₱300 if a day late', '₱300', '300'],
    ['latePerDay', 'Multa ₱50 kada araw', '₱50', '50'],
    ['latePerDay', 'Multa ₱50 per day late', '₱50', '50'],
    ['lateOnce', 'Late fee of ₱1,000 per missed monthly payment', '₱1,000', '1,000'],
    ['lateOnce', 'Late payment fee: ₱300 on overdue weekly installments', '₱300', '300'],
    ['lateOnce', '₱300 late fee kapag hindi nabayaran ang monthly hulog', '₱300', '300'],
  ] as const)('%s still takes "%s"', (box, words, value, expected) => {
    for (const quote of [words, words.slice(0, words.indexOf(value) + value.length)]) {
      expect(read(`${words}.`, { [box]: q(value, quote) }).values[box]).toBe(expected)
    }
  })
  test('a late fee in the percentage box is one-time when it says "tuwing late"', () =>
    expect(read('Multa ₱200 tuwing late.', { lateRate: { ...q('₱200', 'Multa ₱200 tuwing late'), unit: 'not-stated', base: 'not-stated' } }).values.lateOnce).toBe('200'))

  test.each([
    ['Kapag nagbayad ka on time, walang multa.', 'walang multa', ''],
    ['No penalty, basta on time ang bayad.', 'No penalty', ''],
    ['If you pay early, no penalty.', 'no penalty', ''],
    ['First 3 days: no penalty.', 'no penalty', ''],
    ['No processing fee before release, no late penalty.', 'no late penalty', 'none'],
    ['No late penalty, first payment in 30 days.', 'No late penalty', 'none'],
    ['Kung ma-late ka, walang multa.', 'walang multa', 'none'],
    ['Kahit hindi ka makabayad on time, walang multa.', 'walang multa', 'none'],
    ['If you cannot pay on time, no penalty.', 'no penalty', 'none'],
    ['No late penalty, but pay on time to raise your limit.', 'No late penalty', 'none'],
    ['No late penalty, no pre-payment fee.', 'No late penalty', 'none'],
    ['Walang multa at walang hidden charges.', 'Walang multa', 'none'],
    ...[
      'Kapag nagbayad ka bago mag due date, walang multa.', 'Kung hindi ka late, walang multa.', 'Kapag maaga ang bayad, walang multa.',
      'Walang multa sa loob ng 3 araw.', 'May 3 araw na palugit, walang multa.', '3-day allowance, walang multa.', 'Magbayad sa tamang oras, walang multa.',
      'Walang multa kung aabot sa due date.',
    ].map((words) => [words, words.includes('Walang') ? 'Walang multa' : 'walang multa', ''] as const),
    ...[
      'If you pay before the due date, no penalty.', 'If paid on or before due date, no penalty.', 'Early payment, no penalty.', 'Pre-termination: no penalty.',
      'You can fully pay anytime with no penalty.', 'Early settlement? No penalty.', 'Paid ahead of schedule, no penalty.', 'Pay off your loan and get no penalty.',
    ].map((words) => [words, words.includes('No p') ? 'No penalty' : 'no penalty', ''] as const),
    ['No late penalty for 3 days.', 'No late penalty', ''],
    ['No late penalty if paid within 5 days.', 'No late penalty', ''],
    ['Basta tuloy-tuloy ang hulog, walang penalty.', 'walang penalty', ''],
  ] as [string, string, string][])('%s', (words, noLatePenalty, expected) => expect(read(words, { noLatePenalty }).values.lateStated).toBe(expected))

  test.each([
    ['Interest ₱900 x 3 months', '₱900', ''],
    ['Interest 5% x 3 months', '5%', ''],
    ['Interest ₱50 tuwing hulog', '₱50', ''],
    ['Interest ₱900 for 3 months', '₱900', '900'],
    ['Interest 5% x 10,000 = 500', '5%', '500'],
    ['Interest ₱500/15 days', '₱500', ''],
    ['Interest ₱500 kada 15 araw', '₱500', ''],
    ['Interest 3 months x ₱900', '₱900', ''],
    ['Interest 3 x ₱900', '₱900', ''],
    ['Interest ₱900 times 3 months', '₱900', ''],
    ['Interest ₱900 (x3 months)', '₱900', ''],
    ['Interest ₱300 x 4 = ₱1,200', '₱300', ''],
    ['Interest 5% x 3 = 15%', '5%', ''],
    ['Interest 10% - 500', '500', '500'],
  ])('a charge of "%s"', (words, value, expected) => {
    for (const quote of [words, words.slice(0, words.indexOf(value) + value.length)]) {
      expect(read(`${words}. One payment.`, { charges: [charge(value, quote, { paid: 'added' })] }).values.labelledInterest).toBe(expected)
    }
  })

  test('a finance charge may be interest, so it gets no label', () => {
    const { values } = read('Finance charge ₱900 deducted.', { charges: [charge('₱900', 'Finance charge ₱900 deducted')] })
    expect(values).toMatchObject({ amountReceived: '9,100', labelledFees: '', labelledInterest: '' })
  })
  test('a fee paid upfront is not taken from the cash as well', () => {
    const upfront = (paid: Charge['paid']) => read('Pay ₱500 processing fee upfront via GCash.', { charges: [charge('₱500', 'Pay ₱500 processing fee upfront', { paid })] }).values
    expect(upfront('separately')).toMatchObject({ paidSeparately: '500', amountReceived: '' })
    expect(upfront('deducted')).toMatchObject({ paidSeparately: '', amountReceived: '9,500' })
  })
  test.each([
    ['Borrow ₱10,000. The ₱600 interest is taken in advance before release, so you receive ₱9,400.', '₱600', 'The ₱600 interest is taken in advance', '₱9,400', '9,400'],
    ['Loan ₱10,000. Processing fee of ₱500 is collected upfront before release. You will receive ₱9,500.', '₱500', 'Processing fee of ₱500 is collected upfront', '₱9,500', '9,500'],
    ['Loan ₱10,000. Kinukuha upfront ang ₱500 processing fee bago i-release ang loan, kaya ₱9,500 ang makukuha mo.', '₱500', '₱500 processing fee', '₱9,500', '9,500'],
    ['Loan ₱10,000. Upfront service fee ₱500. Net ₱9,500.', '₱500', 'Upfront service fee ₱500', '₱9,500', '9,500'],
  ])('a fee the stated cash already leaves out is not counted again: %s', (text, fee, quote, cash, expected) => {
    for (const paid of ['deducted', 'separately'] as const) {
      const { values } = fill(text, { amountBorrowed: q('₱10,000'), amountReceived: q(cash), charges: [charge(fee, quote, { paid })] })
      expect(values).toMatchObject({ amountReceived: expected, paidSeparately: '' })
    }
  })
  test('a fee for every new loan is one fee for this loan', () => {
    const fee = (words: string, paid: Charge['paid']) => read(`${words}.`, { charges: [charge('₱200', words, { paid })] }).values
    expect(fee('Kaltas ₱200 processing fee tuwing release', 'deducted')).toMatchObject({ amountReceived: '9,800', labelledFees: '200' })
    expect(fee('Processing fee ₱200 tuwing uutang', 'not-stated').labelledFees).toBe('200')
  })
  test.each(['single', 'once', 'lump sum', 'isahan'])('one payment written as "%s" leaves nothing to fill in', (value) => {
    const text = `Loan 5,000. Get 4,500. Pay 5,500 after 30 days, ${value} payment.`
    const { values, sources } = fillForm({
      ...empty, amountBorrowed: q('5,000', 'Loan 5,000'), amountReceived: q('4,500', 'Get 4,500'), totalRepayment: q('5,500', 'Pay 5,500'),
      payments: { type: 'one', quote: `${value} payment` }, term: { ...q('30', 'after 30 days'), unit: 'day' }, installmentCount: q(value, `${value} payment`),
    }, text) as Extract<ReturnType<typeof fillForm>, { status: 'filled' }>
    expect(readRows(values, sources).missing).toEqual([])
  })

  const borrowed = (text: string, value: string, quote = text) => fill(`${text}. Pay after 9 days.`, { amountBorrowed: q(value, quote), term: { ...q('9', 'after 9 days'), unit: 'day' } }).values.amountBorrowed
  test.each([['Loan P5,000 to P10,000', 'P10,000'], ['Loan 5k-10k', '10k'], ['Loan 5-10k', '10k'], ['Loan between 5,000 and 10,000', '10,000'], ['Loan P5,000 to P10,000', 'P5,000'],
    ['Loan between 5,000 and 10,000', '5,000'], ['Loan P5,000 up to P50,000', 'P5,000'], ['Loan P5,000 ~ P10,000', 'P5,000'], ['Loan P5,000 ~ P10,000', 'P10,000'],
    ['Loan 5,000 - 10 thousand', '5,000'], ['Loan 5,000 to 20,000 monthly payable', '5,000'], ['Loan P5,000 or P10,000', 'P5,000'], ['Loan 2000-5000', '5000']])(
    '"%s" is a range, not %s', (text, value) => expect(borrowed(text, value)).toBe(''))
  test.each(['Loan P5,000 - 30 days', 'Loan P5,000 – 30 araw', 'Loan P5,000/30 days', 'Loan P5,000 / 30 days', 'Loan P5,000 - P1,000 processing fee', 'Loan P5,000 - 500 fee = 4,500', 'Loan 1 - P5,000', 'Loan 1 - 5,000', 'Loan P5,000 - 30 days - P5,750', 'Loan 12/24/2026 - P5,000'])(
    '"%s" is a loan of 5,000', (text) => expect(borrowed(text, text.includes('P5') ? 'P5,000' : '5,000')).toBe('5,000'))
  test('both ends of a range of days or percentages are refused', () => {
    const term = (quote: string, value: string) => read(quote, { term: { value, quote, unit: 'day' } }).values.termDays
    expect([term('30 to 90 days', '90'), term('7-14 days', '14')]).toEqual(['', ''])
    const rate = (value: string) => read('Interest 1% - 6% per month.', { statedRate: { value, quote: 'Interest 1% - 6% per month', unit: 'month' } }).values.statedRate
    expect([rate('1%'), rate('6%')]).toEqual(['', ''])
  })
  test.each([
    ['Hulog ₱500 - ₱1,000 weekly', '₱500'], ['Installment ₱1,000 to ₱2,500 monthly', '₱1,000'], ['Hulog ₱1,200 hanggang ₱2,000 buwanan', '₱1,200'],
    ['Hulog ₱500 - ₱1,000 linggo-linggo', '₱500'], ['Hulog ₱150 - ₱200 araw-araw', '₱150'], ['Hulog ₱500 - ₱1,000 weekly', '₱1,000'],
  ])('"%s" is a range of payments, not %s', (quote, value) => {
    const { values, sources } = read(`${quote}.`, { installmentAmount: q(value, quote) })
    expect(values.installmentAmount).toBe('')
    expect(sources.installmentAmount?.note).toBe(noteText({ id: 'notClear' }, en))
  })
  test.each([
    ['Interest 1% up to 6% per month', '1%'], ['Interest between 1% and 6% per month', '1%'], ['Interest between 1% and 6% per month', '6%'],
    ['Interest 1 percent to 6 percent per month', '1'], ['Interest 1-6% per month', '6%'],
  ])('"%s" is a range of rates, not %s', (quote, value) =>
    expect(read(`${quote}.`, { statedRate: { value, quote, unit: 'month' } }).values.statedRate).toBe(''))
  test.each([
    ['Due January 30, 2027 - ₱5,500', '₱5,500', '5,500'], ['Due 01/30/2027 - ₱5,600', '₱5,600', '5,600'], ['Due 2027-01-30 - 5,600', '5,600', '5,600'],
    ['Sep 15 - ₱1,900', '₱1,900', '1,900'], ['Jan 15 - 1,900', '1,900', '1,900'], ['Month 1 - 1,900', '1,900', '1,900'], ['Payment 1 of 4 - 1,500', '1,500', '1,500'],
    ['Loan 5k - 30 days - 5,750', '5,750', '5,750'],
  ])('the amount after a date or a count is not the end of a range: %s', (quote, value, expected) => {
    expect(read(`${quote}.`, { totalRepayment: q(value, quote) }).values.totalRepayment).toBe(expected)
    expect(read(`${quote}.`, { totalRepayment: q(value) }).values.totalRepayment).toBe(expected)
  })
  test('nor is the peso amount after a percentage, or the days after an amount', () => {
    expect(read('Processing fee 3% - ₱300 deducted.', { charges: [charge('₱300', 'Processing fee 3% - ₱300 deducted')] }).values).toMatchObject({ amountReceived: '9,700', labelledFees: '300' })
    expect(fill('Loan 5k - 30 days - 5,750', { amountBorrowed: q('5k', 'Loan 5k'), term: { ...q('30', '30 days'), unit: 'day' } }).values.termDays).toBe('30')
  })
  test('terms written without a plain number', () => {
    const term = (quote: string, value: string, unit: 'day' | 'week' | 'month') => read(`Pay ${quote}.`, { term: { value, quote, unit } }).values.termDays
    expect([term('in a month', 'a', 'month'), term('in a month', '1', 'month'), term('after a week', '', 'week'), term('in 2 wks', '2', 'week')]).toEqual(['30', '30', '7', '14'])
    expect(fill('Loan P5,000/30 days', { amountBorrowed: q('P5,000'), term: { ...q('30', '30 days'), unit: 'day' } }).values.termDays).toBe('30')
    expect(term('1/2 month', '1', 'month')).toBe('')
    for (const quote of ['in a month and a half', 'in a month or two', 'after a month or 45 days']) expect(term(quote, 'a', 'month')).toBe('')
    expect(term('within a week or two', '', 'week')).toBe('')
  })
  // The backup model did this on 25 Dec 2026, and it could hide a deduction.
  test('the loan amount is not the cash received unless the offer says so', () => {
    const cash = (text: string, quote: string) => fill(text, { amountBorrowed: q('3k', quote), amountReceived: q('3k', quote) }).values.amountReceived
    expect(cash('Pautang 3k, bayad 3,600 sa loob ng 15 araw', 'Pautang 3k')).toBe('')
    expect(cash('Pautang 3k, buo mong matatanggap', 'Pautang 3k')).toBe('3,000')
    expect(cash('You will receive 3k', 'You will receive 3k')).toBe('3,000')
    for (const text of [
      'Pautang 3k, release agad, may kaltas na service fee', 'Online internet loan 3k, less service fee', 'Loan 3k with fast release. Service fee applies',
      'Loan 3k, release within the day', 'You will receive your 3k loan less the service fee',
    ]) expect(cash(text, '3k')).toBe('')
    // This one could be the loan or the cash.
    expect(() => cash('Makukuha mo ang 3k, may kaltas na 5%', '3k')).toThrow('nothing-found')
    for (const text of [
      'Borrow 3k, no deductions', 'Loan 3k with zero deduction', 'Loan 3k, wala pong kaltas', '3k will be credited to your GCash', 'We will transfer 3k to your GCash',
      'Ipapadala namin ang 3k sa GCash mo', 'Get 3k cash today', 'Loan 3k. Walang kaltas', 'Loan 3k. Hindi kami nagkakaltas',
    ]) expect(cash(text, '3k')).toBe('3,000')
  })
})

// Found on 25 Dec 2026 with 160 made-up offers, each answered by two people from the text alone.
describe('offers written by other people', () => {
  const loan = q('₱6,000', 'Loan ₱6,000')
  const read = (rest: string, changes: Partial<ExtractedOffer> = {}) => fill(`Loan ₱6,000. ${rest}`, { amountBorrowed: loan, ...changes })
  const equal = { payments: { type: 'equal', quote: '' } } as const

  test.each([
    'Walang kaltas.', '10 weekly hulog na ₱700, walang bawas.', 'There are no deductions. The full amount goes to your bank account.', 'Nothing will be deducted from your loan.',
    'No PF, no deduction.', 'Walang bawas sa release.', 'We do not deduct anything.', 'Wala pong ikakaltas dito.', 'Payable by salary deduction. Nothing is taken out of the loan.',
    'Walang kaltas. Notarial fee ₱100.',
  ])('the cash is the whole loan when nothing is taken off: %s', (rest) => {
    const { values, sources } = read(rest)
    expect(values.amountReceived).toBe('6,000')
    expect(sources.amountReceived).toMatchObject({ note: 'The offer says nothing is taken off, so this is the whole loan.', workedOut: true })
    expect(`Loan ₱6,000. ${rest}`).toContain(sources.amountReceived!.quote)
  })
  test.each([
    'Walang ibang kaltas.', 'No hidden deductions.', 'No other deductions.', 'No deductions except the 5% service fee.', 'Walang kaltas maliban sa service fee.', 'No salary deduction.',
    'Walang kaltas sa sweldo.', 'Walang bawas kung maaga magbayad.', 'May kaltas po ba?', 'No deductions if you are a returning client.', 'Walang kaltas noon. Ngayon may kaltas na 3%.', 'Fast release!',
  ])('and is asked about otherwise: %s', (rest) => expect(read(rest).values.amountReceived).toBe(''))
  test.each([
    ['You will recieve the full ₱6,000, nothing is deducted.', 'the full ₱6,000'], ['Released in full. The insurance is paid in cash. It is not deducted from the loan.', 'Loan ₱6,000'],
    ['No other amount is collected or deducted, and the borrower receives ₱6,000.', 'Loan ₱6,000'], ['Payroll deduction every 15th and 30th. Number of deductions: 8. Buong ₱6,000 ang papasok sa account, walang ibabawas.', 'Loan ₱6,000'],
    ['May kaltas po ba? Wala po, ₱6,000 po talaga marereceive nyo.', '₱6,000 po talaga marereceive nyo'], ['These fees are not deducted from the loan. The full ₱6,000 will be credited to your account.', '₱6,000'],
  ])('all of it is received: %s', (rest, quote) => expect(read(rest, { amountReceived: q('₱6,000', quote) }).values.amountReceived).toBe('6,000'))

  test('a payment after its day number is not a range', () => {
    const rows = 'Day 10 - P2,150\nDay 20 - P2,150\nDay 30 - P2,150'
    expect(read(rows, { installmentAmount: q('P2,150', 'Day 10 - P2,150') }).values.installmentAmount).toBe('2,150')
    expect(read(rows.replaceAll('P', ''), { installmentAmount: q('2,150', 'Day 10 - 2,150') }).values.installmentAmount).toBe('2,150')
  })

  const perDay = (rest: string, value: string, quote: string) => read(rest, { latePerDay: q(value, quote) }).values.latePerDay
  test('a late fee for each day of delay', () => {
    expect(perDay('From the 4th day on, each late day costs ₱70.', '₱70', 'each late day costs ₱70')).toBe('70')
    expect(perDay('For every day of delay, a penalty of ₱250 shall be charged.', '₱250', 'a penalty of ₱250')).toBe('250')
    expect(perDay('Sa bawat araw na lumipas sa due date, ₱35 ang multa.', '₱35', '₱35 ang multa')).toBe('35')
    expect(perDay('For every missed payment, a penalty of ₱250 is charged.', '₱250', 'a penalty of ₱250')).toBe('')
    expect(perDay('For every week of delay, a penalty of ₱250 is charged.', '₱250', 'a penalty of ₱250')).toBe('')
    expect(perDay('Pay ₱500 every day, a penalty of ₱250 is charged once.', '₱250', 'a penalty of ₱250')).toBe('')
  })
  test.each(['We do not charge a penalty for late payments', 'Walang multa kung mahuli ang hulog', "If ur late its ok, i won't charge you extra", 'Hindi kami naniningil ng multa kapag na-late', 'We never charge late fees'])(
    'no late penalty: %s', (quote) => expect(read(`${quote}.`, { noLatePenalty: quote }).values.lateStated).toBe('none'))
  test.each(['We do not charge a penalty for early payment', "We won't charge you extra if you pay on time", 'Hindi kami naniningil ng multa kung maaga magbayad'])(
    'the late penalty is still open: %s', (quote) => expect(read(`${quote}.`, { noLatePenalty: quote }).values.lateStated).toBe(''))
  test('a late penalty the AI left out is still shown as stated', () => {
    const { values, sources } = read('Kung lalagpas sa due date, ₱150 po ang penalty kada linggo. Salamat po!')
    expect(values).toMatchObject({ lateStated: 'yes', lateRate: '', latePerDay: '', lateOnce: '' })
    expect(sources.lateStated).toEqual({ quote: 'Kung lalagpas sa due date, ₱150 po ang penalty kada linggo.', note: 'This is not one clear number. Enter it yourself.' })
    for (const rest of ['Walang penalty.', 'Pay before the due date to avoid penalties.', 'Late payments may lower your score within 3 days.', 'No penalty for the first 3 days.'])
      expect(read(rest).values.lateStated).toBe('')
  })

  test('numbers as people write them', () => {
    const borrowed = (text: string, value: string) => fill(text, { amountBorrowed: q(value) }).values.amountBorrowed
    expect([borrowed('Loan nyo 5 thou', '5 thou'), borrowed('Pautang 8 mil', '8 mil'), borrowed('Loan 2 million', '2 million')]).toEqual(['5,000', '8,000', '2,000,000'])
    expect(fillForm({ ...empty, amountBorrowed: q('5') }, 'Loan nyo 5 thou').status).toBe('nothing-found')
    expect(read('Payable in one payment of P7,000.00 sixty (60) days from release.', { totalRepayment: q('P7,000.00') }).values.totalRepayment).toBe('7,000')
    expect(read('Penalty of one-tenth of one percent (1/10 of 1%) per day of delay.', { lateRate: { ...q('1%', '1/10 of 1%'), unit: 'day', base: 'not-stated' } }).values.lateRate).toBe('')
    expect(read('Penalty of 1/2 of 1% per day.', { lateRate: { ...q('1%', '1/2 of 1% per day'), unit: 'day', base: 'not-stated' } }).values.lateRate).toBe('')
  })

  const gap = (words: string, quote: string, unit: 'day' | 'week' | 'half-month' | 'month', value = '') => {
    const { installmentEvery, customGap } = read(words, { ...equal, installmentEvery: { value, quote, unit } }).values
    return installmentEvery === 'other' ? customGap : installmentEvery
  }
  test.each([
    ['Every Friday po ang bayad.', 'Every Friday', 'week', '7'], ['440 kada Sabado.', 'kada Sabado', 'week', '7'], ['Bayaran tuwing Martes.', 'tuwing Martes', 'week', '7'],
    ['Lingguhang hulog: 350', 'Lingguhang hulog', 'week', '7'], ['Buwanang hulog: ₱2,875', 'Buwanang hulog', 'month', '30'], ['Arawan ang singil.', 'Arawan ang singil', 'day', '1'], ['Wkly 770 x 8 wks.', 'Wkly 770', 'week', '7'],
    ['Payment every cut-off (15/30).', 'every cut-off (15/30)', 'half-month', '15'], ['₱900 every 15th and last day of the month.', 'every 15th', 'day', '15'],
    ['₱900 every other Friday.', 'every other Friday', 'week', ''], ['₱900 every Monday and Thursday.', 'every Monday', 'week', ''], ['₱900 tuwing Lunes at Huwebes.', 'tuwing Lunes', 'week', ''],
  ] as const)('the time between payments: %s', (words, quote, unit, expected) => expect(gap(words, quote, unit)).toBe(expected))
  test('is not the length of the loan, and not from the late penalty', () => {
    expect([gap('Term: 12 months.', '12 months', 'month', '12'), gap('180 araw-araw sa loob ng 50 days.', '50 days', 'day', '50'), gap('24 na araw.', '24 na araw', 'day', '24')]).toEqual(['', '1', ''])
    expect([gap('₱900 every 10 days.', 'every 10 days', 'day', '10'), gap('₱900 kada dalawang linggo.', 'kada dalawang linggo', 'week', 'dalawang'), gap('₱900 kada 2 linggo.', '2 linggo', 'week', '2')]).toEqual(['10', '14', '14'])
    expect(gap('Pag na-late kayo 200 kada linggo ang penalty. Hulog 3,000 a month.', '200 kada linggo', 'week')).toBe('')
  })

  const count = (words: string, value: string, quote: string, every: string, unit: 'day' | 'week' | 'half-month' | 'month', times = '') =>
    read(words, { ...equal, installmentCount: q(value, quote), installmentEvery: { value: times, quote: every, unit } })
  test('the number of payments', () => {
    expect(count('Hulugan ng 4 na buwan, ₱1,800 kada buwan.', '4', '4 na buwan', 'kada buwan', 'month').values.installmentCount).toBe('4')
    const twice = count('6 months to pay, ₱600 kada kinsenas.', '6', '6 months', 'kada kinsenas', 'half-month')
    expect(twice.values.installmentCount).toBe('12')
    expect(twice.sources.installmentCount).toEqual({ quote: '6 months', note: 'Worked out from how long the loan runs and how often you pay.' })
    expect(count('12 months to pay, every 3 months ang hulog.', '12', '12 months', 'every 3 months', 'month', '3').values.installmentCount).toBe('4')
    // Not a whole number of payments, or no word on how often.
    expect(count('3 months to pay, ₱600 weekly.', '3', '3 months', 'weekly', 'week').values.installmentCount).toBe('')
    expect(read('6 months to pay.', { ...equal, installmentCount: q('6', '6 months') }).values.installmentCount).toBe('')
    // A date, a day number or a gap is not a count.
    expect(count('Kinsenas: Jan 15 - ₱1,150', '15', 'Jan 15 - ₱1,150', 'Kinsenas', 'half-month').values.installmentCount).toBe('')
    expect(count('Day 30 - ₱2,150, every 10 days.', '30', 'Day 30 - ₱2,150', 'every 10 days', 'day', '10').values.installmentCount).toBe('')
    expect(count('Kada 10 araw ang hulog, 6 na hulog.', '10', 'Kada 10 araw ang hulog', 'Kada 10 araw', 'day', '10').values.installmentCount).toBe('')
    expect(count('Kada 10 araw ang hulog, 6 na hulog.', '6', '6 na hulog', 'Kada 10 araw', 'day', '10').values.installmentCount).toBe('6')
  })
  test('how long the loan runs, with the unit first', () => {
    const term = (words: string, value: string, quote: string, unit: 'day' | 'week' | 'month') => read(words, { term: { value, quote, unit } }).values.termDays
    expect([term('Pay on day 62.', '62', 'on day 62', 'day'), term('Bilang ng linggo - 24', '24', 'Bilang ng linggo - 24', 'week'), term('Term (months): 12', '12', 'Term (months): 12', 'month')]).toEqual(['62', '168', '360'])
    expect([term('Month 1 - ₱5,000', '1', 'Month 1', 'month'), term('Week 8 - ₱900', '8', 'Week 8', 'week')]).toEqual(['', ''])
  })

  test('a fee taken out first is deducted, not paid apart', () => {
    for (const words of ['A 2% platform fee, ₱120, is taken out first.', 'Kinaltas na ang ₱120 na processing fee.', 'Ibinawas na muna ang ₱120 na service fee.']) {
      const { values } = read(words, { charges: [charge('₱120', '₱120', { paid: 'separately' })] })
      expect(values).toMatchObject({ amountReceived: '5,880', paidSeparately: '' })
    }
  })
  test('a fee that is waived is not counted', () => {
    for (const words of ['Processing fee: ₱425 - WAIVED until Dec 31!', 'We waived the processing fee of ₱425.', 'Processing fee ₱425 (waived)']) {
      expect(read(words, { charges: [charge('₱425', words.includes('We') ? 'processing fee of ₱425' : words.slice(0, words.indexOf('₱425') + 4))] }).values).toMatchObject({ labelledFees: '', paidSeparately: '' })
    }
    expect(read('Processing fee ₱300 deducted, notarial fee ₱200 waived.', { charges: [charge('₱300', 'Processing fee ₱300 deducted')] }).values.amountReceived).toBe('5,700')
  })
  test('a fee is not lost when a late fee follows it without a stop', () => {
    const { values } = fill('5k loan service fee 500 deducted late fee 50/day', { amountBorrowed: q('5k'), charges: [charge('500', 'service fee 500')] })
    expect(values).toMatchObject({ amountReceived: '4,500', labelledFees: '500' })
    expect(read('Service fee ₱500 late penalty ₱50 per day.', { charges: [charge('₱500', 'Service fee ₱500', { paid: 'added' })] }).values.labelledFees).toBe('500')
    expect(read('₱100 fee per week late.', { charges: [charge('₱100', '₱100 fee', { paid: 'added' })] }).values.labelledFees).toBe('')
  })
  test('a fee for ending the loan early is not a cost of the loan', () => {
    expect(read('Pre-termination fee of 4% of the balance.', { charges: [charge('4%', 'Pre-termination fee of 4%', { paid: 'added' })] }).values).toMatchObject({ labelledFees: '', totalRepayment: '' })
  })

  test('the loan amount is not the total to pay back unless the offer says so', () => {
    expect(fill('4000 po ang loan, 14 days to pay, may dagdag na 320.', { amountBorrowed: q('4000'), totalRepayment: q('4000', '4000 po ang loan') }).values.totalRepayment).toBe('')
    expect(fill('Bayaran mo ang ₱4,000 after 14 days.', { amountBorrowed: q('₱4,000'), totalRepayment: q('₱4,000', 'Bayaran mo ang ₱4,000') }).values.totalRepayment).toBe('4,000')
    expect(fill('Loan 4000, repay 4000 in 14 days.', { amountBorrowed: q('4000', 'Loan 4000'), totalRepayment: q('4000', 'repay 4000') }).values.totalRepayment).toBe('4,000')
  })
  test('other percentages are not the late penalty, and the late penalty is not the interest', () => {
    const late = (words: string, value: string, quote: string) => read(words, { lateRate: { value, quote, unit: 'month', base: 'not-stated' } }).values.lateRate
    expect(late('Late payments are charged 5% per month. Attorney\'s fees of 25% apply if the case goes to court.', '25%', "Attorney's fees of 25%")).toBe('')
    expect(late('Pre-termination fee of 4% of the balance.', '4%', 'Pre-termination fee of 4%')).toBe('')
    expect(late('Interest is 3% per month.', '3%', '3% per month')).toBe('')
    expect(late('Kapag na-late ka:\n5% per month.', '5%', '5% per month')).toBe('5')
    expect(late('Pag pumalya, 1% kada buwan ang patong.', '1%', '1% kada buwan')).toBe('1')
    expect(read('Kapag na-late, 2% kada linggo.', { statedRate: { ...q('2%', '2% kada linggo'), unit: 'week' } }).values.statedRate).toBe('')
    expect(read('Interest 5% per month with late fee of ₱100.', { statedRate: { ...q('5%', 'Interest 5% per month'), unit: 'month' } }).values.statedRate).toBe('5')
  })
})

// How the two real models answered, seen on 25 Dec 2026.
describe('replies that are a little off', () => {
  const loan = q('₱6,000', 'Loan ₱6,000')
  const read = (rest: string, changes: Partial<ExtractedOffer> = {}) => fill(`Loan ₱6,000. ${rest}`, { amountBorrowed: loan, ...changes })
  const equal = { payments: { type: 'equal', quote: '' } } as const

  test('a quote that is only the label, with the number right beside it', () => {
    const text = 'Loan amount: ₱8,000\nMakukuha mo: ₱7,600\nBabayaran: ₱9,200 after 30 days\nMay ₱400 na processing fee, kaltas na.\nKapag late: ₱100 per day'
    const { values, sources } = fill(text, {
      amountBorrowed: q('₱8,000', 'Loan amount:'), amountReceived: q('₱7,600', 'Makukuha mo'), totalRepayment: q('₱9,200', 'Babayaran:'),
      charges: [charge('₱400', 'processing fee')], latePerDay: q('₱100', 'Kapag late:'),
    })
    expect(values).toMatchObject({ amountBorrowed: '8,000', amountReceived: '7,600', totalRepayment: '9,200', labelledFees: '400', latePerDay: '100' })
    expect(sources.amountReceived).toEqual({ quote: 'Makukuha mo: ₱7,600' })
    expect(sources.labelledFees).toMatchObject({ quote: '₱400 na processing fee' })
    // A number that is only somewhere near does not count.
    expect(read('Processing fee, see the list. Insurance ₱300.', { charges: [charge('₱300', 'Processing fee')] }).values.labelledFees).toBe('')
    expect(read('Interest ₱540 Processing fee ₱720', { charges: [charge('₱540', 'Processing fee')] }).values.labelledFees).toBe('')
  })
  test('a quote with an accent or a small word that differs', () => {
    const text = 'Loan ₱6,000. Ang tubo po ay ₱480 sa buong buwan. Pag nahuli, may multa na ₱60 sa bawat araw.'
    const { values, sources } = fill(text, { amountBorrowed: loan, charges: [charge('₱480', 'tubo po ₱480', { paid: 'added' })], latePerDay: q('₱60', 'multá na ₱60 sa bawat araw') })
    expect(values).toMatchObject({ labelledInterest: '480', latePerDay: '60', lateStated: 'yes' })
    // What is shown is copied from the offer, not from the AI.
    expect(sources.latePerDay).toEqual({ quote: 'multa na ₱60 sa bawat araw' })
    expect(sources.labelledInterest).toMatchObject({ quote: 'tubo po ay ₱480' })
    // Whole phrases must not be skipped.
    expect(read('Service fee is waived for you today, only insurance of ₱300.', { charges: [charge('₱300', 'Service fee ₱300')] }).values.labelledFees).toBe('')
  })
  test('a late penalty is still stated when its number could not be matched', () => {
    const { values, sources } = read('Kung mahuli sa pagbabayad, may multa na ₱50 sa bawat araw.', { latePerDay: q('₱50', 'penalty of ₱50 daily') })
    expect(values.lateStated).toBe('yes')
    expect(sources.lateStated?.quote).toBe('Kung mahuli sa pagbabayad, may multa na ₱50 sa bawat araw.')
  })
  test('a percent sign the offer does not have', () => {
    const late = { lateRate: { ...q('20%', 'PAG LATE 20 PER DAY'), unit: 'day', base: 'overdue' }, latePerDay: q('20%', 'PAG LATE 20 PER DAY') } as const
    expect(read('PAG LATE 20 PER DAY', late).values).toMatchObject({ lateRate: '', lateUnit: '', latePerDay: '20', lateStated: 'yes' })
    expect(read('PAG LATE 20 PER DAY', { lateRate: late.lateRate }).values).toMatchObject({ lateRate: '', lateUnit: '', latePerDay: '20' })
    expect(read('Interest (%): 5 monthly', { statedRate: { ...q('5%', 'Interest (%): 5 monthly'), unit: 'month' } }).values.statedRate).toBe('5')
    expect(read('Interest 5 monthly', { statedRate: { ...q('5%', 'Interest 5 monthly'), unit: 'month' } }).values.statedRate).toBe('')
    expect(read('A penalty of one-tenth of one percent of the unpaid amount per day.', { lateRate: { ...q('one percent', 'one-tenth of one percent'), unit: 'day', base: 'overdue' } }).values.lateRate).toBe('')
  })
  test('the unit is read from the offer when the AI names another', () => {
    const term = (words: string, value: string, unit: ExtractedOffer['term']['unit']) => read(words, { term: { value, quote: words, unit } }).values.termDays
    expect([term('Term: 15 months', '15', 'term'), term('In 6 weeks', '6', 'not-stated'), term('45 days', '45', 'month'), term('Reference 45', '45', 'day')]).toEqual(['450', '42', '45', ''])
    const rate = (words: string, unit: ExtractedOffer['term']['unit']) => read(words, { statedRate: { value: '24%', quote: words, unit } }).values.statedPeriod
    expect([rate('Effective interest rate: 24% per annum', 'not-stated'), rate('Interest 24%', 'not-stated'), rate('Interest 24%', 'year')]).toEqual(['year', '', ''])
  })

  const count = (words: string, value: string, quote: string, every: string, unit: ExtractedOffer['term']['unit'], more: Partial<ExtractedOffer> = {}) =>
    read(words, { ...equal, installmentCount: q(value, quote), installmentEvery: { value: '', quote: every, unit }, ...more }).values
  test('the number of payments beside other words for time', () => {
    expect(count('Weekly payment of ₱700 every Saturday, 10 weeks.', '10', '10', 'Weekly payment', 'week').installmentCount).toBe('10')
    // How often is not clear, but 10 payments of ₱700 are the total.
    const proven = { installmentAmount: q('₱700'), totalRepayment: q('₱7,000') }
    expect(count('₱700 sa loob ng 10 linggo, kabuuan ₱7,000.', '10', '10 linggo', 'linggo', 'week', proven).installmentCount).toBe('10')
    expect(count('₱700 sa loob ng 5 buwan, kabuuan ₱7,000.', '5', '5 buwan', 'buwan', 'month', proven).installmentCount).toBe('')
  })
  test('the time between payments, from the offer itself when the AI only names the unit', () => {
    const gap = (words: string, quote: string, unit: ExtractedOffer['term']['unit']) => {
      const { installmentEvery, customGap } = count(words, '8', '8', quote, unit)
      return installmentEvery === 'other' ? customGap : installmentEvery
    }
    expect(gap('1k a month for 8 months, so 8k lahat.', 'monthly', 'month')).toBe('30')
    expect(gap('Babayaran nang buwanan sa loob ng 8 buwan.', 'buwanang', 'month')).toBe('30')
    expect(gap('Hulog 100 araw2 s loob ng 8 days.', 'araw', 'day')).toBe('1')
    expect(gap('Salary deduction every cut-off (15/30), 8 payments.', 'every cut-off', 'half-month')).toBe('15')
    expect(gap('8 equal quarterly installments of ₱900.', 'quarterly', 'not-stated')).toBe('90')
    expect(gap('Tuwing ika-10 araw ang hulog, 8 na hulog.', '', 'not-stated')).toBe('')
    // The interest and the penalty have their own times.
    expect(gap('8 payments of ₱900. Interest is 3% per month. Late fee ₱50 per week.', 'monthly', 'month')).toBe('')
    expect(gap('8 hulog na ₱900 kada linggo, o ₱3,600 kada buwan.', 'hulog', 'week')).toBe('')
    expect(gap('Must have a monthly income of ₱20,000. 8 payments of ₱900.', 'payments', 'month')).toBe('')
  })

  test('what a charge is called may stand before the quote', () => {
    const text = 'Loan ₱6,000. Service fee: 8% of the loan, deducted. PF 120, less na po. Interest: ₱300'
    expect(fill(text, { amountBorrowed: loan, charges: [charge('8%', '8% of the loan'), charge('120', 'PF 120'), charge('₱300', '₱300', { paid: 'added' })] }).values)
      .toMatchObject({ labelledFees: '600', labelledInterest: '300' })
  })
  test('a charge given as a percentage and in pesos', () => {
    expect(read('Interest: 10% (₱600), idadagdag.', { charges: [charge('10% (₱600)', 'Interest: 10% (₱600)', { paid: 'added' })] }).values.labelledInterest).toBe('600')
    expect(read('Interest: 10% (₱900), idadagdag.', { charges: [charge('10% (₱900)', 'Interest: 10% (₱900)', { paid: 'added' })] }).values.labelledInterest).toBe('')
  })
  test('a fee and its parts give the sum, and three fees that happen to add up are all counted', () => {
    const { values, sources } = read('Bring ₱650 before release: ₱400 notarial fee and ₱250 investigation fee.', {
      charges: [charge('₱650', 'Bring ₱650 before release', { paid: 'separately' }), charge('₱400', '₱400 notarial fee', { paid: 'separately' }), charge('₱250', '₱250 investigation fee', { paid: 'separately' })],
    })
    expect(values.paidSeparately).toBe('650')
    expect(sources.paidSeparately).toEqual({ quote: 'Bring ₱650 before release' })
    const kaltas = 'Kaltas: 150 proc fee, 80 insurance, 70 notarial fee'
    expect(read(kaltas, { charges: [charge('150', '150 proc fee'), charge('80', '80 insurance'), charge('70', '70 notarial fee')] }).values).toMatchObject({ amountReceived: '5,700', labelledFees: '300' })
  })
  test('a fee is added to the total only when the offer says so', () => {
    const { values, sources } = read('10% service fee, 14 days to pay.', { payments: { type: 'one', quote: '' }, charges: [charge('10%', '10% service fee', { paid: 'added' })] })
    expect(values.totalRepayment).toBe('')
    expect(sources.amountReceived?.note).toMatch(/does not say when/)
    expect(read('Plus 10% service fee, 14 days to pay.', { payments: { type: 'one', quote: '' }, charges: [charge('10%', '10% service fee', { paid: 'added' })] }).values.totalRepayment).toBe('6,600')
    expect(read('10% interest, 14 days to pay.', { payments: { type: 'one', quote: '' }, charges: [charge('10%', '10% interest', { paid: 'added' })] }).values.totalRepayment).toBe('6,600')
  })
  test("a lawyer's fee is not a cost of the loan", () => {
    expect(read("Attorney's fees of 25% and liquidated damages of 10% apply if the case goes to court.", {
      charges: [charge('25%', "Attorney's fees of 25%", { paid: 'added' }), charge('10%', 'liquidated damages of 10%', { paid: 'added' })],
    }).values).toMatchObject({ labelledFees: '', totalRepayment: '' })
  })
  test('a yearly or monthly percentage is not a one-time charge', () => {
    for (const words of ['Interest is 6% p.a., fixed', 'Interest 2% p.m.', 'Interest 6% per annum']) {
      expect(read(words, { charges: [charge(words.match(/\d%/)![0], words, { paid: 'added' })] }).values.labelledInterest).toBe('')
    }
  })
  test('a service fee is not the interest rate', () => {
    expect(read('10% service fee.', { statedRate: { ...q('10%', '10% service fee'), unit: 'not-stated' } }).values.statedRate).toBe('')
    expect(read('Service fee: 8%', { statedRate: { ...q('8%', '8%'), unit: 'not-stated' } }).values.statedRate).toBe('')
  })

  test('all of the loan is received, whatever the AI quoted', () => {
    for (const words of ['Buo itong ibibigay at walang anumang ibabawas.', 'There are no deductions. The full amount goes to your bank account.', 'Wala ring kaltas, buo itong iaabot.', 'wla pong kaltas, buo nyo mkukuha.', 'Wala nang bawas ha.']) {
      expect(read(words, { amountReceived: q('₱6,000', words.split(/[.,]/)[0]) }).values.amountReceived).toBe('6,000')
    }
  })
  test('the total to pay back, when it is as much as the loan', () => {
    expect(read('Service fee ₱600, ibabawas agad.\nBabayaran sa due date: ₱6,000', { totalRepayment: q('₱6,000') }).values.totalRepayment).toBe('6,000')
    expect(read('Bayaran po after 10 days, ₱6,000 po buo.', { totalRepayment: q('₱6,000', '₱6,000 po buo') }).values.totalRepayment).toBe('6,000')
    expect(fill('14 days to pay, ₱6,000 po ang loan.', { amountBorrowed: q('₱6,000'), totalRepayment: q('₱6,000', '₱6,000 po ang loan') }).values.totalRepayment).toBe('')
  })
  test('the approved loan is not the cash, and the net cash is not the loan', () => {
    const total = { totalRepayment: q('₱9,900') }
    expect(fill('Up to ₱90,000. ₱40,000 po ang approved. May ₱1,200 fee, deducted. Pay ₱9,900.', { ...total, amountReceived: q('₱40,000', '₱40,000 po ang approved') }).values.amountReceived).toBe('')
    expect(fill('New loan 9,000. Less old balance 2,000. Net cash to you 7,000. Pay ₱9,900.', { ...total, amountBorrowed: q('7,000', 'Net cash to you 7,000') }).values.amountBorrowed).toBe('')
    expect(fill('Matatanggap mo ang buong ₱6,000.', { amountBorrowed: q('₱6,000', 'buong ₱6,000') }).values.amountBorrowed).toBe('6,000')
  })

  test('what a late percentage is taken from, in the words around it', () => {
    const base = (words: string, quote: string, named: 'overdue' | 'loan') => read(words, { ...equal, lateRate: { ...q('3%', quote), unit: 'month', base: named } }).values.lateBase
    for (const [words, quote] of [
      ['A penalty of 3% per month on the overdue amount applies if you pay late.', '3% per month'],
      ['Any installment not paid when due shall bear a penalty of 3% per month.', 'penalty of 3% per month'],
      ['Late payment: 3% per month on any installment past due', 'Late payment: 3% per month'],
      ['Papatawan ng multang 3% kada buwan ang halagang hindi pa nababayaran.', 'multang 3% kada buwan'],
      ['Multa pag late: 3% ng di nabayarang hulog', '3% ng di nabayarang hulog'],
    ] as const) expect([words, base(words, quote, 'overdue')]).toEqual([words, 'overdue'])
    expect(base('Penalty of 3% per month on the overdue balance.', 'penalty of 3% per month on the overdue balance', 'loan')).toBe('overdue')
    expect(base('Late payments are charged 3% per month.', '3% per month', 'overdue')).toBe('')
    expect(base('Penalty of 3% per month on the unpaid balance.', '3% per month', 'overdue')).toBe('')
    expect(base('Penalty of 3% per month. Late installments may be reported.', 'Penalty of 3% per month', 'loan')).toBe('')
  })
  test('two late fees to choose from are not one clear number', () => {
    const { values, sources } = read('The late fee is ₱500 or 5% of the past due amount, whichever is higher.', { lateOnce: q('₱500', 'late fee is ₱500') })
    expect(values).toMatchObject({ lateStated: 'yes', lateOnce: '' })
    expect(sources.lateOnce?.note).toMatch(/not one clear number/)
  })
  test('a late penalty that has no name of its own', () => {
    for (const words of ['Late payment: a charge of 3% per month is computed on the amount past due.', 'Pag di nakahulog sa due, dagdag na 200 kada linggo.']) {
      expect(read(words).sources.lateStated?.quote).toBe(words)
    }
    expect(read('Pay ₱6,000 before the due date or your account will be overdue.').values.lateStated).toBe('')
  })
  test('a label written again in front of every item', () => {
    const text = 'Halaga: 5,000. Kaltas: 150 proc fee, 80 insurance, 70 notarial fee. Bayad: 5,500 sa ika-30 araw'
    const charges = ['150 proc fee', '80 insurance', '70 notarial fee'].map((item) => charge(item, `Kaltas: ${item}`))
    const { values } = fill(text, { amountBorrowed: q('5,000', 'Halaga: 5,000'), charges })
    expect(values).toMatchObject({ labelledFees: '300', amountReceived: '4,700' })
  })
  test('"120 araw araw" is 120 a day, not 120 days', () => {
    for (const daily of ['araw araw', 'araw-araw', 'araw2']) {
      const quote = `Hulog 120 ${daily}`
      const { values } = fill(`Utang 5,000, bayad 6,000. ${quote}, 50 days.`, { amountBorrowed: q('5,000', 'Utang 5,000'), term: { ...q('120 araw', quote), unit: 'day' } })
      expect(values.termDays).toBe('')
    }
  })
  test('one late rate in words and in figures is one rate', () => {
    const text = 'Loan 36,000. Any installment not paid when due shall bear a penalty of five percent (5%) per month until paid.'
    const lateRate = { ...q('5%', 'penalty of five percent (5%) per month'), unit: 'month', base: 'overdue' } as const
    expect(fill(text, { amountBorrowed: q('36,000', 'Loan 36,000'), lateRate }).values).toMatchObject({ lateRate: '5', lateBase: 'overdue' })
  })
  test('what the next sentence says about a fee', () => {
    const cash = { amountReceived: q('₱6,000', 'full ₱6,000 will be credited') }
    const bring = 'The full ₱6,000 will be credited to you. Please bring ₱650 in cash: ₱400 for the notarial fee and ₱250 for the bank fee.'
    const charges = [charge('₱400', '₱400 for the notarial fee', { paid: 'separately' }), charge('₱250', '₱250 for the bank fee', { paid: 'separately' })]
    expect(read(`${bring} These are paid at the counter and are not deducted from the loan.`, { ...cash, charges }).values.paidSeparately).toBe('650')
    const { values } = read('Processing fee: ₱500. Stamp tax: ₱100.\nBoth charges will be deducted from the loan.', { charges: [charge('₱500', 'Processing fee: ₱500'), charge('₱100', 'Stamp tax: ₱100')] })
    expect(values).toMatchObject({ amountReceived: '5,400', paidSeparately: '' })
    expect(read('Processing fee: ₱500. This will be deducted from the loan.', { charges: [charge('₱500', 'Processing fee: ₱500', { paid: 'separately' })] }).values.amountReceived).toBe('5,500')
    // "It" here is not the fee.
    expect(read('Processing fee: ₱500. It takes one day before release.', { charges: [charge('₱500', 'Processing fee: ₱500')] }).values).toMatchObject({ amountReceived: '', paidSeparately: '' })
    expect(read(bring, { ...cash, charges }).values.paidSeparately).toBe('650')
    // The fee is in the text. What is missing is when to pay it.
    const untimed = read('Notarial fee ₱400.', { charges: [charge('₱400', 'Notarial fee ₱400', { paid: 'separately' })] })
    expect(untimed.sources.paidSeparately).toEqual({ quote: 'Notarial fee ₱400', note: 'The offer does not say when you pay this charge. Ask if it is taken from the cash.' })
  })
  test('the number of a line in a list is not an answer', () => {
    const text = 'Loan ₱6,000.\n5. Interest rate: 2% per month\n6. Payment schedule: 12 monthly payments of ₱600\n12) Total ₱7,200'
    const count = (value: string, quote: string) => fill(text, { ...equal, amountBorrowed: loan, installmentCount: q(value, quote) }).values.installmentCount
    expect(count('6', '6. Payment schedule')).toBe('')
    expect(count('12', '12 monthly payments')).toBe('12')
  })
  test('the time a rate is for stands right beside it', () => {
    const rate = (words: string, unit: 'term' | 'month' | 'not-stated') => read(words, { ...equal, statedRate: { ...q('6%', words.replace(/\.$/, '')), unit } }).values.statedPeriod
    expect(rate('Interest is 6% p.a., fixed, or ₱720 for the whole 24-month term.', 'term')).toBe('year')
    expect(rate('Interest is 6% per annum for a term of 6 months.', 'month')).toBe('year')
    expect(rate('Interest is 6% monthly, paid once a year.', 'not-stated')).toBe('month')
    expect(rate('Interest: 6% for the whole term.', 'term')).toBe('term')
    expect(rate('Interest: 6% flat for 6 months.', 'month')).toBe('')
  })
  test('two late penalties at once are both used, or neither', () => {
    const words = 'Penalty: ₱5 per day plus ₱300 one-time.'
    const [each, once] = [q('₱5', 'Penalty: ₱5 per day'), q('₱300', '₱300 one-time')]
    expect(read(words, { latePerDay: each, lateOnce: once }).values).toMatchObject({ latePerDay: '5', lateOnce: '300' })
    for (const left of [{ latePerDay: each }, { lateOnce: once }]) {
      const { values, sources } = read(words, left)
      expect(values).toMatchObject({ lateStated: 'yes', latePerDay: '', lateOnce: '' })
      expect(sources.lateStated?.quote).toBe(words)
    }
    const other = 'May ₱540 processing fee na ibabawas, at may multa na ₱100 sa bawat araw na late.'
    expect(read(other, { charges: [charge('₱540', '₱540 processing fee na ibabawas')], latePerDay: q('₱100', 'multa na ₱100 sa bawat araw na late') }).values.latePerDay).toBe('100')
  })
  test('hostile text does not slow it down', () => {
    const start = performance.now()
    for (const part of ['no ', '0 ', '1\n', 'less ₱5 ', '(5) ', 'walang ', 'and ']) {
      const text = part.repeat(3000).slice(0, 3000)
      const quoted = q('5', part.trim())
      const charges = Array.from({ length: 10 }, () => charge('5', part.trim(), { paid: 'separately' }))
      try {
        fill(text, { amountBorrowed: quoted, charges, lateRate: { ...quoted, unit: 'month', base: 'overdue' }, noLatePenalty: text })
      } catch (error) {
        expect(error).toEqual(new Error('nothing-found'))
      }
    }
    expect(performance.now() - start).toBeLessThan(3000)
  })
})

describe('a fee or a penalty never disappears quietly', () => {
  const start = 'Loan ₱10,000.'
  const read = (words: string, changes: Partial<ExtractedOffer> = {}) => fill(`${start} ${words}`, { amountBorrowed: q('₱10,000', 'Loan ₱10,000'), ...changes })
  const asked = 'We may have missed this charge. If you pay it yourself, enter it here. If not, enter 0.'

  test('a fee the AI left out is asked about', () => {
    const { values, sources } = read('You get ₱10,000. Processing fee ₱500, pay first before release.', { amountReceived: q('₱10,000', 'You get ₱10,000') })
    expect(values.paidSeparately).toBe('')
    expect(sources.paidSeparately).toEqual({ quote: 'Processing fee ₱500', note: asked })
    const list = read('Processing fee of ₱500, insurance of ₱700 and stamp of ₱75 will be deducted.', { charges: [charge('₱500', 'Processing fee of ₱500'), charge('₱75', 'stamp of ₱75')] })
    expect(list.values.amountReceived).toBe('')
    expect(list.sources.amountReceived).toEqual({ quote: 'insurance of ₱700', note: 'Take these deductions off the loan amount.' })
  })
  test.each([
    ['said twice', 'Processing fee 3% (₱300), deducted.', '₱300', 'Processing fee 3% (₱300)', '9,700'],
    ['with a percentage first', 'A 3% platform fee, ₱300, is taken out first.', '₱300', '₱300', '9,700'],
    ['beside a waived one', 'Membership fee: WAIVED\nService fee ₱900 (deducted)', '₱900', 'Service fee ₱900 (deducted)', '9,100'],
    ['waived for others only', 'Service fee ₱600 (waived for renewal clients) is deducted.', '₱600', 'Service fee ₱600', '9,400'],
    ['of the lawyer who writes the contract', "Deducted from proceeds: attorney's fee for notarization ₱700.", '₱700', "attorney's fee for notarization ₱700", '9,300'],
    ['for every new loan or renewal', 'We deduct a service fee of ₱600 for every new loan or renewal.', '₱600', 'service fee of ₱600', '9,400'],
    ['on credit extended to you', 'For the credit extended to you, a facility fee of ₱800 is deducted.', '₱800', 'facility fee of ₱800', '9,200'],
    ['collected from the proceeds', 'Our ₱900 service fee is collected from the proceeds. No further deductions.', '₱900', '₱900 service fee', '9,100'],
  ])('a fee %s is counted once', (_, words, value, quote, cash) => {
    expect(read(words, { charges: [charge(value, quote)] }).values.amountReceived).toBe(cash)
  })
  test('a fee to pay before release, whatever else its line says', () => {
    for (const [words, quote] of [
      ['Renewal processing fee ₱500, bayaran muna bago i-release.', 'Renewal processing fee ₱500'],
      ['Abogado/notaryo ₱500 bayaran muna bago release.', 'Abogado/notaryo ₱500'],
      ['pf ₱500 bayad muna pag late may dagdag 5 kada araw', 'pf ₱500 bayad muna'],
    ] as const) expect([words, read(words, { charges: [charge('₱500', quote, { paid: 'separately' })] }).values.paidSeparately]).toEqual([words, '500'])
  })
  test('a percentage of something else is not taken from the loan', () => {
    const { values, sources } = read('We deduct a processing fee of ₱500 plus 12% VAT.', { charges: [charge('₱500', 'processing fee of ₱500'), charge('12%', '12% VAT')] })
    expect(values.amountReceived).toBe('')
    expect(sources.amountReceived?.note).toBe('Take these deductions off the loan amount.')
  })
  test('three fees, or two and their sum', () => {
    const cash = (words: string, items: string[]) => read(words, { charges: items.map((item) => charge(/\d+/.exec(item)![0], item)) }).values.amountReceived
    expect(cash('Kaltas: membership 300, notarial 200, share capital 500', ['membership 300', 'notarial 200', 'share capital 500'])).toBe('')
    expect(cash('Kaltas: service fee 450, notarial fee 200, total fees 650', ['service fee 450', 'notarial fee 200', 'total fees 650'])).toBe('9,350')
  })
  test('the part that pays an old loan is not a cost', () => {
    const { values, sources } = read('Less old loan balance ₱3,000. Less processing fee ₱240. Cash out ₱6,760.', {
      amountReceived: q('₱6,760', 'Cash out ₱6,760'), charges: [charge('₱3,000', 'Less old loan balance ₱3,000'), charge('₱240', 'Less processing fee ₱240')],
    })
    expect(values.amountReceived).toBe('')
    expect(sources.amountReceived?.note).toBe('₱3,000 of this pays your old loan, which is not a cost of this one. Enter the cash you get plus ₱3,000.')
  })
  test('a payment taken from the salary is not a fee', () => {
    const words = '6 gives ₱1,800 kinsenas kaltas sa sahod.'
    expect(read(words, { installmentAmount: q('₱1,800', '₱1,800 kinsenas'), charges: [charge('₱1,800', '₱1,800 kinsenas kaltas sa sahod')] }).values.amountReceived).toBe('')
  })

  test.each([
    'A surcharge of 3% per day applies.', 'In case of default, additional interest of 3% per day.', 'Any amount unpaid beyond the due date is charged 3% per day.',
    'If the borrower does not pay, a charge of 3% per day.',
  ])('late penalty: %s', (words) => {
    expect(read(words, { lateRate: { ...q('3%', '3% per day'), unit: 'day', base: 'not-stated' } }).values).toMatchObject({ lateStated: 'yes', lateRate: '3', lateUnit: 'day' })
    expect(read(words).sources.lateStated).toEqual({ quote: words, note: 'This is not one clear number. Enter it yourself.' })
  })
  test('"no penalty" that holds only sometimes', () => {
    for (const [words, quote] of [
      ['Walang multa pero dagdag ₱100 kada araw kapag na-late.', 'Walang multa'],
      ['No late fee on your first missed payment. After that, ₱100 per day.', 'No late fee on your first missed payment'],
      ['Promo: no late charges this December. Regular penalty is 5% per week.', 'no late charges this December'],
    ]) expect([words, read(words!, { noLatePenalty: quote }).values.lateStated]).toEqual([words, 'yes'])
  })
  test('how often a late percentage is charged', () => {
    const unit = (words: string, value: string, named: 'day' | 'week' | 'month') => read(words, { lateRate: { ...q(value, words.replace(/\.$/, '')), unit: named, base: 'not-stated' } }).values.lateUnit
    expect(unit('Penalty: 5% per 30 days.', '5%', 'day')).toBe('month')
    expect(unit('Penalty: 2% for every 15 days late.', '2%', 'day')).toBe('')
    expect(unit('Penalty: 1% per day of the monthly amortization.', '1%', 'month')).toBe('day')
    expect(unit('Penalty: 5% per month, computed daily.', '5%', 'day')).toBe('month')
    expect(unit('Penalty 4% pag lumampas ng 3 araw.', '4%', 'day')).toBe('')
    expect(unit('Late penalty 5%.', '5%', 'month')).toBe('')
  })
  test('a late fee that is charged again and again is not one-time', () => {
    for (const words of ['Weekly late fee: ₱150', 'Late payment fee\n₱150\nCharged daily until paid', 'Multa ₱150 isang linggo pag late', 'Multa ₱150 araw araw pag late', 'Penalty ₱150 per ₱1,000 pag late']) {
      const quote = words.includes('\n') ? 'Late payment fee\n₱150' : words
      expect([words, read(words, { lateOnce: q('₱150', quote) }).values.lateOnce]).toEqual([words, ''])
    }
  })
})

describe('numbers that are only a part', () => {
  const loan = { amountBorrowed: q('₱5,000', 'Loan ₱5,000') }
  const read = (words: string, changes: Partial<ExtractedOffer>) => fill(`Loan ₱5,000. ${words}`, { ...loan, ...changes }).values
  test.each(['5 mil otsosyentos', '5 mil kinyentos', '1 libo singkwenta', 'labing dalawang libo', 'dalawampu at limang libo'])('%s', (amount) => {
    expect(read(`Balik ${amount}.`, { totalRepayment: q(amount) }).totalRepayment).toBe('')
  })
  test('of the time', () => {
    const term = (quote: string, value: string, unit: 'week' | 'month') => read(`Pay ${quote}.`, { term: { value, quote, unit } }).termDays
    expect([term('after 1 month and 15 days', '1', 'month'), term('in 2 months & 2 weeks', '2', 'week'), term('pagkatapos ng labing dalawang linggo', 'dalawang', 'week')]).toEqual(['', '', ''])
    expect(fill('Loan ₱5,000, 6 months\n1st payment is 1 month after release', { ...loan, firstPayment: { ...q('1', '1st payment is 1 month after release'), unit: 'month' } }).values.daysToFirstPayment).toBe('30')
  })
  test('of what is paid back', () => {
    expect(read('Pay ₱5,000 plus 10% interest.', { totalRepayment: q('₱5,000', 'Pay ₱5,000') }).totalRepayment).toBe('')
    expect(read('Pay ₱2,000 a month plus ₱400 interest.', { installmentAmount: q('₱2,000', 'Pay ₱2,000 a month') }).installmentAmount).toBe('')
    expect(read('36 amortizations of ₱2,000 (principal and interest).', { installmentAmount: q('₱2,000', 'amortizations of ₱2,000') }).installmentAmount).toBe('2,000')
  })
  test('of the interest', () => {
    for (const words of ['tubo ₱200 sa isang libo', 'patong ₱150/libo', 'tubo ₱10 sa 100', 'tubo ₱500 isang buwan', 'tubo ₱500 buwan buwan', 'Monthly interest: ₱300', 'Interest (monthly): ₱300']) {
      const value = /₱\d+/.exec(words)![0]
      expect([words, read(`${words}.`, { payments: { type: 'one', quote: '' }, charges: [charge(value, words, { paid: 'added' })] }).totalRepayment]).toEqual([words, ''])
    }
  })
  test('percent, however it is spelled', () => {
    for (const percent of ['20 porsento', '20 porcento', '20 porsyento', '20 percnt', '20℅']) {
      expect([percent, read(`Tubo ${percent}, isang bayad.`, { payments: { type: 'one', quote: '' }, charges: [charge(percent, `Tubo ${percent}`, { paid: 'added' })] }).totalRepayment]).toEqual([percent, '6,000'])
    }
  })
})

describe('how often to pay, only from this loan', () => {
  const read = (words: string, changes: Partial<ExtractedOffer> = {}) => fill(`Loan ₱5,000. ${words}`, {
    amountBorrowed: q('₱5,000', 'Loan ₱5,000'), payments: { type: 'equal', quote: '' }, ...changes,
  }).values
  test('not from an old loan, savings, opening hours or a choice', () => {
    for (const words of ['Old loan: 500 weekly x 10.', 'Weekly savings na 50.', 'Payment centers are open daily.', 'Monthly dues ng member 100.', 'Pwede rin monthly 2,400 kung gusto nyo.', 'Interest 4% monthly.']) {
      expect([words, read(`6 hulog na 950. ${words}`, { installmentAmount: q('950', '6 hulog na 950') }).installmentEvery]).toEqual([words, ''])
    }
  })
  test('"kada sahod" is asked about', () => {
    expect(read('Hulog 950 kada sahod. Pay weekly.', { installmentEvery: { value: '', quote: 'kada sahod', unit: 'half-month' } }).installmentEvery).toBe('')
  })
  test('one of two dates is not half a month, and every 2 weeks is 14 days', () => {
    expect(read('Pay 900 every 5th or 20th.', { installmentEvery: { value: '', quote: 'every 5th or 20th', unit: 'half-month' } }).installmentEvery).toBe('')
    expect(read('Pay 900 every 2 weeks.')).toMatchObject({ installmentEvery: 'other', customGap: '14' })
  })
  test('the length of the loan is not the first payment', () => {
    const three = { installmentAmount: q('1,900', 'Pay 1,900'), installmentCount: q('3', 'for 3 months'), installmentEvery: { value: '', quote: 'every month', unit: 'month' }, term: { ...q('3', 'for 3 months'), unit: 'month' } } as const
    expect(read('Pay 1,900 every month for 3 months.', { ...three, firstPayment: { ...q('3', 'for 3 months'), unit: 'month' } }).daysToFirstPayment).toBe('')
  })
  test('a fee that goes on "charged weekly" is not one-time', () => {
    expect(read('Service fee ₱200, charged weekly.', { charges: [charge('₱200', 'Service fee ₱200', { paid: 'not-stated' })] }).labelledFees).toBe('')
  })
  test('the kind of rate, not a date or another rate', () => {
    const kind = (words: string) => read(words, { statedRate: { ...q('8%', words.slice(0, words.indexOf('8%') + 2)), unit: 'month' } }).statedKind
    expect([kind('Interest: 8% monthly (EIR 9.1%).'), kind('Interest rate effective this month: 8% per month.'), kind('Effective interest rate: 8% per month.')]).toEqual(['nominal', 'nominal', 'effective'])
  })
})

describe('from the second round of offers nobody had tuned for', () => {
  const read = (words: string, changes: Partial<ExtractedOffer> = {}) => fill(`Loan ₱10,000. ${words}`, { amountBorrowed: q('₱10,000', 'Loan ₱10,000'), ...changes })
  const apart = { paid: 'separately' } as const

  test('the fees are added up only when all of them are known', () => {
    for (const [words, charges] of [
      ['₱800 processing, ₱300 credit check, both deducted.', [charge('₱800', '₱800 processing'), charge('₱300', '₱300 credit check')]],
      ['We deduct ₱480 processing fee and ₱240 insurance.', [charge('₱480', '₱480 processing fee')]],
    ] as const) {
      const { values, sources } = read(words, { charges: [...charges] })
      expect([words, values.labelledFees]).toEqual([words, ''])
      expect(sources.labelledFees?.note).toBe('We could not add these up. Enter the total for the whole loan.')
    }
    expect(read('Net proceeds ₱8,850. proc fee ₱920.', { amountReceived: q('₱8,850', 'Net proceeds ₱8,850'), charges: [charge('₱920', 'proc fee ₱920', { paid: 'not-stated' })] }).values.labelledFees).toBe('')
  })
  test('one "ibabawas" is about the whole list', () => {
    for (const words of ['Ibabawas ang 200 processing fee at 160 membership.', 'Kaltas: 200 processing fee, 160 CBU.', 'Bawas ang 200 processing fee at 3% na service.']) {
      expect([words, read(words, { charges: [charge('200', '200 processing fee')] }).values.amountReceived]).toEqual([words, ''])
    }
  })
  test('each fee is paid when its own words say so', () => {
    for (const own of ['notarial fee ₱100 paid in cash at the notary', 'the other ₱100 you settle with the notary yourself', 'insurance ₱100 collected upfront in cash']) {
      const { values } = read(`Service fee ₱200 deducted, ${own}.`, { charges: [charge('₱200', 'Service fee ₱200 deducted'), charge('₱100', own, apart)] })
      expect([own, values.amountReceived, values.paidSeparately]).toEqual([own, '9,800', '100'])
    }
  })
  test('a free fee costs nothing', () => {
    for (const free of ['Processing fee ₱200 libre', 'Processing fee na ₱200 ay libre', 'Free processing fee ₱200']) {
      expect([free, read(`${free}, service fee ₱100 deducted.`, { charges: [charge('₱200', free), charge('₱100', 'service fee ₱100 deducted')] }).values.amountReceived]).toEqual([free, '9,900'])
    }
  })
  test('our own total is not used when something added to it was left out', () => {
    for (const words of ['Interest ₱500 and service fee ₱200 are added to it.', 'Interest ₱500, plus ₱200 extra interest.']) {
      expect([words, read(words, { payments: { type: 'one', quote: '' }, charges: [charge('₱500', 'Interest ₱500', { paid: 'added' })] }).values.totalRepayment]).toEqual([words, ''])
    }
  })
  test("the first month's interest is not the interest of the whole loan", () => {
    const words = "Advance deduction: first month's interest ₱400. 5 months, interest ₱400 monthly."
    expect(read(words, { charges: [charge('₱400', "first month's interest ₱400")] }).values.labelledInterest).toBe('')
  })
  test('a fee on top of every payment', () => {
    const words = '10 hulog, 1,200 bawat isa. Kada hulog may dagdag na 25 transfer fee.'
    const { values, sources } = read(words, { payments: { type: 'equal', quote: '' }, installmentAmount: q('1,200', '1,200 bawat isa'), charges: [charge('25', 'Kada hulog may dagdag na 25 transfer fee', { paid: 'added' })] })
    expect(values.installmentAmount).toBe('')
    expect(sources.installmentAmount?.quote).toBe('1,200 bawat isa / Kada hulog may dagdag na 25 transfer fee')
  })
  test('"24 semi-monthly payments" is 24, and "6 months" twice a month is 12', () => {
    const count = (words: string, value: string) => read(`Pay ${words} of ₱900 every 15th and 30th.`, {
      payments: { type: 'equal', quote: '' }, installmentCount: q(value, words), installmentEvery: { value: '', quote: 'every 15th and 30th', unit: 'half-month' },
    }).values.installmentCount
    expect([count('24 semi-monthly payments', '24'), count('24 half-month payments', '24'), count('12 bi-monthly payments', '12'), count('6 months', '6')]).toEqual(['24', '24', '12', '12'])
  })

  test.each(['if you miss a month its +150', 'if you skip a payment, add ₱150', 'when you pay behind schedule: ₱150', 'late payments cost ₱150'])('paying late: %s', (words) => {
    const quoted = q(words.includes('+') ? '150' : '₱150', words)
    expect(read(`Pay ₱11,000. ${words}.`, { lateOnce: quoted }).values).toMatchObject({ lateStated: 'yes', lateOnce: '150' })
    expect(read(`Pay ₱11,000. ${words}.`).values.lateStated).toBe('yes')
  })
  test('a late answer we cannot place is asked about, not dropped', () => {
    const { values, sources } = read('Lapses are billed ₱150.', { lateOnce: q('₱150', 'Lapses are billed ₱150') })
    expect(values).toMatchObject({ lateStated: 'yes', lateOnce: '' })
    expect(sources.lateOnce).toEqual({ quote: 'Lapses are billed ₱150', note: 'This is not one clear number. Enter it yourself.' })
  })
  test('a late rate for a time the form does not have', () => {
    for (const [words, value] of [['Late interest: 24% per year.', '24%'], ['Late penalty: 2% every 15 days.', '2%']] as const) {
      const { values } = read(words, { lateRate: { ...q(value, words.slice(0, -1)), unit: 'year', base: 'not-stated' } })
      expect([words, values.lateStated, values.lateRate]).toEqual([words, 'yes', ''])
    }
  })
  test('a total of the fees, or one written twice, does not make them unclear', () => {
    const list = 'Service charge ₱450. Insurance ₱250. Total deductions: ₱700. Net ₱9,300.'
    const listed = [charge('₱450', 'Service charge ₱450'), charge('₱250', 'Insurance ₱250'), charge('₱700', 'Total deductions: ₱700')]
    expect(read(list, { amountReceived: q('₱9,300', 'Net ₱9,300'), charges: listed }).values.labelledFees).toBe('700')
    expect(read('9,300 ang papasok, kaltas na doon ang service charge na 450 at insurance na 250.', { charges: [charge('450', 'service charge na 450'), charge('250', 'insurance na 250')] }).values.labelledFees).toBe('700')
  })
})

describe('from the third round of offers nobody had tuned for', () => {
  const read = (words: string, changes: Partial<ExtractedOffer> = {}) => fill(`Loan ₱10,000. ${words}`, { amountBorrowed: q('₱10,000', 'Loan ₱10,000'), ...changes })
  const apart = { paid: 'separately' } as const

  test('a fee paid by hand stays apart, even in a sentence about a deduction', () => {
    for (const [taken, own] of [
      ['Bawas ₱500 pag release', 'tapos ₱250 babayaran mo sa notaryo'],
      ['Service fee ₱500 withheld', 'notarial fee ₱250 payable to the notary by the borrower'],
      ['Service fee ₱500 is deducted while the', 'notarial fee ₱250 is paid by the borrower'],
    ] as const) {
      const { values } = read(`${taken}${taken.endsWith('the') ? '' : ';'} ${own}.`, { charges: [charge('₱500', taken), charge('₱250', own, apart)] })
      expect([own, values.amountReceived, values.paidSeparately]).toEqual([own, '9,500', '250'])
    }
  })
  test('a fee paid in cash needs no other word for when', () => {
    for (const own of ['Membership fee ₱150, payable directly to the notary', 'Membership fee ₱150 in cash on signing day']) {
      expect([own, read(`${own}.`, { charges: [charge('₱150', own, apart)] }).values.paidSeparately]).toEqual([own, '150'])
    }
  })
  test('interest taken in advance that the AI left out', () => {
    for (const words of ['Interest ₱500 and service fee ₱100 are deducted.', 'Less: advance interest ₱500\nLess: service fee ₱100']) {
      expect([words, read(words, { charges: [charge('₱100', 'service fee ₱100')] }).values.amountReceived]).toEqual([words, ''])
    }
  })
  test('the interest inside one payment is not the interest of the whole loan', () => {
    for (const words of ['Monthly payment ₱2,200, of which ₱2,000 is principal and ₱200 is interest.', 'Principal ₱2,000\nInterest ₱200\nMonthly payment ₱2,200']) {
      const { values } = read(words, { payments: { type: 'equal', quote: '' }, installmentAmount: q('₱2,200', 'Monthly payment ₱2,200'), charges: [charge('₱200', words.includes('is interest') ? '₱200 is interest' : 'Interest ₱200', { paid: 'added' })] })
      expect([words, values.labelledInterest]).toEqual([words, ''])
    }
  })
  test('a limit, a request or the cash is not the loan', () => {
    const borrowed = (text: string, value: string, quote: string) =>
      fill(`${text}\nTotal ₱30,000`, { amountBorrowed: q(value, quote), totalRepayment: q('₱30,000', 'Total ₱30,000') }).values.amountBorrowed
    expect(borrowed('Credit limit ₱25,000\nYou are borrowing ₱7,200', '₱25,000', 'Credit limit ₱25,000')).toBe('')
    expect(borrowed('Max loanable ₱25,000. Loan ₱7,200', '₱25,000', 'Max loanable ₱25,000')).toBe('')
    expect(borrowed('Requested ₱10,000\nApproved ₱7,000', '₱10,000', 'Requested ₱10,000')).toBe('')
    expect(borrowed('Total loan 3,300\nLess handling 165\nReleased 3,135', '3,135', 'Released 3,135')).toBe('')
    expect(borrowed('Total loan 3,300\nHandling 165\nReleased 3,135', '3,135', 'Released 3,135')).toBe('')
    expect(borrowed('Requested ₱10,000. Pay ₱11,000', '₱10,000', 'Requested ₱10,000')).toBe('10,000')
  })
  test('a second fee in cash that the AI left out', () => {
    const words = 'You pay a ₱310 notarial fee at our office on signing, plus ₱100 for the credit report, also in cash that day.'
    expect(read(words, { charges: [charge('₱310', 'You pay a ₱310 notarial fee at our office on signing', apart)] }).values).toMatchObject({ paidSeparately: '', labelledFees: '' })
  })
  test('dots that lead to a number', () => {
    const text = 'Loan amount.........10,000.00\nTotal...............12,500.00\nTerm................5 months'
    const { values } = fill(text, { amountBorrowed: q('10,000.00', 'Loan amount.........10,000.00'), totalRepayment: q('12,500.00', 'Total...............12,500.00'), term: { ...q('5', 'Term................5 months'), unit: 'month' } })
    expect(values).toMatchObject({ amountBorrowed: '10,000', totalRepayment: '12,500', termDays: '150' })
  })
  test('"60 pesos a day, 40 days" is 40 days, and "a month and 15 days" is neither', () => {
    const days = (words: string, value: string, unit: 'day' | 'month') => read(`${words}.`, { term: { ...q(value, words), unit } }).values.termDays
    expect([days('60 pesos a day, 40 days', '40', 'day'), days('₱500 a month 10 months', '10', 'month'), days('payable in a month and 15 days', '15', 'day')]).toEqual(['40', '300', ''])
  })
  test('labels of a table', () => {
    expect(read('Number of months | 2', { term: { ...q('2', 'Number of months | 2'), unit: 'month' } }).values.termDays).toBe('60')
    expect(read('\nMonths : 4', { term: { ...q('4', 'Months : 4'), unit: 'month' } }).values.termDays).toBe('120')
    expect(read('Daily payment 70. No. of days: 60', { payments: { type: 'equal', quote: '' }, installmentAmount: q('70', 'Daily payment 70'), installmentCount: q('60', 'No. of days: 60'), installmentEvery: { ...q('', 'Daily payment 70'), unit: 'day' } }).values.installmentCount).toBe('60')
  })
  test('fees with one left out were still used in the cash', () => {
    const words = 'We deduct ₱480 processing fee. Bring ₱240 for the notarial fee.'
    const { values, sources } = read(words, { charges: [charge('₱480', 'We deduct ₱480 processing fee')] })
    expect(values).toMatchObject({ amountReceived: '9,520', labelledFees: '' })
    expect(sources.labelledFees).toMatchObject({ wasRead: true })
  })
})
