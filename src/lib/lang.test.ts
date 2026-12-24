import { describe, expect, test } from 'vitest'
import { langCookie, pickLang } from './lang'

describe('pickLang', () => {
  test.each([
    ['fil-PH,fil;q=0.9,en-US;q=0.8,en;q=0.7', 'fil'],
    ['tl-PH,tl;q=0.9,en;q=0.8', 'fil'],
    ['ceb-PH,ceb;q=0.9,fil;q=0.8,en;q=0.7', 'fil'],
    ['en-US,en;q=0.9,fil;q=0.8', 'en'],
    ['en-PH', 'en'],
    ['ja-JP,ja;q=0.9', 'en'],
    ['FIL', 'fil'],
    ['film', 'en'],
    ['', 'en'],
    [null, 'en'],
  ] as const)('a phone set to %j sees %s', (header, expected) => expect(pickLang(undefined, header)).toBe(expected))
  test('the remembered choice wins over the phone', () => {
    expect(pickLang('en', 'fil-PH')).toBe('en')
    expect(pickLang('fil', 'en-US')).toBe('fil')
  })
  test('a broken cookie is ignored', () => expect(pickLang('<script>', 'fil-PH')).toBe('fil'))
})

test('the choice is kept for a year, for the whole site', () => {
  expect(langCookie('fil', true)).toBe('lang=fil; Path=/; Max-Age=31536000; SameSite=Lax; Secure')
  expect(langCookie('en', false)).toBe('lang=en; Path=/; Max-Age=31536000; SameSite=Lax')
})
