import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import type { ReactNode } from 'react'
import { TEXT } from '../lib/text'
import './globals.css'
import { requestLang } from './request-lang'

const rubik = localFont({ src: './fonts/rubik-latin.woff2', weight: '300 900', variable: '--font-rubik' })

// Rubik's Latin file has no peso sign, so it comes from its own tiny file.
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
    <html lang={await requestLang()} className={`${rubik.variable} ${peso.variable}`}>
      <body>{children}</body>
    </html>
  )
}
