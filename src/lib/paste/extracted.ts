export const MAX_TEXT = 3000

/** What the AI may return: words copied from the offer, never a result of its own. '' means not stated. */
export interface Quoted {
  value: string
  quote: string
}

export type Period = 'day' | 'week' | 'half-month' | 'month' | 'year' | 'term' | 'not-stated'

export interface Timed extends Quoted {
  unit: Period
}

export interface Charge extends Quoted {
  paid: 'deducted' | 'separately' | 'added' | 'not-stated'
  charged: 'once' | 'repeated'
}

export interface ExtractedOffer {
  severalOffers: boolean
  amountBorrowed: Quoted
  amountReceived: Quoted
  totalRepayment: Quoted
  payments: { type: 'one' | 'equal' | 'different' | 'not-stated'; quote: string }
  term: Timed
  installmentAmount: Quoted
  installmentCount: Quoted
  installmentEvery: Timed
  firstPayment: Timed
  charges: Charge[]
  statedRate: Timed
  lateRate: Timed & { base: 'overdue' | 'loan' | 'not-stated' }
  latePerDay: Quoted
  lateOnce: Quoted
  noLatePenalty: string
}
