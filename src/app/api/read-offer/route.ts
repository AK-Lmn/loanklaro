import { countedCookie, DAILY_READS, readsToday } from '../../../lib/daily-limit'
import { readOffer } from '../../../lib/paste/ai'
import { MAX_TEXT } from '../../../lib/paste/extracted'
import { removeContacts } from '../../../lib/paste/contacts'

// Two models at 8 seconds each, plus some room.
export const maxDuration = 20

// 3,000 characters fit even when every one is escaped in the JSON.
const MAX_BODY = 20_000

const answer = (body: object, status = 200, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store', ...headers } })

/** Stops at the limit, because a request can leave out or misstate its size. */
async function bodyWithin(limit: number, request: Request): Promise<string | null> {
  if (!request.body) return null
  const decoder = new TextDecoder()
  let size = 0
  let body = ''
  for await (const chunk of request.body) {
    size += chunk.byteLength
    if (size > limit) return null
    body += decoder.decode(chunk, { stream: true })
  }
  return body + decoder.decode()
}

/**
 * Keeps other websites from using up the free quota through their visitors.
 * A script can still fake these headers. The firewall's rate limit is for that.
 */
function isFromThisSite(request: Request): boolean {
  const site = request.headers.get('sec-fetch-site')
  if (site !== null) return site === 'same-origin'
  // Older browsers send only the origin.
  const origin = request.headers.get('origin')
  return origin !== null && URL.canParse(origin) && new URL(origin).host === request.headers.get('host')
}

async function offerText(request: Request): Promise<string | null> {
  if (Number(request.headers.get('content-length')) > MAX_BODY) return null
  try {
    // Throws when the borrower leaves before all of it has arrived.
    const body = await bodyWithin(MAX_BODY, request)
    if (body === null) return null
    const text: unknown = JSON.parse(body)?.text
    if (typeof text !== 'string' || text.trim() === '' || text.length > MAX_TEXT) return null
    return text
  } catch {
    return null
  }
}

export async function POST(request: Request) {
  if (!isFromThisSite(request)) return answer({ error: 'forbidden' }, 403)

  const text = await offerText(request)
  if (text === null) return answer({ error: 'invalid' }, 400)

  const reads = readsToday(request.headers.get('cookie'), new Date())
  if (reads >= DAILY_READS) return answer({ error: 'daily-limit' }, 429)

  const key = process.env.GROQ_API_KEY
  if (!key) {
    console.error('read-offer: GROQ_API_KEY is not set')
    return answer({ error: 'unavailable' }, 503)
  }
  const offer = await readOffer(removeContacts(text), key, request.signal)
  if (!offer) return answer({ error: 'unavailable' }, 503)
  return answer(offer, 200, { 'set-cookie': countedCookie(reads + 1, new Date()) })
}
