import { fieldErrors, parseNumber, toLoanInput, type FieldErrors, type FormValues } from './form'
import type { Sources } from './paste/fill-form'
import type { RowId } from './rows'
import { checkLoan, type LoanCheck } from './rules/check'
import type { LoanOffer } from './rules/offer'

export interface Answers {
  values: FormValues
  sources: Sources
  /** Answers read from the offer and shown as rows. */
  rows: RowId[]
  isPasted: boolean
}

/**
 * Equal payments do not need a total. When the offer states one, it is on screen beside them,
 * so it must agree: a total the borrower corrects may not be ignored.
 */
function statedTotal({ values, rows, isPasted }: Answers): number | undefined {
  if (!isPasted || values.repaymentType !== 'equal' || !rows.includes('totalRepayment')) return undefined
  const total = parseNumber(values.totalRepayment, 'pesos')
  // The AI often reads the amount of one payment as the total.
  return total === parseNumber(values.installmentAmount, 'pesos') ? undefined : total
}

/** The offer states a fee to pay separately, so that box is not optional. */
export function statesSeparateFee({ sources, isPasted }: Pick<Answers, 'sources' | 'isPasted'>): boolean {
  const { quote, note } = sources.paidSeparately ?? {}
  return isPasted && quote !== undefined && note?.id !== 'forExtending'
}

/** The one way to check what is on screen, so a message shown after a check also clears by the same rules. */
export function checkAnswers(answers: Answers): { offer: LoanOffer; loan: LoanCheck; errors: FieldErrors } {
  const input = toLoanInput(answers.values)
  const total = statedTotal(answers)
  const offer = total === undefined ? input : { ...input, totalRepayment: total }
  const loan = checkLoan(offer)
  const errors = fieldErrors(loan, answers.values)
  if (Number.isNaN(total)) errors.totalRepayment = 'badPesos'
  if (statesSeparateFee(answers) && answers.values.paidSeparately.trim() === '') errors.paidSeparately = 'needStatedFee'
  return { offer, loan, errors }
}
