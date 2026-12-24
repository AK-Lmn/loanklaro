import { statesSeparateFee } from '../lib/answers'
import { formatPeso } from '../lib/explain'
import { asksLateBase, parseNumber, type FormValues } from '../lib/form'
import type { RowId } from '../lib/rows'
import { ChoiceField, TextField, type FormState } from './Fields'
import { useText } from './text-context'

const TICKS = ['collateral', 'singleUse', 'takenBefore'] as const satisfies (keyof FormValues)[]

function LenderField({ form }: { form: FormState }) {
  const t = useText()
  const { lender, ticks } = t.fields
  return (
    <>
      <ChoiceField
        form={form}
        name="lender"
        label={lender.label}
        hint={lender.hint}
        options={[
          ['company', lender.company],
          ['other', lender.other],
          ['not-sure', lender['not-sure']],
        ]}
      />
      {(form.values.lender === 'company' || form.values.lender === 'not-sure') && (
        <fieldset className="ticks">
          <legend>{ticks.label}</legend>
          {TICKS.map((name) => (
            <label key={name}>
              <input
                type="checkbox"
                name={name}
                checked={form.values[name] === 'yes'}
                onChange={(event) => form.onChange(name, event.target.checked ? 'yes' : '')}
                aria-describedby={`${name}-hint`}
              />
              <span>
                {ticks[name].label}
                <small id={`${name}-hint`}>{ticks[name].hint}</small>
              </span>
            </label>
          ))}
        </fieldset>
      )}
    </>
  )
}

function LateFields({ form }: { form: FormState }) {
  const { fields } = useText()
  const { lateStated, lateUnit, lateBase } = fields
  return (
    <>
      <ChoiceField
        form={form}
        name="lateStated"
        label={lateStated.label}
        optional
        options={[
          ['yes', lateStated.yes],
          ['none', lateStated.none],
          ['not-stated', lateStated['not-stated']],
        ]}
      />
      {form.values.lateStated === 'yes' && (
        <>
          <p className="hint">{fields.lateHint}</p>
          <TextField form={form} name="lateRate" label={fields.lateRate.label} optional suffix="%" />
          <ChoiceField
            form={form}
            name="lateUnit"
            label={lateUnit.label}
            optional
            options={[
              ['day', lateUnit.day],
              ['week', lateUnit.week],
              ['month', lateUnit.month],
              ['', lateUnit.none],
            ]}
          />
          {asksLateBase(form.values) && (
            <ChoiceField
              form={form}
              name="lateBase"
              label={lateBase.label}
              optional
              options={[
                ['overdue', lateBase.overdue],
                ['loan', lateBase.loan],
                ['', lateBase.none],
              ]}
            />
          )}
          <TextField form={form} name="latePerDay" label={fields.latePerDay.label} optional prefix="₱" />
          <TextField form={form} name="lateOnce" label={fields.lateOnce.label} optional prefix="₱" />
        </>
      )}
    </>
  )
}

function StatedRateFields({ form }: { form: FormState }) {
  const { statedRate, statedPeriod, statedKind } = useText().fields
  return (
    <>
      <TextField form={form} name="statedRate" label={statedRate.label} optional suffix="%" />
      {form.values.statedRate.trim() + form.values.statedPeriod + form.values.statedKind !== '' && (
        <>
          <ChoiceField
            form={form}
            name="statedPeriod"
            label={statedPeriod.label}
            optional
            options={[
              ['day', statedPeriod.day],
              ['week', statedPeriod.week],
              ['month', statedPeriod.month],
              ['term', statedPeriod.term],
              ['year', statedPeriod.year],
              ['', statedPeriod.none],
            ]}
          />
          <ChoiceField
            form={form}
            name="statedKind"
            label={statedKind.label}
            optional
            options={[
              ['nominal', statedKind.nominal],
              ['effective', statedKind.effective],
              ['', statedKind.none],
            ]}
          />
        </>
      )}
    </>
  )
}

/** The boxes behind one row, to fill in or change. */
export function RowFields({ row, form }: { row: RowId; form: FormState }) {
  const { fields } = useText()
  const { values, sources } = form
  switch (row) {
    case 'amountReceived': {
      // The two numbers are easy to mix up, and taking the fee off twice makes the loan look worse than it is.
      const separate = parseNumber(values.paidSeparately, 'pesos') || 0
      const isAsked = sources.amountReceived?.note?.id === 'cashNotInText' && separate > 0
      return (
        <TextField
          form={form}
          name={row}
          {...fields.amountReceived}
          moreNote={isAsked ? { id: 'keepSeparate', amounts: [formatPeso(separate)] } : undefined}
          prefix="₱"
        />
      )
    }
    case 'paidSeparately':
      return <TextField form={form} name={row} {...fields[row]} optional={!statesSeparateFee(form)} prefix="₱" />
    case 'labelledInterest':
    case 'labelledFees':
      return <TextField form={form} name={row} {...fields[row]} optional prefix="₱" />
    case 'amountBorrowed':
    case 'installmentAmount':
      return <TextField form={form} name={row} {...fields[row]} prefix="₱" />
    case 'totalRepayment': {
      const { label, hint, hintMany } = fields.totalRepayment
      const isOne = values.repaymentType === 'one'
      return <TextField form={form} name={row} label={label} hint={isOne ? hint : hintMany} prefix="₱" />
    }
    case 'termDays': {
      const { label, labelMany, hint } = fields.termDays
      const isMany = values.repaymentType === 'different'
      return <TextField form={form} name={row} label={isMany ? labelMany : label} hint={hint} suffix={fields.daysUnit} />
    }
    case 'installmentCount':
      return <TextField form={form} name={row} {...fields.installmentCount} />
    case 'daysToFirstPayment':
      return <TextField form={form} name={row} {...fields.daysToFirstPayment} suffix={fields.daysUnit} />
    case 'installmentEvery': {
      const every = fields.installmentEvery
      return (
        <>
          <ChoiceField
            form={form}
            name={row}
            label={every.label}
            options={[
              ['7', every[7]],
              ['15', every[15]],
              ['30', every[30]],
              ['other', every.other],
            ]}
          />
          {values.installmentEvery === 'other' && (
            <TextField form={form} name="customGap" label={fields.customGap.label} suffix={fields.daysUnit} />
          )}
        </>
      )
    }
    case 'statedRate':
      return <StatedRateFields form={form} />
    case 'late':
      return <LateFields form={form} />
    case 'repaymentType': {
      const { label, one, equal, different } = fields.repaymentType
      return (
        <ChoiceField
          form={form}
          name={row}
          label={label}
          options={[
            ['one', one],
            ['equal', equal],
            ['different', different],
          ]}
        />
      )
    }
    case 'lender':
      return <LenderField form={form} />
  }
}
