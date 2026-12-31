// La imagen del anuncio con su ×. La usan la portada y la vista previa de /admin: las medidas salen de .vv-popup-card
// (index.css), que en la vista previa se escala con las variables --px, --vw y --vh.
import { Link } from 'react-router-dom'
import { isInternalLink } from '../../shared/banners.js'
import { IconClose } from '../layout/icons.jsx'
import { useLocale } from '../../lib/locale.jsx'

/** `onClose` es opcional: sin él (vista previa) la × y el enlace son solo dibujo. */
export default function PopupCard({ popup, ratio, onClose, children }) {
  const { t } = useLocale()
  const alt = popup.alt_text || t('popup.label')
  const image = <img src={popup.image_url} alt={alt} draggable="false" className="vv-popup-image" />
  const url = onClose && popup.link_url
  return (
    <div className="vv-popup-card" style={{ '--ratio': ratio }} data-testid="popup-card">
      {!url && image}
      {url && (isInternalLink(url)
        ? <Link to={url} onClick={onClose} className="vv-popup-link">{image}</Link>
        : <a href={url} target="_blank" rel="noopener noreferrer" onClick={onClose} className="vv-popup-link">{image}</a>)}
      {children}
      {onClose
        ? <button type="button" onClick={onClose} aria-label={t('popup.close')} className="vv-popup-close"><IconClose aria-hidden="true" /></button>
        : <span aria-hidden="true" className="vv-popup-close"><IconClose /></span>}
    </div>
  )
}
