// Recuadro de Yape / Plin: a qué número se paga (con botón Copiar) y a cuál se escribe.
import { useEffect, useState } from 'react'
import { copyText } from '../../lib/clipboard.js'
import { useLocale } from '../../lib/locale.jsx'
import { WHATSAPP_DISPLAY, YAPE_DISPLAY, YAPE_NUMBER } from '../../shared/contact.js'

export default function YapeBox() {
  const { t } = useLocale()
  const [result, setResult] = useState(null) // null | 'copied' | 'copyError'

  useEffect(() => {
    if (!result) return undefined
    const timer = setTimeout(() => setResult(null), 2500)
    return () => clearTimeout(timer)
  }, [result])

  return (
    <div
      className="space-y-2 rounded-brand bg-[var(--color-primary-tint)] p-3"
      style={{ border: 'var(--border-hard)', boxShadow: 'var(--shadow-hard-sm)' }}
      data-testid="yape-box"
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-bold">
          {t('yape.title')}{' '}
          <span className="notranslate block whitespace-nowrap font-mono text-xl" translate="no">{YAPE_DISPLAY}</span>
        </p>
        <button
          type="button"
          className="vv-btn vv-btn-ghost min-h-[44px] shrink-0 px-3 text-sm"
          onClick={async () => setResult((await copyText(YAPE_NUMBER)) ? 'copied' : 'copyError')}
          data-testid="yape-copy"
        >
          <span aria-live="polite">{t(`yape.${result ?? 'copy'}`)}</span>
        </button>
      </div>
      <p className="text-sm">
        {t('yape.notice')} <strong className="notranslate whitespace-nowrap font-mono" translate="no">{WHATSAPP_DISPLAY}</strong>.
      </p>
    </div>
  )
}
