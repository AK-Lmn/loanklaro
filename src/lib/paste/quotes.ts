import type { ExtractedOffer } from './extracted'
import { mentionsIn, placesOf, quoteIsIn, readOnce, SIGN_JUST_BEFORE, soleNumber, tidy } from './words'

const SMALL_WORD = /^(?:ay|is|are|po|na|ang|ng|sa|yung|lang|lamang|naman|the|of|an?|to|for|at|your|iyong|inyong)?$/u
const bare = (word: string) =>
  tidy(word).normalize('NFD').replace(/\p{M}/gu, '').replace(/^[^\p{L}\d₱]+|[^\p{L}\d%]+$/gu, '')

/** Finds a quote in which an accent differs or a small word is missing, such as "tubo po ₱800" for "tubo po ay ₱800". */
function looseQuote(quote: string, text: string): string | undefined {
  const [opening, ...rest] = quote.split(/\s+/).map(bare).filter(Boolean)
  const words = [...text.matchAll(/\S+/g)].map(({ index, 0: word }) => ({ word, bare: bare(word), start: index }))
  for (const [first, { bare: found, start }] of words.entries()) {
    if (opening === undefined || found !== opening) continue
    let at = first
    const isWhole = rest.every((wanted) => {
      do {
        if (/[.!?;]$/.test(words[at]!.word)) return false
        at += 1
      } while (at < words.length && words[at]!.bare !== wanted && SMALL_WORD.test(words[at]!.bare))
      return words[at]?.bare === wanted
    })
    const last = words[at]
    if (isWhole && last) return text.slice(start, last.start + last.word.length).replace(/[.,;:!?]+$/, '')
  }
  return undefined
}

// Between a label and its number: "Makukuha mo: ₱7,600", "fee of PHP 1,800", and "₱400 na processing fee".
const LABEL_THEN_NUMBER = /^[\s:=.|()-]*(?:(?:of|is|are|ay|na|ng|po)\s+)*(?:₱|php|p)?\s*$/u
const NUMBER_THEN_LABEL = /^[ \t]*(?:(?:na|ng|for|as|para sa)[ \t]+)?$/u
const REST_OF_NUMBER = /^(?:\s?%|\s(?:percent|pesos?|piso)(?!\p{L}))?(?:\s?(?:\/|(?:per|a|every|each|kada|bawat)\s)\s?\p{L}+)?/u

/** The models sometimes quote only the label. The number must stand right beside it. */
function withNumber(quote: string, value: number, text: string): string {
  const { tidied, numbers } = readOnce(text)
  if (tidied.length !== text.length) return quote
  for (const { start, end } of placesOf(quote, tidied)) {
    const next = numbers.find((number) => number.start >= end)
    if (next && LABEL_THEN_NUMBER.test(tidied.slice(end, next.start))) {
      if (next.value === value) return text.slice(start, next.end + REST_OF_NUMBER.exec(next.after)![0].length)
      continue
    }
    const before = numbers.filter((number) => number.end <= start).at(-1)
    if (before?.value === value && NUMBER_THEN_LABEL.test(tidied.slice(before.end, start))) {
      return text.slice(before.start - (SIGN_JUST_BEFORE.exec(before.before)?.[0].length ?? 0), end)
    }
  }
  return quote
}

/** The models copy with small slips, or add a peso sign. What is shown and checked must be the offer's own words. */
export function inOwnWords(offer: ExtractedOffer, text: string): ExtractedOffer {
  const own = (quote: string): string => {
    if (quote.trim() === '' || quoteIsIn(quote, text)) return quote
    const plain = quote.replace(/₱\s*/g, '')
    // "Kaltas: 80 insurance" for the second item of "Kaltas: 150 proc fee, 80 insurance".
    const item = quote.replace(/^[^:\d]*:\s*/, '')
    return [plain, item].find((words) => words !== '' && quoteIsIn(words, text)) ?? looseQuote(quote, text) ?? quote
  }
  const correct = (part: unknown): unknown => {
    if (Array.isArray(part)) return part.map(correct)
    if (typeof part !== 'object' || part === null || !('quote' in part)) return part
    const quote = own(String(part.quote))
    const value = 'value' in part ? soleNumber(String(part.value)) : undefined
    const isOnlyLabel = value !== undefined && quoteIsIn(quote, text) && mentionsIn(quote, text, value).length === 0
    return { ...part, quote: isOnlyLabel ? withNumber(quote, value, text) : quote }
  }
  const corrected = Object.fromEntries(Object.entries(offer).map(([name, part]) => [name, correct(part)]))
  return { ...(corrected as unknown as ExtractedOffer), noLatePenalty: own(offer.noLatePenalty) }
}
