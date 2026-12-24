'use client'

import { useEffect, useRef, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { checkAnswers, type Answers } from '../lib/answers'
import { emptyForm, scopeReasons, type FieldErrors, type FormValues } from '../lib/form'
import { afterEdit } from '../lib/paste/after-edit'
import type { ExtractedOffer } from '../lib/paste/extracted'
import { fillForm, type Sources } from '../lib/paste/fill-form'
import { redFlags, type RedFlag } from '../lib/paste/red-flags'
import { removeContacts } from '../lib/paste/contacts'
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
  /** When these numbers first came in. Tells the places of an earlier loan in the browser's history from those of this one. */
  loan: number
  side: ReturnType<typeof sideOf>
  /** What is on screen is new to the borrower, so its numbers get marked and its bar fills. */
  fresh: boolean
  /** Where the numbers came from. Null before there are any. */
  origin: 'pasted' | 'typed' | 'sample' | null
  values: FormValues
  errors: FieldErrors
  sources: Sources
  /**
   * The offer the numbers were read from, or that was in the box when the borrower started to type them.
   * Exactly as pasted. The box may say something else by now.
   */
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
  /** The borrower's own loan, kept while a sample is open. A sample with changed numbers takes its place. */
  aside: State | null
}

const EMPTY: State = {
  screen: 'start',
  loan: 0,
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

const DOUBLE_TAP_MS = 500
const DOUBLE_TAP_PX = 40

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

/** Where the borrower was, kept in the browser's history. The first place on the site has none. */
type Place = (Pick<State, 'screen' | 'loan'> & { index: number }) | null

/** A place in the history may need numbers that a reload, or a newer loan, has replaced. */
function available(place: Place, { loan, origin, outcome }: State): Screen {
  if (!place || place.screen === 'start' || place.loan !== loan || !origin) return 'start'
  return place.screen === 'result' && outcome ? 'result' : 'numbers'
}

/** Leaving a sample for the start screen brings the borrower's own loan back. */
const withoutSample = (state: State): State => state.aside ?? state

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
  /** The borrower has tried to use the text in the box, so its warnings show from then on, also during another try. */
  const [warns, setWarns] = useState(false)
  // False in the server's HTML. Until the page can respond, the form stays disabled,
  // so typed answers are never lost or sent anywhere by a plain form submit.
  const ready = useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
  const request = useRef<AbortController | null>(null)
  const { screen, values, sources, origin, outcome } = state
  const lastTap = useRef({ at: -Infinity, x: 0, y: 0 })
  const hasMoved = useRef(false)
  /** How many places into the browser's history the borrower is. */
  const placeIndex = useRef(0)

  /** The second tap of a double tap must not press whatever the first one brought to the same spot. */
  const ignoreDoubleTap = (event: MouseEvent) => {
    // A key press or a script.
    if (event.detail === 0) return
    const { at, x, y } = lastTap.current
    const isSameSpot = Math.hypot(event.clientX - x, event.clientY - y) < DOUBLE_TAP_PX
    if (hasMoved.current && isSameSpot && event.timeStamp - at < DOUBLE_TAP_MS) {
      event.preventDefault()
      event.stopPropagation()
      return
    }
    lastTap.current = { at: event.timeStamp, x: event.clientX, y: event.clientY }
    hasMoved.current = false
  }

  // Rendered at once, so what gets the focus next exists.
  const update = (changes: Partial<State>) => flushSync(() => setState((current) => ({ ...current, ...changes })))

  /** After a tap, something else is under the finger. */
  const moveTo = (id?: string) => {
    hasMoved.current = true
    arrive(id)
  }

  const go = (next: Screen, changes: Partial<State>, focusId?: string, fresh = false) => {
    update({ ...changes, screen: next, side: sideOf(screen, next), fresh })
    // The phone's Back button then goes to the screen before, not off the site.
    placeIndex.current++
    history.pushState({ screen: next, loan: changes.loan ?? state.loan, index: placeIndex.current } satisfies Place, '')
    moveTo(focusId)
  }

  useEffect(() => {
    // A reload keeps the history.
    placeIndex.current = history.state?.index ?? 0
    const onPopState = (event: PopStateEvent) => {
      const index = event.state?.index ?? 0
      const wentBack = index < placeIndex.current
      placeIndex.current = index
      const wasReading = request.current !== null
      let isSameStart = false
      request.current?.abort()
      request.current = null
      flushSync(() => {
        setReading(false)
        setState((current) => {
          const next = available(event.state, current)
          isSameStart = current.screen === 'start' && next === 'start'
          return {
            ...(next === 'start' ? withoutSample(current) : current),
            screen: next,
            // A swipe back already slid the page, so it does not slide twice.
            side: event.hasUAVisualTransition ? '' : sideOf(current.screen, next),
            fresh: false,
          }
        })
      })
      // The numbers of an earlier offer are gone, so going back over its places shows nothing new. The first
      // place has no screen of its own, so this always stops there.
      if (wentBack && isSameStart && !wasReading && event.state?.screen) return history.back()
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
    moveTo(first?.id || first?.querySelector('input')?.id)
  }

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
    flushSync(() => {
      setReading(false)
      setWarns(true)
    })

    if (reply.status === 'filled') {
      const { values: found, sources: from } = reply
      go('numbers', {
        ...EMPTY,
        loan: Date.now(),
        origin: 'pasted',
        values: found,
        sources: from,
        offerText: text,
        ...readRows(found, from),
        flags: redFlags(text),
      }, undefined, true)
      return
    }
    // Nothing new to show, so an earlier loan stays as it was.
    update({ problem: reply.status })
    arrive()
  }

  const cancelReading = () => {
    request.current?.abort()
    request.current = null
    flushSync(() => setReading(false))
    // Another button takes the place of Cancel.
    hasMoved.current = true
    document.getElementById('offerText')?.focus()
  }

  const typeNumbers = () => {
    // Another offer in the box is another loan. An earlier loan's numbers in its form could give it a false result.
    const isSameLoan =
      (origin === 'pasted' && text === state.offerText) ||
      (origin === 'typed' && (text === state.offerText || text.trim() === ''))
    setWarns(true)
    go('numbers', {
      ...(!isSameLoan && { ...EMPTY, loan: Date.now(), origin: 'typed', offerText: text }),
      problem: null,
      // A warning belongs to the words in the box now, not to an offer that is gone.
      flags: redFlags(text),
    })
  }

  const startOver = () => {
    if (origin === 'sample') return go('start', state.aside ?? EMPTY)
    // Another offer may be waiting in the box, not read yet.
    if (text === state.offerText) {
      setText('')
      setWarns(false)
    }
    go('start', EMPTY)
  }

  const edit = (row: RowId) => {
    const changes = reveal([row], state)
    if (screen === 'result') return go('numbers', changes, ROW_BOXES[row][0])
    update(changes)
    moveTo(ROW_BOXES[row][0])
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
        // A sample with changed numbers is the borrower's own loan.
        ...(current.origin === 'sample' && { origin: 'typed', offerText: text }),
        aside: null,
        errors,
        open: union(current.open, blanked),
        outcome: null,
        edited: true,
      }
    })
  }

  const offerText = origin === 'pasted' ? state.offerText : null

  const show = (content: ReactNode) => (
    <div
      key={screen}
      className={`screen ${state.side} ${state.fresh ? 'fresh' : ''}`}
      onClickCapture={ignoreDoubleTap}
    >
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
      onPaste={() => {
        hasMoved.current = true
      }}
      reading={reading}
      problem={state.problem}
      flags={warns ? redFlags(text) : []}
      replacesAnswers={state.edited}
      onRead={read}
      onCancel={cancelReading}
      onType={typeNumbers}
      onSample={(sample) =>
        // The optional part stays open, so none of the sample's numbers can hide in someone's own loan.
        check({
          ...EMPTY,
          loan: Date.now(),
          origin: 'sample',
          values: sample.values,
          extrasOpen: true,
          aside: origin === 'typed' || origin === 'pasted' ? { ...state, aside: null } : state.aside,
        })
      }
    />,
  )
}
