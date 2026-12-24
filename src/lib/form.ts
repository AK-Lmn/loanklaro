import type { LoanCheck } from './rules/check'
import type { LoanOffer, Problem } from './rules/offer'
import type { Text } from './text'

/** What is in the boxes, in screen order. Every value is text exactly as typed or chosen. */
export interface FormValues {
  amountBorrowed: string
  amountReceived: string
  paidSeparately: string

  repaymentType: '' | 'one' | 'equal' | 'different'
  totalRepayment: string
  termDays: string
  installmentAmount: string
  installmentCount: string
  installmentEvery: '' | '7' | '15' | '30' | 'other'
  customGap: string
  daysToFirstPayment: string

  lateStated: '' | 'yes' | 'none' | 'not-stated'
  lateRate: string
  lateUnit: '' | 'day' | 'week' | 'month'
  lateBase: '' | 'overdue' | 'loan'
  latePerDay: string
  lateOnce: string

  lender: '' | 'company' | 'other' | 'not-sure'
  collateral: '' | 'yes'
  singleUse: '' | 'yes'
  takenBefore: '' | 'yes'

  labelledInterest: string
  labelledFees: string
  statedRate: string
  statedKind: '' | 'nominal' | 'effective'
  statedPeriod: '' | 'day' | 'week' | 'month' | 'term' | 'year'
}

export type ErrorKey = keyof Text['errors']

/** The message for each box, by name, so it can be shown in either language. */
export type FieldErrors = Partial<Record<keyof FormValues, ErrorKey>>

export const emptyForm: FormValues = {
  amountBorrowed: '',
  amountReceived: '',
  paidSeparately: '',
  repaymentType: '',
  totalRepayment: '',
  termDays: '',
  installmentAmount: '',
  installmentCount: '',
  installmentEvery: '',
  customGap: '',
  daysToFirstPayment: '',
  lateStated: '',
  lateRate: '',
  lateUnit: '',
  lateBase: '',
  latePerDay: '',
  lateOnce: '',
  lender: '',
  collateral: '',
  singleUse: '',
  takenBefore: '',
  labelledInterest: '',
  labelledFees: '',
  statedRate: '',
  statedKind: '',
  statedPeriod: '',
}

type Unit = 'pesos' | 'percent' | 'days' | 'count'

const AFFIXES: Record<Unit, RegExp | null> = {
  pesos: /^(₱|PHP|P)\s*/i,
  percent: /\s*%$/,
  days: /\s*(?:days?|araw)$/i,
  count: null,
}

const PLAIN_NUMBER = /^(\d+|\d{1,3}(,\d{3})+)?(\.\d+)?$/
// "Php.50" and "1.500" could each mean two amounts, so pesos need digits before
// the point and at most two after it.
const PESO_NUMBER = /^(\d+|\d{1,3}(,\d{3})+)(\.\d{1,2})?$/

/**
 * Blank gives undefined. Anything that is not clearly a number in this unit gives
 * NaN, never a guess: "1%" in a peso box must not become one peso.
 */
export function parseNumber(text: string, unit: Unit): number | undefined {
  const trimmed = text.trim()
  if (trimmed === '') return undefined
  const affix = AFFIXES[unit]
  const digits = affix ? trimmed.replace(affix, '') : trimmed
  const pattern = unit === 'pesos' ? PESO_NUMBER : PLAIN_NUMBER
  if (digits === '' || !pattern.test(digits)) return NaN
  return Number(digits.replaceAll(',', ''))
}

const parsePesos = (text: string) => parseNumber(text, 'pesos')
const parseDays = (text: string) => parseNumber(text, 'days')

function parsePercent(text: string): number | undefined {
  const percent = parseNumber(text, 'percent')
  return percent === undefined ? undefined : percent / 100
}

function repaymentFields(values: FormValues): LoanOffer {
  if (values.repaymentType === '') return {}
  if (values.repaymentType !== 'equal') {
    return {
      repaymentType: values.repaymentType,
      totalRepayment: parsePesos(values.totalRepayment),
      termDays: parseDays(values.termDays),
    }
  }
  const gap = values.installmentEvery === 'other' ? values.customGap : values.installmentEvery
  return {
    repaymentType: 'equal',
    installmentAmount: parsePesos(values.installmentAmount),
    installmentCount: parseNumber(values.installmentCount, 'count'),
    daysBetweenInstallments: parseDays(gap),
    daysToFirstPayment: parseDays(values.daysToFirstPayment),
  }
}

function statedRateField(values: FormValues): LoanOffer {
  const value = parsePercent(values.statedRate)
  if (value === undefined) return {}
  return {
    statedRate: { value, kind: values.statedKind || 'not-clear', period: values.statedPeriod || 'not-clear' },
  }
}

/** A percentage of the loan and one of the late payment are the same when both are the same amount. */
export function asksLateBase(values: FormValues): boolean {
  if (values.repaymentType !== 'one') return values.repaymentType === 'equal'
  return parsePesos(values.totalRepayment) !== parsePesos(values.amountBorrowed)
}

function lateFields(values: FormValues): LoanOffer {
  if (values.lateStated === 'none') return { latePenaltyRate: { value: 0, unit: 'month' } }
  if (values.lateStated !== 'yes') return {}

  const rate = parsePercent(values.lateRate)
  const perDay = parsePesos(values.latePerDay)
  const once = parsePesos(values.lateOnce)
  const nothingFilledIn = rate === undefined && perDay === undefined && once === undefined
  const base = (asksLateBase(values) && values.lateBase) || undefined
  const rateMissing = rate === undefined && (values.lateUnit !== '' || base !== undefined)
  // A percentage with a bad number must reach the engine even without a unit, so it is reported.
  const unit = values.lateUnit || (Number.isNaN(rate) ? 'month' : undefined)
  return {
    latePenaltyRate: rate !== undefined && unit ? { value: rate, unit, base } : undefined,
    latePenaltyPesoPerDay: perDay,
    latePenaltyPesoOnce: once,
    latePenaltyUnclear: nothingFilledIn || rateMissing || (rate !== undefined && !unit),
  }
}

export type ScopeReason = 'company' | 'collateral' | 'singleUse' | 'takenBefore'

/** What the borrower told us that puts the loan outside the SEC limits. */
export function scopeReasons(values: FormValues): ScopeReason[] {
  if (values.lender === 'other') return ['company']
  // The ticks are not on screen before a lender is chosen.
  if (values.lender === '') return []
  return (['collateral', 'singleUse', 'takenBefore'] as const).filter((tick) => values[tick] === 'yes')
}

function scopeAnswer(values: FormValues): LoanOffer['scopeAnswer'] {
  if (values.lender === '') return undefined
  if (scopeReasons(values).length > 0) return 'no'
  return values.lender === 'not-sure' ? 'not-sure' : 'yes'
}

export function toLoanInput(values: FormValues): LoanOffer {
  return {
    amountBorrowed: parsePesos(values.amountBorrowed),
    amountReceived: parsePesos(values.amountReceived),
    paidSeparately: parsePesos(values.paidSeparately),
    ...repaymentFields(values),
    labelledInterest: parsePesos(values.labelledInterest),
    labelledFees: parsePesos(values.labelledFees),
    ...statedRateField(values),
    ...lateFields(values),
    scopeAnswer: scopeAnswer(values),
  }
}

const REQUIRED: Partial<Record<keyof FormValues, ErrorKey>> = {
  amountBorrowed: 'needAmountBorrowed',
  amountReceived: 'needAmountReceived',
  paidSeparately: 'needPaidSeparately',
  repaymentType: 'needRepaymentType',
  totalRepayment: 'needTotalRepayment',
  termDays: 'needTermDays',
  installmentAmount: 'needInstallmentAmount',
  installmentCount: 'needInstallmentCount',
  installmentEvery: 'needInstallmentEvery',
  customGap: 'needCustomGap',
  daysToFirstPayment: 'needDaysToFirstPayment',
  lender: 'needLender',
}

const UNITS: Partial<Record<keyof FormValues, Unit>> = {
  termDays: 'days',
  customGap: 'days',
  daysToFirstPayment: 'days',
  installmentCount: 'count',
  statedRate: 'percent',
  lateRate: 'percent',
}

const OPTIONAL_PESOS: ReadonlySet<keyof FormValues> = new Set([
  'labelledInterest',
  'labelledFees',
  'latePerDay',
  'lateOnce',
])

function invalidMessage(box: keyof FormValues): ErrorKey {
  if (box === 'paidSeparately') return 'badPesosZero'
  switch (UNITS[box]) {
    case 'days':
      return 'badDays'
    case 'count':
      return 'badCount'
    case 'percent':
      return 'badPercent'
    default:
      return OPTIONAL_PESOS.has(box) ? 'badPesosOptional' : 'badPesos'
  }
}

function boxFor(field: keyof LoanOffer, values: FormValues): keyof FormValues {
  switch (field) {
    case 'daysBetweenInstallments':
      return values.installmentEvery === 'other' ? 'customGap' : 'installmentEvery'
    case 'latePenaltyRate':
    case 'latePenaltyUnclear':
      return 'lateRate'
    case 'latePenaltyPesoPerDay':
      return 'latePerDay'
    case 'latePenaltyPesoOnce':
      return 'lateOnce'
    case 'scopeAnswer':
      return 'lender'
    default:
      return field
  }
}

function problemErrors(problem: Problem, values: FormValues): FieldErrors {
  const repayment = values.repaymentType === 'equal' ? 'installmentAmount' : 'totalRepayment'
  switch (problem.code) {
    case 'invalid-number':
      return Object.fromEntries(
        problem.fields.map((field) => {
          const box = boxFor(field, values)
          return [box, invalidMessage(box)]
        }),
      )
    case 'received-more-than-borrowed':
      return { amountReceived: 'moreThanLoan' }
    case 'nothing-received':
      return { paidSeparately: 'separateTooBig' }
    case 'repays-less-than-received':
      return { [repayment]: 'paysLess' }
    case 'labels-exceed-cost':
      return { [parsePesos(values.labelledFees) ? 'labelledFees' : 'labelledInterest']: 'labelsTooBig' }
    case 'stated-rate-without-cost':
      return { [repayment]: 'rateNoCost' }
    case 'conflicting-schedule':
      return { repaymentType: 'sumMismatch' }
  }
}

function unreadableBoxes(values: FormValues): (keyof FormValues)[] {
  const offer = toLoanInput(values)
  return (Object.keys(offer) as (keyof LoanOffer)[])
    .filter((field) => {
      const answer = offer[field]
      return Number.isNaN(typeof answer === 'object' ? answer.value : answer)
    })
    .map((field) => boxFor(field, values))
}

/** Percentage boxes left blank although the answers beside them describe a percentage. */
function missingPercentages(values: FormValues): (keyof FormValues)[] {
  const { lateStated, lateUnit, lateBase, statedPeriod, statedKind } = values
  const boxes: (keyof FormValues)[] = []
  if (lateStated === 'yes' && (lateUnit || (asksLateBase(values) && lateBase))) boxes.push('lateRate')
  if (statedPeriod || statedKind) boxes.push('statedRate')
  return boxes.filter((box) => values[box].trim() === '')
}

/** One message per box, in the order the boxes appear. Show no result until there are none. */
export function fieldErrors(result: LoanCheck, values: FormValues): FieldErrors {
  let found: FieldErrors = {}
  if (result.status === 'needs-answers') {
    for (const field of result.missing) {
      const box = boxFor(field, values)
      found[box] = REQUIRED[box] ?? 'badPesos'
    }
    // The engine asks for missing answers first. Report bad text in the same round.
    for (const box of unreadableBoxes(values)) found[box] = invalidMessage(box)
  } else if (result.status === 'invalid') {
    found = Object.assign({}, ...result.problems.map((problem) => problemErrors(problem, values)))
  }
  for (const box of missingPercentages(values)) {
    found[box] = 'needPercent'
  }
  const boxes = Object.keys(emptyForm) as (keyof FormValues)[]
  return Object.fromEntries(boxes.filter((box) => found[box]).map((box) => [box, found[box]]))
}
