// Teléfono con país: se guarda como un solo texto ("+51 999 111 222") en customer_profiles.phone.

export const PHONE_OTHER = 'OTRO'

/** Código de país → prefijo. Perú primero; el resto son los destinos de envío (countries.js). */
export const DIAL_CODES = {
  PE: '51', AR: '54', BO: '591', BR: '55', CA: '1', CL: '56', CO: '57', CR: '506', CU: '53', DE: '49', DO: '1', EC: '593',
  ES: '34', FR: '33', GB: '44', GT: '502', HN: '504', IT: '39', JP: '81', MX: '52', NI: '505', PA: '507', PR: '1', PY: '595',
  SV: '503', US: '1', UY: '598', VE: '58',
}

/** El +1 lo comparten varios países: se distinguen por el código de área. */
const NANP = [['DO', /^(809|829|849)/], ['PR', /^(787|939)/]]

const cleanNumber = (s) => String(s ?? '').replace(/[^\d\s()-]/g, '').replace(/\s+/g, ' ').trim()

/**
 * Texto guardado → { country, number }. Un celular peruano sin prefijo (9 dígitos que empiezan con 9) es de Perú;
 * lo que no se reconoce queda como "Otro" con el número tal cual, para no inventarle un país.
 */
export function parsePhone(phone, fallback = 'PE') {
  const raw = String(phone ?? '').trim()
  if (!raw) return { country: fallback, number: '' }
  const digits = raw.replace(/\D/g, '')
  if (!raw.startsWith('+')) {
    return /^9\d{8}$/.test(digits) ? { country: 'PE', number: cleanNumber(raw) } : { country: PHONE_OTHER, number: raw }
  }
  const dial = [3, 2, 1].map((n) => digits.slice(0, n)).find((d) => Object.values(DIAL_CODES).includes(d))
  if (!dial) return { country: PHONE_OTHER, number: raw }
  // quita el prefijo respetando los espacios del resto
  let left = dial.length
  let i = 0
  while (left > 0) if (/\d/.test(raw[i++])) left -= 1
  const number = cleanNumber(raw.slice(i))
  if (dial !== '1') return { country: Object.keys(DIAL_CODES).find((c) => DIAL_CODES[c] === dial), number }
  return { country: NANP.find(([, re]) => re.test(number.replace(/\D/g, '')))?.[0] ?? 'US', number }
}

/** { country, number } → "+51 999 111 222"; vacío si no hay número. "Otro" se guarda como se escribió. */
export function composePhone({ country, number }) {
  const raw = String(number ?? '').trim()
  if (!raw) return ''
  const dial = DIAL_CODES[country]
  return dial ? `+${dial} ${cleanNumber(raw)}` : raw
}
