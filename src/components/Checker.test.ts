import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, test } from 'vitest'
import { emptyForm, scopeReasons, toLoanInput, type FormValues } from '../lib/form'
import type { Lang } from '../lib/lang'
import { checkLoan } from '../lib/rules/check'
import { samples } from '../lib/samples'
import { TEXT } from '../lib/text'
import { TextField } from './Fields'
import { NumbersScreen } from './NumbersScreen'
import { ResultScreen } from './ResultScreen'
import { Site } from './Site'
import { TextContext } from './text-context'

const words = (html: string) =>
  html.replace(/<[^>]+>/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ')
const draw = (node: ReactNode, lang: Lang = 'en') =>
  renderToStaticMarkup(createElement(TextContext, { value: TEXT[lang] }, node))
const nothing = () => {}

const predatory = samples[0]!.values

function result(changes: Partial<FormValues> = {}, lang: Lang = 'en', sample = false) {
  const values = { ...predatory, ...changes }
  const offer = toLoanInput(values)
  const loan = checkLoan(offer)
  if (loan.status !== 'checked') throw new Error('The loan should be valid')
  return draw(createElement(ResultScreen, {
    checked: { loan, offer, reasons: scopeReasons(values) }, sample: sample ? samples[0] : undefined, values, sources: {}, offerText: null,
    onEdit: nothing, onAddAnswers: nothing, onChangeNumbers: nothing, onAnother: nothing,
  }), lang)
}

const numbers = (values: Partial<FormValues> = {}) =>
  draw(createElement(NumbersScreen, {
    form: { values: { ...emptyForm, ...values }, errors: {}, sources: {}, isPasted: false, onChange: nothing }, offerText: null,
    rows: [], missing: [], open: [], extrasOpen: false, checked: false, flags: [], onEdit: nothing, onBack: nothing, onAnother: nothing, onSubmit: nothing,
  }))

// The 2025 circular defines unsecured as "no collateral". The 2022 one also said "or guarantee".
test('a loan with a guarantor is still covered', () => {
  const form = words(numbers({ lender: 'company' }))
  expect(form).toContain('A guarantor does not count.')
  expect(form).toContain('The money can only be used for one thing')
  expect(form).toContain('I took it before April 1, 2026')
})

test('the way back is a short button with an arrow', () => {
  const back = numbers().match(/<button[^>]*class="back[^>]*>.*?<\/button>/)?.[0] ?? ''
  expect(back).toContain('<svg')
  expect(words(back)).toBe('Back to start')
})

test('the ticks are asked unless the lender alone puts the loan outside the limits', () => {
  for (const lender of ['company', 'not-sure'] as const) expect(numbers({ lender })).toContain('type="checkbox"')
  for (const lender of ['', 'other'] as const) expect(numbers({ lender })).not.toContain('type="checkbox"')
})

describe('the result', () => {
  test('sources the limits to the circular itself', () => {
    expect(result()).toMatch(/href="https:\/\/www\.sec\.gov\.ph\/[^"]+2026MC-No-14-S-of-2025[^"]+\.pdf"/)
  })
  test('does not present our rounding allowance as an SEC rule', () => {
    expect(words(result())).toContain('These are our choices, not SEC rules.')
  })
  test('says how to look a lender up', () => {
    expect(words(result())).toContain("Search the app or company name on FLARE, the SEC's site on lenders. No login needed.")
    expect(words(result({ lender: 'other' }))).toContain('It does not list banks or co-ops.')
  })
  test('warns that the cost may be higher only when nobody mentioned separate fees', () => {
    expect(words(result())).toContain('This loan costs you at least ₱1,900')
    expect(words(result())).toContain('Add fees')
    expect(words(result({ paidSeparately: '100' }))).toContain('This loan costs you ₱2,000')
    expect(words(result({ paidSeparately: '100' }))).toContain('The ₱100 you pay separately is already taken off the cash you get.')
    expect(words(result({ paidSeparately: '0' }))).not.toContain('Add fees')
  })
  test('a sample can never be mistaken for a real loan', () => {
    const page = words(result({}, 'en', true))
    expect(page).toContain('This sample loan costs you ₱1,900')
    expect(page).toContain('The amounts are made up.')
    expect(page).toContain('Check your own offer')
    expect(page).not.toContain('If the lender breaks the rules')
  })
  test('a loan the limits may not cover shows no limits, and still how to report', () => {
    const page = words(result({ collateral: 'yes' }))
    expect(page).toContain('The SEC price limits may not cover this loan')
    expect(page).not.toContain('The four SEC price limits')
    expect(page).toContain('Report a lender to the SEC')
  })
  test('a tick counts when the lender is not known', () => {
    const page = words(result({ lender: 'not-sure', collateral: 'yes' }))
    expect(page).toContain('It has collateral, so we did not check it against the limits.')
    expect(page).not.toContain('no collateral')
  })
  test('names the right office for a bank or co-op', () => {
    expect(words(result({ lender: 'other' }))).toContain('Bangko Sentral ng Pilipinas (BSP)')
    expect(words(result())).not.toContain('Bangko Sentral')
  })
  test('is all in Filipino when that is chosen', () => {
    const page = words(result({}, 'fil'))
    expect(page).toContain('Gagastos ka rito ng at least ₱1,900')
    expect(page).toContain('Lampas sa limit ng SEC')
    expect(page).not.toMatch(/ the | you |your /i)
  })
})

describe('the first page', () => {
  const page = (lang: Lang) => renderToStaticMarkup(createElement(Site, { firstLang: lang }))
  test('says who gets the text, before it is sent', () => {
    expect(words(page('en'))).toContain('Sent to Groq, an AI company in the US, to read the numbers. We do not store it. Remove names first.')
    expect(words(page('fil'))).toContain('Ipapadala ito sa Groq, isang AI company sa US')
  })
  test('arrives from the server in the right language, with the switch on it', () => {
    expect(page('fil')).toMatch(/lang="fil" aria-pressed="true"/)
    expect(page('en')).toMatch(/lang="en" aria-pressed="true"/)
    expect(words(page('fil'))).toContain('Alamin ang totoong gastos sa loan offer')
  })
})

test('an answer read from the offer shows its words as plain text', () => {
  const html = draw(createElement(TextField, {
    name: 'amountBorrowed', label: 'Loan amount',
    form: { values: { ...emptyForm, amountBorrowed: '5,000' }, errors: {}, isPasted: true, onChange: nothing, sources: { amountBorrowed: { quote: '<img src=x> ₱5,000', note: { id: 'notClear' } } } },
  }))
  expect(html).toContain('<q>&lt;img src=x&gt; <mark>₱5,000</mark></q>')
  expect(html).toContain('aria-describedby="amountBorrowed-source"')
})
