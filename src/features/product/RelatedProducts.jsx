// Debajo de "Agregar al carrito": complementos configurados del producto y "También te podría interesar".
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCatalog } from '../../lib/catalogContext.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { productPath, useQuickViewLink } from '../../lib/quickView.js'
import { complementaryFor, recommendationsFor } from '../../shared/related.js'
import { useCart } from '../cart/cartStore.js'
import Price from '../catalog/Price.jsx'
import ProductImage from '../catalog/ProductImage.jsx'
import { canAddToList, hasVariants } from '../catalog/productActions.js'

const ADDED_MS = 2000

/** "+ Agregar" de un complemento: suma al carrito sin cerrar la ficha del álbum actual. */
function AddComplement({ product, title }) {
  const { t } = useLocale()
  const { add } = useCart()
  const [added, setAdded] = useState(false)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  const quickView = useQuickViewLink()

  // Con versiones hay que elegir una: se abre su ficha.
  if (hasVariants(product)) {
    return (
      <Link to={productPath(product.code)} {...quickView(product.code)} className="vv-btn vv-btn-ghost shrink-0 px-3 text-sm">
        {t('related.chooseVersion')}
      </Link>
    )
  }
  const onAdd = () => {
    if (!add(product, null)) return
    setAdded(true)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setAdded(false), ADDED_MS)
  }
  return (
    <button
      type="button"
      onClick={onAdd}
      disabled={!canAddToList(product)}
      aria-label={t('related.addAria', { title })}
      className={`vv-btn shrink-0 px-3 text-sm ${added ? 'vv-btn-navy' : 'vv-btn-primary'}`}
    >
      <span aria-hidden="true">{added ? t('related.added') : t('related.add')}</span>
    </button>
  )
}

function Complements({ items }) {
  const { t, text } = useLocale()
  const quickView = useQuickViewLink()
  return (
    <section
      aria-labelledby="complementos-title"
      data-testid="complements"
      className="rounded-brand bg-[var(--color-primary-tint)] p-3 sm:p-4"
      style={{ border: 'var(--border-hard)', boxShadow: 'var(--shadow-hard-sm)' }}
    >
      <h2 id="complementos-title" className="font-display text-[15px] uppercase leading-none text-navy">
        {t('related.complementsTitle')}
      </h2>
      <ul className="mt-3 space-y-2">
        {items.map((p) => {
          const title = text(p, 'title')
          const link = { to: productPath(p.code), ...quickView(p.code) }
          return (
            <li key={p.code} className="flex items-center gap-3 rounded-brand bg-card p-2" style={{ border: 'var(--border-hard)' }}>
              <Link {...link} tabIndex={-1} aria-hidden="true" className="block h-14 w-14 shrink-0 overflow-hidden rounded-[3px]" style={{ border: 'var(--border-hard)' }}>
                <ProductImage image={p.images?.[0]} alt="" sizes="56px" className="h-full w-full object-cover" />
              </Link>
              <div className="min-w-0 flex-1">
                <Link {...link} className="line-clamp-2 font-title text-[15px] font-bold leading-snug text-navy hover:underline">
                  {title}
                </Link>
                <div className="mt-1"><Price product={p} size="sm" /></div>
              </div>
              <AddComplement product={p} title={title} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function AlsoLike({ items }) {
  const { t, text } = useLocale()
  const quickView = useQuickViewLink()
  return (
    <section aria-labelledby="recomendados-title" data-testid="recommendations">
      <h2 id="recomendados-title" className="font-display text-[15px] uppercase leading-none text-navy">{t('related.alsoTitle')}</h2>
      <hr className="vv-divider mb-3 mt-2 w-16" />
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {items.map((p) => {
          const title = text(p, 'title')
          return (
            <li key={p.code}>
              <Link
                to={productPath(p.code)}
                {...quickView(p.code)}
                className="vv-press flex h-full flex-col overflow-hidden rounded-brand bg-card shadow-hard-sm"
                style={{ border: 'var(--border-hard)' }}
              >
                <span className="block aspect-square overflow-hidden" style={{ borderBottom: 'var(--border-hard)' }}>
                  <ProductImage image={p.images?.[0]} alt="" sizes="(min-width: 640px) 220px, 45vw" className="h-full w-full object-cover" />
                </span>
                <span className="flex flex-1 flex-col justify-between gap-1.5 p-2">
                  <span className="line-clamp-2 font-title text-sm font-bold leading-snug text-navy">{title}</span>
                  <Price product={p} size="sm" />
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

/**
 * part: 'complements' | 'recommendations' | 'all'. La página completa los reparte (complementos junto a la
 * compra, recomendaciones al pie); el modal los muestra juntos bajo la barra de compra.
 */
export default function RelatedProducts({ product, part = 'all', className = '' }) {
  const { products } = useCatalog()
  const complements = complementaryFor(product, products)
  const recommendations = part === 'complements' ? [] : recommendationsFor(product, products, { exclude: complements })
  const showComplements = part !== 'recommendations' && complements.length > 0
  const showRecommendations = part !== 'complements' && recommendations.length > 0
  if (!showComplements && !showRecommendations) return null
  return (
    <div className={`space-y-6 ${className}`}>
      {showComplements && <Complements items={complements} />}
      {showRecommendations && <AlsoLike items={recommendations} />}
    </div>
  )
}
