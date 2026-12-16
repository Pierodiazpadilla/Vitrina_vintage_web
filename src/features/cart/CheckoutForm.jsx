import { useId } from 'react'
import { Link } from 'react-router-dom'
import {
  COUNTRIES,
  LOCATIONS,
  deliveryOptionsFor,
  paymentMethodsFor,
  deliveryById,
  checkoutProblems,
  isOnlinePayment,
  NAME_MAX,
  CITY_MAX,
  EMAIL_MAX,
  PHONE_MAX,
} from '../../shared/checkoutRules.js'
import { translator } from '../../shared/i18n/index.js'
import { countryLabel, deliveryLabel, deliveryNote, locationLabel, paymentLabel, paymentNote } from '../../shared/labels.js'
import { OTHER_COUNTRY, dhlCountryOptions, formatKg } from '../../shared/dhl.js'
import { useLocale } from '../../lib/locale.jsx'

export { NAME_MAX, CITY_MAX }

export const INITIAL_CHECKOUT = {
  location: 'lima',
  country: '',
  deliveryId: 'punto-lima',
  pickupPoint: '',
  paymentId: '',
  name: '',
  email: '',
  phone: '',
  city: '',
  acceptedPolicies: false,
}

const oneLine = (s, max) => s.replace(/\s+/g, ' ').slice(0, max)

/** Aplica un cambio y mantiene entrega/pago coherentes con la ubicación (políticas §4–§5). */
export function updateCheckout(state, patch) {
  const next = { ...state, ...patch }
  const deliveries = deliveryOptionsFor(next.location)
  if (!deliveries.some((d) => d.id === next.deliveryId)) next.deliveryId = deliveries[0]?.id ?? ''
  if (next.deliveryId !== 'punto-lima') next.pickupPoint = ''
  if (next.location !== 'extranjero') next.country = ''
  const payments = paymentMethodsFor(next.location, next.deliveryId)
  if (!payments.some((m) => m.id === next.paymentId)) next.paymentId = ''
  return next
}

/** Lo que falta para poder enviar o pagar (vacío = listo). `t` traduce (por defecto español). */
export function missingFields(state, t = translator('es')) {
  return checkoutProblems(state).map((key) => t(key))
}

function Option({ name, checked, onChange, title, detail, badge = null }) {
  return (
    <label
      className={`flex min-h-[48px] cursor-pointer items-start gap-3 rounded-brand p-3 ${checked ? 'bg-[var(--color-primary-tint)]' : 'bg-card'}`}
      style={{ border: 'var(--border-hard)', boxShadow: badge ? 'var(--shadow-hard-sm)' : undefined }}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-primary-dark)]" />
      <span>
        {badge && (
          <span className="vv-sticker vv-sticker-cyan mb-1 inline-block px-1.5 py-0.5 text-[11px]" style={{ transform: 'rotate(-2deg)' }} aria-hidden="true">
            {badge}
          </span>
        )}
        <span className="block font-bold">{title}</span>
        {detail && <span className="block text-sm text-muted">{detail}</span>}
      </span>
    </label>
  )
}

function Step({ title, children }) {
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 font-title text-base font-bold">{title}</legend>
      {children}
    </fieldset>
  )
}

/** Texto de ayuda bajo el país: peso estimado, tramo y costo, carga pesada o "a cotizar". */
export function dhlHelpText(t, money, shipping, country) {
  if (shipping?.exceedsMaxWeight) return t('dhl.heavy', { weight: formatKg(shipping.totalWeightKg) })
  if (shipping) {
    return t('dhl.estimate', {
      weight: formatKg(shipping.totalWeightKg),
      billed: formatKg(shipping.billedWeightKg, 1),
      amount: money(shipping.pricePen),
    })
  }
  return t(country === OTHER_COUNTRY ? 'dhl.quote' : 'dhl.choose')
}

/** `shipping`: el envío DHL ya calculado por el panel (dhlQuote), para no repetir el cálculo aquí. */
export default function CheckoutForm({ value, onChange, hasPreorder, rates = [], shipping = null }) {
  const id = useId()
  const { t, money, lang } = useLocale()
  // Sin tarifas cargadas se ofrecen todos los países con el envío a cotizar.
  const countries = rates.length
    ? dhlCountryOptions(rates, lang)
    : COUNTRIES.map((c) => ({ code: c.code, name: countryLabel(t, c.code), zone: null }))
  const set = (patch) => onChange(updateCheckout(value, patch))
  const deliveries = deliveryOptionsFor(value.location)
  const payments = paymentMethodsFor(value.location, value.deliveryId)
  const delivery = deliveryById(value.deliveryId)
  const cityLabel = value.location === 'lima' ? t('checkout.district') : t('checkout.city')
  const online = payments.filter((m) => m.online)
  const coordinated = payments.filter((m) => !m.online)
  const isOnline = isOnlinePayment(value.paymentId)

  return (
    <div className="space-y-6">
      <Step title={t('checkout.where')}>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('checkout.location')}>
          {LOCATIONS.map((loc) => {
            const checked = value.location === loc
            return (
              <label
                key={loc}
                className={`flex min-h-[48px] cursor-pointer items-center justify-center rounded-brand px-2 text-center text-sm font-bold ${
                  checked ? 'bg-navy text-card' : 'bg-card'
                } has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-[var(--color-primary)]`}
                style={{ border: 'var(--border-hard)' }}
              >
                <input type="radio" name={`${id}-loc`} checked={checked} onChange={() => set({ location: loc })} className="sr-only" />
                {locationLabel(t, loc)}
              </label>
            )
          })}
        </div>
        {value.location === 'extranjero' && (
          <div className="pt-2">
          <label className="block">
            <span className="mb-1 block text-sm font-bold">{t('checkout.country')}</span>
            <select aria-describedby={rates.length ? `${id}-dhl-help` : undefined} value={value.country} onChange={(e) => set({ country: e.target.value })} className="vv-input">
              <option value="">{t('checkout.chooseCountry')}</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name ?? t('dhl.otherCountry')}{c.zone ? ` — ${t('dhl.zoneShort', { zone: c.zone })}` : ''}
                </option>
              ))}
            </select>
          </label>
            {rates.length > 0 && (
              <span
                id={`${id}-dhl-help`}
                className={`mt-1 block text-sm ${shipping?.exceedsMaxWeight ? 'font-bold' : 'text-muted'}`}
                aria-live="polite"
                data-testid="dhl-help"
              >
                {dhlHelpText(t, money, shipping, value.country)}
              </span>
            )}
          </div>
        )}
      </Step>

      <Step title={t('checkout.delivery')}>
        {deliveries.map((d) => (
          <Option
            key={d.id}
            name={`${id}-del`}
            checked={value.deliveryId === d.id}
            onChange={() => set({ deliveryId: d.id })}
            title={d.id === 'punto-lima' ? t('checkout.freePoint') : deliveryLabel(t, d)}
            detail={d.id === 'dhl' && rates.length ? t('dhl.note') : deliveryNote(t, d)}
          />
        ))}
        {delivery?.pickupPoints && (
          <div className="pt-1">
            <label className="block">
              <span className="mb-1 block text-sm font-bold">{t('checkout.pickup')}</span>
              <select
                value={value.pickupPoint}
                onChange={(e) => set({ pickupPoint: e.target.value })}
                aria-describedby={`${id}-pickup-help`}
                className="vv-input"
              >
                <option value="">{t('checkout.choosePickup')}</option>
                {delivery.pickupPoints.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </label>
            <p id={`${id}-pickup-help`} className="mt-1 text-sm text-muted">{t('checkout.pickupHelp')}</p>
          </div>
        )}
      </Step>

      <Step title={t('checkout.payment')}>
        {online.map((m) => (
          <Option
            key={m.id}
            name={`${id}-pay`}
            checked={value.paymentId === m.id}
            onChange={() => set({ paymentId: m.id })}
            title={paymentLabel(t, m)}
            detail={paymentNote(t, m)}
            badge={t('izipay.badge')}
          />
        ))}
        {isOnline && shipping?.exceedsMaxWeight && (
          <p className="text-sm font-bold" role="note" data-testid="izipay-heavy-note">{t('izipay.heavy')}</p>
        )}
        {isOnline && value.deliveryId !== 'punto-lima' && !shipping && (
          <p className="text-sm text-muted" data-testid="izipay-shipping-note">{t('izipay.shippingApart')}</p>
        )}
        {coordinated.length > 0 && (
          <p className="pt-2 text-sm font-bold text-muted">{t('checkout.orWhatsApp')}</p>
        )}
        {coordinated.map((m) => (
          <Option
            key={m.id}
            name={`${id}-pay`}
            checked={value.paymentId === m.id}
            onChange={() => set({ paymentId: m.id })}
            title={paymentLabel(t, m)}
            detail={paymentNote(t, m)}
          />
        ))}
      </Step>

      <Step title={t('checkout.yourData')}>
        <label className="block">
          <span className="mb-1 block text-sm font-bold">{t('checkout.name')}</span>
          <input
            type="text"
            autoComplete="name"
            maxLength={NAME_MAX}
            value={value.name}
            onChange={(e) => set({ name: oneLine(e.target.value, NAME_MAX) })}
            className="vv-input"
          />
        </label>
        {isOnline && (
          <>
            <label className="block">
              <span className="mb-1 block text-sm font-bold">{t('checkout.email')}</span>
              <input
                type="email"
                inputMode="email"
                autoComplete="email"
                maxLength={EMAIL_MAX}
                value={value.email}
                onChange={(e) => set({ email: e.target.value.trim().slice(0, EMAIL_MAX) })}
                aria-describedby={`${id}-email-help`}
                className="vv-input"
              />
            </label>
            <p id={`${id}-email-help`} className="-mt-1 text-sm text-muted">{t('checkout.emailHelp')}</p>
            <label className="block">
              <span className="mb-1 block text-sm font-bold">{t('checkout.phone')}</span>
              <input
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maxLength={PHONE_MAX + 6}
                value={value.phone}
                onChange={(e) => set({ phone: e.target.value.replace(/[^\d+\s()-]/g, '').slice(0, PHONE_MAX + 6) })}
                placeholder="+51 999 999 999"
                className="vv-input font-mono"
              />
            </label>
          </>
        )}
        {value.deliveryId !== 'punto-lima' && (
          <label className="block">
            <span className="mb-1 block text-sm font-bold">{cityLabel}</span>
            <input
              type="text"
              autoComplete={value.location === 'lima' ? 'address-level3' : 'address-level2'}
              maxLength={CITY_MAX}
              value={value.city}
              onChange={(e) => set({ city: oneLine(e.target.value, CITY_MAX) })}
              className="vv-input"
            />
          </label>
        )}
      </Step>

      {hasPreorder && (
        <div className="rounded-brand bg-[var(--color-navy-tint)] p-3 text-sm leading-relaxed" data-testid="preorder-policy">
          <strong>{t('checkout.preorderStrong')}</strong> {t('checkout.preorderText')}
        </div>
      )}

      <label className="flex cursor-pointer items-start gap-3 text-[15px]">
        <input
          type="checkbox"
          checked={value.acceptedPolicies}
          onChange={(e) => set({ acceptedPolicies: e.target.checked })}
          className="mt-0.5 h-6 w-6 shrink-0 accent-[var(--color-primary-dark)]"
        />
        <span>
          {t('checkout.accept1')}{' '}
          <Link to="/politicas" target="_blank" className="font-bold text-primary-dark underline">
            {t('checkout.acceptLink')}
          </Link>{' '}
          {t('checkout.accept2')}
        </span>
      </label>
    </div>
  )
}
