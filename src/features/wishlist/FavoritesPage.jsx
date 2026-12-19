// /favoritos — "Revisar favoritos": todo lo marcado con ⭐ (foto, código, título, precio, aviso de agotado/preventa).
// El cliente elige qué pasar a "Mis colecciones": COLECCIONAR por fila o casillas + "Agregar seleccionados".
// Pasar al carrito NO quita de favoritos: solo la estrella los quita.
import { useId, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCatalog } from '../../lib/catalogContext.jsx'
import { useCustomer } from '../../lib/customer.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { useQuickViewLink } from '../../lib/quickView.js'
import { favoriteProducts, useWishlist } from '../../lib/wishlist.jsx'
import { useCart } from '../cart/cartStore.js'
import { maxQty, unitPrice } from '../../shared/pricing.js'
import { buyState, hasVariants } from '../catalog/productActions.js'
import { QtyStepper, useLineQty } from '../catalog/CartButton.jsx'
import Price from '../catalog/Price.jsx'
import ProductImage from '../catalog/ProductImage.jsx'
import { PriceBadges, Sticker } from '../catalog/Badges.jsx'
import LoadingFace from '../catalog/LoadingFace.jsx'
import FavoriteButton from './FavoriteButton.jsx'

/** Estado de compra de una fila: 'sold' | 'pending' | 'choose' (falta versión) | 'add'. */
export function favoriteRowState(product, variant) {
  const state = buyState(product)
  if (state === 'sold' || maxQty(product) <= 0) return 'sold'
  if (state === 'pending') return 'pending'
  if (hasVariants(product) && (!variant || unitPrice(product, variant) == null)) return 'choose'
  return 'add'
}

function RowCollect({ product, variant, disabled }) {
  const { add } = useCart()
  const { t } = useLocale()
  const qty = useLineQty(product, variant)
  if (qty > 0) return <QtyStepper product={product} variant={variant} qty={qty} className="w-full sm:w-[150px]" />
  return (
    <button
      type="button"
      onClick={() => add(product, variant)}
      disabled={disabled}
      className="vv-btn vv-btn-primary w-full whitespace-nowrap px-3 text-sm uppercase tracking-wide sm:w-[150px]"
    >
      {t('card.collect')}
    </button>
  )
}

function FavoriteRow({ product, selected, onSelect, variant, onVariant }) {
  const { t, text } = useLocale()
  const quickView = useQuickViewLink()
  const id = useId()
  const title = text(product, 'title')
  const href = `/p/${product.code.toLowerCase()}`
  const state = favoriteRowState(product, variant)
  const selectable = state === 'add'

  return (
    <li className="vv-box relative p-3 sm:p-4" data-testid={`fav-row-${product.code}`}>
      <div className="grid grid-cols-[auto_72px_1fr] items-start gap-3 sm:grid-cols-[auto_96px_1fr_auto]">
        <label className="flex h-11 w-8 cursor-pointer items-center justify-center" title={t('fav.select', { title })}>
          <input
            type="checkbox"
            checked={selected && selectable}
            disabled={!selectable}
            onChange={() => onSelect(product.code)}
            aria-label={t('fav.select', { title })}
            className="h-5 w-5 accent-[var(--color-primary-dark)]"
          />
        </label>
        <Link to={href} {...quickView(product.code)} className="block overflow-hidden rounded-[3px] bg-card" style={{ border: 'var(--border-hard)' }} tabIndex={-1} aria-hidden="true">
          <ProductImage image={product.images?.[0]} alt="" sizes="96px" className={`aspect-square w-full object-contain ${state === 'sold' ? 'grayscale' : ''}`} />
        </Link>
        <div className="min-w-0 space-y-1.5">
          <p className="font-mono text-xs text-muted">{t('detail.codeLabel')} <span className="notranslate" translate="no" data-testid="product-code">{product.code}</span></p>
          <h2 className="line-clamp-2 break-words font-title text-[15px] font-semibold leading-snug sm:text-base">
            <Link to={href} {...quickView(product.code)} className="hover:underline">{title}</Link>
          </h2>
          <Price product={product} variant={variant} size="sm" />
          <div className="flex flex-wrap items-center gap-1.5">
            {state === 'sold' && <Sticker tone="navy">{t('card.soldOut')}</Sticker>}
            {product.is_preorder && <Sticker tone="cyan">{t('product.preorder')}</Sticker>}
            {state === 'pending' && <Sticker>{t('card.pricePending')}</Sticker>}
          </div>
          {product.is_preorder && <PriceBadges product={product} autoOnly />}
          {hasVariants(product) && state !== 'sold' && (
            <div className="pt-1">
              <label htmlFor={`${id}-v`} className="mb-1 block text-xs font-bold text-muted">{t('fav.version')}</label>
              <select
                id={`${id}-v`}
                value={variant ?? ''}
                onChange={(e) => onVariant(product.code, e.target.value || null)}
                aria-label={t('fav.versionOf', { title })}
                className="vv-input w-full max-w-[260px] text-sm"
              >
                <option value="">{t('fav.chooseVersion')}</option>
                {product.variants.map((v) => <option key={v.label} value={v.label}>{v.label}</option>)}
              </select>
            </div>
          )}
        </div>
        <div className="col-span-3 flex items-center gap-2 sm:col-span-1 sm:flex-col sm:items-end">
          <div className="min-w-0 flex-1 sm:flex-none">
            <RowCollect product={product} variant={variant} disabled={!selectable} />
          </div>
          <FavoriteButton product={product} />
        </div>
      </div>
    </li>
  )
}

export default function FavoritesPage() {
  const { t } = useLocale()
  const { products, loading } = useCatalog()
  const { ids } = useWishlist()
  const { status } = useCustomer()
  const { add, openPanel } = useCart()
  const items = useMemo(() => favoriteProducts(ids, products), [ids, products])
  const [selected, setSelected] = useState(() => new Set())
  const [variants, setVariants] = useState({})
  const [result, setResult] = useState(null)

  const addable = items.filter((p) => favoriteRowState(p, variants[p.code] ?? null) === 'add')
  const chosen = addable.filter((p) => selected.has(p.code))
  const allChosen = addable.length > 0 && chosen.length === addable.length

  const toggle = (code) => setSelected((s) => {
    const next = new Set(s)
    if (next.has(code)) next.delete(code)
    else next.add(code)
    return next
  })
  const toggleAll = () => setSelected(allChosen ? new Set() : new Set(addable.map((p) => p.code)))
  const setVariant = (code, label) => setVariants((v) => ({ ...v, [code]: label }))

  function addSelected() {
    let added = 0
    for (const p of chosen) if (add(p, variants[p.code] ?? null)) added += 1
    setResult({ added, skipped: chosen.length - added })
    setSelected(new Set())
  }

  if (loading && !products.length) return <LoadingFace label={t('home.loadingCatalog')} />

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 md:px-6">
      <h1 className="vv-section-title">{t('fav.title')}</h1>
      <hr className="vv-divider mb-4 mt-3" />
      <p className="text-[15px] text-muted">{t('fav.intro')}</p>
      {status !== 'signed-in' && (
        <p className="mt-3 rounded-brand bg-[var(--color-primary-tint)] p-3 text-sm" style={{ border: 'var(--border-hard)' }} data-testid="fav-guest-note">
          {t('fav.guestNote')} <Link to="/cuenta" className="font-bold text-primary-dark underline underline-offset-4">{t('fav.signIn')}</Link>
        </p>
      )}

      {items.length === 0 ? (
        <div className="vv-box mx-auto mt-6 max-w-md p-8 text-center" data-testid="fav-empty">
          <p className="font-display text-4xl" aria-hidden="true">^ ^</p>
          <h2 className="mt-3 font-title text-xl font-bold">{t('fav.emptyTitle')}</h2>
          <p className="mt-1 text-muted">{t('fav.emptyText')}</p>
          <Link to="/#catalogo" className="vv-btn vv-btn-primary mt-5">{t('fav.browse')}</Link>
        </div>
      ) : (
        <>
          <div className="sticky top-28 z-10 mt-5 flex flex-wrap items-center gap-3 rounded-brand bg-surface py-2">
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm font-bold">
              <input type="checkbox" checked={allChosen} disabled={!addable.length} onChange={toggleAll} className="h-5 w-5 accent-[var(--color-primary-dark)]" />
              {t('fav.selectAll')}
            </label>
            <button type="button" onClick={addSelected} disabled={!chosen.length} className="vv-btn vv-btn-primary ml-auto text-sm">
              {t('fav.addSelected', { n: chosen.length })}
            </button>
          </div>
          {result && (
            <div role="status" data-testid="fav-result" className="mt-2 flex flex-wrap items-center gap-3 rounded-brand bg-[var(--color-primary-tint)] p-3 text-sm font-bold" style={{ border: 'var(--border-hard)' }}>
              <span className="flex-1">
                {t('fav.added', { n: result.added })}
                {result.skipped > 0 && <> {t('fav.skipped', { n: result.skipped })}</>}
              </span>
              <button type="button" onClick={openPanel} className="vv-btn vv-btn-ghost text-sm">{t('fav.viewCart')}</button>
            </div>
          )}
          <ul className="mt-4 space-y-3" aria-label={t('fav.list')}>
            {items.map((p) => (
              <FavoriteRow
                key={p.code}
                product={p}
                selected={selected.has(p.code)}
                onSelect={toggle}
                variant={variants[p.code] ?? null}
                onVariant={setVariant}
              />
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
