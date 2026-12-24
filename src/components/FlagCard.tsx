import type { RedFlag } from '../lib/paste/red-flags'
import { ToneIcon } from './Icons'
import { useText } from './text-context'

export function FlagCard({ flags }: { flags: RedFlag[] }) {
  const { flags: text } = useText()
  if (flags.length === 0) return null
  return (
    <section className="card flags" id="flags" aria-labelledby="flags-title">
      <h2 id="flags-title">
        <ToneIcon tone="unclear" />
        {flags.length === 1 ? text.one : text.many}
      </h2>
      <ul>
        {flags.map(({ id, quote }) => (
          <li key={id}>
            <strong>{text[id].warning}</strong>
            <p>{text[id].more}</p>
            <q>{quote}</q>
          </li>
        ))}
      </ul>
    </section>
  )
}
