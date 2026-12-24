import { expect, test } from 'vitest'
import { formatPeso } from './explain'
import { toLoanInput } from './form'
import { SEC_CAPS } from './rules/caps'
import { checkLoan } from './rules/check'
import { samples } from './samples'
import { TEXT } from './text'

const run = (id: string) => {
  const result = checkLoan(toLoanInput(samples.find((sample) => sample.id === id)!.values))
  if (result.status !== 'checked') throw new Error(JSON.stringify(result))
  return result
}

test('the predatory sample reproduces the SEC figure', () => {
  const result = run('predatory')
  expect(result).toMatchObject({ verdict: 'over-cap', cost: 1900 })
  expect(result.rates!.effectiveStraight * 100).toBeCloseTo(262.67, 2)
})
test('the fair sample is within every cap', () => {
  expect(run('within')).toMatchObject({ verdict: 'within-caps', cost: 700 })
})
test('the late trap is only over on its late penalty', () => {
  expect(run('late-trap')).toMatchObject({
    verdict: 'over-cap', cost: 150,
    checks: { effective: 'within', nominal: 'within', totalCost: 'within', latePenalty: { result: 'over' } },
  })
})
test.each(['en', 'fil'] as const)('the fixed %s texts match the engine', (lang) => {
  for (const { id, values } of samples) {
    const { name, terms, note, late } = TEXT[lang].samples[id]
    const offer = toLoanInput(values)
    for (const amount of [offer.amountBorrowed!, offer.amountReceived!, offer.totalRepayment!]) {
      expect(terms).toContain(formatPeso(amount))
    }
    expect(terms).toContain(` ${offer.termDays} `)
    if (offer.labelledFees) expect(note).toContain(formatPeso(offer.labelledFees))
    if (id === 'predatory') expect(name).toContain(formatPeso(run(id).cost))
    if (id !== 'late-trap') continue
    // Ten days late: 3% of the payment a day, plus 50 pesos a day.
    const overdue = offer.totalRepayment!
    const limit = overdue * SEC_CAPS.lateMonthly
    expect(late).toContain(formatPeso(10 * (offer.latePenaltyRate!.value * overdue + offer.latePenaltyPesoPerDay!)))
    expect(late).toContain(formatPeso(limit))
    expect(late).toContain(formatPeso(Math.round(limit / 3)))
  }
})
