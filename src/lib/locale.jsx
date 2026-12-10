// Idioma (ES/EN) y moneda (PEN/USD) de la tienda pública, recordados en localStorage.
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { safeStorage } from './storage.js'
import { useSettings } from './storeSettings.js'
import { DEFAULT_LANG, isLang, localized, translator } from '../shared/i18n/index.js'
import { DEFAULT_CURRENCY, DEFAULT_USD_RATE, formatMoney, formatTotal, isCurrency } from '../shared/currency.js'
import { activeExtraLanguage, loadTranslateScript } from './machineTranslate.js'

export const LANG_KEY = 'vv:lang:v1'
export const CURRENCY_KEY = 'vv:currency:v1'

/** Todo lo que un componente necesita para mostrar textos y precios. Pura (sirve también sin provider). */
export function makeLocale(lang = DEFAULT_LANG, currency = DEFAULT_CURRENCY, rate = DEFAULT_USD_RATE) {
  const opts = { currency, rate }
  return {
    lang,
    currency,
    rate,
    /** opciones para los mensajes de WhatsApp y otras funciones puras */
    options: { lang, currency, rate },
    t: translator(lang),
    money: (pen) => formatMoney(pen, opts),
    total: (pen, fixedUsd) => formatTotal(pen, fixedUsd, opts),
    text: (product, field) => localized(product, field, lang),
  }
}

const noop = () => {}
const LocaleContext = createContext({ ...makeLocale(), setLang: noop, setCurrency: noop })

export function LocaleProvider({ children }) {
  const { usd_exchange_rate: rate } = useSettings()
  const [lang, setLangState] = useState(() => {
    const saved = safeStorage.get(LANG_KEY, DEFAULT_LANG)
    return isLang(saved) ? saved : DEFAULT_LANG
  })
  const [currency, setCurrencyState] = useState(() => {
    const saved = safeStorage.get(CURRENCY_KEY, DEFAULT_CURRENCY)
    return isCurrency(saved) ? saved : DEFAULT_CURRENCY
  })

  useEffect(() => {
    if (globalThis.document) document.documentElement.lang = lang
  }, [lang])

  // Solo si el cliente ya había elegido un idioma extra (cookie googtrans): se vuelve a cargar Google,
  // que aplica esa elección solo. Sin esa cookie no se carga nada externo.
  useEffect(() => {
    if (activeExtraLanguage()) loadTranslateScript(lang)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const value = useMemo(() => ({
    ...makeLocale(lang, currency, rate),
    setLang: (next) => {
      if (!isLang(next)) return
      safeStorage.set(LANG_KEY, next)
      setLangState(next)
    },
    setCurrency: (next) => {
      if (!isCurrency(next)) return
      safeStorage.set(CURRENCY_KEY, next)
      setCurrencyState(next)
    },
  }), [lang, currency, rate])

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>
}

export const useLocale = () => useContext(LocaleContext)
