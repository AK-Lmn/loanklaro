import { formatPeso } from './explain'
import { parseNumber, type FormValues } from './form'
import type { Sources } from './paste/fill-form'
import type { Text } from './text'

/** One line on the screen. A rate with its period, or everything about being late, is one answer. */
export type RowId =
  | 'amountBorrowed'
  | 'amountReceived'
  | 'paidSeparately'
  | 'totalRepayment'
  | 'termDays'
  | 'installmentAmount'
  | 'installmentCount'
  | 'installmentEvery'
  | 'daysToFirstPayment'
  | 'labelledInterest'
  | 'labelledFees'
  | 'statedRate'
  | 'late'
  | 'repaymentType'
  | 'lender'

/** The boxes behind each row. The first one gets the focus. */
export const ROW_BOXES: Record<RowId, readonly [keyof FormValues, ...(keyof FormValues)[]]> = {
  amountBorrowed: ['amountBorrowed'],
  amountReceived: ['amountReceived'],
  paidSeparately: ['paidSeparately'],
  totalRepayment: ['totalRepayment'],
  termDays: ['termDays'],
  installmentAmount: ['installmentAmount'],
  installmentCount: ['installmentCount'],
  installmentEvery: ['installmentEvery', 'customGap'],
  daysToFirstPayment: ['daysToFirstPayment'],
  labelledInterest: ['labelledInterest'],
  labelledFees: ['labelledFees'],
  statedRate: ['statedRate', 'statedPeriod', 'statedKind'],
  late: ['lateStated', 'lateRate', 'lateUnit', 'lateBase', 'latePerDay', 'lateOnce'],
  repaymentType: ['repaymentType'],
  lender: ['lender', 'collateral', 'singleUse', 'takenBefore'],
}

const ORDER = Object.keys(ROW_BOXES) as RowId[]
const QUESTIONS: ReadonlySet<RowId> = new Set(['repaymentType', 'lender'])
const PAYMENTS = ORDER.slice(ORDER.indexOf('totalRepayment'), ORDER.indexOf('daysToFirstPayment') + 1)
/** None of these is needed to work out the cost. */
export const EXTRAS: readonly RowId[] = ['paidSeparately', 'labelledInterest', 'labelledFees', 'statedRate', 'late']

export function paymentRows(type: FormValues['repaymentType']): RowId[] {
  if (type === '') return []
  if (type !== 'equal') return ['totalRepayment', 'termDays']
  return ['installmentAmount', 'installmentCount', 'installmentEvery', 'daysToFirstPayment']
}

/** The rows that matter for the chosen way to pay. Before one is chosen, all of them. */
export function rowsFor(type: FormValues['repaymentType'], rows: RowId[]): RowId[] {
  if (type === '') return rows
  // A total the offer states is still worth comparing with equal payments.
  const used = type === 'equal' ? [...paymentRows(type), 'totalRepayment'] : paymentRows(type)
  return rows.filter((row) => !PAYMENTS.includes(row) || used.includes(row))
}

const isBlank = (row: RowId, values: FormValues) => values[ROW_BOXES[row][0]].trim() === ''

/** Notes that only say the offer is silent. The row would have nothing to show. */
const SILENT: ReadonlySet<string> = new Set(['notInText', 'notFound', 'feesNotInText', 'cashNotInText'])

/**
 * "Pay ₱5,000 after 7 days" is both the total and the amount of each payment. Shown twice, it is more to compare
 * and says nothing new. Someone who then says there are several payments still gets the boxes, filled in.
 */
function repeated(values: FormValues, sources: Sources): RowId[] {
  const { installmentAmount, totalRepayment, installmentCount, installmentEvery, daysToFirstPayment, termDays } = values
  if (installmentAmount !== totalRepayment || installmentCount !== '' || installmentEvery !== '') return []
  const rows: RowId[] = daysToFirstPayment === termDays ? ['installmentAmount', 'daysToFirstPayment'] : ['installmentAmount']
  return rows.filter((row) => !ROW_BOXES[row].some((box) => sources[box]?.note))
}

/**
 * What to show after an offer is read: everything it states, and the two amounts no check can do without.
 * The missing ones are boxes to fill. This is decided once, so nothing moves while someone types.
 */
export function readRows(values: FormValues, sources: Sources): { rows: RowId[]; missing: RowId[] } {
  const skipped = repeated(values, sources)
  const rows = ORDER.filter((row) => {
    if (QUESTIONS.has(row) || skipped.includes(row)) return false
    if (row === 'amountBorrowed' || row === 'amountReceived') return true
    return ROW_BOXES[row].some((box) => {
      const { quote, note } = sources[box] ?? {}
      return values[box] !== '' || quote || (note && !SILENT.has(note.id))
    })
  })
  const missing = rows.filter((row) => {
    if (!isBlank(row, values)) return false
    // Left blank, a fee we could not add up would be missing from the cost.
    if (row === 'paidSeparately') return sources.paidSeparately?.note?.id !== 'forExtending'
    return !EXTRAS.includes(row)
  })
  return { rows, missing }
}

/** The rows after a check. A total typed for one payment stays a box: only one the offer states is compared with equal payments. */
export function checkedRows(values: FormValues, sources: Sources): RowId[] {
  return readRows(values, sources).rows.filter((row) => row !== 'totalRepayment' || sources.totalRepayment?.quote)
}

/** The answers a result was made from. */
export function answeredRows(values: FormValues): RowId[] {
  const used = paymentRows(values.repaymentType)
  return ORDER.filter((row) => {
    if (isBlank(row, values)) return false
    if (PAYMENTS.includes(row)) return used.includes(row)
    return row !== 'late' || values.lateStated !== 'not-stated'
  })
}

function pesos(value: string): string {
  const amount = parseNumber(value, 'pesos')
  return amount === undefined || Number.isNaN(amount) ? value : formatPeso(amount)
}

function days(value: string, t: Text): string {
  const count = parseNumber(value, 'days')
  return count === undefined || Number.isNaN(count) ? value : t.days(count.toLocaleString('en-US'))
}

const percent = (value: string) => `${value.replace(/\s*%\s*$/, '')}%`

function lateValue(values: FormValues, t: Text): string {
  if (values.lateStated === 'none') return t.fields.lateNone
  if (values.lateStated !== 'yes') return t.fields.lateStated['not-stated']
  const { lateRate, lateUnit, lateBase, latePerDay, lateOnce } = values
  const parts: string[] = []
  if (lateRate) {
    const rate = lateUnit ? t.per[lateUnit](percent(lateRate)) : percent(lateRate)
    // Shown, because it can make the penalty look smaller than it is.
    parts.push(lateBase === 'loan' ? t.fields.lateOnLoan(rate) : rate)
  }
  if (latePerDay) parts.push(t.per.day(pesos(latePerDay)))
  if (lateOnce) parts.push(t.fields.lateOnceValue(pesos(lateOnce)))
  return parts.join(', ') || t.fields.unclear
}

const SHORT_TYPES = { one: 'shortOne', equal: 'shortEqual', different: 'shortDifferent' } as const

/** The answer as shown on its row. A box that was left blank reads as not clear. */
export function rowValue(row: RowId, values: FormValues, t: Text): string {
  if (isBlank(row, values)) return t.fields.unclear
  switch (row) {
    case 'termDays':
    case 'daysToFirstPayment':
      return days(values[row], t)
    case 'installmentCount':
      return values.installmentCount
    case 'installmentEvery': {
      const every = values.installmentEvery
      if (every === '') return ''
      if (every === 'other') {
        const gap = parseNumber(values.customGap, 'days')
        return gap === undefined || Number.isNaN(gap) ? values.customGap : t.fields.installmentEvery.gap(gap)
      }
      return t.fields.installmentEvery[every]
    }
    case 'statedRate':
      return values.statedPeriod ? t.per[values.statedPeriod](percent(values.statedRate)) : percent(values.statedRate)
    case 'late':
      return lateValue(values, t)
    case 'repaymentType':
      return values.repaymentType ? t.fields.repaymentType[SHORT_TYPES[values.repaymentType]] : ''
    case 'lender':
      return values.lender ? t.fields.lender[values.lender] : ''
    default:
      return pesos(values[row])
  }
}
