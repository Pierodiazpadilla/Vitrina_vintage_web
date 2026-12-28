// Etiquetas tipo sticker. El ámbar se reserva para "Completo"
// y "Últimas unidades" (CLAUDE.md): si aparece en todo deja de comunicar.
import { useLocale } from '../../lib/locale.jsx'
import { useLicenseFilters, useTagFilters } from '../../lib/filterPanel.js'
import { licenseOf } from '../../shared/license.js'
import { licenseName } from '../../shared/taxonomy.js'
import { tagLabel } from '../../shared/labels.js'
import { autoBadge, priceBadges } from '../../shared/priceBadge.js'

/** Orden de respaldo, si el gestor no trae alguna. */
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

// Nombres completos: Tailwind descarta del CSS las clases armadas con plantillas.
const TAG_CLASS = {
  white_teal: 'vv-tag-white_teal',
  amber_red: 'vv-tag-amber_red',
  amber_solid: 'vv-tag-amber_solid',
  teal_solid: 'vv-tag-teal_solid',
  navy_solid: 'vv-tag-navy_solid',
  coral_red: 'vv-tag-coral_red',
  mint_green: 'vv-tag-mint_green',
  amber_soft: 'vv-tag-amber_soft',
}

/** Etiqueta de la paleta fija (.vv-tag-<variant>): bajo el precio y en las muestras de color de /admin. */
export function Tag({ variant, large = false, className = '', children, ...rest }) {
  return <span {...rest} className={`vv-tag ${TAG_CLASS[variant]} ${large ? 'vv-tag-lg' : ''} ${className}`}>{children}</span>
}

/** Etiquetas bajo el precio: la automática y las propias, en las líneas que hagan falta. autoOnly: solo la automática. */
export function PriceBadges({ product, large = false, autoOnly = false, className = '' }) {
  const { t, lang } = useLocale()
  const auto = autoOnly ? autoBadge(product) : null
  const badges = autoOnly ? (auto ? [auto] : []) : priceBadges(product, lang)
  if (!badges.length) return null
  const label = (b) => {
    if (b.kind === 'custom') return b.text
    if (b.kind === 'preorder') return b.eta ? t('product.preorderEta', { eta: b.eta }) : t('product.preorderTag')
    return b.tone === 'warm' ? t('stock.last') : t('stock.left', { n: Number(product.stock) })
  }
  return (
    <div className={`flex min-w-0 flex-wrap gap-1.5 ${className}`} data-testid="badge-row">
      {badges.map((b, i) => <Tag key={i} variant={b.variant} large={large} data-testid="price-badge">{label(b)}</Tag>)}
    </div>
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
  const { t, lang } = useLocale()
  const licenses = useLicenseFilters()
  const tagRows = useTagFilters()
  // en el orden del gestor; las que ya no estén ahí, al final
  const order = [...new Set([...tagRows.map((r) => r.slug), ...TAG_ORDER])]
  const tags = order.filter((tag) => (product.tags ?? []).includes(tag)).slice(0, limit)
  const license = licenseOf(product)
  let i = 0
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={t('product.features')}>
      {license && (
        <li><Sticker tilt={i++} className={license === 'remasterizado' ? 'border-dashed' : ''}>{licenseName(t, license, licenses, lang)}</Sticker></li>
      )}
      {tags.map((tag) => (
        <li key={tag}><Sticker tilt={i++} tone={tag === 'completo' ? 'warm' : 'plain'}>{tagLabel(t, tag, tagRows, lang)}</Sticker></li>
      ))}
      {product.era === 'retro' && !tags.length && <li><Sticker tilt={i++}>{t('product.retro')}</Sticker></li>}
      {withMeta && product.editorial && <li><Sticker tilt={i++} mono>{product.editorial}</Sticker></li>}
      {withMeta && product.year && <li><Sticker tilt={i++} mono>{product.year}</Sticker></li>}
    </ul>
  )
}
