// Every rate in this folder is a fraction: 0.06 means 6%.

export const DAYS_PER_MONTH = 30

/** What `count` equal payments are worth on day one, at `rate` per period. */
function presentValue(payment: number, count: number, rate: number, firstAfter: number): number {
  // expm1/log1p keep precision when the rate is close to zero.
  const ifFirstAfterOnePeriod = (payment * -Math.expm1(-count * Math.log1p(rate))) / rate
  return ifFirstAfterOnePeriod * Math.pow(1 + rate, 1 - firstAfter)
}

/**
 * The rate per period at which `count` equal payments repay `principal`.
 * `firstAfter` is when the first payment falls, in periods.
 */
export function periodRate(principal: number, payment: number, count: number, firstAfter = 1): number {
  if (payment * count <= principal) return 0
  if (count === 1) return Math.pow(payment / principal, 1 / firstAfter) - 1

  let low = 0
  let high = payment / principal
  while (presentValue(payment, count, high, firstAfter) > principal) high *= 2
  for (let step = 0; step < 100; step++) {
    const middle = (low + high) / 2
    if (presentValue(payment, count, middle, firstAfter) > principal) low = middle
    else high = middle
  }
  return high
}

export function straightMonthly(rate: number, daysPerPeriod: number): number {
  return (rate * DAYS_PER_MONTH) / daysPerPeriod
}

export function compoundedMonthly(rate: number, daysPerPeriod: number): number {
  return Math.pow(1 + rate, DAYS_PER_MONTH / daysPerPeriod) - 1
}
