// Botón de modo claro / oscuro: 44×44 px, ícono pixelado de sol o luna según el modo al que se cambia.
import { useLocale } from '../../lib/locale.jsx'
import { useTheme } from '../../lib/theme.jsx'

const px = { width: 20, height: 20, viewBox: '0 0 16 16', fill: 'currentColor', 'aria-hidden': true, focusable: 'false', shapeRendering: 'crispEdges' }

function IconSun() {
  return (
    <svg {...px}>
      <path d="M7 0h2v2H7zM7 14h2v2H7zM0 7h2v2H0zM14 7h2v2h-2zM2 2h2v2H2zM12 2h2v2h-2zM2 12h2v2H2zM12 12h2v2h-2z" />
      <path d="M6 4h4v1h1v1h1v4h-1v1h-1v1H6v-1H5v-1H4V6h1V5h1z" />
    </svg>
  )
}

function IconMoon() {
  return (
    <svg {...px}>
      <path d="M6 1h4v1H8v1H7v2H6v6h1v1h1v1h2v1h3v1h-1v1H6v-1H4v-1H3v-1H2v-2H1V6h1V4h1V3h1V2h2z" />
    </svg>
  )
}

export default function ThemeToggle({ className = '' }) {
  const { t } = useLocale()
  const { theme, toggleTheme } = useTheme()
  const dark = theme === 'dark'
  const label = dark ? t('prefs.themeLight') : t('prefs.themeDark')
  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={label}
      aria-pressed={dark}
      title={label}
      data-testid="theme-switch"
      className={`vv-btn vv-btn-ghost w-11 shrink-0 p-0 ${className}`}
    >
      {dark ? <IconSun /> : <IconMoon />}
    </button>
  )
}
