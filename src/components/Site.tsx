'use client'

import { useState } from 'react'
import { langCookie, type Lang } from '../lib/lang'
import { TEXT } from '../lib/text'
import { Checker } from './Checker'
import { Logo } from './Logo'
import { TextContext } from './text-context'

const LANGS: Lang[] = ['fil', 'en']

export function Site({ firstLang }: { firstLang: Lang }) {
  const [lang, setLang] = useState(firstLang)
  const t = TEXT[lang]

  // The server wrote the page in the first language. Everything typed so far stays.
  const choose = (next: Lang) => {
    setLang(next)
    document.cookie = langCookie(next, location.protocol === 'https:')
    document.documentElement.lang = next
    document.title = TEXT[next].meta.title
  }

  return (
    <TextContext value={t}>
      <div className="page">
        <header className="site-head">
          <Logo />
          <p>{t.notLender}</p>
          <div className="langs" role="group" aria-label={t.langs.label}>
            {LANGS.map((id) => (
              <button key={id} type="button" lang={id} aria-pressed={id === lang} onClick={() => choose(id)}>
                {t.langs[id]}
              </button>
            ))}
          </div>
        </header>
        <main>
          <noscript>
            <p>{t.noScript}</p>
          </noscript>
          <Checker />
        </main>
        <footer>{t.footer}</footer>
      </div>
    </TextContext>
  )
}
