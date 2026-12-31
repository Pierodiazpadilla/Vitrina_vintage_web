import { useState } from 'react'
import { Link } from 'react-router-dom'
import { BRAND } from '../../shared/brand.js'
import { useCart } from '../cart/cartStore.js'
import Badges, { OverlayBadges, PriceBadges } from '../catalog/Badges.jsx'
import FavoriteButton from '../wishlist/FavoriteButton.jsx'
import Price from '../catalog/Price.jsx'
import { buyState, hasVariants } from '../catalog/productActions.js'
import { QtyStepper, useLineQty } from '../catalog/CartButton.jsx'
import { IconArrow, IconBag } from '../layout/icons.jsx'
import Gallery from './Gallery.jsx'
import VariantPicker from './VariantPicker.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { categoryLabel } from '../../shared/labels.js'
import { useCategoryList } from '../../lib/categories.js'
import { useFilterGroup, useLicenseFilters } from '../../lib/filterPanel.js'
import { licenseOf } from '../../shared/license.js'
import { useConditions } from '../../lib/conditions.js'
import { conditionLabel, conditionName } from '../../shared/condition.js'
import { originName } from '../../shared/originCountries.js'
import { publisherLabelKey } from '../../shared/publisherLabel.js'
import { licenseName, taxonName } from '../../shared/taxonomy.js'
import { productHead } from '../../shared/seo.js'
import { useHead } from '../../lib/useHead.js'
import RelatedProducts from './RelatedProducts.jsx'
import VideoLink from './VideoLink.jsx'

/** "a · b + c, d" → ["a", "b", "c", "d"] */
export function splitExtras(extras) {
  if (!extras) return []
  return extras
    .split(/\s*(?:·|\+|;|,(?![^(]*\)))\s*/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
}

/**
 * Única acción de compra de la ficha: COLECCIONAR. Ya en la lista, se vuelve el contador − n + (por versión)
 * junto a "Ver mi lista".
 */
function AddButton({ product, variant, needsVariant, onLeave }) {
  const { add, openPanel } = useCart()
  const { t } = useLocale()
  const qty = useLineQty(product, variant)
  const state = buyState(product)
  if (state === 'sold' || state === 'pending') {
    return (
      <button type="button" disabled className="vv-btn flex-1">
        {state === 'sold' ? t('card.soldOut') : t('card.pricePending')}
      </button>
    )
  }
  if (qty > 0 && !needsVariant) {
    return (
      <>
        <QtyStepper product={product} variant={variant} qty={qty} className="min-w-[9.5rem] flex-1" />
        <button type="button" onClick={() => { onLeave?.(); openPanel() }} className="vv-btn vv-btn-ghost flex-1 px-3">
          {t('detail.viewList')}
        </button>
      </>
    )
  }
  return (
    <button
      type="button"
      disabled={needsVariant}
      onClick={() => add(product, variant)}
      className="vv-btn vv-btn-primary flex-1 uppercase tracking-wide"
    >
      {!needsVariant && <IconBag width="18" height="18" aria-hidden="true" />}
      {needsVariant ? t('detail.chooseVersion') : t('card.collect')}
    </button>
  )
}

/** Escritorio: la galería ocupa el 53 % de la ficha, con tope de 700 px; el texto se lleva el resto. */
export const PAGE_GRID = 'grid gap-8 lg:grid-cols-[min(53%,700px)_minmax(0,1fr)] lg:gap-12'

/** `modal`: la misma ficha dentro de la vista rápida (sin "volver"). */
export default function ProductDetail({ product, modal = false, titleId, onLeave }) {
  const [variant, setVariant] = useState(null)
  const { t, text, lang } = useLocale()
  const licenses = useLicenseFilters()
  const licenseGroup = useFilterGroup('license')
  const title = text(product, 'title')
  const conditions = useConditions()
  useHead(productHead({ ...product, condition: conditionName(product.condition, conditions) }, title))
  const Title = modal ? 'h2' : 'h1'
  const multi = hasVariants(product)
  const needsVariant = multi && !variant
  const sold = product.status === 'sold'
  const includes = splitExtras(text(product, 'extras'))
  const license = licenseOf(product)
  const categories = useCategoryList()

  const facts = [
    [t('fact.code'), product.code],
    [t('fact.category'), product.category ? categoryLabel(t, product.category, categories, lang) : null],
    [taxonName(licenseGroup, lang) || t('fact.license'), license ? licenseName(t, license, licenses, lang) : null],
    [t(publisherLabelKey(product.publisher_label)), product.editorial],
    [t('fact.origin'), originName(product.origin_country, lang)],
    [t('fact.year'), product.year],
    [t('fact.weight'), product.weight],
    [t('fact.condition'), conditionLabel(product, conditions, lang, text)],
    [t('fact.eta'), product.is_preorder ? product.preorder_eta : null],
  ].filter(([, v]) => v != null && v !== '')

  // Barra de compra: fija abajo en móvil, en línea en escritorio; en la vista rápida, siempre al pie
  const buyBar = (
    <div
      data-testid="buy-bar"
      className={modal
        ? 'sticky bottom-0 z-20 mt-1 flex gap-2 border-t-4 border-navy bg-surface p-3'
        : 'fixed inset-x-0 bottom-0 z-20 flex gap-2 border-t-4 border-navy bg-surface p-3 lg:static lg:max-w-sm lg:border-t-0 lg:bg-transparent lg:p-0'}
    >
      <AddButton product={product} variant={variant} needsVariant={needsVariant} onLeave={onLeave} />
    </div>
  )

  return (
    <article className={modal ? '' : 'mx-auto w-full px-4 pb-32 pt-4 md:px-6 lg:max-w-[1600px] lg:px-10 lg:pb-12'}>
      {!modal && <Link to="/#catalogo" className="mb-4 inline-flex min-h-[44px] items-center gap-1 font-bold text-primary-dark">
        <IconArrow dir="left" width="16" height="16" /> {t('detail.back')}
      </Link>}

      <div className={modal ? 'grid gap-5 p-4 md:grid-cols-2 md:gap-6 md:p-5' : PAGE_GRID}>
        <Gallery images={product.images ?? []} title={title} fitScreen={!modal}>
          <OverlayBadges product={product} />
        </Gallery>

        <div className={modal ? 'space-y-4' : 'space-y-5'}>
          {/* en el modal, el título deja sitio a "Copiar enlace" y "Cerrar" (arriba a la derecha) */}
          <div className={modal ? 'space-y-2 pr-24 md:pr-[6.5rem]' : 'space-y-3'}>
            <Badges product={product} limit={6} withMeta={false} />
            <Title id={titleId} className={`font-title font-bold leading-tight ${modal ? 'text-[24px] sm:text-[28px]' : 'text-[26px] sm:text-[32px]'}`}>{title}</Title>
            <p className="font-mono text-sm text-muted">{t('detail.codeLabel')} <span className="notranslate" translate="no" data-testid="product-code">{product.code}</span></p>
          </div>

          <div className="space-y-2">
            <Price product={product} variant={variant} size="lg" />
            <PriceBadges product={product} large />
            <FavoriteButton product={product} withLabel className="mt-1" />
            {sold && <p className="font-bold">{t('detail.soldNote')}</p>}
          </div>

          {multi && !sold && <VariantPicker product={product} value={variant} onChange={setVariant} />}

          {!modal && buyBar}
          {!modal && <RelatedProducts product={product} part="complements" />}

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

          <dl className={`vv-box grid grid-cols-[auto_1fr] gap-x-4 text-[15px] ${modal ? 'gap-y-1.5 p-3' : 'gap-y-2 p-4'}`}>
            {facts.map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted">{k}</dt>
                <dd className="font-mono font-medium">{v}</dd>
              </div>
            ))}
          </dl>

          <VideoLink key={product.code} url={product.video_url} />

          <div className={`text-[15px] text-muted ${modal ? 'space-y-1.5 leading-normal' : 'space-y-2 leading-relaxed'}`}>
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
      {modal && buyBar}
      {modal
        ? <RelatedProducts product={product} className="px-4 pb-5 pt-4 md:px-5" />
        : <RelatedProducts product={product} part="recommendations" className="mt-12" />}
    </article>
  )
}
