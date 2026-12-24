import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import type { ReactNode } from 'react'
import { TEXT } from '../lib/text'
import './globals.css'
import { requestLang } from './request-lang'

const lexend = localFont({ src: './fonts/lexend-latin.woff2', weight: '100 900', variable: '--font-lexend' })

// Lexend keeps the peso sign outside its Latin file, so it comes from its own tiny file.
const peso = localFont({
  src: './fonts/lexend-peso.woff2',
  weight: '100 900',
  variable: '--font-peso',
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+20B1' }],
})

export async function generateMetadata(): Promise<Metadata> {
  return TEXT[await requestLang()].meta
}

export const viewport: Viewport = { themeColor: '#e2eeec' }

export default async function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={await requestLang()} className={`${lexend.variable} ${peso.variable}`}>
      <body>{children}</body>
    </html>
  )
}
