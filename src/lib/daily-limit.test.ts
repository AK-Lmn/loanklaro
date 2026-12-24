import { expect, test } from 'vitest'
import { countedCookie, DAILY_READS, readsToday } from './daily-limit'

const noonInManila = new Date('2026-12-24T04:00:00Z')
const cookie = (reads: number, now = noonInManila) => countedCookie(reads, now).split(';')[0]!

test('counts up from the cookie this device already has', () => {
  expect(readsToday(null, noonInManila)).toBe(0)
  expect(readsToday(`other=1; ${cookie(3)}; more=2`, noonInManila)).toBe(3)
})
test('starts again at midnight in the Philippines, not in the US or London', () => {
  const lastMinute = new Date('2026-12-24T15:59:00Z')
  const midnight = new Date('2026-12-24T16:00:00Z')
  expect(readsToday(cookie(DAILY_READS), lastMinute)).toBe(DAILY_READS)
  expect(readsToday(cookie(DAILY_READS), midnight)).toBe(0)
})
test.each(['reads=', 'reads=2026-12-24', 'reads=2026-12-24.-5', 'reads=2026-12-24.x', 'xreads=2026-12-24.9', 'reads=2026-12-24.9e9'])(
  'ignores a cookie it did not write: %s', (header) => expect(readsToday(header, noonInManila)).toBe(0),
)
test('holds only the day and the count, and scripts on the page cannot read it', () => {
  expect(countedCookie(4, noonInManila)).toBe('reads=2026-12-24.4; Path=/api/read-offer; Max-Age=86400; HttpOnly; Secure; SameSite=Strict')
})
