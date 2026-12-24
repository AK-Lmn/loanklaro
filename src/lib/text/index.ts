import type { Lang } from '../lang'
import { en } from './en'
import { fil } from './fil'

/** Every word the site shows, in one language. Functions fill in numbers that are already formatted. */
export type Text = typeof en

export const TEXT: Record<Lang, Text> = { en, fil }
