import { emptyForm, type FormValues } from './form'
import type { Text } from './text'

export interface Sample {
  /** Its name and notes are in the text of each language. */
  id: keyof Text['samples']
  values: FormValues
}

export const samples: Sample[] = [
  {
    id: 'predatory',
    values: {
      ...emptyForm,
      amountBorrowed: '5,000',
      amountReceived: '3,100',
      repaymentType: 'one',
      totalRepayment: '5,000',
      termDays: '7',
      lateStated: 'not-stated',
      lender: 'company',
    },
  },
  {
    id: 'within',
    values: {
      ...emptyForm,
      amountBorrowed: '10,000',
      amountReceived: '9,800',
      paidSeparately: '0',
      repaymentType: 'one',
      totalRepayment: '10,500',
      termDays: '30',
      labelledInterest: '500',
      labelledFees: '200',
      lateStated: 'yes',
      lateRate: '5',
      lateUnit: 'month',
      lender: 'company',
    },
  },
  {
    id: 'late-trap',
    values: {
      ...emptyForm,
      amountBorrowed: '5,000',
      amountReceived: '4,850',
      paidSeparately: '0',
      repaymentType: 'one',
      totalRepayment: '5,000',
      termDays: '30',
      labelledFees: '150',
      lateStated: 'yes',
      lateRate: '3',
      lateUnit: 'day',
      latePerDay: '50',
      lender: 'company',
    },
  },
]
