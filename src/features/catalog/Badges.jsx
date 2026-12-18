// Etiquetas tipo sticker. El ámbar se reserva para "Completo"
// y "Últimas unidades" (CLAUDE.md): si aparece en todo deja de comunicar.
import { useLocale } from '../../lib/locale.jsx'
import { LICENSE_LABEL_KEYS, licenseOf } from '../../shared/license.js'
import { tagLabel } from '../../shared/labels.js'
import { priceBadge } from '../../shared/priceBadge.js'

export { TAG_LABELS } from '../../shared/labels.js'

const TAG_ORDER = ['sellado', 'completo', 'set-a-pegar', 'incompleto', 'tapa-dura', 'tapa-blanda', 'vacio', 'combo', 'sobres']
const TILTS = ['-1.5deg', '1deg', '-0.5deg', '1.5deg', '-1deg', '0.5deg']

export function Sticker({ children, tone = 'plain', mono = false, tilt = 0, className = '' }) {
  const toneClass = { plain: '', cyan: 'vv-sticker-cyan', navy: 'vv-sticker-navy', warm: 'vv-sticker-warm' }[tone]
  return (
    <span
      className={`vv-sticker ${toneClass} ${mono ? 'vv-sticker-mono' : ''} ${className}`}
      style={{ transform: `rotate(${TILTS[tilt % TILTS.length]})` }}
    >
      {children}
    </span>
  )
}

/** Etiqueta bajo el precio según el modo elegido en /admin, en una línea (si no cabe, se recorta).
 *  La de preventa, en tarjetas angostas, parte en dos líneas cortas dentro del mismo alto (.vv-badge-row). */
export function PriceBadge({ product, large = false, className = '' }) {
  const { t, lang } = useLocale()
  const badge = priceBadge(product, lang)
  if (!badge) return null
  if (badge.kind === 'preorder') {
    const label = badge.eta ? t('product.preorderEta', { eta: badge.eta }) : t('product.preorderTag')
    return (
      <p data-testid="price-badge" title={label} className={`vv-eta ${large ? 'vv-eta-lg' : ''} ${className}`}>
        <span>
          <span>{t('product.preorderTag')}</span>
          {badge.eta && <><span className="vv-eta-sep"> · </span><span>{t('product.arrives', { eta: badge.eta })}</span></>}
        </span>
      </p>
    )
  }
  if (badge.kind === 'custom') {
    return (
      <p data-testid="price-badge" title={badge.text} className={`vv-sticker vv-sticker-cyan max-w-full ${large ? 'text-sm' : ''} ${className}`}>
        <span className="min-w-0 truncate leading-tight">{badge.text}</span>
      </p>
    )
  }
  const warm = badge.tone === 'warm'
  return (
    <Sticker tone={warm ? 'warm' : 'plain'} mono className={className}>
      {warm ? t('stock.last') : t('stock.left', { n: Number(product.stock) })}
    </Sticker>
  )
}

/** Stickers que van sobre la foto: estado comercial. */
export function OverlayBadges({ product }) {
  const { t } = useLocale()
  const items = []
  if (product.status === 'sold') items.push(<Sticker key="sold" tone="navy">{t('product.sold')}</Sticker>)
  if (product.is_preorder) items.push(<Sticker key="pre" tone="cyan">{t('product.preorder')}</Sticker>)
  if (Number(product.discount_percent) > 0) {
    items.push(<Sticker key="off" tone="navy" mono>-{Number(product.discount_percent)}%</Sticker>)
  }
  if (!items.length) return null
  return <div className="pointer-events-none absolute left-2 top-2 flex flex-col items-start gap-1.5">{items}</div>
}

/** Estado del álbum siempre visible: licencia, estado y datos técnicos. */
export default function Badges({ product, limit = 3, withMeta = true }) {
  const { t } = useLocale()
  const tags = TAG_ORDER.filter((tag) => (product.tags ?? []).includes(tag)).slice(0, limit)
  const license = licenseOf(product)
  let i = 0
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={t('product.features')}>
      {license && (
        <li><Sticker tilt={i++} className={license === 'replica' ? 'border-dashed' : ''}>{t(LICENSE_LABEL_KEYS[license])}</Sticker></li>
      )}
      {tags.map((tag) => (
        <li key={tag}><Sticker tilt={i++} tone={tag === 'completo' ? 'warm' : 'plain'}>{tagLabel(t, tag)}</Sticker></li>
      ))}
      {product.era === 'retro' && !tags.length && <li><Sticker tilt={i++}>{t('product.retro')}</Sticker></li>}
      {withMeta && product.editorial && <li><Sticker tilt={i++} mono>{product.editorial}</Sticker></li>}
      {withMeta && product.year && <li><Sticker tilt={i++} mono>{product.year}</Sticker></li>}
    </ul>
  )
}
