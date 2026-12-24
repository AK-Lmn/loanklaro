import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { TEXT } from '../lib/text'
import './fonts.css'
import './globals.css'
import { requestLang } from './request-lang'

export async function generateMetadata(): Promise<Metadata> {
  return TEXT[await requestLang()].meta
}

export const viewport: Viewport = { themeColor: '#e2eeec' }

// A browser asks for a font only when it lays out the first words, and lays them out in another font until it has it.
// Asking earlier, right after the stylesheet, means the first words are already in Lexend.
const ASK_FOR_FONT = "document.fonts?.load('1em Lexend', 'a\u20b1')"

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={await requestLang()}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ASK_FOR_FONT }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
