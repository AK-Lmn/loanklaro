import { describe, expect, test } from 'vitest'
import { TEXT } from './index'

type Entry = [path: string, value: unknown]

function entries(value: unknown, path = ''): Entry[] {
  if (typeof value !== 'object' || value === null) return [[path, value]]
  return Object.entries(value).flatMap(([key, inner]) => entries(inner, path ? `${path}.${key}` : key))
}

// Whole numbers, so a sentence that counts them also works.
const ARGS = ['11', '22', '33', '44']
const say = (value: unknown): string => (typeof value === 'function' ? String(value(...ARGS)) : String(value))
const numbers = (text: string) => (text.match(/\d[\d,.]*\d|\d/g) ?? []).sort()

const en = entries(TEXT.en)
const fil = new Map(entries(TEXT.fil))

/** The same word is used in both languages. */
const SHARED = new Set([
  'langs.en', 'langs.fil', 'optional', 'explain.names.late', 'fields.statedKind.nominal', 'fields.statedKind.effective',
  'fields.late.label', 'result.limit',
])

describe('the two languages', () => {
  test('have the same entries', () => expect([...fil.keys()]).toEqual(en.map(([path]) => path)))

  test.each(en)('%s is said in both, with the same numbers', (path, value) => {
    const [english, filipino] = [say(value), say(fil.get(path))]
    expect(typeof fil.get(path)).toBe(typeof value)
    expect(filipino === '').toBe(english === '')
    if (english === '') return
    expect(filipino).not.toContain('undefined')
    if (!SHARED.has(path)) expect(filipino).not.toBe(english)
    expect(numbers(filipino)).toEqual(numbers(english))
  })

  test.each([...en, ...fil])('%s has no dashes, emoji or doubled spaces', (_path, value) => {
    expect(say(value)).not.toMatch(/[–—]|\p{Extended_Pictographic}| {2}/u)
  })
})
