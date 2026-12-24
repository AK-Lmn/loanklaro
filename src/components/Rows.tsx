import type { ReactNode } from 'react'
import { scopeReasons, type FormValues } from '../lib/form'
import { withoutInvisible } from '../lib/paste/contacts'
import type { Sources } from '../lib/paste/fill-form'
import { noteText } from '../lib/paste/fill-form'
import { markNumbers } from '../lib/paste/words'
import { ROW_BOXES, rowValue, type RowId } from '../lib/rows'
import type { Text } from '../lib/text'
import { Quote } from './Fields'
import { useText } from './text-context'

export function rowLabel(row: RowId, values: FormValues, t: Text): string {
  const { fields } = t
  if (row === 'repaymentType' || row === 'lender') return fields[row].short
  if (row === 'termDays' && values.repaymentType === 'different') return fields.termDays.labelMany
  return fields[row].label
}

/** One answer with the words it came from. */
export function Row({
  row,
  values,
  sources,
  onEdit,
}: {
  row: RowId
  values: FormValues
  sources: Sources
  onEdit: (row: RowId) => void
}) {
  const t = useText()
  const label = rowLabel(row, values, t)
  const boxes = ROW_BOXES[row]
  const quoted = boxes.flatMap((box) => {
    const { quote, joined } = sources[box] ?? {}
    return quote ? [{ quote, joined, value: values[box] }] : []
  })
  const quotes = quoted.filter(({ quote }, index) => quoted.findIndex((other) => other.quote === quote) === index)
  const notes = boxes.flatMap((box) => {
    const note = sources[box]?.note
    return note ? [noteText(note, t)] : []
  })
  const answer = rowValue(row, values, t)
  const ticked = row === 'lender' ? scopeReasons(values) : []
  return (
    <li className="row">
      <div>
        <strong>{label}</strong>
        {quotes.map((quote) => (
          <p key={quote.quote}>
            <Quote {...quote} />
          </p>
        ))}
        {notes.length > 0 && <p>{notes.join(' ')}</p>}
        {ticked.map((reason) => reason !== 'company' && <p key={reason}>{t.fields.ticks[reason].label}</p>)}
      </div>
      <div className="row-value">
        <strong className={/\d/.test(answer) ? '' : 'words'}>{answer}</strong>
        <button type="button" className="link" onClick={() => onEdit(row)}>
          {t.numbers.edit}
          <span className="visually-hidden"> {label}</span>
        </button>
      </div>
    </li>
  )
}

/** The whole pasted text, with every number we took from it marked. */
export function MarkedOffer({ text, values, sources }: { text: string; values: FormValues; sources: Sources }): ReactNode {
  const reads = Object.entries(sources).flatMap(([box, { quote, joined }]) => {
    const value = Number(values[box as keyof FormValues].replaceAll(',', '')) || undefined
    return quote ? [{ quote, value, joined }] : []
  })
  return (
    <p className="offer-text">
      {markNumbers(withoutInvisible(text).trim(), reads).map(({ text: part, marked }, index) =>
        marked ? <mark key={index}>{part}</mark> : part,
      )}
    </p>
  )
}

/** The same beside the numbers on a wide screen, where a long offer scrolls on its own. */
export function OfferPanel(offer: Parameters<typeof MarkedOffer>[0]) {
  return (
    <div className="offer-scroll" role="region" aria-labelledby="your-offer-title" tabIndex={0}>
      <MarkedOffer {...offer} />
    </div>
  )
}
