import { useState, type CSSProperties, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { scopeReasons, toLoanInput, type FormValues } from '../lib/form'
import { MAX_TEXT } from '../lib/paste/extracted'
import { markNumbers } from '../lib/paste/words'
import type { RedFlag } from '../lib/paste/red-flags'
import { checkLoan } from '../lib/rules/check'
import { samples, type Sample } from '../lib/samples'
import type { Text } from '../lib/text'
import { FlagCard } from './FlagCard'
import { Accordion, GoIcon, ToneIcon } from './Icons'
import { Hero } from './Hero'
import { useText } from './text-context'

export type ReadProblem = keyof Text['problems']

interface StartScreenProps {
  ready: boolean
  text: string
  onText: (text: string) => void
  /** The Paste button has moved the page. */
  onPaste: () => void
  reading: boolean
  problem: ReadProblem | null
  flags: RedFlag[]
  replacesAnswers: boolean
  onRead: () => void
  onCancel: () => void
  onType: () => void
  onSample: (sample: Sample) => void
}

type TextError = 'empty' | 'tooLong' | 'pasteBlocked' | 'nothingToPaste'

function errorWith(text: string): TextError | null {
  if (text.trim() === '') return 'empty'
  return text.length > MAX_TEXT ? 'tooLong' : null
}

const canPaste = () => typeof navigator.clipboard?.readText === 'function'

function PasteCard({ ready, text, onText, onPaste, reading, problem, replacesAnswers, onRead, onCancel, onType }: StartScreenProps) {
  const t = useText().start
  const [error, setError] = useState<TextError | null>(null)
  const count = (length: number) => length.toLocaleString('en-US')

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (reading) return
    const found = errorWith(text)
    setError(found)
    if (found) document.getElementById('offerText')?.focus()
    else onRead()
  }

  const change = (next: string) => {
    onText(next)
    if (error) setError(next.trim() === '' ? null : errorWith(next))
  }

  const paste = async () => {
    try {
      const copied = await navigator.clipboard.readText()
      if (copied.trim() === '') {
        setError('nothingToPaste')
        document.getElementById('offerText')?.focus()
        return
      }
      // The box grows with the text first, so the page then scrolls to where the button really is.
      flushSync(() => change(copied))
      document.getElementById('read-offer')?.focus()
    } catch {
      setError('pasteBlocked')
      document.getElementById('offerText')?.focus()
    } finally {
      onPaste()
    }
  }

  return (
    <form className="card paste" onSubmit={submit} noValidate aria-labelledby="paste-title">
      <div>
        <h2 id="paste-title">{t.pasteTitle}</h2>
        <p className="hint" id="offerText-hint">
          {t.pasteHint}
          <span className="wide-only"> {t.pasteLangs}</span>
        </p>
      </div>
      <fieldset disabled={!ready}>
        <label htmlFor="offerText" className="visually-hidden">
          {t.pasteLabel}
        </label>
        {error && (
          <p className="error" id="offerText-error">
            <ToneIcon tone="unclear" />
            <span>{error === 'tooLong' ? t.tooLong(count(text.length), count(MAX_TEXT)) : t[error]}</span>
          </p>
        )}
        <div className="paste-box">
          <textarea
            id="offerText"
            name="offerText"
            autoComplete="off"
            value={text}
            readOnly={reading}
            onChange={(event) => change(event.target.value)}
            aria-required
            aria-invalid={error === 'empty' || error === 'tooLong'}
            aria-describedby={`offerText-hint offerText-privacy${error ? ' offerText-error' : ''}`}
          />
          {/* On a phone the full example has no room, so the empty box shows a short one. */}
          {text === '' && (
            <p className="peek" aria-hidden>
              {t.example} <ExampleLines lines={PHONE_EXAMPLE} />
            </p>
          )}
          {ready && text === '' && canPaste() && (
            <button type="button" onClick={paste}>
              {t.pasteButton}
            </button>
          )}
        </div>
        <p className="hint" id="offerText-privacy">
          {t.privacy}
        </p>
        <div className="buttons">
          <button type="submit" id="read-offer" className="primary" aria-disabled={reading}>
            {reading ? t.reading : problem === 'failed' ? t.tryAgain : t.read}
          </button>
          {reading ? (
            <button type="button" className="secondary" onClick={onCancel}>
              {t.cancel}
            </button>
          ) : (
            <button type="button" className="secondary" onClick={onType}>
              {t.typeInstead}
            </button>
          )}
        </div>
        <p role="status">{reading ? t.wait : replacesAnswers && t.replaces}</p>
      </fieldset>
      <Accordion title={t.more}>
        <p className="phone-only">{t.pasteLangs}</p>
        {t.moreText.map((paragraph) => (
          <p key={paragraph}>{paragraph}</p>
        ))}
      </Accordion>
    </form>
  )
}

type Line = readonly [text: string, quote: string, value: number]

const EXAMPLE: Line[] = [
  ['Approved ka na sa P5,000 loan.', 'P5,000', 5000],
  ['Matatanggap mo P3,100.', 'P3,100', 3100],
  ['Bayaran P5,000 after 7 days.', 'P5,000', 5000],
]

/** Short enough for the empty paste box. */
const PHONE_EXAMPLE: Line[] = [
  ['Matatanggap mo P3,100.', 'P3,100', 3100],
  ['Bayaran P5,000.', 'P5,000', 5000],
]

/** Lines of a message with their numbers marked. Each mark knows its turn, so they can be marked one after the other. */
function ExampleLines({ lines }: { lines: Line[] }) {
  let turn = 0
  return lines.map(([line, quote, value]) => (
    <span key={line} lang="fil">
      {markNumbers(line, [
        { quote, value },
        { quote: '7 days', value: 7 },
      ]).map(({ text, marked }, index) =>
        marked ? (
          <mark key={index} style={{ '--turn': turn++ } as CSSProperties}>
            {text}
          </mark>
        ) : (
          text
        ),
      )}{' '}
    </span>
  ))
}

function exampleResult(values: FormValues) {
  const offer = toLoanInput(values)
  const loan = checkLoan(offer)
  if (loan.status !== 'checked') throw new Error('The sample must be valid')
  return { loan, offer, reasons: scopeReasons(values) }
}

const example = exampleResult(samples[0]!.values)

/** What the page does, for people who have not used it yet. Only shown where there is room beside the box. */
function Example() {
  const t = useText().start
  return (
    <aside className="example" aria-labelledby="example-title">
      <h2 id="example-title">{t.exampleFrom}</h2>
      <p className="offer-text">
        <ExampleLines lines={EXAMPLE} />
      </p>
      <h2>{t.exampleTo}</h2>
      <Hero {...example} as="example" />
    </aside>
  )
}

export function StartScreen(props: StartScreenProps) {
  const t = useText()
  const { ready, reading, problem, flags, onSample } = props
  return (
    <div className="start">
      <div className="start-main">
        {problem ? (
          <section className="card problem">
            <h1 id="screen-title" tabIndex={-1}>
              {t.problems[problem].title}
            </h1>
            <p>{t.problems[problem].text}</p>
          </section>
        ) : (
          <div className="intro">
            <h1 id="screen-title" tabIndex={-1}>
              {t.start.title}
            </h1>
            <p>
              <span className="wide-only">{t.start.tagline} </span>
              {t.start.intro}
            </p>
          </div>
        )}
        <FlagCard flags={flags} />
        <PasteCard {...props} />
      </div>
      <Example />
      {!reading && !problem && (
        <section className="samples" aria-labelledby="samples-title">
          <h2 id="samples-title">{t.start.samples}</h2>
          <ul>
            {samples.map((sample) => (
              <li key={sample.id}>
                <button type="button" disabled={!ready} onClick={() => onSample(sample)}>
                  <strong>{t.samples[sample.id].name}</strong>
                  <span>{t.samples[sample.id].terms}</span>
                  <GoIcon />
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
