import { createContext, useContext, useEffect, useState } from 'react'

// Languages offered in Settings. 'hi' = Hindi first, English underneath. 'en' = English only.
// Adding another language later means adding its strings next to each `hi` string.
export const LANGS = [
  { code: 'hi', native: 'हिंदी', english: 'Hindi' },
  { code: 'en', native: 'English', english: 'English' },
]

let current = 'hi' // read by plain helper functions (date formatting)
export const currentLang = () => current

const Ctx = createContext({ lang: 'hi', setLang: () => {} })

const readStored = () => {
  try { const v = localStorage.getItem('bolta_lang'); return v === 'en' || v === 'hi' ? v : 'hi' } catch { return 'hi' }
}

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(readStored())
  current = lang
  useEffect(() => { document.documentElement.lang = lang }, [lang])
  const setLang = (l) => {
    current = l
    setLangState(l)
    try { localStorage.setItem('bolta_lang', l) } catch { /* storage unavailable: choice lasts for this session only */ }
  }
  return <Ctx.Provider value={{ lang, setLang }}>{children}</Ctx.Provider>
}

export const useLang = () => useContext(Ctx)

/** Bilingual text: selected language first, English second (English only when English is selected). */
export function B({ hi, en, stack = false, className = '' }) {
  const { lang } = useLang()
  if (lang === 'en' || !hi) return <span className={className}>{en}</span>
  if (stack) {
    return (
      <span className={className}>
        <span className="block">{hi}</span>
        <span className="block text-[0.72em] font-normal opacity-75">{en}</span>
      </span>
    )
  }
  return (
    <span className={className}>
      {hi}
      <span className="font-normal opacity-70"> · {en}</span>
    </span>
  )
}

/** Plain-string version for attributes (placeholder, aria-label, option text). */
export function useTr() {
  const { lang } = useLang()
  return (hi, en) => (lang === 'en' || !hi ? en : hi + ' · ' + en)
}

/** Pick one language's text (used for read-aloud, where only one language can be spoken). */
export function useOne() {
  const { lang } = useLang()
  return (hi, en) => (lang === 'hi' && hi ? hi : en)
}
