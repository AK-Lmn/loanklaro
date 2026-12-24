import { emptyForm, type FormValues } from '../form'
import type { Note, Source, Sources } from './fill-form'

interface Answers {
  values: FormValues
  sources: Sources
}

const names = Object.keys(emptyForm) as (keyof FormValues)[]

function withNote(sources: Sources, name: keyof FormValues, note?: Note): Sources {
  const { quote, joined, wasRead } = sources[name] ?? {}
  const next: Source = { ...(quote && { quote }), ...(joined && { joined }), ...(note && { note }), ...(wasRead && { wasRead }) }
  const { [name]: _, ...others } = sources
  return Object.keys(next).length > 0 ? { ...others, [name]: next } : others
}

/** The borrower has dealt with the note beside an answer they change. The offer's own words stay. */
export function afterEdit({ values, sources }: Answers, name: keyof FormValues, value: string): Answers {
  // Whether to add a fee for extending stays the borrower's choice, whatever they type.
  const isExtending = sources[name]?.note?.id === 'forExtending'
  const next = { values: { ...values, [name]: value }, sources: isExtending ? sources : withNote(sources, name) }
  if (name === 'amountBorrowed') {
    for (const other of names) {
      if (!next.sources[other]?.workedOut) continue
      Object.assign(next.values, { [other]: '' })
      next.sources = withNote(next.sources, other, { id: 'loanChanged' })
    }
  }
  if ((name === 'labelledFees' || name === 'labelledInterest') && sources[name]?.wasRead) {
    // Our own sum used the number that was just corrected.
    const sums = { amountReceived: 'lessDeducted', totalRepayment: 'plusAdded' } as const
    for (const box of ['amountReceived', 'totalRepayment'] as const) {
      if (!next.sources[box]?.workedOut || next.sources[box]?.note?.id !== sums[box]) continue
      next.values[box] = ''
      next.sources = withNote(next.sources, box, { id: 'feesChanged' })
    }
  }
  // The note may say that the payments do not add up, which was about the old numbers.
  if ((name === 'installmentCount' || name === 'totalRepayment') && sources.installmentAmount?.quote) {
    next.sources = withNote(next.sources, 'installmentAmount')
  }
  return next
}
