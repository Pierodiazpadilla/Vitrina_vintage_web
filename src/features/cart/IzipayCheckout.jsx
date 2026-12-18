// Formulario embebido de Izipay (Krypton, solo tarjeta) dentro de "Mis colecciones".
// El pago solo cuenta como hecho cuando izipay-webhook verifica la firma y confirma el pedido en la base.
import { useEffect, useRef, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { formatPen, formatUsd } from '../../shared/currency.js'
import { buildPaidMessage, waLink } from '../../shared/whatsapp.js'
import { RESERVATION_MINUTES } from '../../shared/izipay.js'
import { IconWhatsApp } from '../layout/icons.jsx'
import { loadKrypton, verifyIzipayPayment } from './izipayClient.js'

export const chargedLabel = (amount, currency) => (currency === 'USD' ? formatUsd(amount) : formatPen(amount))

export const IZIPAY_HOST_ID = 'izipay-form-host'

/**
 * Formulario embebido de Krypton V4 (tema clásico). Se inserta como HTML fijo: React nunca toca estos nodos,
 * así Krypton puede meter sus iframes en .kr-pan / .kr-expiry / .kr-security-code sin que un render los borre.
 */
export const EMBEDDED_FORM_HTML =
  '<div class="kr-embedded">' +
  '<div class="kr-pan"></div>' +
  '<div class="kr-expiry"></div>' +
  '<div class="kr-security-code"></div>' +
  '<button type="button" class="kr-payment-button"></button>' +
  '<div class="kr-form-error"></div>' +
  '</div>'
const EMBEDDED = { __html: EMBEDDED_FORM_HTML }

// Una sola cola para montar y desmontar: en desarrollo React.StrictMode monta → desmonta → monta, y dos
// montajes a la vez sobre el único KR global dejaban el formulario vacío.
let queue = Promise.resolve()
const enqueue = (task) => {
  const next = queue.then(task)
  queue = next.catch(() => {})
  return next
}

/** Quita los formularios que KR tenga montados (si no hay ninguno, no pasa nada). */
async function removeForms() {
  try {
    await window.KR?.removeForms?.()
  } catch {
    /* no había formulario */
  }
}

/** Monta el formulario en #izipay-form-host: limpiar → configurar → handlers → adjuntar y mostrar. */
export async function mountKrypton(kr, { formToken, language, onSubmit, onError, isAlive = () => true }) {
  await kr.removeForms?.()
  if (!isAlive()) return false
  await kr.setFormConfig({ formToken, 'kr-language': language })
  if (!isAlive()) return false
  kr.onError(onError)
  kr.onSubmit(onSubmit)
  const selector = `#${IZIPAY_HOST_ID}`
  if (typeof kr.attachForm === 'function') {
    const attached = await kr.attachForm(selector)
    if (!isAlive()) return false
    const formId = attached?.result?.formId
    if (formId != null && typeof kr.showForm === 'function') await kr.showForm(formId)
  } else if (typeof kr.renderElements === 'function') {
    await kr.renderElements(selector)
  } else {
    throw new Error('KR.attachForm / KR.renderElements no disponibles')
  }
  return isAlive()
}

/**
 * @param {{ session: { formToken, orderCode, amountCharged, paymentFeePct?, currency }, onPaid: () => void, onBack: () => void }} props
 */
export default function IzipayCheckout({ session, onPaid, onBack }) {
  const { t, lang } = useLocale()
  const [phase, setPhase] = useState('loading') // loading | ready | verifying | error
  const [error, setError] = useState(null)
  const [detail, setDetail] = useState(null)
  const paidRef = useRef(onPaid)
  paidRef.current = onPaid
  const tRef = useRef(t)
  tRef.current = t

  useEffect(() => {
    let alive = true
    const isAlive = () => alive
    const tr = (...args) => tRef.current(...args)

    async function handleSubmit(paymentData) {
      if (!alive) return false
      setPhase('verifying')
      setError(null)
      try {
        const result = await verifyIzipayPayment(paymentData)
        if (!alive) return false
        if (result?.status === 'paid') paidRef.current()
        else {
          setPhase('ready')
          setError(tr('izipay.error.notPaid'))
        }
      } catch {
        if (alive) {
          setPhase('ready')
          setError(tr('izipay.error.verify'))
        }
      }
      return false // sin redirección: el comprobante se muestra aquí
    }

    function handleError(e) {
      if (!alive) return
      // los errores de la tarjeta los muestra Krypton en .kr-form-error; aquí, el texto de apoyo
      setError(e?.errorMessage ? String(e.errorMessage) : tr('izipay.error.payment'))
    }

    // el efecto corre después de pintar: #izipay-form-host ya está en el DOM
    enqueue(async () => {
      if (!alive) return
      const kr = await loadKrypton()
      if (!alive) return
      const mounted = await mountKrypton(kr, {
        formToken: session.formToken,
        language: lang === 'en' ? 'en-US' : 'es-PE',
        onSubmit: handleSubmit,
        onError: handleError,
        isAlive,
      })
      if (mounted) setPhase('ready')
    }).catch((e) => {
      if (!alive) return
      console.error('Izipay: no se pudo montar el formulario', e)
      setPhase('error')
      setError(tr(e?.code === 'sdk_error' || e?.code === 'not_configured' ? `izipay.error.${e.code}` : 'izipay.error.mount'))
      const message = e?.errorMessage ?? e?.message
      setDetail(message && message !== e?.code ? String(message) : null)
    })

    return () => {
      alive = false
      enqueue(removeForms)
    }
    // el formToken identifica el pago: un token nuevo vuelve a montar el formulario
  }, [session.formToken, lang])

  return (
    <section className="space-y-4" aria-labelledby="izipay-title" data-testid="izipay-checkout">
      <div className="vv-box p-3">
        <h3 id="izipay-title" className="font-title text-lg font-bold">{t('izipay.payTitle')}</h3>
        <p className="mt-1 text-sm">
          {t('izipay.orderLabel')}{' '}
          <span className="notranslate font-mono font-bold" translate="no" data-testid="izipay-order-code">{session.orderCode}</span>
        </p>
        <p className="mt-1 flex items-baseline justify-between gap-3">
          <span className="font-bold">{t('izipay.toPay')}</span>
          <span className="notranslate font-mono text-xl font-bold" translate="no">{chargedLabel(session.amountCharged, session.currency)}</span>
        </p>
        {/* lo dice el servidor: la nota solo sale si de verdad cobró la comisión */}
        {session.paymentFeePct > 0 && (
          <p className="text-sm text-muted" data-testid="izipay-fee-note">{t('izipay.includesFee', { pct: session.paymentFeePct })}</p>
        )}
        <p className="mt-1 text-sm text-muted">{t('izipay.reserved', { minutes: RESERVATION_MINUTES })}</p>
      </div>

      {phase === 'loading' && (
        <p className="text-center font-mono text-sm" role="status">
          <span aria-hidden="true">^ ^ </span>{t('izipay.loading')}
        </p>
      )}
      {phase === 'verifying' && (
        <p className="text-center font-mono text-sm" role="status">
          <span aria-hidden="true">^ ^ </span>{t('izipay.verifying')}
        </p>
      )}

      <div
        id={IZIPAY_HOST_ID}
        className="vv-izipay-host rounded-brand bg-card p-3"
        style={{ border: 'var(--border-hard)', display: phase === 'error' ? 'none' : undefined }}
        aria-busy={phase !== 'ready'}
        data-testid="izipay-form-host"
        dangerouslySetInnerHTML={EMBEDDED}
      />

      {error && (
        <div role="alert" className="rounded-brand bg-card p-3 text-sm" style={{ border: 'var(--border-hard)' }}>
          <p className="font-bold">{error}</p>
          {detail && <p className="mt-1 font-mono text-xs text-muted" data-testid="izipay-error-detail">{t('izipay.errorDetail', { message: detail })}</p>}
        </div>
      )}

      <button type="button" className="vv-btn vv-btn-ghost w-full" onClick={onBack} disabled={phase === 'verifying'}>
        {t('izipay.back')}
      </button>
    </section>
  )
}

/** Comprobante tras el pago confirmado. */
export function IzipayReceipt({ receipt, onClose }) {
  const { t, lang } = useLocale()
  const message = buildPaidMessage({ orderCode: receipt.orderCode, name: receipt.name }, { lang })
  return (
    <div className="py-4 text-center" data-testid="izipay-receipt">
      <p className="font-display text-4xl" aria-hidden="true">^ ^</p>
      <h3 className="mt-3 font-title text-xl font-bold">{t('izipay.paidTitle')}</h3>
      <p className="mt-1 text-muted">{t('izipay.paidText')}</p>
      <div className="vv-box mx-auto mt-4 max-w-xs p-3 text-left">
        <p className="text-sm font-bold">{t('izipay.orderLabel')}</p>
        <p className="notranslate font-mono text-2xl font-bold" translate="no" data-testid="receipt-code">{receipt.orderCode}</p>
        <hr className="vv-divider my-2" />
        <p className="flex items-baseline justify-between gap-3 text-sm">
          <span>{t('izipay.paidAmount')}</span>
          <span className="notranslate font-mono text-base font-bold" translate="no">{chargedLabel(receipt.amountCharged, receipt.currency)}</span>
        </p>
        {receipt.email && <p className="mt-1 text-sm text-muted">{t('izipay.receiptEmail', { email: receipt.email })}</p>}
      </div>
      <div className="mt-5 flex flex-col gap-2">
        <a href={waLink(message)} target="_blank" rel="noopener noreferrer" className="vv-btn vv-btn-primary">
          <IconWhatsApp /> {t('izipay.coordinate')}
        </a>
        <button type="button" className="vv-btn vv-btn-ghost" onClick={onClose}>{t('izipay.close')}</button>
      </div>
    </div>
  )
}
