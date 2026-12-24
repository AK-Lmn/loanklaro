import { useState, useSyncExternalStore, type ReactNode } from 'react'
import { explain, formatPercent, formatRoughPercent, type LimitLine, type Questions } from '../lib/explain'
import type { FormValues } from '../lib/form'
import type { Sources } from '../lib/paste/fill-form'
import { SEC_CAPS } from '../lib/rules/caps'
import type { CapResult, CheckedLoan } from '../lib/rules/check'
import { answeredRows, type RowId } from '../lib/rows'
import type { Sample } from '../lib/samples'
import { Hero, type Checked } from './Hero'
import { Accordion, ExternalIcon, ToneIcon, type Tone } from './Icons'
import { OfferPanel, Row } from './Rows'
import { useText } from './text-context'

const RESULT_TONES: Record<CapResult, Tone> = {
  over: 'over',
  unclear: 'unclear',
  'not-checked': 'neutral',
  within: 'within',
}

export interface ResultScreenProps {
  checked: Checked
  sample?: Sample
  values: FormValues
  sources: Sources
  offerText: string | null
  onEdit: (row: RowId) => void
  onAddAnswers: () => void
  onChangeNumbers: () => void
  onAnother: () => void
}

function ExternalLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  const isButton = className !== undefined
  return (
    <a href={href} className={className} target="_blank" rel="noopener noreferrer">
      {children}
      {!isButton && <ExternalIcon />}
      <span className="visually-hidden"> {useText().newTab}</span>
    </a>
  )
}

/** The loan's monthly rate drawn against the limit, on one scale. */
function RateBar({ rate, tone }: { rate: number; tone: Tone }) {
  const t = useText()
  const limit = SEC_CAPS.effectiveMonthly
  const end = Math.max(rate, limit * 1.55)
  const at = (value: number) => `${(value / end) * 100}%`
  const loan = <strong key="loan">{t.result.thisLoan(formatRoughPercent(rate, t))}</strong>
  const limitText = t.result.limit(formatPercent(limit, t))
  // With the limit near the left edge, its label goes first and the loan's label sits at the end of the bar.
  const isFarOver = limit / end < 0.45
  return (
    <div className="rate" data-tone={tone}>
      <div className="rate-bar" aria-hidden="true">
        <span className="rate-loan" style={{ width: at(rate) }} />
        <span className="rate-limit" style={{ left: at(limit) }} />
      </div>
      <p className="rate-key">
        {isFarOver ? (
          <>
            <strong style={{ marginLeft: `min(${at(limit)}, 25%)` }}>{limitText}</strong>
            {loan}
          </>
        ) : (
          <>
            <span style={{ minWidth: at(limit) }}>{loan}</span>
            <strong>{limitText}</strong>
          </>
        )}
      </p>
    </div>
  )
}

function Ask({ questions, intro, onAddAnswers }: { questions: Questions; intro: string; onAddAnswers?: () => void }) {
  const t = useText().result
  const [copy, setCopy] = useState<'copied' | 'copyFailed' | null>(null)
  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(questions.items.map((item, index) => `${index + 1}. ${item}`).join('\n'))
      setCopy('copied')
    } catch {
      setCopy('copyFailed')
    }
  }
  return (
    <section className="ask">
      <h2>{t.askTitle}</h2>
      <p>{intro}</p>
      <ol>
        {questions.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ol>
      {onAddAnswers && (
        <>
          <button type="button" className="secondary" onClick={copyAll}>
            {t.copy}
          </button>
          <p role="status">{copy && t[copy]}</p>
          <button type="button" className="link" onClick={onAddAnswers}>
            {t.addAnswers}
          </button>
        </>
      )}
    </section>
  )
}

function Limits({ limits, loan, statedRate, late }: { limits: LimitLine[]; loan: CheckedLoan; statedRate?: string; late?: string }) {
  const t = useText().result
  return (
    <section className="limits">
      <div>
        <h2>{t.limitsTitle}</h2>
        <p className="hint">
          {loan.verdict === 'over-cap' && `${t.limitsOver} `}
          {t.limitsText}
        </p>
      </div>
      {statedRate && <p>{statedRate}</p>}
      <ul>
        {limits.map(({ id, name, result, short }) => {
          const tone = RESULT_TONES[result]
          return (
            <li key={id} data-tone={tone}>
              <div className="limit-head">
                <h3>{name}</h3>
                <span className="status">
                  <ToneIcon tone={tone} filled />
                  {t.states[result]}
                </span>
              </div>
              {id === 'effective' && loan.rates && <RateBar rate={loan.rates.effectiveStraight} tone={tone} />}
              {short && <p className="hint">{short}</p>}
            </li>
          )
        })}
      </ul>
      {late && <p>{late}</p>}
    </section>
  )
}

function Method({ loan, ...kept }: { loan: CheckedLoan; open: boolean; onOpen: (open: boolean) => void }) {
  const t = useText()
  const { rates } = loan
  return (
    <Accordion title={t.result.how} {...kept}>
      <p>{t.result.howCost}</p>
      {rates && (
        <p>
          {t.result.howRate(
            formatPercent(rates.effectiveStraight, t),
            formatPercent(rates.effectiveLow, t),
            formatPercent(rates.effectiveHigh, t),
          )}
        </p>
      )}
      <p>
        {t.result.howLimits} <ExternalLink href={SEC_CAPS.sourceUrl}>{SEC_CAPS.source}</ExternalLink>
      </p>
      <p>{t.result.howRounding}</p>
      <p>{t.result.howFees}</p>
      <p>{t.result.howUneven}</p>
    </Accordion>
  )
}

function Report({ lender }: { lender: FormValues['lender'] }) {
  const t = useText().result
  return (
    <ul className="report">
      <li>
        <ExternalLink href="https://imessage.sec.gov.ph">{t.report}</ExternalLink>
        <p className="hint">{t.reportHint}</p>
        {lender === 'other' && <p className="hint">{t.reportOther}</p>}
      </li>
      <li>
        <ExternalLink href="https://privacy.gov.ph/filing-a-complaint">{t.privacy}</ExternalLink>
        <p className="hint">{t.privacyHint}</p>
      </li>
    </ul>
  )
}

/** The same width as the two columns in the stylesheet. */
const WIDE = '(min-width: 64rem)'

function useIsWide() {
  return useSyncExternalStore(
    (onChange) => {
      const query = matchMedia(WIDE)
      query.addEventListener('change', onChange)
      return () => query.removeEventListener('change', onChange)
    },
    () => matchMedia(WIDE).matches,
    () => false,
  )
}

const FLARE = 'https://flare.sec.gov.ph'

export function ResultScreen(props: ResultScreenProps) {
  const { checked, sample, values, sources, offerText, onEdit, onAddAnswers, onChangeNumbers, onAnother } = props
  const { loan, offer, reasons } = checked
  const text = useText()
  const t = text.result
  const { limits, assumed, statedRate, questions } = explain(loan, offer, reasons, text)
  const reasonsToAdd = limits.filter(({ why, short }) => why !== short)
  const isWide = useIsWide()
  // Turning a tablet moves these two.
  const [whyOpen, setWhyOpen] = useState(false)
  const [howOpen, setHowOpen] = useState(false)
  const isRisky = loan.verdict === 'over-cap' || loan.verdict === 'caps-may-not-apply'

  const askIntro = () => {
    if (sample) return t.askSample
    if (questions!.kind === 'unclear') return t.askUnclear
    return offerText === null ? t.askTyped : t.askPasted
  }

  const limitsPart =
    limits.length > 0 ? (
      <Limits limits={limits} loan={loan} statedRate={statedRate} late={sample && text.samples[sample.id].late} />
    ) : (
      statedRate && <p>{statedRate}</p>
    )
  const workings = (
    <>
      {reasonsToAdd.length > 0 && (
        <Accordion title={t.why} open={whyOpen} onOpen={setWhyOpen}>
          <dl>
            {reasonsToAdd.map(({ id, name, why }) => (
              <div key={id}>
                <dt>{name}</dt>
                <dd>{why}</dd>
              </div>
            ))}
          </dl>
        </Accordion>
      )}
      <Method loan={loan} open={howOpen} onOpen={setHowOpen} />
    </>
  )
  const reportAny = (sample || !isRisky) && (
    <Accordion title={t.reportAny}>
      <Report lender={values.lender} />
    </Accordion>
  )

  return (
    <div className="columns result">
      <div className="column answers">
        {offerText !== null && (
          <div className="your-offer">
            <div className="your-offer-head">
              <h2 id="your-offer-title">{text.numbers.offer}</h2>
              <button type="button" className="link" onClick={onAnother}>
                {t.another}
              </button>
            </div>
            <OfferPanel text={offerText} values={values} sources={sources} />
          </div>
        )}
        <h2 className="answers-title">{text.numbers.answers}</h2>
        <ul className="rows">
          {answeredRows(values).map((row) => (
            <Row key={row} row={row} values={values} sources={sources} onEdit={onEdit} />
          ))}
        </ul>
        <p className="hint">{text.numbers.changeNote}</p>
      </div>

      <article className="column verdict-card">
        <Hero {...checked} as={sample ? 'sample' : 'result'}>
          {!sample && assumed && <p className="assumed">{assumed}</p>}
          <div className="hero-links">
            {sample ? (
              <button type="button" className="link" onClick={onChangeNumbers}>
                {t.changeNumbers}
              </button>
            ) : (
              <>
                <button type="button" className="link" onClick={() => onEdit('lender')}>
                  {t.change}
                </button>
                {loan.separateFeesAssumedZero && (
                  <button type="button" className="link" onClick={() => onEdit('paidSeparately')}>
                    {t.addFees}
                  </button>
                )}
              </>
            )}
          </div>
        </Hero>

        <div className="details">
          <div className="next">
            {sample ? (
              <>
                <button type="button" className="primary" onClick={onAnother}>
                  {t.ownOffer}
                </button>
                <p className="hint">{text.samples[sample.id].note}</p>
              </>
            ) : (
              <>
                <ExternalLink href={FLARE} className="primary">
                  {t.licensed}
                </ExternalLink>
                <p className="hint">
                  {t.licensedHint} {values.lender === 'other' && t.licensedOther}
                </p>
              </>
            )}
          </div>

          {questions && (
            <Ask questions={questions} intro={askIntro()} onAddAnswers={sample ? undefined : onAddAnswers} />
          )}

          {!isWide && limitsPart}

          {(!isWide || reportAny) && (
            <div className="accordions">
              {!isWide && workings}
              {reportAny}
            </div>
          )}

          {!sample && isRisky && (
            <section>
              <h2>{t.breaks}</h2>
              <Report lender={values.lender} />
            </section>
          )}

          <div className="end">
            {sample ? (
              <ExternalLink href={FLARE} className="secondary">
                {t.licensedAny}
              </ExternalLink>
            ) : (
              <button type="button" className="secondary" onClick={onAnother}>
                {t.another}
              </button>
            )}
            <p className="disclaimer">{t.disclaimer}</p>
          </div>
        </div>
      </article>

      {/* Under the answers, where there is room for it. */}
      {isWide && (
        <div className="column evidence">
          {limitsPart}
          <div className="accordions">{workings}</div>
        </div>
      )}
    </div>
  )
}
