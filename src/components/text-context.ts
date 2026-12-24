import { createContext, use } from 'react'
import { TEXT, type Text } from '../lib/text'

export const TextContext = createContext<Text>(TEXT.en)

/** Every word on the page, in the language the visitor chose. */
export const useText = () => use(TextContext)
