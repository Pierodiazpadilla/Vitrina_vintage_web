// Lupa sobre una foto (tarjetas del catálogo y de cortesías): abre el visor sin activar el enlace de la tarjeta.
import { IconZoomIn } from '../layout/icons.jsx'
import { useLocale } from '../../lib/locale.jsx'

export default function ZoomButton({ title, onOpen }) {
  const { t } = useLocale()
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault()
        e.stopPropagation()
        onOpen()
      }}
      aria-label={t('card.zoom', { title })}
      title={t('card.zoomShort')}
      className="vv-img-action"
    >
      <span><IconZoomIn width="18" height="18" /></span>
    </button>
  )
}
