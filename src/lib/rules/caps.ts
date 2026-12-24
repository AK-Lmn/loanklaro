// Price limits for small, short, unsecured, general-purpose loans from lending
// and financing companies.
// Checked against the text of the circular on 24 December 2026.
export const SEC_CAPS = {
  source: 'SEC Memorandum Circular No. 14, s. 2025',
  sourceUrl:
    'https://www.sec.gov.ph/wp-content/uploads/2026/01/2026MC-No-14-S-of-2025-Recalibrated-Ceilings-on-Interest-Rates-and-Other-Fees-Charged-by-FLCs.pdf',
  effectiveFrom: '2026-04-01',
  nominalMonthly: 0.06,
  effectiveMonthly: 0.12,
  lateMonthly: 0.05, // Of the overdue amount.
  totalCost: 1, // Of the amount borrowed.
  maxAmount: 10_000,
  maxTermDays: 123, // Four calendar months can be this long.
} as const

/** 0.01 percentage point, so centavo rounding never decides a verdict. */
const TOLERANCE = 0.0001

/** Absorbs floating-point noise, so a value exactly on a limit counts as within it. */
export const FLOAT_NOISE = 1e-9

/** In whole centavos. Each payment may be rounded by half a centavo, so one payment gets no allowance. */
export function isCostOver(cost: number, amountBorrowed: number, payments: number): boolean {
  const centavosOver = Math.round(cost * 100) - Math.round(amountBorrowed * SEC_CAPS.totalCost * 100)
  return centavosOver > payments / 2
}

export function isOver(rate: number, cap: number): boolean {
  return rate > cap + TOLERANCE + FLOAT_NOISE
}
