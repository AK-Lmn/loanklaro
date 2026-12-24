import { existsSync } from 'node:fs'
import { expect, test } from 'vitest'
import { emptyForm, type FormValues } from '../src/lib/form'
import { askModel, MODELS } from '../src/lib/paste/ai'
import { fillForm } from '../src/lib/paste/fill-form'
import { removeContacts } from '../src/lib/paste/contacts'
import { freshOffers, tuningOffers } from './offers'

// The free plan allows 8,000 tokens a minute for each model, about two offers.
const PAUSE_MS = 25_000

// Next.js itself skips .env.local when NODE_ENV is "test", so load it here.
if (existsSync('.env.local')) process.loadEnvFile('.env.local')
const key = process.env.GROQ_API_KEY

test.concurrent.each(MODELS)('%s', async (model) => {
  if (!key) throw new Error('Set GROQ_API_KEY in .env.local first.')
  // A blank asks the borrower. A wrong answer could mislead them.
  const score = { tuning: { right: 0, wrong: 0, scored: 0 }, fresh: { right: 0, wrong: 0, scored: 0 } }
  const lines: string[] = []
  for (const [index, { name, text: raw, expected }] of [...tuningOffers, ...freshOffers].entries()) {
    if (index > 0) await new Promise((resolve) => setTimeout(resolve, PAUSE_MS))
    const text = removeContacts(raw)
    const started = Date.now()
    let values: FormValues = emptyForm
    let problem = ''
    let reply = ''
    try {
      const offer = await askModel(model, text, key)
      reply = JSON.stringify(offer)
      const filled = fillForm(offer, text)
      if (filled.status === 'filled') values = filled.values
      else problem = filled.status
    } catch (error) {
      problem = String(error)
    }
    const boxes = Object.entries(expected) as [keyof FormValues, string][]
    // A call that failed read nothing, so it scores nothing, even for boxes that should be blank.
    const failed = problem.startsWith('Error')
    const misses = boxes.filter(([box, value]) => failed || values[box] !== value)
    const tally = score[index < tuningOffers.length ? 'tuning' : 'fresh']
    tally.right += boxes.length - misses.length
    tally.scored += boxes.length
    tally.wrong += misses.filter(([box]) => values[box] !== '').length
    lines.push(`${name}: ${boxes.length - misses.length} of ${boxes.length}, ${Date.now() - started} ms ${problem}`)
    for (const [box, value] of misses) lines.push(`    ${box}: expected "${value}", got "${values[box]}"`)
    if (misses.length > 0 && reply) lines.push(`    reply: ${reply}`)
  }
  const summary = Object.entries(score).map(
    ([set, { right, wrong, scored }]) => `${set}: ${right} of ${scored} fields correct, ${wrong} wrong, the rest left blank`,
  )
  console.log([model, ...summary, ...lines].join('\n'))
  for (const { right, scored } of Object.values(score)) expect(right / scored).toBeGreaterThan(0.9)
}, 600_000)
