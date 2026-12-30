// "Copiar enlace" de una cortesía (modal de detalle y /admin → Cortesías). Si el navegador bloquea el portapapeles,
// muestra el enlace ya seleccionado para copiarlo a mano.
import { useEffect, useRef, useState } from 'react'
import { copyText } from '../../lib/clipboard.js'
import { useLocale } from '../../lib/locale.jsx'
import { courtesyPath } from '../../shared/courtesies.js'
import { IconCheck, IconLink } from '../layout/icons.jsx'

const COPIED_MS = 2500

export default function CopyCourtesyLink({ courtesy, title, buttonClass = 'vv-btn vv-btn-primary', className = '' }) {
  const { t } = useLocale()
  const [status, setStatus] = useState(null) // 'ok' | 'fail' | null
  const timer = useRef(null)
  const button = useRef(null)
  const url = `${globalThis.location?.origin ?? ''}${courtesyPath(courtesy)}`
  useEffect(() => () => clearTimeout(timer.current), [])

  const copy = async () => {
    const ok = await copyText(url)
    clearTimeout(timer.current)
    setStatus(ok ? 'ok' : 'fail')
    if (!ok) return
    button.current?.focus({ preventScroll: true }) // el método antiguo se lleva el foco
    timer.current = setTimeout(() => setStatus(null), COPIED_MS)
  }

  return (
    <div className={className}>
      <button ref={button} type="button" onClick={copy} aria-label={t('courtesies.copyLinkOf', { title })} className={`${buttonClass} w-full`}>
        {status === 'ok' ? <IconCheck width="18" height="18" /> : <IconLink width="18" height="18" />}
        <span role="status">{t(status === 'ok' ? 'quick.linkCopied' : 'quick.copyLink')}</span>
      </button>
      {status === 'fail' && (
        <label className="mt-2 block text-sm">
          <span role="alert">{t('courtesies.copyManual')}</span>
          <input readOnly autoFocus value={url} onFocus={(e) => e.target.select()} className="vv-input mt-1 w-full font-mono text-xs" />
        </label>
      )}
    </div>
  )
}
