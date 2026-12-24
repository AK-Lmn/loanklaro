import type { ReactNode } from 'react'

function Icon({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <svg
      className={`icon ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export type Tone = 'over' | 'unclear' | 'within' | 'neutral'

const GLYPHS: Record<Tone, string> = {
  over: 'm9 9 6 6M15 9l-6 6',
  unclear: 'M12 7.5v5.5M12 16.5v.01',
  within: 'm8 12.5 2.75 2.75L16 9.5',
  neutral: 'M8.5 12h7',
}

/** A shape for each result, so nobody has to tell them apart by colour. */
export const ToneIcon = ({ tone, filled }: { tone: Tone; filled?: boolean }) => (
  <Icon className={filled ? 'filled' : ''}>
    <circle cx="12" cy="12" r="9" />
    <path d={GLYPHS[tone]} />
  </Icon>
)

export const ExternalIcon = () => (
  <Icon>
    <path d="M9 6h9v9M18 6 6 18" />
  </Icon>
)

export const BackIcon = () => (
  <Icon>
    <path d="M19 12H5.5M11.5 6l-6 6 6 6" />
  </Icon>
)

export const GoIcon = () => (
  <Icon>
    <path d="M5 12h13.5M12.5 6l6 6-6 6" />
  </Icon>
)

const ChevronIcon = () => (
  <Icon className="chevron">
    <path d="m6 9.5 6 6 6-6" />
  </Icon>
)

interface AccordionProps {
  title: string
  className?: string
  /** Only for one that can move to another place on the page, so it does not close then. */
  open?: boolean
  onOpen?: (open: boolean) => void
  children: ReactNode
}

export function Accordion({ title, className = '', open, onOpen, children }: AccordionProps) {
  return (
    <details className={`accordion ${className}`} open={open} onToggle={onOpen && ((event) => onOpen(event.currentTarget.open))}>
      <summary>
        {title}
        <ChevronIcon />
      </summary>
      <div className="accordion-body">{children}</div>
    </details>
  )
}
