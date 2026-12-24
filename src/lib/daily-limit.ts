/** About 200 readings a day are free for everyone together, so one device gets a share. */
export const DAILY_READS = 10

const dayInManila = (now: Date) => new Date(now.getTime() + 8 * 60 * 60 * 1000).toISOString().slice(0, 10)

/**
 * The count lives in a cookie on the device, so nothing about the borrower is stored here.
 * Clearing cookies resets it. The firewall's limit by IP address is for people who do that on purpose.
 */
export function readsToday(cookies: string | null, now: Date): number {
  const [, day, reads] = cookies?.match(/(?:^|;\s*)reads=([\d-]{10})\.(\d{1,3})(?=;|$)/) ?? []
  return day === dayInManila(now) ? Number(reads) : 0
}

export const countedCookie = (reads: number, now: Date) =>
  `reads=${dayInManila(now)}.${reads}; Path=/api/read-offer; Max-Age=86400; HttpOnly; Secure; SameSite=Strict`
