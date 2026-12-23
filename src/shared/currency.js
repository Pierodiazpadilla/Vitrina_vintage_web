// Moneda mostrada (PEN / USD) con tipo de cambio fijo de store_settings. Los precios se guardan y calculan
// siempre en soles; la conversión es solo al mostrarlos (redondeo a 2 decimales).
import { round2 } from './pricing.js'

export const CURRENCIES = ['PEN', 'USD']
export const DEFAULT_CURRENCY = 'PEN'
/** Mismo default que la columna store_settings.usd_exchange_rate. */
export const DEFAULT_USD_RATE = 3.75
/** numeric(10,4): hasta 999999.9999. */
export const RATE_MAX = 999999.9999

export const isCurrency = (c) => CURRENCIES.includes(c)

export function isValidRate(rate) {
  const n = typeof rate === 'number' ? rate : Number(rate)
  return typeof rate !== 'boolean' && rate !== '' && rate != null && Number.isFinite(n) && n > 0 && n <= RATE_MAX
}

/**
 * Valida lo que escribe el admin ("3.75" o "3,75"). Devuelve el valor con 4 decimales o un error en español.
 * @returns {{ ok: true, value: number } | { ok: false, error: string }}
 */
export function parseRate(input) {
  const raw = String(input ?? '').trim().replace(',', '.')
  if (!raw) return { ok: false, error: 'Escribe el tipo de cambio.' }
  if (!/^\d+(\.\d+)?$/.test(raw)) return { ok: false, error: 'Usa solo números, por ejemplo 3.75.' }
  const value = Math.round(Number(raw) * 10000) / 10000
  if (!(value > 0)) return { ok: false, error: 'El tipo de cambio debe ser mayor que 0.' }
  if (value > RATE_MAX) return { ok: false, error: 'El tipo de cambio es demasiado alto.' }
  return { ok: true, value }
}

/** Un tipo de cambio que no se pueda usar cae al default (la tienda nunca muestra precios rotos). */
export const safeRate = (rate) => (isValidRate(rate) ? Number(rate) : DEFAULT_USD_RATE)

/** Soles → dólares, 2 decimales. */
export const toUsd = (pen, rate = DEFAULT_USD_RATE) => round2(Number(pen) / safeRate(rate))

/**
 * Soles → dólares enteros, siempre hacia arriba (mínimos de compra: nunca promete menos de lo exigido).
 * toFixed(6) quita el ruido de punto flotante para que una división exacta no suba un dólar de más.
 */
export const toUsdCeil = (pen, rate = DEFAULT_USD_RATE) => Math.ceil(Number((Number(pen) / safeRate(rate)).toFixed(6)))

/** Dólares → soles (para los filtros de precio, que se guardan en soles). */
export const fromUsd = (usd, rate = DEFAULT_USD_RATE) => round2(Number(usd) * safeRate(rate))

export const formatPen = (n) => `S/ ${round2(Number(n)).toFixed(2)}`
export const formatUsd = (n) => `$ ${round2(Number(n)).toFixed(2)} USD`

/** Monto en soles → texto en la moneda elegida. */
export function formatMoney(pen, { currency = DEFAULT_CURRENCY, rate = DEFAULT_USD_RATE } = {}) {
  return currency === 'USD' ? formatUsd(toUsd(pen, rate)) : formatPen(pen)
}

/** Valor en la moneda elegida (sin formato), p. ej. para el campo de precio mínimo. */
export const toDisplayAmount = (pen, { currency = DEFAULT_CURRENCY, rate } = {}) =>
  currency === 'USD' ? toUsd(pen, rate) : pen

export const fromDisplayAmount = (value, { currency = DEFAULT_CURRENCY, rate } = {}) =>
  currency === 'USD' ? fromUsd(value, rate) : value

/**
 * Total con la comisión fija en dólares de PayPal: en soles "S/ 100.00 + $10 USD";
 * en dólares se suma en una sola cifra.
 */
export function formatTotal(pen, fixedUsd = 0, { currency = DEFAULT_CURRENCY, rate } = {}) {
  if (currency === 'USD') return formatUsd(toUsd(pen, rate) + (Number(fixedUsd) || 0))
  return `${formatPen(pen)}${fixedUsd ? ` + $${fixedUsd} USD` : ''}`
}

/** Ejemplo en vivo del admin: "S/ 100.00 = $ 26.67 USD". */
export const rateExample = (rate, pen = 100) => `${formatPen(pen)} = ${formatUsd(toUsd(pen, rate))}`
