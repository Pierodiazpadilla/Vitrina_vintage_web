import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { maxQty, stockBadge } from '../../shared/pricing.js'
import { BRAND } from '../../shared/brand.js'
import { useCart } from '../cart/cartStore.js'
import Badges, { OverlayBadges, Sticker } from '../catalog/Badges.jsx'
import Price from '../catalog/Price.jsx'
import { canAddToList, hasVariants, primaryAction } from '../catalog/productActions.js'
import { IconArrow, IconWhatsApp } from '../layout/icons.jsx'
import Gallery from './Gallery.jsx'
import VariantPicker from './VariantPicker.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { categoryLabel } from '../../shared/labels.js'
import { stockText } from '../catalog/ProductCard.jsx'

/** "a · b + c, d" → ["a", "b", "c", "d"] */
export function splitExtras(extras) {
  if (!extras) return []
  return extras
    .split(/\s*(?:·|\+|;|,(?![^(]*\)))\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
}

function setMeta(property, content) {
  let el = document.head.querySelector(`meta[property="${property}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute('property', property)
    document.head.appendChild(el)
  }
  el.setAttribute('content', content)
}

function useDocumentMeta(product, title) {
  useEffect(() => {
    const prev = document.title
    document.title = `${title} (${product.code}) — ${BRAND.name}`
    setMeta('og:title', title)
    setMeta('og:type', 'product')
    const img = product.images?.[0]?.full
    if (img) setMeta('og:image', new URL(img, window.location.origin).href)
    return () => {
      document.title = prev
    }
  }, [product, title])
}

function AddButton({ product, variant, needsVariant }) {
  const { add, lines, openPanel } = useCart()
  const [added, setAdded] = useState(false)
  const { t } = useLocale()
  useEffect(() => setAdded(false), [variant])
  if (!canAddToList(product)) return null
  const line = lines.find((l) => l.code === product.code && l.variant === (variant ?? null))
  const full = line && line.qty >= maxQty(product)

  if (added || full) {
    return (
      <button type="button" onClick={openPanel} className="vv-btn vv-btn-ghost flex-1">
        {t('detail.viewList')}
      </button>
    )
  }
  return (
    <button
      type="button"
      disabled={needsVariant}
      onClick={() => setAdded(add(product, variant))}
      className="vv-btn vv-btn-ghost flex-1"
    >
      {needsVariant ? t('detail.chooseVersion') : t('card.add')}
    </button>
  )
}

export default function ProductDetail({ product }) {
  const [variant, setVariant] = useState(null)
  const { t, text, options } = useLocale()
  const title = text(product, 'title')
  useDocumentMeta(product, title)
  const multi = hasVariants(product)
  const needsVariant = multi && !variant
  const action = primaryAction(product, variant, options)
  const stock = stockBadge(product)
  const sold = product.status === 'sold'
  const includes = splitExtras(text(product, 'extras'))

  const facts = [
    [t('fact.code'), product.code],
    [t('fact.category'), product.category ? categoryLabel(t, product.category) : null],
    [t('fact.license'), product.is_original === true ? t('product.original') : product.is_original === false ? t('product.replica') : null],
    [t('fact.editorial'), product.editorial],
    [t('fact.year'), product.year],
    [t('fact.condition'), text(product, 'condition')],
  ].filter(([, v]) => v != null && v !== '')

  return (
    <article className="mx-auto max-w-6xl px-4 pb-32 pt-4 lg:pb-12">
      <Link to="/#catalogo" className="mb-4 inline-flex min-h-[44px] items-center gap-1 font-bold text-primary-dark">
        <IconArrow dir="left" width="16" height="16" /> {t('detail.back')}
      </Link>

      <div className="grid gap-8 lg:grid-cols-2 lg:gap-12">
        <Gallery images={product.images ?? []} title={title}>
          <OverlayBadges product={product} />
        </Gallery>

        <div className="space-y-5">
          <div className="space-y-3">
            <Badges product={product} limit={6} withMeta={false} />
            <h1 className="font-title text-[26px] font-bold leading-tight sm:text-[32px]">{title}</h1>
            <p className="font-mono text-sm text-muted">{t('detail.code', { code: product.code })}</p>
          </div>

          <div className="space-y-2">
            <Price product={product} variant={variant} size="lg" />
            {product.is_preorder && product.preorder_eta && (
              <p className="font-mono text-sm">{t('product.eta', { eta: product.preorder_eta })}</p>
            )}
            {stock && !sold && <Sticker tone={stock.tone === 'warm' ? 'warm' : 'plain'} mono>{stockText(t, stock, product)}</Sticker>}
            {sold && <p className="font-bold">{t('detail.soldNote')}</p>}
          </div>

          {multi && !sold && <VariantPicker product={product} value={variant} onChange={setVariant} />}

          {/* Acciones: barra fija abajo en móvil, en línea en escritorio */}
          <div
            data-testid="buy-bar"
            className="fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t-4 border-navy bg-surface p-3 lg:static lg:border-t-0 lg:bg-transparent lg:p-0"
          >
            <AddButton product={product} variant={variant} needsVariant={needsVariant} />
            <a
              href={action.href}
              target="_blank"
              rel="noopener noreferrer"
              className={`vv-btn flex-1 ${sold ? 'vv-btn-ghost' : 'vv-btn-primary'}`}
            >
              <IconWhatsApp /> {action.label}
            </a>
          </div>

          {includes.length > 0 && (
            <section aria-labelledby="incluye">
              <h2 id="incluye" className="font-display text-lg">{t('detail.includes')}</h2>
              <ul className="mt-2 space-y-1.5">
                {includes.map((item) => (
                  <li key={item} className="flex gap-2 text-[16px]">
                    <span aria-hidden="true" className="mt-[0.45em] h-2 w-2 shrink-0 bg-primary-dark" />
                    {item}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <dl className="vv-box grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 p-4 text-[15px]">
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted">{k}</dt>
                <dd className="font-mono font-medium">{v}</dd>
              </div>
            ))}
          </dl>

          <div className="space-y-2 text-[15px] leading-relaxed text-muted">
            {product.is_preorder && (
              <p>
                <strong className="text-navy">{t('detail.preorderLabel')}</strong> {t('detail.preorderText')}{' '}
                <Link to="/politicas#preventas" className="font-bold text-primary-dark underline">{t('detail.preorderLink')}</Link>
              </p>
            )}
            <p>
              {t('detail.claims', { days: BRAND.claimDays })}{' '}
              <Link to="/politicas#garantia" className="font-bold text-primary-dark underline">{t('detail.claimsLink')}</Link>
            </p>
          </div>
        </div>
      </div>
    </article>
  )
}
