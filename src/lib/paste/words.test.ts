import { describe, expect, test } from 'vitest'
import { removeContacts } from './contacts'
import { hasUnit, markNumbers, numbersIn, quoteIsIn, soleNumber } from './words'

describe('numbers in an offer', () => {
  test.each([
    ['₱5,000', 5000],
    ['PHP 5,000.00', 5000],
    ['5000php', 5000],
    ['5k', 5000],
    ['1.5K', 1500],
    ['10 thousand', 10000],
    ['5 libo', 5000],
    ['limang libo', 5000],
    ['sampung libong piso', 10000],
    ['3.5%', 3.5],
    ['0.125%', 0.125],
    ['14-day', 14],
    ['four', 4],
    ['dalawang', 2],
    ['₱5 k', 5000],
    ['5kphp', 5000],
    ['apat na libo', 4000],
    ['9.017% per month', 9.017],
    ['1.125 percent', 1.125],
    ['isang milyong piso', 1_000_000],
  ])('%s is %d', (text, expected) => expect(soleNumber(text)).toBe(expected))
  test.each(['', 'none', '1-3%', '5,000 to 10,000', '5.000', '10,00', 'someone', 'phone', 'limang daan', 'five hundred', 'twenty-five', "dalawampu't lima",
    'labing-apat', "dalawa't kalahating libo", 'isang buwan at kalahati', '5 libo at limang daan', 'limandaang piso', '2 and a half months', 'two and a half months', 'limang daang piso', 'tatlong daang piso', 'dalawang libo at limang daang piso', 'apat na raang piso', 'sanlibo', '₱5,OOO'])('%s is not one clear number', (text) => {
    expect(soleNumber(text)).toBeUndefined()
  })
  test('are all found in a sentence', () => {
    expect(numbersIn('Loan 5k, 4x3,500, 2% fee')).toEqual([5000, 4, 3500, 2])
  })
})

describe('quotes', () => {
  const text = 'Hi po!  Loan amount:\n₱5,000 – “no collateral”.'
  test('match across spacing, case and quote marks', () => {
    expect(quoteIsIn('loan amount: ₱5,000 - "No collateral"', text)).toBe(true)
  })
  test('must really be in the text', () => {
    expect(quoteIsIn('Loan amount: ₱6,000', text)).toBe(false)
    expect(quoteIsIn('', text)).toBe(false)
    expect(quoteIsIn(' . ', text)).toBe(false)
  })
  test('never match in the middle of a number', () => {
    expect(quoteIsIn('5% per month', 'Late penalty: 15% per month')).toBe(false)
    expect(quoteIsIn('5,000', 'Loan ₱15,000')).toBe(false)
    expect(quoteIsIn('Loan ₱15', 'Loan ₱15,000')).toBe(false)
    expect(quoteIsIn('5,000', 'Loan ₱15,000. Fee ₱5,000.')).toBe(true)
  })
})

test.each([
  ['3% per day', 'day', true], ['3% daily', 'day', true], ['3%/araw', 'day', true], ['14 days', 'day', true],
  ['10% monthly', 'month', true], ['3 buwan', 'month', true], ['5% interest', 'month', false],
  ['every payday (kinsenas)', 'half-month', true], ['15th and 30th', 'half-month', true],
  ['2 linggo', 'week', true], ['15% p.a.', 'year', true], ['10% for the whole loan', 'term', true],
  ['birthday promo 3%', 'day', false],
  ['5% ang multa mo pag late', 'month', false], ['5%/mo', 'month', true], ['5% per mo', 'month', true],
  ['2 beses sa isang buwan', 'half-month', true],
] as const)('"%s" names a %s: %s', (quote, unit, expected) => expect(hasUnit(quote, unit)).toBe(expected))

test('phone numbers and emails are taken out before sending, amounts are not', () => {
  expect(removeContacts('Text 0917 123 4567 or +639171234567 or 0917-123-4567, juan.cruz@mail.com. Loan ₱10,000, 09 days'))
    .toBe('Text [...] or [...] or [...], [...]. Loan ₱10,000, 09 days')
})
test.each(['(0917) 123-4567', '0917.123.4567', '+63 (917) 123 4567', '0917-1234-567', '0917–123–4567', '639171234567', '00639171234567'])(
  'the number %s is taken out too', (phone) => expect(removeContacts(`Text ${phone} now`)).toBe('Text [...] now'))
test.each(['+6309171234567', '917 123 4567', '9171234567', '0917/123/4567', '0917_123_4567', '0917*123*4567', '0917\u200b1234567', '09 17 12 34567', '0917 123\n4567', '0917 - 123 - 4567'])(
  'so is %j', (phone) => expect(removeContacts(`Text ${phone} now`)).toBe('Text [...] now'))
test.each(['Hulog: 09-15-2026 - 875, 09-30-2026 - 875', 'Due 09.15.2026\n875 pesos', 'Due 09-15-26 - 10000', 'Due 09/5/2026 5000 pesos', '30/09/2026 10000', '₱900 1000 500', '9.017% per month', '₱9,171,234,567', 'P917 123 4567', '₱ 9171234567',
  'Due 15-09-2026 10000 pesos', 'Due 2026-09-15 10000 (30 days)', 'Due Sep 09 2026 10000', 'Oct 09 2026 10000', 'Due 10-09-2026 10000', 'Due 30-09-2026\n15000', 'Due 15-09-2026 950.00',
  'Hulog:\n10-09-26 875\n10-16-26 875\n10-23-26 875', '2026-10-09 875\n2026-10-16 875', 'Due 01-09-26 10000 30 days',
  'Hulog 950/950/1000 kada buwan', 'Week 1 950 500 1450', '900\t100\t1000'])(
  'dates and amounts stay: %j', (text) => expect(removeContacts(text)).toBe(text))
test.each(['CP ', 'cp ', 'WhatsApp ', 'Help ', 'No.', 'Tel.', 'SMS,', 'GCash: '])('whatever word comes before it: %j', (word) => {
  for (const phone of ['0917/123/4567', '0917_123_4567', '9171234567', '917/123/4567', '0917 123 4567', '+63 919\u2011123\u20114567', '0917\u2010123\u20104567', '0917\u2212123\u22124567']) {
    expect(removeContacts(`${word}${phone} now`)).toBe(`${word}[...] now`)
  }
})
test('hostile text does not slow it down', () => {
  const start = performance.now()
  for (const part of ['a @ b.', '0917|', '9 a@ a-', '0', '9', '09 ', '(0(9', '0-9-', 'a@', '63 9 ', '0895 ', 'O9O9', '9\ufe0f\u20e3', '09 80 1\n', 'a at b dot ', 'a at ', 'a . @ ', '0917 - 123 - ', '(at)', 'a  @  b  .  ', '925 100 ', ' ', '. ']) removeContacts(part.repeat(3000).slice(0, 3000))
  expect(performance.now() - start).toBeLessThan(500)
})

describe('markNumbers', () => {
  const marked = (text: string, ...reads: [quote: string, value?: number, joined?: boolean][]) =>
    markNumbers(text, reads.map(([quote, value, joined]) => ({ quote, value, joined }))).map(({ text: part, marked: on }) => (on ? `[${part}]` : part)).join('')
  const offer = 'Approved ka na sa P5,000 loan. Matatanggap mo P3,100. Bayaran P5,000 after 7 days.'
  test('marks the number each answer was read from, with its sign and unit', () => {
    expect(marked(offer, ['P5,000 loan', 5000], ['Matatanggap mo P3,100', 3100], ['Bayaran P5,000', 5000], ['after 7 days', 7]))
      .toBe('Approved ka na sa [P5,000] loan. Matatanggap mo [P3,100]. Bayaran [P5,000] after [7 days].')
  })
  test('marks the only number when ours was converted from it', () => {
    expect(marked('payable in 2 months', ['in 2 months', 60])).toBe('payable in [2 months]')
    expect(marked('5% interest', ['5% interest', 500])).toBe('[5%] interest')
  })
  test('marks nothing it is not sure of', () => {
    expect(marked('4 x P1,000', ['4 x P1,000', 4000])).toBe('4 x P1,000')
    expect(marked(offer, ['not in the text', 5000])).toBe(offer)
    expect(marked('monthly', ['monthly', 30])).toBe('monthly')
    // The offer's own slash, with our 60 days worked out from the 2 months.
    expect(marked('P5,000 loan / 2 months', ['P5,000 loan / 2 months', 60])).toBe('P5,000 loan / 2 months')
  })
  test('finds each part of quotes that were joined', () => {
    expect(marked('P100 fee / P50 insurance', ['P100 fee / P50 insurance', 150, true])).toBe('[P100] fee / [P50] insurance')
    expect(marked('5% fee / P50 insurance', ['5% fee / P50 insurance', 300, true])).toBe('[5%] fee / [P50] insurance')
    expect(marked('P100 fee, tapos P50 insurance', ['P100 fee / P50 insurance', 150])).toBe('[P100] fee, tapos [P50] insurance')
  })
  test('keeps the text exactly, marks or not', () => {
    for (const text of [offer, 'ﬁ P5,000 loan', '  two  spaces\n₱5,000 loan ']) {
      expect(markNumbers(text, [{ quote: '5,000 loan', value: 5000 }]).map((part) => part.text).join('')).toBe(text)
    }
  })
})

describe('contacts written in unusual ways', () => {
  test.each([
    '0917•123•4567', '0917·123·4567', '0917|123|4567', '0917~123~4567', '0917,123,4567', '0917:1234567', '[0917]1234567', '[0917] 123 4567',
    '0917 / 123 / 4567', '０９１７１２３４５６７', '𝟬𝟵𝟭𝟳 𝟭𝟮𝟯 𝟰𝟱𝟲𝟳', '0917\u00ad123\u00ad4567', '0917\u200e1234567',
    'juan @ gmail.com', 'juan＠gmail.com', 'juan@ gmail.com',
    '+63 917•123•4567', '+63•917•123•4567', '+63|917|123|4567', '(+63) 917•123•4567', '[0917] 123-4567', '0917: 123-4567', '0917|123-4567', '0917;123;4567', '0917••123••4567',
    'juan  @  gmail.com', 'juan@gmail .com', 'juan@gmail. com', 'juan @ gmail . com', 'juan﹫gmail.com', 'juan(at)gmail.com', 'juan [at] yahoo [dot] com', 'juan at gmail dot com', 'juan at gmail.com',
    'juan.cruz+loan@mail.example.ph', 'juan @ lender.com.ph',
    '0895 123 4567', '+63 896 123 4567', '08971234567', 'O917 123 4567', '0917 123 O5O7',
    '0️⃣9️⃣1️⃣7️⃣ 1️⃣2️⃣3️⃣ 4️⃣5️⃣6️⃣7️⃣', '0️⃣9️⃣1️⃣7️⃣1️⃣2️⃣3️⃣4️⃣5️⃣6️⃣7️⃣',
    '0917, 123, 4567', '0917  -  123  -  4567', '0917    123    4567', '0917，123，4567', '0917 [123] 4567', '0917/12/34567', '0917|1234|567',
    'juan@lender.xyz', 'juan @ cashko.app', 'juan@gmail,com', 'juan@gmail', 'juan(@)gmail.com', 'juan[@]gmail[.]com', 'juan{at}gmail.com',
    'juan.cruz (at) example (dot) com', 'juan.cruz(at)example.com', 'juan.cruz [at] lender [dot] com [dot] ph', 'juan.cruz at example dot com', 'juan at my-lender dot ph',
  ])('%j is taken out', (contact) => expect(removeContacts(`Loan 5,000. Text ${contact} now`)).toBe('Loan 5,000. Text [...] now'))
  test.each([
    'Interest @ 5%.Walang fee', '10,000 @ 5.5% per month', '950,950,1000', 'Due 09:30 12 2026 500',
    'Principal\tInterest\tTotal\n925\t100\t1025\n940\t85\t1025', 'Per week:\n925 100 1025\n955 170 1125', 'Hulog 925-100-1025',
    'Release Php 5,000 @ GCash.No hidden fees', 'Claim ₱4,500 @ Palawan.Bayad ₱5,500 after 30 days', '5k @ zero.Walang kaltas', 'Ref no 63912, 500, 1200',
    'Payment Principal Interest Balance\n1025 925 100 4075', 'No. Principal Interest Balance\n1 925 100 4075\n2 940 85 3135', 'Total Principal Interest\n1075 925 150\n1025 925 100',
    '01/15\t925\t150\t4075', 'Meet us at SM.Com Center', 'Payable at Yahoo office',
    'Due\tAmount\tBalance\n08-31 950 3800\n09-15 950 2850\n09-30 950 1900', '1. 950 100 4075\n2. 950 100 3125',
    'Loan P5000@20days.Fee 500', '5,000@30days.net 4,500', 'P5000 @ gcash.com',
    'Loan 20k@2.5%.No collateral', '5k@zero.Walang kaltas', '639 639 639 639 639 639 kada linggo', '1️⃣5,000 loan 2️⃣500 fee', 'Pay at the office dot com', 'Loan 0895',
    '07 804 131 3679\n08 804 110 2985\n09 804 90 2271\n10 804 68 1535', '8 804 110 2985\n09 804 90 2271',
  ])('%j stays', (text) => expect(removeContacts(text)).toBe(text))
  test('a list of mobile numbers is not a table', () => {
    expect(removeContacts('Text us:\n0917 123 4567\n0918 123 4567\n09 19 123 4567')).toBe('Text us:\n[...]\n[...]\n[...]')
  })
  test('a numbered agent is not a table', () => expect(removeContacts('Agent 1 917 123 4567')).toBe('Agent 1 [...]'))
  test('a mobile number without its 0 is still taken out', () => expect(removeContacts('Text 917 123 4567')).toBe('Text [...]'))
})
