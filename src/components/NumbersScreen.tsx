import type { FormEvent } from 'react'
import type { FormValues } from '../lib/form'
import type { RedFlag } from '../lib/paste/red-flags'
import { EXTRAS, paymentRows, rowsFor, type RowId } from '../lib/rows'
import type { FormState } from './Fields'
import { FlagCard } from './FlagCard'
import { Accordion, BackIcon } from './Icons'
import { RowFields } from './RowFields'
import { MarkedOffer, OfferPanel, Row } from './Rows'
import { useText } from './text-context'

export interface NumbersScreenProps {
  form: FormState
  /** The offer that was read, or null when the numbers were typed. */
  offerText: string | null
  /** Answers read from the offer, shown as rows. */
  rows: RowId[]
  /** Rows the offer left blank, shown first as boxes to fill. */
  missing: RowId[]
  /** Rows the borrower is changing. */
  open: RowId[]
  extrasOpen: boolean
  /** The borrower has seen a result from these numbers. */
  checked: boolean
  flags: RedFlag[]
  /** Read a moment ago, so the numbers get marked one by one. */
  fresh: boolean
  onEdit: (row: RowId) => void
  onBack: () => void
  onAnother: () => void
  onSubmit: () => void
}

function Extras({ rows, form }: { rows: RowId[]; form: FormState }) {
  const t = useText().numbers
  const left = EXTRAS.filter((row) => !rows.includes(row))
  if (left.length === 0) return null
  return (
    <section className="extras">
      <div>
        <h2 id="extras-title" tabIndex={-1}>
          {t.extras}
        </h2>
        <p className="hint">{t.extrasText}</p>
      </div>
      {left.map((row) => (
        <RowFields key={row} row={row} form={form} />
      ))}
    </section>
  )
}

/** A blank total is no gap when the payments are equal. */
const isUsed = (row: RowId, type: FormValues['repaymentType']) => row !== 'totalRepayment' || type !== 'equal'

/** Boxes for the chosen way to pay that are not already on screen as rows. */
const paymentsLeft = (type: FormValues['repaymentType'], rows: RowId[]) =>
  paymentRows(type).filter((row) => !rows.includes(row))

export function NumbersScreen(props: NumbersScreenProps) {
  const { form, offerText, open, extrasOpen, checked, flags, fresh, onEdit, onBack, onAnother, onSubmit } = props
  const text = useText()
  const t = text.numbers
  const { values, sources, errors } = form
  const rows = rowsFor(values.repaymentType, props.rows)
  const missing = props.missing.filter((row) => rows.includes(row) && isUsed(row, values.repaymentType))
  const errorCount = Object.keys(errors).length
  const isPasted = offerText !== null

  const submit = (event: FormEvent) => {
    event.preventDefault()
    onSubmit()
  }

  let [title, intro] = [checked ? t.changeTitle : t.typeTitle, t.typeText]
  if (isPasted) {
    if (missing.length === 0) [title, intro] = [t.compareTitle, t.compareText]
    else if (missing.length === 1) [title, intro] = [t.missingTitle, t.missingText]
    else [title, intro] = [t.missingTitleMany, t.missingTextMany]
  }

  const payments = (
    <>
      <RowFields row="repaymentType" form={form} />
      {paymentsLeft(values.repaymentType, rows).map((row) => (
        <RowFields key={row} row={row} form={form} />
      ))}
    </>
  )

  return (
    <div className={`numbers ${fresh ? 'fresh' : ''}`}>
      <button type="button" className={`back ${isPasted ? 'phone-only' : ''}`} onClick={onBack}>
        <BackIcon />
        {t.back}
      </button>
      <FlagCard flags={flags} />
      <form className="columns" onSubmit={submit} noValidate aria-labelledby="screen-title">
        <div className="column">
          {isPasted && (
            <div className="your-offer">
              <div className="your-offer-head">
                <h2 id="your-offer-title">{t.offer}</h2>
                <button type="button" className="link" onClick={onAnother}>
                  {text.result.another}
                </button>
              </div>
              <OfferPanel text={offerText} values={values} sources={sources} />
            </div>
          )}
          <div className="numbers-head">
            {/* The warnings come before this title, where the focus goes, so a screen reader hears them here. */}
            <h1 id="screen-title" tabIndex={-1} aria-describedby={flags.length > 0 ? 'flags' : undefined}>
              {title}
            </h1>
            <p>{intro}</p>
          </div>
          {isPasted ? (
            <>
              {missing.map((row) => (
                <div key={row} className="missing">
                  <RowFields row={row} form={form} />
                </div>
              ))}
              <ul className="rows">
                {rows
                  .filter((row) => !missing.includes(row))
                  .map((row) =>
                    open.includes(row) ? (
                      <li key={row} className="row-open">
                        <RowFields row={row} form={form} />
                      </li>
                    ) : (
                      <Row key={row} row={row} values={values} sources={sources} onEdit={onEdit} />
                    ),
                  )}
              </ul>
              <Accordion title={t.wholeOffer} className="phone-only">
                <MarkedOffer text={offerText} values={values} sources={sources} />
              </Accordion>
            </>
          ) : (
            <>
              <RowFields row="amountBorrowed" form={form} />
              <RowFields row="amountReceived" form={form} />
              {payments}
            </>
          )}
        </div>
        <div className="column">
          {isPasted && (
            <>
              <h2>{t.questions}</h2>
              {payments}
            </>
          )}
          <RowFields row="lender" form={form} />
          {extrasOpen && <Extras rows={rows} form={form} />}
          <div className="submit">
            <p className="error" role="alert">
              {errorCount > 0 && t.toFix(String(errorCount))}
            </p>
            <button type="submit" className="primary">
              {t.check}
            </button>
            {!extrasOpen && !rows.some((row) => EXTRAS.includes(row)) && <p className="hint">{t.later}</p>}
          </div>
        </div>
      </form>
    </div>
  )
}
