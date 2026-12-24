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
    const { values, sources } = fill(text, { ...base, charges: [service, interest] })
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
    const { values, sources } = fill(text, { ...base, charges: [charge('₱200', 'Insurance ₱200', { paid: 'not-stated' })] })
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
  test('the unit must belong to the number', () => {
    const quote = '₱2,900 monthly, 4 hulog, sa loob ng 16 weeks'
    const term = (unit: 'month' | 'week') => fill(`Loan 10,000. ${quote}`, { amountBorrowed: q('10,000', 'Loan 10,000'), term: { value: '16', quote, unit } }).values.termDays
    expect(term('month')).toBe('')
    expect(term('week')).toBe('112')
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
