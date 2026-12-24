import type { CSSProperties, ReactNode } from 'react'
import { explain, formatPeso } from '../lib/explain'
import type { ScopeReason } from '../lib/form'
import type { CheckedLoan, Verdict } from '../lib/rules/check'
import type { LoanOffer } from '../lib/rules/offer'
import { ToneIcon, type Tone } from './Icons'
import { useText } from './text-context'

export interface Checked {
  loan: CheckedLoan
  offer: LoanOffer
  reasons: ScopeReason[]
}

const TONES: Record<Verdict, Tone> = {
  'over-cap': 'over',
  'may-be-over-cap': 'unclear',
  'within-caps': 'within',
  'within-caps-so-far': 'within',
  'rate-not-checked': 'neutral',
  'caps-may-not-apply': 'neutral',
}

/** The answer in one look: what it costs, and what the limits say about it. */
export function Hero({
  loan,
  offer,
  reasons,
  as,
  children,
}: Checked & { as: 'result' | 'sample' | 'example'; children?: ReactNode }) {
  const t = useText()
  const { title, summary, lastPaymentDay } = explain(loan, offer, reasons, t)
  const tone = TONES[loan.verdict]
  const cost = formatPeso(loan.cost)
  const separate = offer.paidSeparately ?? 0
  const label =
    as === 'sample' ? t.result.costsSample : loan.separateFeesAssumedZero ? t.result.costsAtLeast : t.result.costs
  const share = Math.min(1, loan.netReceived / loan.totalRepayment)
  const headline = (
    <>
      <span className="cost-label">{label} </span>
      <span className="cost" style={{ '--digits': cost.length } as CSSProperties}>
        {cost}
      </span>
    </>
  )

  return (
    <div className="hero" data-tone={tone} data-as={as}>
      {as === 'example' ? (
        <p>{headline}</p>
      ) : (
        <h1 id="screen-title" tabIndex={-1}>
          {headline}
        </h1>
      )}
      <div className="split">
        <p className="split-key">
          <span>{t.result.youGet(formatPeso(loan.netReceived))}</span>
          <span>{t.result.cost(cost)}</span>
        </p>
        <div className="split-bar" aria-hidden="true">
          <span style={{ width: `${share * 100}%` }} />
        </div>
        <p>{t.result.payBack(formatPeso(loan.totalRepayment), t.days(lastPaymentDay.toLocaleString('en-US')))}</p>
        {separate > 0 && <p>{t.result.separate(formatPeso(separate))}</p>}
      </div>
      <div className="verdict">
        <ToneIcon tone={loan.verdict === 'caps-may-not-apply' ? 'unclear' : tone} />
        <div>
          {as === 'example' ? <p className="verdict-title">{title}</p> : <h2 className="verdict-title">{title}</h2>}
          <p>{summary}</p>
        </div>
      </div>
      {children}
    </div>
  )
}
