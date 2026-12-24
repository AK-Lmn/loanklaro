import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { countedCookie, DAILY_READS } from '../../../lib/daily-limit'
import { POST } from './route'

const none = { value: '', quote: '' }
const noTime = { ...none, unit: 'not-stated' }
const offer = {
  severalOffers: false, amountBorrowed: { value: '5,000', quote: 'Loan 5,000' }, amountReceived: none, totalRepayment: none,
  payments: { type: 'not-stated', quote: '' }, term: noTime, installmentAmount: none, installmentCount: none,
  installmentEvery: noTime, firstPayment: noTime, charges: [], statedRate: noTime, lateRate: { ...noTime, base: 'not-stated' },
  latePerDay: none, lateOnce: none, noLatePenalty: '',
}
const reply = (content: unknown, status = 200) =>
  Response.json({ choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) } }] }, { status })
const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request('http://localhost/api/read-offer', {
    method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body),
  }))

const provider = vi.fn<typeof fetch>()
const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
beforeEach(() => {
  vi.stubGlobal('fetch', provider)
  vi.stubEnv('GROQ_API_KEY', 'test-key')
})
afterEach(() => {
  vi.unstubAllEnvs()
  provider.mockReset()
  logged.mockClear()
})
const sent = (call = 0) => JSON.parse(provider.mock.calls[call]![1]!.body as string)

test('returns the fields the AI read', async () => {
  provider.mockResolvedValueOnce(reply(offer))
  const response = await post({ text: 'Loan 5,000' })
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual(offer)
  expect(response.headers.get('cache-control')).toBe('no-store')
  expect(sent().messages.at(-1)).toEqual({ role: 'user', content: 'Loan 5,000' })
  expect(sent().response_format.json_schema.strict).toBe(true)
})
test('takes contact details out even if the browser did not', async () => {
  provider.mockResolvedValueOnce(reply(offer))
  await post({ text: 'Loan 5,000 text 09171234567' })
  expect(JSON.stringify(sent())).not.toContain('0917')
})
test.each([
  ['blank text', { text: '  ' }], ['no text', {}], ['a list', { text: ['a'] }], ['null', null], ['text that is not JSON', '{'],
  ['more than 3,000 characters', { text: 'a'.repeat(3001) }],
])('refuses %s without calling the AI', async (_name, body) => {
  expect((await post(body)).status).toBe(400)
  expect(provider).not.toHaveBeenCalled()
})
test('refuses a huge body before reading it as JSON', async () => {
  expect((await post({ text: 'Loan', junk: 'a'.repeat(50_000) })).status).toBe(400)
  expect(provider).not.toHaveBeenCalled()
})
test('refuses calls from other sites', async () => {
  expect((await post({ text: 'Loan 5,000' }, { 'sec-fetch-site': 'cross-site' })).status).toBe(403)
  expect(provider).not.toHaveBeenCalled()
})
test('without browser headers, needs an origin that is this site', async () => {
  provider.mockImplementation(async () => reply(offer))
  const from = (headers: Record<string, string>) => POST(new Request('http://localhost/api/read-offer', {
    method: 'POST', headers: { host: 'localhost', ...headers }, body: JSON.stringify({ text: 'Loan 5,000' }),
  }))
  expect((await from({})).status).toBe(403)
  expect((await from({ origin: 'https://other.example' })).status).toBe(403)
  expect((await from({ origin: 'http://localhost' })).status).toBe(200)
})
test('stops reading a huge body that hides its size', async () => {
  let chunks = 0
  const body = new ReadableStream({
    pull(controller) {
      chunks++
      if (chunks > 500) controller.close()
      else controller.enqueue(new Uint8Array(10_000))
    },
  })
  const response = await POST(new Request('http://localhost/api/read-offer', {
    method: 'POST', headers: { 'sec-fetch-site': 'same-origin' }, body, duplex: 'half',
  } as RequestInit))
  expect(response.status).toBe(400)
  expect(chunks).toBeLessThan(10)
})
test('refuses a body that breaks off', async () => {
  const body = new ReadableStream({ pull: (controller) => controller.error(new Error('client went away')) })
  const response = await POST(new Request('http://localhost/api/read-offer', {
    method: 'POST', headers: { 'sec-fetch-site': 'same-origin' }, body, duplex: 'half',
  } as RequestInit))
  expect(response.status).toBe(400)
  expect(provider).not.toHaveBeenCalled()
})
test('a provider reply that is not JSON is not logged', async () => {
  provider.mockImplementation(async () => new Response('Juan 5,000 is not JSON'))
  expect((await post({ text: 'Loan 5,000' })).status).toBe(503)
  expect(JSON.stringify(logged.mock.calls)).not.toContain('Juan')
})
test.each([
  ['is out of quota', () => reply('', 429)],
  ['is down', () => Promise.reject(new TypeError('fetch failed'))],
  ['returns broken JSON', () => reply('{"severalOffers": fal')],
  ['returns the wrong shape', () => reply({ ...offer, charges: [{ value: '5' }] })],
] as const)('tries the second model when the first %s', async (_name, first) => {
  provider.mockImplementationOnce(async () => first()).mockResolvedValueOnce(reply(offer))
  expect((await post({ text: 'Loan 5,000' })).status).toBe(200)
  expect(sent(0).model).not.toBe(sent(1).model)
})
test('fails plainly when both models fail, and never logs the text or the key', async () => {
  provider.mockImplementation(async () => reply('secret words', 500))
  const response = await post({ text: 'Loan 5,000 for Juan' })
  expect(response.status).toBe(503)
  expect(await response.json()).toEqual({ error: 'unavailable' })
  expect(logged).toHaveBeenCalled()
  expect(JSON.stringify(logged.mock.calls)).not.toMatch(/Juan|test-key|secret words/)
})
test('a key with a line break in it is not logged', async () => {
  vi.stubEnv('GROQ_API_KEY', 'test\nkey')
  provider.mockImplementation(async (url, options) => {
    new Request(url, options)
    return reply(offer)
  })
  expect((await post({ text: 'Loan 5,000' })).status).toBe(503)
  expect(logged).toHaveBeenCalledTimes(2)
  expect(JSON.stringify(logged.mock.calls)).toContain('TypeError')
  expect(JSON.stringify(logged.mock.calls)).not.toMatch(/Bearer|test|key/)
})
test('the log names the status when the AI refuses', async () => {
  provider.mockImplementation(async () => reply('', 429))
  await post({ text: 'Loan 5,000' })
  expect(JSON.stringify(logged.mock.calls)).toContain('status 429')
})
test('a cancelled reading does not go on to the backup model', async () => {
  const cancel = new AbortController()
  provider.mockImplementation(async (_url, options) => {
    cancel.abort()
    options!.signal!.throwIfAborted()
    return reply(offer)
  })
  const request = new Request('http://localhost/api/read-offer', {
    method: 'POST', headers: { 'sec-fetch-site': 'same-origin' }, body: JSON.stringify({ text: 'Loan 5,000' }), signal: cancel.signal,
  })
  expect((await POST(request)).status).toBe(503)
  expect(provider).toHaveBeenCalledTimes(1)
})
test('says it is unavailable without a key', async () => {
  vi.stubEnv('GROQ_API_KEY', '')
  expect((await post({ text: 'Loan 5,000' })).status).toBe(503)
  expect(provider).not.toHaveBeenCalled()
})
describe('daily limit for one device', () => {
  const used = (reads: number) => ({ cookie: countedCookie(reads, new Date()).split(';')[0]! })
  test('counts a reading that worked', async () => {
    provider.mockResolvedValueOnce(reply(offer))
    expect((await post({ text: 'Loan 5,000' }, used(2))).headers.get('set-cookie')).toContain('.3;')
  })
  test('allows the last reading, then stops before calling the AI', async () => {
    provider.mockResolvedValueOnce(reply(offer))
    expect((await post({ text: 'Loan 5,000' }, used(DAILY_READS - 1))).status).toBe(200)
    const response = await post({ text: 'Loan 5,000' }, used(DAILY_READS))
    expect(response.status).toBe(429)
    expect(await response.json()).toEqual({ error: 'daily-limit' })
    expect(provider).toHaveBeenCalledTimes(1)
  })
  test('does not count a reading that failed', async () => {
    provider.mockImplementation(async () => reply('', 500))
    expect((await post({ text: 'Loan 5,000' }, used(2))).headers.get('set-cookie')).toBeNull()
  })
})
