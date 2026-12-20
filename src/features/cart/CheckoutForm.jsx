import { Fragment, useId } from 'react'
import { Link } from 'react-router-dom'
import {
  COUNTRIES,
  LOCATIONS,
  agencyModesFor,
  IZIPAY_PAYMENT_ID,
  deliveryOptionsFor,
  paymentMethodsFor,
  deliveryById,
  checkoutProblems,
  isOnlinePayment,
  shippingFieldsFor,
  usesLimaDistrict,
  withLimaDistrict,
  NAME_MAX,
  CITY_MAX,
  EMAIL_MAX,
  PHONE_MAX,
  SHIPPING_FIELD_MAX,
} from '../../shared/checkoutRules.js'
import { DELIVERY_KEYS, addressToCheckout } from '../../shared/addresses.js'
import { DOCUMENT_FIELDS, cleanDocument } from '../../shared/document.js'
import { LIMA_PROVINCES } from '../../shared/limaCallao.js'
import { translator } from '../../shared/i18n/index.js'
import { countryLabel, deliveryLabel, deliveryNote, locationLabel, paymentLabel, paymentNote } from '../../shared/labels.js'
import { OTHER_COUNTRY, dhlCountryOptions, formatKg } from '../../shared/dhl.js'
import { WHATSAPP_DISPLAY } from '../../shared/contact.js'
import { IZIPAY_FEE_PCT } from '../../shared/orderTotals.js'
import { useLocale } from '../../lib/locale.jsx'
import DistrictPicker from './DistrictPicker.jsx'
import DocumentFields from './DocumentFields.jsx'
import YapeBox from './YapeBox.jsx'

export { NAME_MAX, CITY_MAX }

export const INITIAL_CHECKOUT = {
  location: 'lima',
  country: '',
  deliveryId: 'punto-lima',
  pickupPoint: '',
  paymentId: IZIPAY_PAYMENT_ID,
  name: '',
  email: '',
  phone: '',
  province: '', // solo Lima y Callao; su distrito va en city y la calle en address
  city: '',
  address: '',
  addressNumber: '',
  addressUnit: '',
  reference: '',
  postalCode: '',
  docId: '',
  agencyMode: 'agencia',
  agency: '',
  documentType: '',
  documentTypeOther: '',
  documentNumber: '',
  acceptedPolicies: false,
  // valores que vinieron de la cuenta (customer_profiles) y aún no se editaron: se limpian al cerrar sesión
  prefilled: {},
}

const oneLine = (s, max) => String(s ?? '').replace(/\s+/g, ' ').slice(0, max)

/** Datos de contacto que se precargan desde la cuenta del cliente. */
export const PROFILE_FIELDS = ['name', 'email', 'phone', ...DOCUMENT_FIELDS]

/** Nombre, correo, celular y documento de la cuenta: customer_profiles primero, luego los datos de la sesión. */
export function profileValues(user, profile) {
  return {
    name: oneLine(profile?.full_name || user?.user_metadata?.full_name || '', NAME_MAX).trim(),
    email: String(profile?.email || user?.email || '').trim().slice(0, EMAIL_MAX),
    phone: String(profile?.phone || '').replace(/[^\d+\s()-]/g, '').trim().slice(0, PHONE_MAX + 6),
    ...cleanDocument({
      documentType: profile?.document_type,
      documentTypeOther: profile?.document_type_other,
      documentNumber: profile?.document_number,
    }),
  }
}

/** Precarga solo los campos vacíos (nunca pisa lo que el comprador escribió) y recuerda qué se precargó. */
export function applyProfile(state, values) {
  const patch = {}
  // el documento va completo: nunca se mezcla el tipo guardado con un número escrito a mano
  const ownDocument = DOCUMENT_FIELDS.some((k) => String(state[k] ?? '').trim())
  for (const key of PROFILE_FIELDS) {
    if (ownDocument && DOCUMENT_FIELDS.includes(key)) continue
    if (values?.[key] && !String(state[key] ?? '').trim()) patch[key] = values[key]
  }
  if (!Object.keys(patch).length) return state
  return { ...state, ...patch, prefilled: { ...state.prefilled, ...patch } }
}

/** Al cerrar sesión: borra lo precargado que el comprador no cambió. */
export function clearProfile(state) {
  const prefilled = state.prefilled ?? {}
  const keys = Object.keys(prefilled)
  if (!keys.length) return state
  const next = { ...state, prefilled: {} }
  for (const key of keys) if (state[key] === prefilled[key]) next[key] = ''
  return next
}

const pickDelivery = (state) => Object.fromEntries(DELIVERY_KEYS.map((k) => [k, state[k] ?? '']))

/** ¿La entrega sigue como al abrir por primera vez? Solo entonces se precarga la dirección predeterminada. */
export const isDeliveryEmpty = (state) => DELIVERY_KEYS.every((k) => (state[k] ?? '') === INITIAL_CHECKOUT[k])

/** Llena la entrega con una dirección guardada y recuerda de qué cuenta salió (para limpiarla al cerrar sesión). */
export function applyAddress(state, row, owner) {
  const next = updateCheckout(state, addressToCheckout(row))
  return { ...next, addressFill: { owner, values: pickDelivery(next) } }
}

/** Al cerrar sesión: borra lo que vino de la libreta y el comprador no cambió. */
export function clearAddress(state) {
  if (!state.addressFill) return state
  const { addressFill, ...rest } = state
  const untouched = (k) => (rest[k] ?? '') === addressFill.values[k]
  if (DELIVERY_KEYS.every(untouched)) return updateCheckout(rest, pickDelivery(INITIAL_CHECKOUT))
  const patch = {}
  for (const k of ['pickupPoint', 'province', 'city', 'address', 'addressNumber', 'addressUnit', 'reference', 'postalCode', 'docId', 'agency']) if (untouched(k)) patch[k] = ''
  return updateCheckout(rest, { city: rest.city, ...patch })
}

/** Aplica un cambio y mantiene entrega/pago coherentes con la ubicación (políticas §4–§5). Izipay por defecto. */
export function updateCheckout(state, patch) {
  let next = { ...state, ...patch }
  // otra provincia = otra lista de distritos
  if ('province' in patch && !('city' in patch) && patch.province !== state.province) next.city = ''
  const deliveries = deliveryOptionsFor(next.location)
  if (!deliveries.some((d) => d.id === next.deliveryId)) next.deliveryId = deliveries[0]?.id ?? ''
  if (next.deliveryId !== 'punto-lima') next.pickupPoint = ''
  if (next.location !== 'extranjero') next.country = ''
  // Shalom solo entrega en agencia: si venía "a domicilio" (de Olva o de un borrador guardado), vuelve a agencia
  if (!agencyModesFor(next.deliveryId).includes(next.agencyMode)) next.agencyMode = 'agencia'
  next = withLimaDistrict(next)
  const payments = paymentMethodsFor(next.location, next.deliveryId)
  if (!payments.some((m) => m.id === next.paymentId)) next.paymentId = IZIPAY_PAYMENT_ID
  // lo que el comprador edita deja de contar como precargado
  const prefilled = { ...(state.prefilled ?? {}) }
  for (const key of PROFILE_FIELDS) if (key in patch && patch[key] !== prefilled[key]) delete prefilled[key]
  next.prefilled = prefilled
  return next
}

/** Lo que falta para poder enviar o pagar (vacío = listo). `t` traduce (por defecto español). */
export function missingFields(state, t = translator('es')) {
  return checkoutProblems(state).map((key) => t(key))
}

function Option({ name, checked, onChange, title, detail, notice = null, badge = null }) {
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
        {notice && <span className="block text-sm font-bold">{notice}</span>}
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

function Field({ label, help, helpId, className = 'vv-input', ...input }) {
  return (
    <div>
      <label className="block">
        <span className="mb-1 block text-sm font-bold">{label}</span>
        <input aria-describedby={help ? helpId : undefined} className={className} {...input} />
      </label>
      {help && <p id={helpId} className="mt-1 text-sm text-muted">{help}</p>}
    </div>
  )
}

/** Orden de los datos de envío en el formulario (los opcionales van junto a su grupo). */
const SHIPPING_ORDER = ['province', 'city', 'address', 'addressNumber', 'addressUnit', 'agency', 'postalCode', 'reference', 'docId']

/** Etiqueta, autocompletado y teclado de cada dato de envío según el destino. */
function shippingFieldProps(key, location, t) {
  switch (key) {
    case 'city':
      if (location === 'lima') return { label: t('checkout.district'), autoComplete: 'address-level3' }
      if (location === 'provincias') return { label: t('checkout.region'), autoComplete: 'address-level1', placeholder: t('checkout.regionPlaceholder') }
      return { label: t('checkout.cityState'), autoComplete: 'address-level2' }
    case 'address':
      if (location === 'lima') return { label: t('checkout.street'), autoComplete: 'address-line1', placeholder: t('checkout.streetPlaceholder') }
      return location === 'extranjero'
        ? { label: t('checkout.addressFull'), autoComplete: 'street-address' }
        : { label: t('checkout.address'), autoComplete: 'street-address', placeholder: t('checkout.addressPlaceholder') }
    case 'addressNumber':
      return { label: t('checkout.addressNumber'), autoComplete: 'off', placeholder: t('checkout.addressNumberPlaceholder') }
    case 'addressUnit':
      return { label: t('checkout.addressUnit'), autoComplete: 'address-line2' }
    case 'reference':
      return { label: t('checkout.reference') }
    case 'agency':
      return { label: t('checkout.agency'), placeholder: t(location === 'lima' ? 'checkout.agencyPlaceholderLima' : 'checkout.agencyPlaceholder') }
    case 'postalCode':
      return { label: t('checkout.postalCode'), autoComplete: 'postal-code', className: 'vv-input font-mono' }
    case 'docId':
      return { label: t('checkout.docId'), inputMode: 'text', autoComplete: 'off', className: 'vv-input font-mono', help: t('checkout.docIdHelp') }
    default:
      return { label: key }
  }
}

/** Texto de ayuda bajo el país: peso estimado, carga pesada o "a cotizar" (el desglose de la tarifa vive en /admin). */
export function dhlHelpText(t, shipping, country) {
  if (shipping?.exceedsMaxWeight) return t('dhl.heavy', { weight: formatKg(shipping.totalWeightKg) })
  if (shipping) return t('dhl.estimate', { weight: formatKg(shipping.totalWeightKg) })
  return t(country === OTHER_COUNTRY ? 'dhl.quote' : 'dhl.choose')
}

/**
 * ¿Dónde recibes? + Entrega: los mismos campos y reglas en el carrito y en la libreta de /cuenta.
 * `quoted`: muestra la ayuda del envío DHL (solo tiene sentido con productos en la lista).
 */
export function DeliveryFields({ value, onChange, rates = [], shipping = null, quoted = true }) {
  const id = useId()
  const { t, lang } = useLocale()
  // Sin tarifas cargadas se ofrecen todos los países con el envío a cotizar.
  const countries = rates.length
    ? dhlCountryOptions(rates, lang)
    : COUNTRIES.map((c) => ({ code: c.code, name: countryLabel(t, c.code), zone: null }))
  const set = (patch) => onChange(updateCheckout(value, patch))
  const deliveries = deliveryOptionsFor(value.location)
  const delivery = deliveryById(value.deliveryId)
  const fields = shippingFieldsFor(value)
  const agencyModes = fields.required.includes('agencyMode') ? agencyModesFor(value.deliveryId) : []
  const shippingKeys = SHIPPING_ORDER.filter((k) => fields.required.includes(k) || fields.optional.includes(k))
  const pickDistrict = usesLimaDistrict(value)
  const showQuote = quoted && rates.length > 0
  return (
    <>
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
            <select aria-describedby={showQuote ? `${id}-dhl-help` : undefined} value={value.country} onChange={(e) => set({ country: e.target.value })} className="vv-input">
              <option value="">{t('checkout.chooseCountry')}</option>
              {countries.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name ?? t('dhl.otherCountry')}
                </option>
              ))}
            </select>
          </label>
            {showQuote && (
              <span
                id={`${id}-dhl-help`}
                className={`mt-1 block text-sm ${shipping?.exceedsMaxWeight ? 'font-bold' : 'text-muted'}`}
                aria-live="polite"
                data-testid="dhl-help"
              >
                {dhlHelpText(t, shipping, value.country)}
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
        {value.deliveryId === 'motorizado-propio' && (
          <p className="pt-1 text-sm text-muted" data-testid="no-address-note">{t('checkout.noAddress')}</p>
        )}
        {agencyModes.length > 1 && (
          <div className="space-y-2 pt-1" role="radiogroup" aria-label={t('checkout.agencyMode')}>
            <p className="text-sm font-bold">{t('checkout.agencyMode')}</p>
            <div className="grid grid-cols-2 gap-2">
              {agencyModes.map((mode) => (
                <Option
                  key={mode}
                  name={`${id}-mode`}
                  checked={value.agencyMode === mode}
                  onChange={() => set({ agencyMode: mode })}
                  title={t(`checkout.mode.${mode}`)}
                />
              ))}
            </div>
          </div>
        )}
        {shippingKeys.length > 0 && (
          <div className="space-y-3 pt-1" data-testid="shipping-fields">
            {shippingKeys.map((key) => {
              if (key === 'province') {
                return (
                  <label key={key} className="block">
                    <span className="mb-1 block text-sm font-bold">{t('checkout.province')}</span>
                    <select name="province" className="vv-input" value={value.province} onChange={(e) => set({ province: e.target.value })}>
                      <option value="">{t('checkout.chooseProvince')}</option>
                      {LIMA_PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </label>
                )
              }
              if (key === 'city' && pickDistrict) {
                return <DistrictPicker key={key} province={value.province} value={value.city} onChange={(city) => set({ city })} />
              }
              const { help, ...props } = shippingFieldProps(key, value.location, t)
              const max = SHIPPING_FIELD_MAX[key]
              return (
                <Field
                  key={key}
                  {...props}
                  help={help}
                  helpId={`${id}-${key}-help`}
                  type="text"
                  name={key}
                  maxLength={max}
                  value={value[key] ?? ''}
                  onChange={(e) => set({ [key]: key === 'docId' ? e.target.value.replace(/[^\dA-Za-z]/g, '').toUpperCase().slice(0, max) : oneLine(e.target.value, max) })}
                />
              )
            })}
          </div>
        )}
      </Step>
    </>
  )
}

/**
 * `shipping`: el envío DHL ya calculado por el panel (dhlQuote), para no repetir el cálculo aquí.
 * `afterDelivery`: contenido tras los datos de entrega (guardar en la libreta).
 */
export default function CheckoutForm({ value, onChange, hasPreorder, rates = [], shipping = null, afterDelivery = null }) {
  const id = useId()
  const { t } = useLocale()
  const set = (patch) => onChange(updateCheckout(value, patch))
  const payments = paymentMethodsFor(value.location, value.deliveryId)
  const online = payments.filter((m) => m.online)
  const manual = payments.filter((m) => !m.online)
  const isOnline = isOnlinePayment(value.paymentId)
  return (
    <div className="space-y-6">
      <DeliveryFields value={value} onChange={onChange} rates={rates} shipping={shipping} />
      {afterDelivery}

      <Step title={t('checkout.yourData')}>
        <Field
          label={t('checkout.name')}
          type="text"
          autoComplete="name"
          maxLength={NAME_MAX}
          value={value.name}
          onChange={(e) => set({ name: oneLine(e.target.value, NAME_MAX) })}
        />
        <Field
          label={t('checkout.phone')}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          maxLength={PHONE_MAX + 6}
          value={value.phone}
          onChange={(e) => set({ phone: e.target.value.replace(/[^\d+\s()-]/g, '').slice(0, PHONE_MAX + 6) })}
          placeholder="+51 999 999 999"
          className="vv-input font-mono"
        />
        <Field
          label={isOnline ? t('checkout.email') : `${t('checkout.email')} ${t('checkout.optional')}`}
          type="email"
          inputMode="email"
          autoComplete="email"
          maxLength={EMAIL_MAX}
          value={value.email}
          onChange={(e) => set({ email: e.target.value.trim().slice(0, EMAIL_MAX) })}
          help={isOnline ? t('checkout.emailHelp') : null}
          helpId={`${id}-email-help`}
        />
        {value.location === 'extranjero' && <DocumentFields value={value} onChange={set} />}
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
            notice={m.id === IZIPAY_PAYMENT_ID ? t('izipay.feeNote', { pct: IZIPAY_FEE_PCT }) : null}
            badge={t('izipay.badge')}
          />
        ))}
        {isOnline && shipping?.exceedsMaxWeight && (
          <p className="text-sm font-bold" role="note" data-testid="izipay-heavy-note">{t('izipay.heavy')}</p>
        )}
        {isOnline && value.deliveryId !== 'punto-lima' && !shipping && (
          <p className="text-sm text-muted" data-testid="izipay-shipping-note">{t('izipay.shippingApart')}</p>
        )}
        {manual.length > 0 && (
          <div className="space-y-2 pt-2" role="group" aria-labelledby={`${id}-manual`} data-testid="manual-payments">
            <p id={`${id}-manual`} className="pt-3 text-sm font-bold" style={{ borderTop: 'var(--border-hard)' }}>
              {t('checkout.manualTitle', { phone: WHATSAPP_DISPLAY })}
            </p>
            {manual.map((m) => (
              <Fragment key={m.id}>
                <Option
                  name={`${id}-pay`}
                  checked={value.paymentId === m.id}
                  onChange={() => set({ paymentId: m.id })}
                  title={paymentLabel(t, m)}
                  detail={paymentNote(t, m)}
                />
                {m.id === 'yape-plin' && value.paymentId === m.id && <YapeBox />}
              </Fragment>
            ))}
            <div aria-live="polite">
              {Boolean(value.paymentId) && !isOnline && (
                <p className="rounded-brand bg-[var(--color-navy-tint)] p-3 text-sm" data-testid="manual-notice">
                  {t('checkout.manualNotice', { phone: WHATSAPP_DISPLAY })}
                </p>
              )}
            </div>
          </div>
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
