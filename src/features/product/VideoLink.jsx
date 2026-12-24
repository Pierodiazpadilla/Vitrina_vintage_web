import { useId, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { safeVideoUrl, videoPlatform } from '../../shared/video.js'
import { IconPlay } from '../layout/icons.jsx'

/** "Ver video": al tocarlo, aparece al costado el enlace a la publicación. Sin enlace válido no se dibuja nada. */
export default function VideoLink({ url }) {
  const { t } = useLocale()
  const [open, setOpen] = useState(false)
  const id = useId()
  const href = safeVideoUrl(url)
  if (!href) return null
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="video-link">
      <button type="button" className="vv-btn vv-btn-ghost px-3 text-sm" aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen((o) => !o)}>
        <IconPlay width="16" height="16" />
        {t('detail.watchVideo')}
      </button>
      {open && (
        <a id={id} href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-[44px] items-center px-2 font-bold text-primary-dark underline">
          {videoPlatform(href) ?? t('detail.openVideoLink')} ↗
        </a>
      )}
    </div>
  )
}
