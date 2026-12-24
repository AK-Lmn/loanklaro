import { describe, expect, test } from 'vitest'
import { explain, formatPercent, formatPeso, formatRoughPercent } from './explain'
import { scopeReasons, toLoanInput, type FormValues } from './form'
import type { Lang } from './lang'
import { checkLoan } from './rules/check'
import { samples } from './samples'
import { TEXT } from './text'

const fair = samples.find((sample) => sample.id === 'within')!.values
const explained = (changes: Partial<FormValues> = {}, lang: Lang = 'en') => {
  const values = { ...fair, ...changes }
  const offer = toLoanInput(values)
  const result = checkLoan(offer)
  if (result.status !== 'checked') throw new Error(JSON.stringify(result))
  return explain(result, offer, scopeReasons(values), TEXT[lang])
}
const line = (changes: Partial<FormValues>, id: string) => {
  const { result, why, short } = explained(changes).limits.find((limit) => limit.id === id)!
  return { result, text: why, short }
}

test('pesos and percentages read naturally', () => {
  expect(formatPeso(1900)).toBe('₱1,900')
  expect(formatPeso(11223.3)).toBe('₱11,223.30')
  expect(formatPercent(2.626728, TEXT.en)).toBe('262.67%')
  expect(formatPercent(0.05, TEXT.en)).toBe('5%')
  expect(formatPercent(0.045, TEXT.en)).toBe('4.5%')
})

describe('the licensing warning', () => {
  test('is on both kinds of pass and nowhere else', () => {
    expect(explained().summary).toMatch(/All four.*does not mean the lender is licensed/)
    expect(explained({ lateStated: 'not-stated' })).toMatchObject({
      title: 'Within the SEC price limits so far', summary: expect.stringMatching(/late penalty was not checked.*does not mean the lender is licensed/),
    })
    expect(explained({ totalRepayment: '12,000' }).summary).not.toMatch(/licensed/)
  })
})

test('a broken limit is listed first and named in the summary', () => {
  const result = explained({ lateRate: '3', lateUnit: 'day' })
  expect(result.limits[0]).toMatchObject({ id: 'late', result: 'over' })
  expect(result.limits[0]!.why).toContain('90%')
  expect(result.summary).toBe('The late penalty is 18 times the 5% limit.')
})

test('an unclear rate shows both numbers', () => {
  const { text } = line({ amountReceived: '9,860', totalRepayment: '10,130', termDays: '7', labelledFees: '140', labelledInterest: '' }, 'effective')
  expect(text).toContain('11.74%')
  expect(text).toContain('12.27%')
})

test('a contradicting stated rate is explained, not shown as a range', () => {
  const { result, text } = line({ statedRate: '15', statedKind: 'effective', statedPeriod: 'month' }, 'effective')
  expect(result).toBe('unclear')
  expect(text).toContain('7.14%')
  expect(text).toContain('15%')
})

test('a stated interest rate over the limit is quoted as the reason', () => {
  const { result, text } = line({ statedRate: '1', statedKind: 'nominal', statedPeriod: 'day' }, 'nominal')
  expect(result).toBe('over')
  expect(text).toContain('30%')
})

test('an unclear late penalty names both readings and what to ask', () => {
  const { text } = line({
    repaymentType: 'equal', installmentAmount: '2800', installmentCount: '4', installmentEvery: '30', daysToFirstPayment: '30',
    lateRate: '0.15', lateUnit: 'day', labelledInterest: '',
  }, 'late')
  expect(text).toContain('4.5%')
  expect(text).toContain('16.07%')
  expect(text).toMatch(/ask/i)
})

const FOUR = { repaymentType: 'equal', installmentCount: '4', installmentEvery: '30', daysToFirstPayment: '30' } as const

test('a limit that was not checked says so and why', () => {
  expect(line({ lateStated: 'not-stated' }, 'late')).toMatchObject({ result: 'not-checked', text: expect.stringMatching(/No late penalty is entered/) })
  expect(line({ lateRate: '' }, 'late').text).toMatch(/could not be turned into a monthly cost/)
})

describe('a loan the limits may not cover', () => {
  test('says why and shows no limits', () => {
    const result = explained({ collateral: 'yes' })
    expect(result.limits).toEqual([])
    expect(result.summary).toBe('It has collateral, so we did not check it against the limits. The cost above comes from the numbers you entered.')
    expect(explained({ collateral: 'yes' }, 'fil').summary)
      .toBe('May sangla ang loan, kaya hindi namin ito ikinumpara sa mga limit. Galing sa mga inilagay mong numero ang gastos sa itaas.')
  })
  test('several reasons read as one sentence', () => {
    const changes = { amountBorrowed: '50,000', amountReceived: '49,800', totalRepayment: '52,000', termDays: '300', lender: 'other' } as const
    expect(explained(changes).summary)
      .toMatch(/^The lender is not a lending or financing company, it is over ₱10,000 and it is longer than 4 months, so/)
    expect(explained(changes, 'fil').summary)
      .toMatch(/^Hindi lending o financing company ang lender, lampas ₱10,000 ang loan at lampas 4 na buwan ang loan, kaya/)
  })
  test('only warns about fees nobody mentioned', () => {
    expect(explained({ collateral: 'yes', paidSeparately: '' }).assumed).toBe('No extra fees are counted. If there are any, it costs more.')
    expect(explained({ collateral: 'yes' }).assumed).toBeUndefined()
  })
})

test('a loan with only labelled fees is described as having no interest', () => {
  expect(line({ totalRepayment: '10,000', labelledInterest: '' }, 'nominal').text).toBe('The whole cost is entered as fees. The monthly rate with fees still counts it.')
  expect(line({ amountReceived: '10,000', totalRepayment: '10,000', labelledInterest: '', labelledFees: '' }, 'nominal').text)
    .toBe('This loan has no interest.')
})

describe('what we took to be true', () => {
  const lastPart = 'no collateral, cash for any use, and a loan taken, renewed or restructured on or after April 1, 2026.'
  test('is only what the borrower did not say', () => {
    expect(explained().assumed).toBe(`We assumed ${lastPart}`)
    expect(explained({ paidSeparately: '' }).assumed).toBe(`We assumed no extra fees, ${lastPart}`)
    expect(explained({ paidSeparately: '', lender: 'not-sure' }).assumed)
      .toBe(`We assumed a lending or financing company, no extra fees, ${lastPart}`)
  })
  test('reads the same in Filipino', () => {
    expect(explained({ paidSeparately: '' }, 'fil').assumed)
      .toBe('Itinuring naming walang dagdag na fees at walang sangla ang loan, puwede itong gamitin sa kahit ano, at inutang o na-renew ito, o nabago ang terms ng bayad, noong Abril 1, 2026 o pagkatapos.')
  })
})

describe('the designed screens', () => {
  const upfront = samples.find((sample) => sample.id === 'predatory')!.values
  const shorts = (changes: Partial<FormValues>, lang: Lang) => explained(changes, lang).limits.map(({ id, result, short }) => [id, result, short])
  test('over the limits', () => {
    expect(explained(upfront)).toMatchObject({ title: 'Over the SEC price limits', summary: 'With fees, the monthly rate is 21.9 times the 12% limit.' })
    expect(explained(upfront, 'fil')).toMatchObject({ title: 'Lampas sa limit ng SEC', summary: 'Buwanang rate kasama ang fees: 21.9 beses ng 12% limit.' })
    expect(shorts(upfront, 'en')).toEqual([
      ['effective', 'over', 'Per month, based on the cash you get.'],
      ['nominal', 'unclear', 'We do not know how much of the cost is interest. It could be up to 162.86% a month. The limit is 6%.'],
      ['late', 'not-checked', 'You have not added a late penalty.'],
      ['total', 'within', '₱1,900 before any late penalty. The most allowed is ₱5,000, penalties included.'],
    ])
    expect(shorts(upfront, 'fil')[1]![2]).toBe('Hindi pa alam kung magkano sa gastos ang interest. Baka umabot ito sa 162.86% bawat buwan. 6% lang ang limit.')
  })
  test('may be over the limits', () => {
    const vague = { labelledInterest: '', labelledFees: '', lateStated: '', paidSeparately: '' } as const
    expect(explained(vague)).toMatchObject({ title: 'May be over the SEC price limits', summary: 'We do not know how much of the cost is interest. That limit is 6% a month.' })
    expect(shorts(vague, 'en').map(([id]) => id)).toEqual(['nominal', 'late', 'effective', 'total'])
  })
  test('within the limits, with no lines to read but the rate', () => {
    expect(shorts({}, 'en')).toEqual([
      ['effective', 'within', 'Per month, based on the cash you get.'], ['nominal', 'within', undefined],
      ['total', 'within', undefined], ['late', 'within', undefined],
    ])
  })
})

test('two broken limits are both named', () => {
  expect(explained({ totalRepayment: '12,000', lateRate: '3', lateUnit: 'day', labelledInterest: '', labelledFees: '' }).summary)
    .toBe('With fees, the monthly rate is 22.45%, above the 12% limit. Also over the limit: late penalty.')
  expect(explained({ totalRepayment: '12,000', lateRate: '3', lateUnit: 'day', labelledInterest: '', labelledFees: '' }, 'fil').summary)
    .toBe('Buwanang rate kasama ang fees: 22.45%, lampas sa 12% limit. Lampas din sa limit: late penalty.')
})

describe('questions for the lender', () => {
  const ask = (changes: Partial<FormValues>) => explained(changes).questions
  test('cover what was left out', () => {
    expect(ask({ labelledInterest: '', labelledFees: '', lateStated: '', paidSeparately: '' })).toEqual({
      kind: 'missing',
      items: ['How much of the ₱700 is interest, and how much is fees?', 'Are there other fees I pay separately?', 'What is the penalty if I pay late?'],
    })
  })
  test('are not asked when everything is stated', () => expect(ask({})).toBeNull())
  test('are still asked when the limits may not cover the loan', () => {
    expect(ask({ collateral: 'yes', labelledInterest: '', labelledFees: '' })?.items).toEqual(['How much of the ₱700 is interest, and how much is fees?'])
  })
  test('name what is stated but not clear', () => {
    expect(ask({ statedRate: '5' })).toEqual({
      kind: 'unclear', items: ['Is the 5% rate per day, per month or for the whole loan?', 'Is 5% the interest only, or does it include fees?'],
    })
    expect(ask({ repaymentType: 'different', lateRate: '4' })?.items).toContain('How much in pesos is the late penalty on each payment?')
    expect(ask({ lateRate: '' })?.items).toEqual(['How much in pesos is the penalty for paying one day late?'])
  })
})

describe('the two languages', () => {
  const numbers = (text: string) => (text.match(/\d[\d,.]*\d|\d/g) ?? []).sort()
  const four = { repaymentType: 'equal', installmentAmount: '2800', installmentCount: '4', installmentEvery: '30', daysToFirstPayment: '30', labelledInterest: '' } as const
  test.each<Partial<FormValues>>([
    {}, { totalRepayment: '12,000', labelledInterest: '' }, { totalRepayment: '25,000', labelledInterest: '' }, { labelledInterest: '', labelledFees: '' },
    { statedRate: '1', statedKind: 'nominal', statedPeriod: 'day' }, { statedRate: '15', statedKind: 'effective', statedPeriod: 'month' },
    { statedRate: '5' }, { statedRate: '5', statedPeriod: 'month' }, { statedRate: '10', statedKind: 'nominal' }, { statedRate: '60', statedPeriod: 'year' },
    { totalRepayment: '10,000', labelledInterest: '' }, { ...four }, { ...four, lateRate: '0.15', lateUnit: 'day' }, { ...four, daysToFirstPayment: '7' },
    { ...four, amountReceived: '10,000', installmentAmount: '3000', labelledInterest: '2000', labelledFees: '' },
    { ...four, amountReceived: '9,900', installmentAmount: '3000', labelledInterest: '2000', labelledFees: '' },
    { repaymentType: 'different', lateRate: '10' }, { repaymentType: 'different', lateRate: '4' }, { repaymentType: 'different', lateRate: '', lateUnit: '', latePerDay: '100' },
    { lateStated: 'none' }, { lateStated: '' }, { lateRate: '' }, { lender: 'other' }, { lender: 'not-sure', paidSeparately: '' },
    { amountReceived: '9,860', totalRepayment: '10,130', termDays: '7', labelledFees: '140', labelledInterest: '' },
    { amountReceived: '1', totalRepayment: '10,000', termDays: '1', labelledInterest: '', labelledFees: '' },
  ])('say the same numbers about loan %#', (changes) => {
    const [en, fil] = [explained(changes), explained(changes, 'fil')]
    expect(fil.limits.map(({ id, result }) => [id, result])).toEqual(en.limits.map(({ id, result }) => [id, result]))
    const parts = (all: typeof en) => [
      all.title, all.summary, all.assumed ?? '', all.statedRate ?? '', ...(all.questions?.items ?? []),
      ...all.limits.flatMap(({ why, short }) => [why, short ?? '']),
    ]
    expect(parts(fil).map(numbers)).toEqual(parts(en).map(numbers))
    for (const [index, sentence] of parts(en).entries()) {
      if (sentence) expect(parts(fil)[index]).not.toBe(sentence)
      expect(sentence + parts(fil)[index]).not.toMatch(/undefined|NaN|\.\.| {2}/)
      // Every sentence starts with a capital, a number or a peso sign.
      expect(sentence).not.toMatch(/^\p{Ll}/u)
      expect(parts(fil)[index]).not.toMatch(/^\p{Ll}/u)
    }
  })
})

describe('the stated rate beside the real one', () => {
  const stated = (changes: Partial<FormValues>) => explained(changes).statedRate
  test('a lower stated rate is contrasted with what the borrower pays', () => {
    expect(stated({ statedRate: '5', statedKind: 'nominal', statedPeriod: 'month' }))
      .toBe('The offer says 5% a month. You really pay 7.14% a month on the cash you get.')
  })
  test('a higher stated rate never reassures', () => {
    expect(stated({ statedRate: '1', statedKind: 'nominal', statedPeriod: 'day' }))
      .toBe('The offer says 1% a day, but your amounts come to 7.14% a month. Check the amounts you entered.')
  })
  test('it is left out when the limit line already explains the conflict', () => {
    expect(stated({ statedRate: '15', statedKind: 'effective', statedPeriod: 'month' })).toBeUndefined()
  })
  test('an unclear period is not compared', () => {
    expect(stated({ statedRate: '5' })).toMatch(/without saying.*Your amounts come to 7.14% a month/)
  })
  test('a matching rate says so', () => {
    expect(stated({ statedRate: '30', statedPeriod: 'term', amountBorrowed: '10,000', amountReceived: '10,000', totalRepayment: '13,000', labelledFees: '', labelledInterest: '' }))
      .toBe('The offer says 30% for the whole loan, and your amounts match it.')
    expect(stated({ statedRate: '5', statedPeriod: 'month', amountReceived: '10,000', labelledFees: '' }))
      .toBe('The offer says 5% a month, and your amounts match it.')
  })
  const plain = { amountReceived: '10,000', labelledFees: '', labelledInterest: '' } as const
  test.each([
    ['79.59', 'year', '10,500', '30'],
    ['5.83', 'month', '11,200', '60'],
    ['8.86', 'month', '10,200', '7'],
  ] as const)('a compounded effective rate of %s%% a %s matches its loan', (statedRate, statedPeriod, totalRepayment, termDays) => {
    expect(stated({ ...plain, statedRate, statedPeriod, statedKind: 'effective', totalRepayment, termDays })).toMatch(/your amounts match it/)
  })
  test('equal rates match despite rounding noise', () => {
    expect(stated({ ...plain, amountBorrowed: '1000', amountReceived: '1000', totalRepayment: '1055.75', statedRate: '66.9', statedPeriod: 'year' }))
      .toMatch(/your amounts match it/)
  })
  test('huge rates are compared as numbers', () => {
    expect(stated({ ...plain, amountBorrowed: '5000', amountReceived: '100', totalRepayment: '5000', termDays: '1', statedRate: '4000', statedPeriod: 'day', statedKind: 'nominal' }))
      .not.toMatch(/match/)
  })
  test('the stated rate keeps the digits typed', () => {
    expect(stated({ statedRate: '0.067', statedPeriod: 'day', statedKind: 'nominal' })).toMatch(/^The offer says 0.067% a day/)
  })
  test('a card never says a rate both matches and conflicts', () => {
    const result = explained({ ...plain, totalRepayment: '11,200.90', labelledFees: '1200.90', paidSeparately: '0', statedRate: '12.014', statedPeriod: 'month', statedKind: 'effective' })
    expect(result.limits.find(({ id }) => id === 'effective')!.why).toContain('Check the amounts')
    expect(result.statedRate).toBeUndefined()
  })
  test('it is still mentioned when no rate can be worked out', () => {
    expect(stated({ repaymentType: 'different', statedRate: '1', statedPeriod: 'day' })).toMatch(/1% a day.*cannot be compared/)
  })
  test('nothing is shown when no rate was stated', () => expect(explained().statedRate).toBeUndefined())
})

describe('sentences give the true reason', () => {
  test('fully labelled flat interest is not blamed on missing labels', () => {
    const { result, text } = line({
      ...FOUR, amountReceived: '10,000', installmentAmount: '3000', labelledInterest: '2000', labelledFees: '',
    }, 'nominal')
    expect(result).toBe('unclear')
    expect(text).toContain('what you still owe')
    expect(text).not.toMatch(/which charges|how much is fees/)
  })
  test('installments with unlabelled pesos name both causes', () => {
    const { text } = line({ ...FOUR, amountReceived: '9,900', installmentAmount: '3000', labelledInterest: '2000', labelledFees: '' }, 'nominal')
    expect(text).toMatch(/which charges are interest and on whether it is counted on the whole loan or on what you still owe/)
  })
  test('one payment is never told about what is still owed', () => {
    const { result, text } = line({ amountBorrowed: '5000', amountReceived: '5000', totalRepayment: '5301', labelledInterest: '300', labelledFees: '' }, 'nominal')
    expect(result).toBe('unclear')
    expect(text).not.toContain('still owe')
  })
  test('a stated rate is not passed off as a calculated one', () => {
    const { text } = line({
      ...FOUR, amountReceived: '10,000', installmentAmount: '3000', labelledInterest: '2000', labelledFees: '', statedRate: '5.5', statedPeriod: 'month', statedKind: 'nominal',
    }, 'nominal')
    expect(text).toMatch(/^The rate the offer states comes to 5.5% a month, but it could be up to 7.71%/)
  })
  test('a pass on an unstated penalty base is an upper bound', () => {
    expect(line({ ...FOUR, installmentAmount: '2800', labelledInterest: '', lateRate: '1' }, 'late').text).toMatch(/^No more than 3.57%/)
  })
  test('a stated interest rate above the pesos is not hidden', () => {
    expect(line({ amountReceived: '9,500', totalRepayment: '10,000', labelledFees: '500', labelledInterest: '', statedRate: '5', statedKind: 'nominal', statedPeriod: 'month' }, 'nominal').text)
      .toBe('The rate the offer states comes to 5% a month. The limit is 6%.')
  })
  test('no late penalty is a pass even when the payments differ', () => {
    expect(line({ repaymentType: 'different', lateStated: 'none' }, 'late'))
      .toMatchObject({ result: 'within', text: 'The offer says there is no late penalty.' })
  })
  test('a penalty measured on the total of different payments is a minimum', () => {
    expect(line({ repaymentType: 'different', lateRate: '', lateUnit: '', latePerDay: '100' }, 'late').text).toMatch(/^At least 28.57%/)
  })
  test('a first payment on an odd date is named as the reason', () => {
    const result = explained({ ...FOUR, installmentAmount: '2800', daysToFirstPayment: '7', labelledInterest: '' })
    expect(result.summary).toMatch(/first payment/)
    expect(result.limits.find(({ id }) => id === 'effective')!.why).toMatch(/first payment/)
    expect(result.summary).not.toMatch(/uneven|differ/)
  })
})

test('the last payment is counted on the dates entered', () => {
  const lastDay = (gap: string) => explained({
    ...FOUR, installmentAmount: '2800', installmentEvery: 'other', customGap: gap, daysToFirstPayment: gap, labelledInterest: '',
  }).lastPaymentDay
  expect(lastDay('31')).toBe(124)
  expect(lastDay('28')).toBe(112)
  expect(explained().lastPaymentDay).toBe(30)
})

test('absurd rates stay readable', () => {
  expect(formatPercent(Infinity, TEXT.en)).toBe('over 100,000%')
  expect(formatPercent(1e90, TEXT.en)).toBe('over 100,000%')
})

describe('a stated rate the offer does not explain', () => {
  const eight = { amountReceived: '9,200', totalRepayment: '10,000', labelledInterest: '', labelledFees: '800' }
  test('asks whether it is the interest rate', () => {
    expect(line({ ...eight, statedRate: '8', statedPeriod: 'month' }, 'nominal')).toMatchObject({
      result: 'unclear',
      text: 'The offer says 8% a month without saying if that is the interest rate. The limit on interest is 6% a month. Ask the lender what the rate covers.',
    })
  })
  test('asks for the period of an interest rate', () => {
    expect(line({ ...eight, statedRate: '10', statedKind: 'nominal' }, 'nominal')).toMatchObject({
      result: 'unclear',
      text: 'The offer says 10% interest without saying per day, month or loan. The limit is 6% a month. Ask the lender which one it is.',
    })
  })
})

test('a stated interest rate is named when uneven payments have no other rate', () => {
  expect(line({ repaymentType: 'different', labelledInterest: '', statedRate: '10', statedPeriod: 'month', statedKind: 'nominal' }, 'nominal'))
    .toMatchObject({ result: 'over', text: 'The rate the offer states comes to 10% a month, above the 6% limit.' })
})

test('a loan due in 28 days still says 28 days', () => {
  expect(explained({ termDays: '28' }).lastPaymentDay).toBe(28)
})

test('interest the offer states as a percentage is not asked for again', () => {
  const stated: Partial<FormValues> = {
    amountReceived: '10,000', totalRepayment: '10,500', labelledInterest: '', labelledFees: '', statedRate: '5', statedPeriod: 'month', statedKind: 'nominal',
  }
  expect(explained(stated).questions).toBeNull()
  expect(explained({ ...stated, statedRate: '3' }).questions!.items[0]).toBe('How much of the ₱500 is interest, and how much is fees?')
  expect(explained({ ...stated, statedKind: '' }).questions!.items[0]).toContain('How much of the ₱500')
  expect(explained({ ...stated, amountReceived: '9,800', labelledFees: '200' }).questions).toBeNull()
})

describe('a result that only depends on how the rate is counted', () => {
  const monthly: Partial<FormValues> = {
    amountReceived: '10,000', repaymentType: 'equal', installmentAmount: '3,000', installmentCount: '4', installmentEvery: '30', daysToFirstPayment: '30',
    labelledInterest: '2,000', labelledFees: '', lateStated: 'none',
  }
  const weekly: Partial<FormValues> = { amountBorrowed: '5,000', amountReceived: '4,866', totalRepayment: '5,000', termDays: '7', labelledInterest: '', labelledFees: '134' }
  test('does not blame the offer', () => {
    expect(explained(monthly).summary).toBe('Over or within the limit, depending on how this is counted: monthly interest.')
    expect(explained(weekly).summary).toBe('Over or within the limit, depending on how this is counted: monthly rate with fees.')
    expect(explained(weekly, 'fil').summary).toContain('Depende sa paraan ng pagkuwenta')
  })
  test('stops asking once the offer\'s answer is in', () => {
    expect(explained(monthly).questions!.items).toEqual(['Is the interest counted on the whole loan, or on what I still owe?'])
    expect(explained({ ...monthly, statedRate: '5', statedPeriod: 'month', statedKind: 'nominal' }).questions).toBeNull()
    expect(explained(weekly).questions!.items).toEqual(['What is the effective monthly rate of this loan?'])
    expect(explained({ ...weekly, statedRate: '11.8', statedPeriod: 'month', statedKind: 'effective' }).questions).toBeNull()
  })
  test('blames the split between interest and fees when that is what is unclear', () => {
    const blank = { ...monthly, labelledInterest: '' }
    const stated = (rate: string) => explained({ ...blank, statedRate: rate, statedPeriod: 'month', statedKind: 'nominal' })
    const why = (rate: string) => stated(rate).limits.find(({ id }) => id === 'nominal')!.why
    expect(stated('3').summary).toBe('We do not know how much of the cost is interest. That limit is 6% a month.')
    expect(stated('3').questions!.items[0]).toContain('How much of the ₱2,000 is interest')
    expect(why('3')).toContain('which charges are interest')
    expect(stated('5').summary).toContain('depending on how this is counted')
    expect(why('5')).not.toContain('which charges are interest')
  })
  test('blames the offer when its rate has a part missing', () => {
    for (const part of [{ statedPeriod: '' }, { statedKind: '' }] as const) {
      const result = explained({ ...monthly, statedRate: '10', statedPeriod: 'month', statedKind: 'nominal', ...part })
      expect(result.summary).toContain('not clear enough')
      expect(result.questions!.items.join()).toContain('10%')
    }
  })
  test('one payment in 28 days may count as a month or as 28 days', () => {
    const days28 = { amountReceived: '10,000', totalRepayment: '10,600', termDays: '28', labelledInterest: '', labelledFees: '', statedRate: '6', statedPeriod: 'month', statedKind: 'nominal' } as const
    const result = explained(days28)
    expect(result.summary).toContain('depending on how this is counted')
    expect(result.questions).toBeNull()
    expect(line(days28, 'nominal').text).toContain('whether the days are counted exactly or in whole months')
  })
  test('never tells the borrower to ask for what is already stated', () => {
    expect(line({ ...weekly, statedRate: '11.8', statedPeriod: 'month', statedKind: 'effective' }, 'effective').text).not.toContain('Ask the lender')
    expect(line({ ...monthly, statedRate: '5', statedPeriod: 'month', statedKind: 'nominal' }, 'nominal').text).not.toContain('Ask the lender')
  })
  test('an offer that contradicts itself gets a question about it', () => {
    const items = explained({ statedRate: '15', statedKind: 'effective', statedPeriod: 'month' }).questions!.items
    expect(items).toEqual(['Your offer says 15% a month, but the amounts come to 7.14% a month. Which is right?'])
  })
  test('an offer that contradicts itself is still called unclear', () => {
    expect(explained({ statedRate: '15', statedKind: 'effective', statedPeriod: 'month' }).summary).toContain('not clear enough')
  })
})

test('a rate we converted is not quoted as the offer\'s own words', () => {
  const daily: Partial<FormValues> = { totalRepayment: '11,000', labelledInterest: '', labelledFees: '', statedRate: '0.1', statedPeriod: 'day', statedKind: 'nominal' }
  expect(line(daily, 'nominal').text).toContain('The rate the offer states comes to 3% a month')
})

function four(payment: string): Partial<FormValues> {
  return { repaymentType: 'equal', installmentAmount: payment, installmentCount: '4', installmentEvery: '30', daysToFirstPayment: '30' }
}
test.each<[string, Partial<FormValues>]>([
  ['1% a week for 28 days', { totalRepayment: '10,400', termDays: '28', statedRate: '1', statedPeriod: 'week' }],
  ['0.2% a day for 31 days', { totalRepayment: '10,620', termDays: '31', statedRate: '0.2', statedPeriod: 'day' }],
  ['3% on the balance still owed', { ...four('2,690.27'), statedRate: '3', statedPeriod: 'month' }],
  ['the same, rounded up to whole pesos', { ...four('2,691'), statedRate: '3', statedPeriod: 'month' }],
  ['a flat rate with rounded weekly payments', { ...four('934'), installmentCount: '12', installmentEvery: '7', daysToFirstPayment: '7', statedRate: '1', statedPeriod: 'week' }],
  ['monthly payments that start after 31 days', { ...four('3,000'), daysToFirstPayment: '31', statedRate: '5', statedPeriod: 'month' }],
  ['monthly payments that start after 28 days', { ...four('3,000'), daysToFirstPayment: '28', statedRate: '5', statedPeriod: 'month' }],
  ['one payment after two calendar months', { totalRepayment: '10,600', termDays: '61', statedRate: '3', statedPeriod: 'month' }],
  ['one payment after three calendar months', { totalRepayment: '10,900', termDays: '92', statedRate: '3', statedPeriod: 'month' }],
  ['interest in pesos beside rounded payments', { ...four('934'), installmentCount: '12', installmentEvery: '7', daysToFirstPayment: '7', labelledInterest: '1,200', statedKind: '' }],
])('%s is recognised as the whole cost', (_, changes) => {
  const items = explained({ amountReceived: '10,000', labelledInterest: '', labelledFees: '', statedKind: 'nominal', ...changes }).questions?.items ?? []
  expect(items.filter((item) => item.startsWith('How much of'))).toEqual([])
})
test('interest that does not cover the cost is still asked about', () => {
  const asked = (changes: Partial<FormValues>) => explained({ amountReceived: '10,000', labelledInterest: '', labelledFees: '', ...changes }).questions!.items[0]
  expect(asked({ ...four('950'), installmentCount: '12', installmentEvery: '7', daysToFirstPayment: '7', labelledInterest: '1,200' })).toContain('How much of the ₱1,400')
  expect(asked({ ...four('3,000'), daysToFirstPayment: '31', statedRate: '4', statedPeriod: 'month', statedKind: 'nominal' })).toContain('How much of the ₱2,000')
})
test('a loan of two calendar months is not told to check its amounts', () => {
  const months: Partial<FormValues> = { amountReceived: '10,000', termDays: '61', labelledInterest: '', labelledFees: '', statedRate: '3', statedPeriod: 'month', statedKind: 'nominal' }
  expect(explained({ ...months, totalRepayment: '10,600' }).statedRate).toBe('The offer says 3% a month, and your amounts match it.')
  expect(explained({ ...months, totalRepayment: '10,500' }).statedRate).toContain('Check the amounts')
})
test.each(['en', 'fil'] as const)('one rate is not shown as a range (%s)', (lang) => {
  expect(TEXT[lang].result.howRate('7.14%', '7.14%', '7.14%').match(/7\.14%/g)).toHaveLength(1)
  expect(TEXT[lang].result.howRate('7.14%', '7%', '8%')).toMatch(/7%.*8%/)
})

test('a rate far over the limit is shown whole, and one near it keeps its decimals', () => {
  expect(formatRoughPercent(2.626728, TEXT.en)).toBe('263%')
  expect(formatRoughPercent(1, TEXT.en)).toBe('100%')
  expect(formatRoughPercent(0.1201, TEXT.en)).toBe('12.01%')
  expect(formatRoughPercent(5000, TEXT.en)).toBe(formatPercent(5000, TEXT.en))
})

// Found on 25 Dec 2026: fair loans that were called over the limit, or refused.
describe('a lender may count in whole months, or in days', () => {
  const plain: Partial<FormValues> = { amountReceived: '10,000', labelledInterest: '', labelledFees: '', lateStated: 'none' }
  const one = (total: string, days: string, changes: Partial<FormValues> = {}) => explained({ ...plain, totalRepayment: total, termDays: days, ...changes })
  const each = (amount: string, count: string, every: FormValues['installmentEvery'], first: string, changes: Partial<FormValues> = {}) =>
    explained({ ...plain, repaymentType: 'equal', totalRepayment: '', termDays: '', installmentAmount: amount, installmentCount: count, installmentEvery: every, daysToFirstPayment: first, ...changes })
  const interest = ({ limits }: ReturnType<typeof explained>) => limits.find(({ id }) => id === 'nominal')!

  test.each([
    ['2 payments', each('5,600', '2', '30', '28', { labelledInterest: '1,200' })],
    ['3 payments', each('3,933.33', '3', '30', '28', { labelledInterest: '1,800' })],
    ['4 payments', each('3,100', '4', '30', '28', { labelledInterest: '2,400' })],
    ['59 days', one('11,200', '59', { labelledInterest: '1,200', statedRate: '6', statedPeriod: 'month', statedKind: 'nominal' })],
    ['89 days', one('11,800', '89', { labelledInterest: '1,800' })],
  ])('6%% a month over short months is not called over: %s', (_, result) => expect(result.title).toBe('May be over the SEC price limits'))
  test('a little over 6% a month for two long months is not a clear pass', () => {
    expect(interest(one('11,240', '62', { labelledInterest: '1,240' }))).toMatchObject({ result: 'unclear', why: 'Between 6% and 6.2% a month, depending on whether the days are counted exactly or in whole months. The limit is 6%.' })
  })
  test('interest that is over however it is counted stays over', () => {
    expect(one('11,300', '59', { labelledInterest: '1,300' }).title).toBe('Over the SEC price limits')
    expect(each('5,700', '2', '30', '28', { labelledInterest: '1,400' }).title).toBe('Over the SEC price limits')
  })

  const stated = (statedRate: string, statedPeriod: FormValues['statedPeriod']) => ({ statedRate, statedPeriod, statedKind: 'nominal' }) as const
  test('a rate for the whole loan is counted the same way as its pesos', () => {
    expect(interest(one('10,620', '31', { labelledInterest: '620', ...stated('6.2', 'term') }))).toMatchObject({ result: 'unclear', short: 'Between 6% and 6.2% a month. The limit is 6%.' })
    expect(interest(each('3,120', '4', 'other', '31', { customGap: '31', labelledInterest: '2,480', ...stated('24.8', 'term') })).result).toBe('unclear')
  })
  test('73% a year is 6% for 30 days', () => {
    const result = one('10,600', '30', { labelledInterest: '600', ...stated('73', 'year') })
    expect(result.title).toBe('Within the SEC price limits')
    expect(result.statedRate).toContain('your amounts match it')
    expect(one('10,600', '30', { labelledInterest: '600', ...stated('72', 'year') }).statedRate).toContain('your amounts match it')
    expect(one('10,600', '30', { labelledInterest: '600', ...stated('80', 'year') }).title).toBe('Over the SEC price limits')
  })

  test('equal payments rounded down to whole pesos are accepted', () => {
    expect(each('1,833', '6', '15', '15', { labelledInterest: '1,000' }).title).toBe('Within the SEC price limits')
    expect(each('933', '12', '7', '7', { labelledInterest: '1,200' }).title).toBe('May be over the SEC price limits')
    expect(each('83', '12', '7', '7', { amountBorrowed: '1,000', amountReceived: '1,000' }).title).toBe('Within the SEC price limits')
    expect(() => each('1,800', '6', '15', '15', { labelledInterest: '1,000' })).toThrow('labels-exceed-cost')
  })

  test('a late percentage of the loan amount is measured against the payment', () => {
    const late = (lateBase: FormValues['lateBase'], lateRate = '5.4') =>
      one('11,000', '60', { labelledInterest: '1,000', lateStated: 'yes', lateRate, lateUnit: 'month', lateBase }).limits.find(({ id }) => id === 'late')!
    expect(late('loan')).toMatchObject({ result: 'within', why: expect.stringContaining('4.91%') })
    expect(late('overdue')).toMatchObject({ result: 'over' })
    // Not stated, and only one of the two ways to read it is over.
    expect(late('')).toMatchObject({ result: 'unclear', why: expect.stringMatching(/Between 4.91% and 5.4%.*late payment or the loan amount/) })
    expect(late('', '90')).toMatchObject({ result: 'over', why: expect.stringContaining('90%') })
    expect(late('', '5')).toMatchObject({ result: 'within', why: expect.stringMatching(/^5% a month/) })
  })

  test.each([
    ['28 days', '6,500', '28', '28', 'You really pay 30% a month'],
    ['28 days with a small difference', '5,300', '28', '5.6', 'You really pay 6% a month'],
    ['30 days', '6,500', '30', '28', 'You really pay 30% a month'],
    ['28 days that match', '6,500', '28', '30', 'your amounts match it'],
    ['59 days that match', '6,500', '59', '30', 'your amounts match it'],
    ['45 days that match', '6,500', '45', '30', 'your amounts match it'],
  ])('a rate for the whole loan is compared with the whole cost: %s', (_, total, days, rate, expected) => {
    const loan = { amountBorrowed: '5,000', amountReceived: '5,000', statedRate: rate, statedPeriod: 'term' } as const
    expect(one(total, days, loan).statedRate).toContain(expected)
    expect(one(total, days, { ...loan, statedKind: 'nominal' }).statedRate).toContain(expected)
  })
  test.each([
    ['5,442', '59', '0.15', 'day'], ['3,267', '89', '0.1', 'day', '3,000'], ['5,667', '89', '0.15', 'day'], ['5,465', '31', '0.3', 'day'], ['5,210', '31', '0.95', 'week'],
    ['12,400', '365', '2', 'month', '10,000'], ['11,800', '182', '3', 'month', '10,000'], ['8,800', '152', '2', 'month', '8,000'], ['5,590', '59', '6', 'month'],
  ] as const)('%s after %s days matches %s%% a %s', (total, days, statedRate, statedPeriod, loan: string = '5,000') => {
    const result = one(total, days, { amountBorrowed: loan, amountReceived: loan, statedRate, statedPeriod, statedKind: 'nominal' })
    expect(result.statedRate).toContain('your amounts match it')
    expect(JSON.stringify(result.questions)).not.toContain('How much of the')
  })
  test('a daily rate is compared on the days between payments', () => {
    expect(each('2,734.85', '2', 'other', '31', { customGap: '31', amountBorrowed: '5,000', amountReceived: '5,000', ...stated('0.2', 'day') }).statedRate).toContain('your amounts match it')
  })
  test('a rate for the whole loan gives the same result as its pesos when the first payment is early', () => {
    const loan = { amountBorrowed: '10,000', amountReceived: '10,000' }
    const inPesos = each('3,933.33', '3', '30', '28', { ...loan, labelledInterest: '1,800' })
    const asRate = each('3,933.33', '3', '30', '28', { ...loan, ...stated('18', 'term') })
    expect(asRate.title).toBe('May be over the SEC price limits')
    expect(asRate.title).toBe(inPesos.title)
    expect(each('2,650', '2', '15', '14', { amountBorrowed: '5,000', amountReceived: '5,000', ...stated('6', 'term') }).title).toBe('May be over the SEC price limits')
    expect(each('3,933.33', '3', '30', '28', { ...loan, ...stated('19', 'term') }).title).toBe('Over the SEC price limits')
  })
})

describe('payments that are not even', () => {
  const plain: Partial<FormValues> = { amountReceived: '10,000', labelledInterest: '', labelledFees: '', lateStated: 'none', totalRepayment: '', termDays: '' }
  const odd = (amount: string, changes: Partial<FormValues> = {}): Partial<FormValues> =>
    ({ ...plain, repaymentType: 'equal', installmentAmount: amount, installmentCount: '3', installmentEvery: '30', daysToFirstPayment: '40', ...changes })
  const different = (total: string, changes: Partial<FormValues> = {}): Partial<FormValues> =>
    ({ ...plain, repaymentType: 'different', totalRepayment: total, termDays: '60', ...changes })

  test('an odd first payment over the limit shows its rate', () => {
    const weekly = odd('2,500', { amountBorrowed: '5,000', amountReceived: '5,000', installmentEvery: '7', daysToFirstPayment: '8' })
    expect(explained(weekly).summary).toBe('With fees, the monthly rate is 7.7 times the 12% limit.')
    expect(line(weekly, 'effective').text).toBe('92.34% a month on the cash you get, 7.7 times the 12% limit.')
    // The rate can be worked out, so the interest line may not say it cannot.
    expect(line(weekly, 'nominal')).toMatchObject({ result: 'not-checked', text: 'The wait for the first payment does not match the gap between payments, so we could not check this limit in full.' })
    expect(explained(weekly).questions?.items.join()).not.toContain('effective monthly rate')
  })
  test('one that is not over is no pass, and nobody is told that a rate is impossible', () => {
    expect(explained(odd('3,400')).summary).toBe('The wait for the first payment does not match the gap between payments, so we could not check the monthly rate in full. This is not a pass.')
  })
  test('different payments show the least the rate can be', () => {
    expect(explained(different('14,000')).summary).toBe('With fees, the monthly rate is at least 18.32%, above the 12% limit.')
    expect(line(different('14,000'), 'effective').text).toBe('At least 18.32% a month on the cash you get, above the 12% limit.')
    expect(explained(different('14,000'), 'fil').summary).toBe('Buwanang rate kasama ang fees: hindi bababa sa 18.32%, lampas sa 12% limit.')
  })
  test('pesos called interest are quoted as the reason', () => {
    expect(line(odd('4,200', { labelledInterest: '2,600' }), 'nominal').text).toBe('The pesos called interest come to 7.8% a month, above the 6% limit.')
    expect(explained(odd('4,200', { labelledInterest: '2,600' })).summary).toContain('interest')
  })
  test('a stated rate over the limit is named as the reason', () => {
    const loan = odd('3,600', { amountReceived: '9,500', statedRate: '20', statedKind: 'effective', statedPeriod: 'month' })
    expect(explained(loan).title).toBe('May be over the SEC price limits')
    expect(line(loan, 'effective')).toMatchObject({ result: 'unclear', text: 'The offer states 20% a month. The limit with fees is 12% a month.' })
  })
  test.each([odd('2,500', { amountBorrowed: '5,000', amountReceived: '5,000' }), odd('3,400'), different('14,000'), different('10,200'),
    different('14,000', { statedRate: '1', statedPeriod: 'day' }), odd('3,600', { statedRate: '20', statedKind: 'effective' })])('both languages say the same numbers %#', (loan) => {
    const numbers = (lang: Lang) => (JSON.stringify(explained(loan, lang)).match(/\d[\d,.]*\d|\d/g) ?? []).sort()
    expect(numbers('fil')).toEqual(numbers('en'))
  })
})

test('an effective rate with no period is asked about, never passed', () => {
  const result = explained({ statedRate: '20', statedKind: 'effective' })
  expect(result.title).toBe('May be over the SEC price limits')
  expect(result.questions!.items[0]).toBe('Is the 20% rate per day, per month or for the whole loan?')
})

test('interest stated per week is explained by how the days are counted', () => {
  const loan: Partial<FormValues> = { amountReceived: '10,000', totalRepayment: '10,600', termDays: '28', labelledFees: '', statedRate: '1.5', statedKind: 'nominal', statedPeriod: 'week' }
  const why = 'Between 6% and 6.43% a month, depending on whether the days are counted exactly or in whole months. The limit is 6%.'
  expect(line({ ...loan, labelledInterest: '600' }, 'nominal').text).toBe(why)
  // The pesos alone would pass, so only the stated rate can be over.
  const lower: Partial<FormValues> = { ...loan, totalRepayment: '10,500', labelledInterest: '500' }
  expect(line(lower, 'nominal')).toMatchObject({ result: 'unclear', text: expect.stringMatching(/6% a month, but it could be up to 6.43%, depending on whether the days/) })
  expect(explained(lower).summary).toContain('depending on how this is counted')
  expect(line({ ...lower, statedRate: '6', statedPeriod: 'term' }, 'nominal').text).toMatch(/up to 6.43%, depending on whether the days/)
})

describe('a rate for the whole loan paid in installments', () => {
  const twenty = (payment: string, changes: Partial<FormValues> = {}) =>
    explained({ amountReceived: '10,000', labelledInterest: '', labelledFees: '', ...four(payment), statedRate: '20', statedKind: 'nominal', statedPeriod: 'term', ...changes })
  test('is compared in pesos', () => {
    expect(twenty('3,000').statedRate).toBe('The offer says 20% for the whole loan, and your amounts match it.')
    // 20% over 4 months is 5% a month, like these payments, so only pesos show the gap.
    expect(twenty('2,820.12').statedRate).toBe('The offer says 20% for the whole loan, which is ₱2,000, but the cost comes to ₱1,280.48. Check the amounts you entered.')
    expect(twenty('3,200').statedRate).toContain('You really pay')
    expect(twenty('2,820.12', { statedKind: '' }).statedRate).not.toContain('match')
  })
  test('does not explain a cost that it does not come to', () => {
    expect(twenty('2,820.12').questions!.items[0]).toContain('How much of the ₱1,280.48')
  })
})

test('rounding is not a reason to check the amounts', () => {
  const fourAndAQuarter = { amountBorrowed: '500', amountReceived: '500', labelledInterest: '', labelledFees: '', statedRate: '4.25', statedPeriod: 'month' } as const
  expect(explained({ ...fourAndAQuarter, totalRepayment: '521' }).statedRate).toContain('your amounts match it')
  expect(explained({ ...fourAndAQuarter, totalRepayment: '515' }).statedRate).toContain('Check the amounts')
  // 9.05%, stated with one decimal.
  const mocasa = { amountReceived: '9,467', labelledInterest: '', labelledFees: '533', ...four('3,743'), installmentCount: '3', statedKind: 'effective', statedPeriod: 'month' } as const
  expect(explained({ ...mocasa, statedRate: '9.1' }).statedRate).toBe('The offer says 9.1% a month. Your amounts come to 9.05% a month on the cash you get.')
  expect(explained({ ...mocasa, statedRate: '9.3' }).statedRate).toContain('Check the amounts')
})

test('a stated rate over the limit is quoted as a reader would work it out', () => {
  const early: Partial<FormValues> = {
    amountReceived: '10,000', repaymentType: 'equal', installmentAmount: '5,900', installmentCount: '2', installmentEvery: '30', daysToFirstPayment: '15',
    labelledInterest: '1,800', labelledFees: '', statedRate: '0.4', statedKind: 'nominal', statedPeriod: 'day',
  }
  expect(line(early, 'nominal').text).toBe('The rate the offer states comes to 12% a month, 2 times the 6% limit.')
  // 28 days may count as a month, but 0.3% a day is still 9% a month.
  const days28: Partial<FormValues> = { amountReceived: '10,000', totalRepayment: '10,840', termDays: '28', labelledInterest: '840', labelledFees: '', statedRate: '0.3', statedKind: 'nominal', statedPeriod: 'day' }
  expect(line(days28, 'nominal').text).toContain('comes to 9% a month')
  expect(explained(days28).summary).toContain('9%')
  // Within the limit too: 0.196% a day is 5.88% a month.
  const twice: Partial<FormValues> = { ...early, installmentAmount: '5,550', installmentEvery: 'other', customGap: '28', daysToFirstPayment: '27', labelledInterest: '', statedRate: '0.196' }
  expect(line(twice, 'nominal')).toMatchObject({ text: expect.stringContaining('comes to 5.88% a month'), short: expect.stringContaining('Between 5.88% and') })
})

test('a rate with no period is not said to disagree with amounts it may match', () => {
  const loan: Partial<FormValues> = { amountReceived: '9,900', totalRepayment: '10,300', termDays: '15', labelledInterest: '300', labelledFees: '100', statedRate: '8.08', statedKind: 'effective' }
  expect(line(loan, 'effective')).toMatchObject({
    result: 'unclear', text: 'The offer says 8.08% without saying per day, month or loan. The limit with fees is 12% a month. Ask the lender which one it is.',
  })
  expect(line({ ...loan, repaymentType: 'different', statedRate: '20' }, 'effective').text).toContain('without saying per day, month or loan')
  expect(explained(loan, 'fil').limits[0]!.why).toBe('8.08% ang nakasulat sa offer, pero hindi sinabi kung bawat araw, bawat buwan o para sa buong loan. 12% bawat buwan ang limit kasama ang fees. Itanong sa lender kung alin dito.')
})

test('amounts over a limit do not match a stated rate that is within it', () => {
  const loan = (totalRepayment: string, statedRate: string, changes: Partial<FormValues>) =>
    explained({ amountBorrowed: '500', amountReceived: '500', totalRepayment, labelledInterest: '', labelledFees: '', statedRate, statedPeriod: 'month', ...changes }).statedRate
  expect(loan('561', '12', { statedKind: 'effective' })).toBe('The offer says 12% a month. You really pay 12.2% a month on the cash you get.')
  expect(loan('531', '6', { statedKind: 'nominal', labelledInterest: '31' })).toBe('The offer says 6% a month. You really pay 6.2% a month on the cash you get.')
  expect(loan('531', '6', { statedKind: '', labelledInterest: '31' })).toContain('You really pay 6.2%')
  // The stated rate is over the limit itself, so nothing is hidden.
  expect(loan('540', '8', { statedKind: '', labelledInterest: '40' })).toContain('match it')
  expect(loan('565', '13', { statedKind: 'effective' })).toContain('match it')
})

test('6% interest rounded to a whole peso passes with its stated rate', () => {
  const loan: Partial<FormValues> = { amountBorrowed: '1,025', amountReceived: '1,025', totalRepayment: '1,087', labelledFees: '', labelledInterest: '', lateStated: 'none', statedRate: '6', statedKind: 'nominal', statedPeriod: 'month' }
  expect(explained(loan).title).toBe('Within the SEC price limits')
  expect(explained({ ...loan, labelledInterest: '62', statedRate: '' }).title).toBe('Over the SEC price limits')
})
