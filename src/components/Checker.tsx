'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { checkAnswers, type Answers } from '../lib/answers'
import { emptyForm, scopeReasons, type FieldErrors, type FormValues } from '../lib/form'
import { afterEdit } from '../lib/paste/after-edit'
import type { ExtractedOffer } from '../lib/paste/extracted'
import { fillForm, type Sources } from '../lib/paste/fill-form'
import { redFlags, type RedFlag } from '../lib/paste/red-flags'
import { removeContacts } from '../lib/paste/words'
import { checkedRows, EXTRAS, readRows, ROW_BOXES, type RowId } from '../lib/rows'
import { samples, type Sample } from '../lib/samples'
import type { Checked } from './Hero'
import type { FormState } from './Fields'
import { NumbersScreen } from './NumbersScreen'
import { ResultScreen } from './ResultScreen'
import { StartScreen, type ReadProblem } from './StartScreen'

type Screen = 'start' | 'numbers' | 'result'

const ORDER: Screen[] = ['start', 'numbers', 'result']

/** The next screen comes in from the right, and an earlier one from the left. */
const sideOf = (from: Screen, to: Screen) =>
  from === to ? '' : ORDER.indexOf(to) > ORDER.indexOf(from) ? 'from-right' : 'from-left'

interface State {
  screen: Screen
  side: ReturnType<typeof sideOf>
  /** What is on screen is new to the borrower, so its numbers get marked and its bar fills. */
  fresh: boolean
  /** Where the numbers came from. Null before there are any. */
  origin: 'pasted' | 'typed' | 'sample' | null
  values: FormValues
  errors: FieldErrors
  sources: Sources
  /** The offer the numbers were read from, exactly as pasted. The box may say something else by now. */
  offerText: string
  rows: RowId[]
  missing: RowId[]
  open: RowId[]
  extrasOpen: boolean
  flags: RedFlag[]
  problem: ReadProblem | null
  /** Null as soon as an answer changes, so a result never sits beside answers it was not made from. */
  outcome: { checked: Checked; sample?: Sample } | null
  hasChecked: boolean
  /** The borrower has entered or changed a number, which a new reading would replace. */
  edited: boolean
  /** The borrower's own loan, kept while a sample is open. */
  aside: State | null
}

const EMPTY: State = {
  screen: 'start',
  side: '',
  fresh: false,
  origin: null,
  values: emptyForm,
  errors: {},
  sources: {},
  offerText: '',
  rows: [],
  missing: [],
  open: [],
  extrasOpen: false,
  flags: [],
  problem: null,
  outcome: null,
  hasChecked: false,
  edited: false,
  aside: null,
}

const answersOf = ({ values, sources, rows, origin }: State): Answers => ({
  values,
  sources,
  rows,
  isPasted: origin === 'pasted',
})

// The server gives up after two tries of 8 seconds.
const READ_TIMEOUT_MS = 18_000

async function requestReading(text: string, signal: AbortSignal): Promise<ExtractedOffer | 'daily-limit'> {
  const response = await fetch('/api/read-offer', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ text }),
    signal,
  })
  if (response.status === 429 && (await response.json()).error === 'daily-limit') return 'daily-limit'
  if (!response.ok) throw new Error(`status ${response.status}`)
  return response.json()
}

const union = (rows: RowId[], more: RowId[]) => [...new Set([...rows, ...more])]

const isShown = (row: RowId, { rows, missing, open }: State) =>
  !rows.includes(row) || missing.includes(row) || open.includes(row)

/** Opens whatever hides these answers: a closed row, or the optional part of the form. */
function reveal(rows: RowId[], state: State): Pick<State, 'open' | 'extrasOpen'> {
  return {
    open: union(state.open, rows.filter((row) => state.rows.includes(row))),
    extrasOpen: state.extrasOpen || rows.some((row) => EXTRAS.includes(row) && !state.rows.includes(row)),
  }
}

/** A screen from the browser's history may need numbers that a reload has cleared. */
function available(wanted: unknown, { origin, outcome }: State): Screen {
  if (wanted === 'result' && outcome) return 'result'
  return (wanted === 'result' || wanted === 'numbers') && origin ? 'numbers' : 'start'
}

/** Leaving a sample for the start screen brings the borrower's own loan back. */
const withoutSample = (state: State): State => (state.origin === 'sample' && state.aside) || state

/** Moves the reader to one box, or to the top of a new screen. */
function arrive(id = 'screen-title') {
  const target = document.getElementById(id)
  const chosen = target?.closest('.choices')?.querySelector<HTMLElement>('input:checked')
  ;(chosen ?? target)?.focus({ preventScroll: true })
  if (id === 'screen-title') window.scrollTo(0, 0)
  else (target?.closest('.field') ?? target)?.scrollIntoView({ block: 'start' })
}

const never = () => () => {}

export function Checker() {
  const [state, setState] = useState<State>({ ...EMPTY, fresh: true })
  const [text, setText] = useState('')
  const [reading, setReading] = useState(false)
  // False in the server's HTML. Until the page can respond, the form stays disabled,
  // so typed answers are never lost or sent anywhere by a plain form submit.
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
  const request = useRef<AbortController | null>(null)
  const { screen, values, sources, origin, outcome } = state

  // Rendered at once, so what gets the focus next exists.
  const update = (changes: Partial<State>) => flushSync(() => setState((current) => ({ ...current, ...changes })))

  const go = (next: Screen, changes: Partial<State>, focusId?: string, fresh = false) => {
    update({ ...changes, screen: next, side: sideOf(screen, next), fresh })
    // The phone's Back button then goes to the screen before, not off the site.
    history.pushState({ screen: next }, '')
    arrive(focusId)
  }

  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      request.current?.abort()
      request.current = null
      flushSync(() => {
        setReading(false)
        setState((current) => {
          const next = available(event.state?.screen, current)
          return {
            ...(next === 'start' ? withoutSample(current) : current),
            screen: next,
            // A swipe back already slid the page, so it does not slide twice.
            side: event.hasUAVisualTransition ? '' : sideOf(current.screen, next),
            fresh: false,
          }
        })
      })
      arrive()
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  // Everything is still by then. Without this, turning a tablet would play the example again.
  useEffect(() => {
    if (!state.fresh) return
    const timer = setTimeout(() => setState((current) => ({ ...current, fresh: false })), 2000)
    return () => clearTimeout(timer)
  }, [state.fresh, screen])

  const check = (from: State) => {
    const { offer, loan, errors } = checkAnswers(answersOf(from))
    const boxes = Object.keys(errors)
    if (loan.status === 'checked' && boxes.length === 0) {
      const sample = samples.find((each) => each.values === from.values)
      const rows = from.origin === 'pasted' ? checkedRows(from.values, from.sources) : []
      go('result', {
        ...from,
        errors,
        rows,
        missing: [],
        open: [],
        outcome: { checked: { loan, offer, reasons: scopeReasons(from.values) }, sample },
        hasChecked: true,
      }, undefined, true)
      return
    }
    const wrong = (Object.keys(ROW_BOXES) as RowId[]).filter((row) => ROW_BOXES[row].some((box) => boxes.includes(box)))
    update({ ...from, errors, ...reveal(wrong, from) })
    const first = document.querySelector<HTMLElement>('[aria-invalid="true"]')
    arrive(first?.id || first?.querySelector('input')?.id)
  }

  /** The numbers on hand came from the very text in the box. */
  const isAlreadyRead = origin === 'pasted' && state.offerText === text

  const read = async () => {
    const controller = new AbortController()
    request.current = controller
    setReading(true)
    update({ problem: null })
    const timer = setTimeout(() => controller.abort(), READ_TIMEOUT_MS)
    const sent = removeContacts(text)
    let reply: ReturnType<typeof fillForm> | { status: 'daily-limit' | 'failed' } = { status: 'failed' }
    try {
      const offer = await requestReading(sent, controller.signal)
      reply = offer === 'daily-limit' ? { status: offer } : fillForm(offer, sent)
    } catch {
      // Any failure leads to the same place: the text still in the box, and the way to type the numbers.
    } finally {
      clearTimeout(timer)
    }
    // Cancelled by the borrower.
    if (request.current !== controller) return
    request.current = null
    flushSync(() => setReading(false))

    const flags = redFlags(text)
    if (reply.status === 'filled') {
      const { values: found, sources: from } = reply
      go('numbers', {
        ...EMPTY,
        origin: 'pasted',
        values: found,
        sources: from,
        offerText: text,
        ...readRows(found, from),
        flags,
      }, undefined, true)
      return
    }
    // An earlier offer's numbers must not stay beside a new one that could not be read.
    update({ ...(origin !== 'typed' && !isAlreadyRead && EMPTY), flags, problem: reply.status })
    arrive()
  }

  const cancelReading = () => {
    request.current?.abort()
    request.current = null
    flushSync(() => setReading(false))
    document.getElementById('offerText')?.focus()
  }

  const typeNumbers = () => {
    // The offer in the box is already read, so its numbers are ready to change.
    if (isAlreadyRead) return go('numbers', { problem: null })
    // A warning belongs to the words in the box now, not to an offer that is gone.
    const warnings = redFlags(text)
    go('numbers', origin === 'typed' ? { problem: null, flags: warnings } : { ...EMPTY, flags: warnings, origin: 'typed' })
  }

  const startOver = () => {
    if (origin === 'sample') return go('start', state.aside ?? EMPTY)
    setText('')
    go('start', EMPTY)
  }

  const edit = (row: RowId) => {
    const changes = reveal([row], state)
    if (screen === 'result') return go('numbers', changes, ROW_BOXES[row][0])
    update(changes)
    arrive(ROW_BOXES[row][0])
  }

  const addAnswers = () => {
    const [closed, inForm] = [EXTRAS.filter((row) => state.rows.includes(row)), EXTRAS.some((row) => !state.rows.includes(row))]
    go('numbers', reveal([...EXTRAS], state), inForm ? 'extras-title' : ROW_BOXES[closed[0]!][0])
  }

  const change: FormState['onChange'] = (name, value) => {
    setState((current) => {
      const next = afterEdit({ values: current.values, sources: current.sources }, name, value)
      // Clear errors that are now fixed. New ones wait for the next check.
      const remaining = checkAnswers({ ...answersOf(current), ...next }).errors
      const errors = Object.fromEntries(
        Object.entries(remaining).filter(([box]) => current.errors[box as keyof FormValues]),
      )
      const blanked =
        current.origin === 'pasted' ? readRows(next.values, next.sources).missing.filter((row) => !isShown(row, current)) : []
      return {
        ...current,
        ...next,
        // A sample with changed numbers is the borrower's own loan, unless one is already set aside.
        origin: current.origin === 'sample' && !current.aside ? 'typed' : current.origin,
        errors,
        open: union(current.open, blanked),
        outcome: null,
        edited: true,
      }
    })
  }

  const offerText = origin === 'pasted' ? state.offerText : null

  const show = (content: ReactNode) => (
    <div key={screen} className={`screen ${state.side} ${state.fresh ? 'fresh' : ''}`}>
      {content}
    </div>
  )

  if (screen === 'result' && outcome) {
    return show(
      <ResultScreen
        {...outcome}
        values={values}
        sources={sources}
        offerText={offerText}
        onEdit={edit}
        onAddAnswers={addAnswers}
        onChangeNumbers={() => go('numbers', { extrasOpen: true })}
        onAnother={startOver}
      />,
    )
  }
  if (screen === 'numbers') {
    return show(
      <NumbersScreen
        form={{ values, errors: state.errors, sources, isPasted: origin === 'pasted', onChange: change }}
        offerText={offerText}
        rows={state.rows}
        missing={state.missing}
        open={state.open}
        extrasOpen={state.extrasOpen}
        checked={state.hasChecked}
        flags={state.flags}
        onEdit={edit}
        onBack={() => go('start', withoutSample(state))}
        onAnother={startOver}
        onSubmit={() => check(state)}
      />,
    )
  }
  return show(
    <StartScreen
      ready={ready}
      text={text}
      onText={setText}
      reading={reading}
      problem={state.problem}
      flags={state.flags.length > 0 ? redFlags(text) : []}
      replacesAnswers={state.edited}
      onRead={read}
      onCancel={cancelReading}
      onType={typeNumbers}
      onSample={(sample) =>
        // The optional part stays open, so none of the sample's numbers can hide in someone's own loan.
        check({
          ...EMPTY,
          origin: 'sample',
          values: sample.values,
          extrasOpen: true,
          aside: origin === 'typed' || origin === 'pasted' ? { ...state, aside: null } : state.aside,
        })
      }
    />,
  )
}
