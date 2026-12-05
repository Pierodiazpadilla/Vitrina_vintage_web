// Tema claro / oscuro. El script inline de index.html ya pone data-theme en <html> antes del primer render
// (sin parpadeo); este provider lo lee, lo cambia y lo recuerda en localStorage.
import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import { safeStorage } from './storage.js'

export const THEME_KEY = 'vv:theme:v1'
export const THEMES = ['light', 'dark']
export const isTheme = (t) => THEMES.includes(t)

function initialTheme() {
  const saved = safeStorage.get(THEME_KEY, null)
  if (isTheme(saved)) return saved
  const fromDom = globalThis.document?.documentElement.dataset.theme
  if (isTheme(fromDom)) return fromDom
  return globalThis.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const ThemeContext = createContext({ theme: 'light', setTheme: () => {}, toggleTheme: () => {} })

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(initialTheme)

  useEffect(() => {
    if (globalThis.document) document.documentElement.dataset.theme = theme
  }, [theme])

  const value = useMemo(() => {
    const setTheme = (next) => {
      if (!isTheme(next)) return
      safeStorage.set(THEME_KEY, next)
      setThemeState(next)
    }
    return { theme, setTheme, toggleTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark') }
  }, [theme])

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export const useTheme = () => useContext(ThemeContext)
