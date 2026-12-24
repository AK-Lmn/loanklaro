import type { FieldErrors, FormValues } from '../lib/form'
import { noteText, type Note, type Source, type Sources } from '../lib/paste/fill-form'
import { markNumbers } from '../lib/paste/words'
import { ToneIcon } from './Icons'
import { useText } from './text-context'

export interface FormState {
  values: FormValues
  errors: FieldErrors
  /** Where an answer came from, after a pasted offer was read. */
  sources: Sources
  isPasted: boolean
  onChange: (name: keyof FormValues, value: string) => void
}

interface FieldProps {
  form: FormState
  name: keyof FormValues
  label: string
  hint?: string
  optional?: boolean
  /** Said after the note beside this answer. */
  moreNote?: Note
}

const asNumber = (value: string) => Number(value.replaceAll(',', '')) || undefined

/** The offer's own words, with the number we took from them marked. */
export function Quote({ quote, value, joined }: { quote: string; value: string; joined?: boolean }) {
  return (
    <q>
      {markNumbers(quote, [{ quote, value: asNumber(value), joined }]).map(({ text, marked }, index) =>
        marked ? <mark key={index}>{text}</mark> : text,
      )}
    </q>
  )
}

function useNotes({ form, name, hint, moreNote }: FieldProps) {
  const t = useText()
  const source: Source = form.sources[name] ?? {}
  const error = form.errors[name]
  const note = [source.note, moreNote].flatMap((each) => (each ? noteText(each, t) : [])).join(' ')
  const shown = {
    // This note already says what the hint does.
    hint: source.note?.id === 'cashNotInText' ? undefined : hint,
    source: source.quote || note ? source : undefined,
    error: error && t.errors[error],
  }
  const describedBy = Object.entries(shown)
    .flatMap(([part, value]) => (value ? `${name}-${part}` : []))
    .join(' ')
  const notes = (
    <>
      {shown.hint && (
        <p className="hint" id={`${name}-hint`}>
          {shown.hint}
        </p>
      )}
      {shown.source && (
        <p className="source" id={`${name}-source`}>
          {source.quote && <Quote quote={source.quote} value={form.values[name]} joined={source.joined} />}
          {note && <span>{note}</span>}
        </p>
      )}
      {shown.error && (
        <p className="error" id={`${name}-error`}>
          <ToneIcon tone="unclear" />
          <span>{shown.error}</span>
        </p>
      )}
    </>
  )
  return { notes, describedBy: describedBy || undefined, invalid: Boolean(error) }
}

const Optional = () => <span className="optional"> {useText().optional}</span>

export function TextField(props: FieldProps & { prefix?: string; suffix?: string }) {
  const { form, name, label, optional, prefix, suffix } = props
  const { notes, describedBy, invalid } = useNotes(props)
  return (
    <div className="field">
      <label htmlFor={name}>
        {label}
        {optional && <Optional />}
      </label>
      {notes}
      <div className="box">
        {prefix && <span aria-hidden="true">{prefix}</span>}
        <input
          id={name}
          name={name}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={form.values[name]}
          onChange={(event) => form.onChange(name, event.target.value)}
          aria-required={!optional}
          aria-invalid={invalid}
          aria-describedby={describedBy}
        />
        {suffix && <span>{suffix}</span>}
      </div>
    </div>
  )
}

export function ChoiceField(props: FieldProps & { options: readonly (readonly [value: string, label: string])[] }) {
  const { form, name, label, optional, options } = props
  const { notes, describedBy, invalid } = useNotes(props)
  return (
    <fieldset
      className="field"
      role="radiogroup"
      aria-required={!optional}
      aria-invalid={invalid}
      aria-describedby={describedBy}
    >
      <legend>
        {label}
        {optional && <Optional />}
      </legend>
      {notes}
      <div className="choices">
        {options.map(([value, text], index) => (
          <label key={value} className="choice">
            <input
              id={index === 0 ? name : undefined}
              type="radio"
              name={name}
              value={value}
              checked={form.values[name] === value}
              onChange={() => form.onChange(name, value)}
            />
            <span>{text}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
