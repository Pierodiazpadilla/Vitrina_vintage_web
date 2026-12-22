import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useCatalog } from '../../lib/catalogContext.jsx'
import { safeStorage } from '../../lib/storage.js'
import { maxQty, unitPrice } from '../../shared/pricing.js'
import { buildOrderMessage, waLink } from '../../shared/whatsapp.js'
import { useLocale } from '../../lib/locale.jsx'
import { useCart } from './cartStore.js'
import CheckoutForm, {
  INITIAL_CHECKOUT, PROFILE_FIELDS, applyAddress, applyProfile, clearAddress, clearProfile, isDeliveryEmpty, missingFields,
  profileValues, updateCheckout,
} from './CheckoutForm.jsx'
import { SaveAddressOption, SavedAddressPicker } from './AddressBook.jsx'
import OrderSummary, { orderTotals } from './OrderSummary.jsx'
import CouponBox, { useCoupon } from './CouponBox.jsx'
import { useDhlRates } from '../../lib/dhlRates.js'
import { OTHER_COUNTRY, dhlQuote } from '../../shared/dhl.js'
import { useSettings } from '../../lib/storeSettings.js'
import { useCustomer } from '../../lib/customer.jsx'
import { useAddresses } from '../../lib/useAddresses.js'
import { ADDRESS_LABEL_MAX, DELIVERY_KEYS, checkoutToAddress, sameDelivery, suggestLabel } from '../../shared/addresses.js'
import { documentData } from '../../shared/document.js'
import { subtotal } from '../../shared/pricing.js'
import ProductImage from '../catalog/ProductImage.jsx'
import { IconClose, IconTrash, IconWhatsApp } from '../layout/icons.jsx'
import { isOnlinePayment, shippingData } from '../../shared/checkoutRules.js'
import IzipayCheckout, { IzipayReceipt } from './IzipayCheckout.jsx'
import { cancelIzipayPayment, createIzipayPayment } from './izipayClient.js'
import CourtesyPicker, { useCourtesyPicks } from './CourtesyPicker.jsx'
import { useCourtesies } from '../../lib/courtesies.js'
import { courtesyMinPen, courtesyQuote } from '../../shared/courtesies.js'

const DRAFT_KEY = 'vv:checkout:v2'
const LEGACY_DRAFT_KEY = 'vv:checkout:v1'

/** Lo que se recuerda para la próxima compra: destino, contacto y datos de entrega (nunca pago ni políticas). */
const DRAFT_FIELDS = {
  location: 12, country: 12, deliveryId: 40, pickupPoint: 120, agencyMode: 12,
  name: 60, email: 254, phone: 26, province: 12, city: 80, address: 160, addressNumber: 40, addressUnit: 60, reference: 120, postalCode: 10, docId: 12, agency: 120,
  documentType: 20, documentTypeOther: 60, documentNumber: 20,
}

function loadDraft() {
  const saved = safeStorage.get(DRAFT_KEY, null) ?? safeStorage.get(LEGACY_DRAFT_KEY, null)
  if (!saved || typeof saved !== 'object') return INITIAL_CHECKOUT
  const patch = {}
  for (const [key, max] of Object.entries(DRAFT_FIELDS)) {
    if (typeof saved[key] === 'string') patch[key] = saved[key].slice(0, max)
  }
  if (!['lima', 'provincias', 'extranjero'].includes(patch.location)) patch.location = 'lima'
  const prefilled = {}
  if (saved.prefilled && typeof saved.prefilled === 'object') {
    for (const key of PROFILE_FIELDS) if (typeof saved.prefilled[key] === 'string') prefilled[key] = saved.prefilled[key]
  }
  // entrega que vino de la libreta de una cuenta: se recuerda para limpiarla al cerrar sesión
  const fill = saved.addressFill
  const addressFill = fill && typeof fill.owner === 'string' && fill.values && typeof fill.values === 'object'
    ? { owner: fill.owner, values: Object.fromEntries(DELIVERY_KEYS.map((k) => [k, String(fill.values[k] ?? '')])) }
    : null
  // el punto o la modalidad guardados se validan contra las reglas actuales
  return { ...updateCheckout(INITIAL_CHECKOUT, patch), prefilled, ...(addressFill ? { addressFill } : {}) }
}

function saveDraft(form) {
  const out = { prefilled: form.prefilled ?? {} }
  for (const key of Object.keys(DRAFT_FIELDS)) out[key] = form[key] ?? ''
  if (form.addressFill) out.addressFill = form.addressFill
  safeStorage.set(DRAFT_KEY, out)
}

function Stepper({ qty, max, onChange, label }) {
  const { t } = useLocale()
  const btn = 'flex h-11 w-11 items-center justify-center font-mono text-lg font-bold disabled:opacity-40'
  return (
    <div className="inline-flex items-center rounded-brand bg-card" style={{ border: 'var(--border-hard)' }} role="group" aria-label={t('cart.qtyOf', { title: label })}>
      <button type="button" className={btn} onClick={() => onChange(qty - 1)} aria-label={t('cart.less')}>−</button>
      <span className="min-w-[2ch] text-center font-mono font-bold" aria-live="polite">{qty}</span>
      <button type="button" className={btn} onClick={() => onChange(qty + 1)} disabled={qty >= max} aria-label={t('cart.more')}>+</button>
    </div>
  )
}

export default function CartPanel() {
  const { products, loading } = useCatalog()
  const { lines, setQty, remove, clear, revalidate, closePanel } = useCart()
  const { t, money, total: totalText, text, options } = useLocale()
  const [notices, setNotices] = useState([])
  const [rawForm, setForm] = useState(loadDraft)
  const { rates, zoneRates, loading: ratesLoading } = useDhlRates()
  const settings = useSettings()
  // Un país guardado que ya no está activo se vuelve a pedir.
  const form = useMemo(() => (
    rates.length && rawForm.country && rawForm.country !== OTHER_COUNTRY && !rates.some((r) => r.country_code === rawForm.country)
      ? { ...rawForm, country: '' }
      : rawForm
  ), [rawForm, rates])
  const [sent, setSent] = useState(false)
  // Pago con Izipay: idle → creating → form (formulario embebido) → receipt (comprobante)
  const [pay, setPay] = useState({ phase: 'idle', session: null, error: null })
  const [receipt, setReceipt] = useState(null)
  const closeRef = useRef(null)
  const pendingRef = useRef(null)
  pendingRef.current = pay.phase === 'form' ? pay.session : null
  // Con un pago en curso, clic fuera (fondo oscuro, barra de pruebas de Krypton) y Esc no cierran el cajón.
  const paying = pay.phase === 'creating' || pay.phase === 'form'
  const payingRef = useRef(paying)
  payingRef.current = paying

  // Cerrar el panel con el formulario abierto y sin pagar libera la reserva (si ya pagó, el servidor lo ignora).
  useEffect(() => () => {
    if (pendingRef.current) cancelIzipayPayment(pendingRef.current).catch(() => {})
  }, [])

  // Al abrir (y si llega un catálogo más nuevo) se revisa la lista contra los datos actuales.
  useEffect(() => {
    if (loading || !products.length) return
    const { notices: found } = revalidate(products, t)
    if (found.length) setNotices((prev) => [...new Set([...prev, ...found])])
    // cambiar de idioma no vuelve a revisar la lista: solo un catálogo nuevo
  }, [products, loading, revalidate])

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (e) => e.key === 'Escape' && !payingRef.current && closePanel()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [closePanel])

  useEffect(() => { saveDraft(rawForm) }, [rawForm])

  const byCode = useMemo(() => new Map(products.map((p) => [p.code, p])), [products])
  const items = lines
    .map((l) => ({ ...l, product: byCode.get(l.code) }))
    .filter((l) => l.product && unitPrice(l.product, l.variant) != null)
  const count = items.reduce((n, l) => n + l.qty, 0)
  const hasPreorder = items.some((l) => l.product.is_preorder)
  const customer = useCustomer()
  // Autocompletado desde la cuenta (customer_profiles): solo campos vacíos, una vez por cuenta.
  // Al cerrar sesión se borra lo precargado que el comprador no editó.
  const signedIn = customer.status === 'signed-in'
  const userId = customer.user?.id ?? null
  const prefilledFor = useRef(null)
  useEffect(() => {
    if (signedIn && userId && customer.profileReady && prefilledFor.current !== userId) {
      prefilledFor.current = userId
      // lo precargado de otra cuenta se reemplaza; lo escrito a mano se respeta
      setForm((f) => applyProfile(
        clearProfile(f.addressFill && f.addressFill.owner !== userId ? clearAddress(f) : f),
        profileValues(customer.user, customer.profile),
      ))
    } else if (customer.status === 'anon' || customer.status === 'unconfigured') {
      prefilledFor.current = null
      setForm((f) => clearAddress(clearProfile(f)))
    }
  }, [signedIn, userId, customer.status, customer.profileReady, customer.user, customer.profile])

  // Libreta de direcciones: la predeterminada se aplica sola únicamente si la entrega está sin tocar.
  const book = useAddresses()
  const [bookSave, setBookSave] = useState({ on: false, label: '' })
  const [bookNotice, setBookNotice] = useState(null)
  const selectedAddress = book.rows.find((r) => sameDelivery(form, r)) ?? null
  useEffect(() => {
    const preferred = book.rows.find((r) => r.is_default)
    if (preferred) setForm((f) => (isDeliveryEmpty(f) ? applyAddress(f, preferred, book.userId) : f))
    // solo al llegar las direcciones: si el comprador vacía un campo, no se le vuelve a llenar
  }, [book.rows, book.userId])
  const canSaveAddress = Boolean(book.userId) && !book.loading && !book.error && !selectedAddress
    && !isDeliveryEmpty(form) && form.deliveryId !== 'motorizado-propio'

  /** Al pagar o enviar: guarda la entrega si lo pidió. Nunca frena el pedido; si falla, solo avisa. */
  function saveAddressIfAsked() {
    if (!bookSave.on || !canSaveAddress) return
    const label = bookSave.label.trim().slice(0, ADDRESS_LABEL_MAX) || suggestLabel(form, t('address.fallback'))
    book.save({ ...checkoutToAddress(form), label, is_default: book.rows.length === 0 }).then(
      () => { setBookSave({ on: false, label: '' }); setBookNotice(t('address.savedFromCart', { label })) },
      () => setBookNotice(t('address.saveError')),
    )
  }
  const { courtesies, loading: courtesiesLoading } = useCourtesies()
  const courtesyPicks = useCourtesyPicks()
  const [courtesyNotice, setCourtesyNotice] = useState(null)
  const minPen = courtesyMinPen(settings)
  const courtesyQuoteState = courtesyQuote(courtesyPicks.picks, courtesies, { productsPen: subtotal(items), minPen })
  const { picks, setPicks } = courtesyPicks
  // Si la compra baja del mínimo, se retira la cortesía elegida y se avisa; una cortesía que ya no está activa se quita.
  useEffect(() => {
    if (loading || !picks.length) return
    if (subtotal(items) < minPen) {
      setPicks([])
      if (items.length) setCourtesyNotice(t('cart.courtesy.removed'))
      return
    }
    if (!courtesiesLoading) {
      const kept = picks.filter((p) => courtesies.some((c) => c.id === p.id))
      if (kept.length !== picks.length) setPicks(kept)
    }
  })
  useEffect(() => { if (courtesyQuoteState.eligible) setCourtesyNotice(null) }, [courtesyQuoteState.eligible])
  const couponState = useCoupon(subtotal(items), {
    validateCoupon: customer.validateCoupon,
    userId: customer.user?.id ?? null,
    enabled: items.length > 0 && customer.status !== 'loading',
  })
  const { coupon } = couponState
  const missing = items.length ? missingFields(form, t) : [t('missing.items')]
  if (items.length && couponState.status === 'checking') missing.push(t('missing.coupon'))
  if (items.length && form.location === 'extranjero' && ratesLoading) missing.push(t('missing.dhl'))
  // DHL Emprende: peso del paquete × zona del país + Fuel + IGV (misma función que cobra la Edge Function)
  const shipping = dhlQuote({ rates, zoneRates, settings, exchangeRate: options.rate, lines: items, ...form })
  // más de 25 kg: carga pesada, se coordina por WhatsApp (sin cobro automático)
  if (items.length && shipping?.exceedsMaxWeight && isOnlinePayment(form.paymentId)) missing.push(t('missing.dhlHeavy'))
  // Cortesía: GRATIS desde la compra mínima (monto de productos en soles, sin envío ni comisión); adicionales pagados
  const productsPen = subtotal(items)
  if (items.length && !courtesyQuoteState.ok) missing.push(t('missing.courtesy'))
  const courtesyExtra = courtesyQuoteState.ok ? courtesyQuoteState.extraTotalPen : 0
  const ready = missing.length === 0
  const totals = orderTotals(items, form.paymentId, form.country, coupon, shipping?.pricePen, courtesyExtra)
  const online = isOnlinePayment(form.paymentId)

  function payErrorText(e) {
    const code = e?.code ?? 'server_error'
    if (code === 'items_unavailable') {
      const codes = (e.details?.items ?? []).map((i) => i.code).filter(Boolean)
      return t('izipay.error.items_unavailable', { codes: codes.join(', ') || '—' })
    }
    return t(`izipay.error.${code}`, null, t('izipay.error.server_error'))
  }

  async function startPayment() {
    if (!ready || pay.phase === 'creating') return
    saveAddressIfAsked()
    setPay({ phase: 'creating', session: null, error: null })
    try {
      const session = await createIzipayPayment({
        lines: items.map((l) => ({ code: l.code, variant: l.variant ?? null, qty: l.qty })),
        checkout: {
          location: form.location,
          country: form.country,
          deliveryId: form.deliveryId,
          pickupPoint: form.pickupPoint,
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          ...shippingData(form),
          ...documentData(form),
          acceptedPolicies: form.acceptedPolicies,
        },
        couponCode: coupon?.code ?? null,
        courtesies: courtesyPicks.picks,
        currency: options.currency,
        lang: options.lang,
      })
      setPay({ phase: 'form', session, error: null })
    } catch (e) {
      setPay({ phase: 'idle', session: null, error: payErrorText(e) })
    }
  }

  function backFromPayment() {
    if (pay.session) cancelIzipayPayment(pay.session).catch(() => {})
    setPay({ phase: 'idle', session: null, error: null })
  }

  function onPaid() {
    const s = pay.session
    setReceipt({ orderCode: s.orderCode, amountCharged: s.amountCharged, currency: s.currency, email: form.email.trim(), name: form.name.trim() })
    setPay({ phase: 'idle', session: null, error: null })
    clear()
    couponState.remove()
    courtesyPicks.reset()
  }

  const message = ready
    ? buildOrderMessage({
        lines: items,
        location: form.location,
        country: form.country || undefined,
        deliveryId: form.deliveryId,
        pickupPoint: form.pickupPoint,
        paymentId: form.paymentId,
        name: form.name.trim(),
        phone: form.phone.trim(),
        email: form.email.trim(),
        ...shippingData(form),
        ...documentData(form),
        acceptedPolicies: form.acceptedPolicies,
        shipping,
        coupon: coupon ? { code: coupon.code, discountPen: coupon.discountPen } : null,
        courtesy: courtesyQuoteState,
      }, options)
    : null

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="cart-title">
      <button
        type="button"
        tabIndex={-1}
        aria-label={t('cart.close')}
        onClick={() => { if (!payingRef.current) closePanel() }}
        className="absolute inset-0 h-full w-full bg-[var(--color-scrim)]"
        data-testid="cart-scrim"
        style={paying ? { cursor: 'default' } : undefined}
      />
      <div
        className="vv-sheet vv-sheet-side absolute inset-x-0 bottom-0 flex max-h-[94vh] flex-col rounded-t-[10px] bg-surface md:inset-y-0 md:left-auto md:right-0 md:max-h-none md:w-[440px] md:rounded-none"
        style={{ borderTop: 'var(--divider)', borderLeft: 'var(--border-hard)' }}
      >
        <header className="flex items-center justify-between px-4 py-3">
          <h2 id="cart-title" className="font-display text-lg">
            {t('cart.title')} <span className="font-mono text-base">({count})</span>
          </h2>
          <button ref={closeRef} type="button" onClick={closePanel} className="vv-btn vv-btn-ghost h-11 w-11 p-0" aria-label={t('cart.close')}>
            <IconClose />
          </button>
        </header>

        <div className="flex-1 space-y-6 overflow-y-auto px-4 pb-6">
          {notices.length > 0 && (
            <div role="status" className="rounded-brand bg-[var(--color-accent-tint)] p-3 text-sm" style={{ border: 'var(--border-hard)' }}>
              <p className="font-bold">{t('cart.updated')}</p>
              <ul className="mt-1 list-disc pl-5">
                {notices.map((n) => <li key={n}>{n}</li>)}
              </ul>
            </div>
          )}

          {bookNotice && <p role="status" className="text-sm font-bold" data-testid="book-notice">{bookNotice}</p>}

          {receipt ? (
            <IzipayReceipt receipt={receipt} onClose={() => { setReceipt(null); closePanel() }} />
          ) : pay.phase === 'form' && pay.session ? (
            <IzipayCheckout session={pay.session} onPaid={onPaid} onBack={backFromPayment} />
          ) : sent ? (
            <div className="py-6 text-center">
              <p className="font-display text-4xl" aria-hidden="true">^ ^</p>
              <h3 className="mt-3 font-title text-xl font-bold">{t('cart.sentTitle')}</h3>
              <p className="mt-1 text-muted">{t('cart.sentText')}</p>
              <div className="mt-5 flex flex-col gap-2">
                <a href={waLink(message ?? '')} target="_blank" rel="noopener noreferrer" className="vv-btn vv-btn-primary">
                  <IconWhatsApp /> {t('cart.reopen')}
                </a>
                <button type="button" className="vv-btn vv-btn-ghost" onClick={() => { clear(); couponState.remove(); courtesyPicks.reset(); setSent(false); closePanel() }}>
                  {t('cart.clear')}
                </button>
              </div>
            </div>
          ) : items.length === 0 ? (
            <div className="py-10 text-center">
              <p className="font-display text-4xl" aria-hidden="true">^ ^</p>
              <h3 className="mt-3 font-title text-xl font-bold">{t('cart.emptyTitle')}</h3>
              <p className="mt-1 text-muted">{t('cart.emptyText')}</p>
              <Link to="/#catalogo" onClick={closePanel} className="vv-btn vv-btn-primary mt-5">{t('cart.seeCatalog')}</Link>
            </div>
          ) : (
            <>
              <ul className="space-y-3" aria-label={t('cart.items')}>
                {items.map((l) => (
                  <li key={`${l.code}|${l.variant ?? ''}`} className="vv-box flex gap-3 p-2" data-testid={`line-${l.code}`}>
                    <ProductImage image={l.product.images?.[0]} alt="" className="h-20 w-20 shrink-0 rounded-[3px] object-cover" />
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 font-title text-[15px] font-semibold leading-snug">{text(l.product, 'title')}</p>
                      <p className="font-mono text-xs text-muted">
                        <span className="notranslate" translate="no">{l.code}</span>{l.variant ? ` · ${l.variant}` : ''}{l.product.is_preorder ? ` · ${t('cart.preorderTag')}` : ''}
                      </p>
                      <p className="font-mono text-sm font-bold">
                        <span className="notranslate" translate="no">{money(unitPrice(l.product, l.variant))}</span>
                        {Number(l.product.discount_percent) > 0 && <span className="ml-1 font-medium text-muted">(-{Number(l.product.discount_percent)}%)</span>}
                      </p>
                      <div className="mt-1 flex items-center justify-between">
                        <Stepper
                          qty={l.qty}
                          max={maxQty(l.product)}
                          label={text(l.product, 'title')}
                          onChange={(q) => setQty(l.code, l.variant, q)}
                        />
                        <button type="button" onClick={() => remove(l.code, l.variant)} className="flex h-11 w-11 items-center justify-center text-navy" aria-label={t('cart.remove', { title: text(l.product, 'title') })}>
                          <IconTrash />
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>

              <hr className="vv-divider" />
              <SavedAddressPicker
                rows={book.rows}
                selectedId={selectedAddress?.id ?? null}
                onPick={(row) => setForm((f) => applyAddress(f, row, book.userId))}
              />
              <CheckoutForm
                value={form}
                onChange={setForm}
                hasPreorder={hasPreorder}
                rates={rates}
                shipping={shipping}
                afterDelivery={canSaveAddress ? (
                  <SaveAddressOption value={bookSave} onChange={setBookSave} placeholder={suggestLabel(form, t('address.fallback'))} />
                ) : null}
              />
              <CouponBox state={couponState} onNavigateAway={closePanel} />
              <CourtesyPicker
                courtesies={courtesies}
                picks={courtesyPicks.picks}
                onQty={courtesyPicks.setQty}
                quote={courtesyQuoteState}
                productsPen={productsPen}
                minPen={minPen}
                notice={courtesyNotice}
              />
              <div className="vv-box p-4">
                <h3 className="mb-2 font-title text-base font-bold">{t('cart.summary')}</h3>
                <OrderSummary items={items} paymentId={form.paymentId} country={form.country} deliveryId={form.deliveryId} coupon={coupon} shipping={shipping} courtesy={courtesyQuoteState} />
              </div>
            </>
          )}
        </div>

        {!sent && !receipt && pay.phase !== 'form' && items.length > 0 && (
          <footer className="space-y-3 bg-card px-4 pb-4 pt-3" style={{ borderTop: 'var(--divider)' }}>
            <div className="flex items-baseline justify-between gap-4">
              <span className="font-bold">{t(shipping?.pricePen != null ? 'summary.totalWithShipping' : 'summary.total')}</span>
              <span className="whitespace-nowrap font-mono text-xl font-bold">
                <span className="notranslate" translate="no">{options.currency === 'USD' ? totalText(totals.total, totals.surcharge.fixedUsd) : money(totals.total)}</span>
                {options.currency !== 'USD' && totals.surcharge.fixedUsd > 0 && <span className="text-sm"> + ${totals.surcharge.fixedUsd} USD</span>}
              </span>
            </div>
            {online ? (
              <>
                <button
                  type="button"
                  onClick={startPayment}
                  disabled={!ready || pay.phase === 'creating'}
                  aria-busy={pay.phase === 'creating'}
                  className="vv-btn vv-btn-primary w-full text-base"
                  data-testid="izipay-pay"
                >
                  {pay.phase === 'creating' ? t('izipay.creating') : t('izipay.pay', { amount: options.currency === 'USD' ? totalText(totals.total, 0) : money(totals.total) })}
                </button>
                {!ready && <p className="text-sm text-muted">{t('cart.missing', { list: missing.join(', ') })}</p>}
                {pay.error && <p role="alert" className="text-sm font-bold">{pay.error}</p>}
              </>
            ) : ready ? (
              <a
                href={waLink(message)}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => { saveAddressIfAsked(); setSent(true) }}
                className="vv-btn vv-btn-primary w-full text-base"
              >
                <IconWhatsApp /> {t('cart.send')}
              </a>
            ) : (
              <>
                <button type="button" disabled className="vv-btn vv-btn-primary w-full text-base">
                  <IconWhatsApp /> {t('cart.send')}
                </button>
                <p className="text-sm text-muted">{t('cart.missing', { list: missing.join(', ') })}</p>
              </>
            )}
          </footer>
        )}
      </div>
    </div>
  )
}
