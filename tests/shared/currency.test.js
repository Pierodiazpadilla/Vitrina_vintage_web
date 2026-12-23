import {
  DEFAULT_USD_RATE, formatMoney, formatPen, formatTotal, formatUsd, fromDisplayAmount, fromUsd, isValidRate,
  parseRate, rateExample, toUsdCeil, safeRate, toDisplayAmount, toUsd,
} from '../../src/shared/currency.js'

describe('conversión PEN → USD', () => {
  it('divide entre el tipo de cambio y redondea a 2 decimales', () => {
    expect(toUsd(100, 3.75)).toBe(26.67)
    expect(toUsd(250, 3.75)).toBe(66.67)
    expect(toUsd(162.5, 3.75)).toBe(43.33)
    expect(toUsd(0.01, 3.75)).toBe(0)
    expect(toUsd(375, 3.75)).toBe(100)
  })

  it('usa el tipo de cambio que se le pasa (store_settings)', () => {
    expect(toUsd(100, 4)).toBe(25)
    expect(toUsd(100, '3.8000')).toBe(26.32) // numeric llega como texto desde Supabase
  })

  it('un tipo de cambio inválido cae al default en vez de mostrar precios rotos', () => {
    for (const bad of [0, -3, NaN, null, undefined, '', 'abc', Infinity]) {
      expect(safeRate(bad)).toBe(DEFAULT_USD_RATE)
      expect(toUsd(100, bad)).toBe(26.67)
    }
  })

  it('USD → PEN para los filtros de precio (que viven en soles)', () => {
    expect(fromUsd(20, 3.75)).toBe(75)
    expect(fromDisplayAmount(20, { currency: 'USD', rate: 3.75 })).toBe(75)
    expect(fromDisplayAmount(20, { currency: 'PEN', rate: 3.75 })).toBe(20)
    expect(toDisplayAmount(75, { currency: 'USD', rate: 3.75 })).toBe(20)
    expect(toDisplayAmount(75, { currency: 'PEN' })).toBe(75)
  })
})

describe('formato', () => {
  it('soles como siempre y dólares como "$ XX.XX USD"', () => {
    expect(formatPen(250)).toBe('S/ 250.00')
    expect(formatUsd(26.666)).toBe('$ 26.67 USD')
    expect(formatMoney(100)).toBe('S/ 100.00')
    expect(formatMoney(100, { currency: 'PEN', rate: 4 })).toBe('S/ 100.00')
    expect(formatMoney(100, { currency: 'USD', rate: 3.75 })).toBe('$ 26.67 USD')
  })

  it('total con la comisión fija de PayPal: aparte en soles, sumada en dólares', () => {
    expect(formatTotal(108, 10)).toBe('S/ 108.00 + $10 USD')
    expect(formatTotal(108, 0)).toBe('S/ 108.00')
    expect(formatTotal(108, 10, { currency: 'USD', rate: 3.75 })).toBe('$ 38.80 USD')
    expect(formatTotal(108, 0, { currency: 'USD', rate: 3.75 })).toBe('$ 28.80 USD')
  })

  it('ejemplo en vivo del admin', () => {
    expect(rateExample(3.75)).toBe('S/ 100.00 = $ 26.67 USD')
    expect(rateExample(4)).toBe('S/ 100.00 = $ 25.00 USD')
  })
})

describe('validación del tipo de cambio', () => {
  it('acepta punto o coma y guarda 4 decimales', () => {
    expect(parseRate('3.75')).toEqual({ ok: true, value: 3.75 })
    expect(parseRate('3,80')).toEqual({ ok: true, value: 3.8 })
    expect(parseRate(' 3.7512 ')).toEqual({ ok: true, value: 3.7512 })
    expect(parseRate('3.751249')).toEqual({ ok: true, value: 3.7512 })
    expect(parseRate(4)).toEqual({ ok: true, value: 4 })
  })

  it('rechaza vacío, cero, negativos, texto y valores fuera de numeric(10,4)', () => {
    expect(parseRate('').ok).toBe(false)
    expect(parseRate('  ').error).toMatch(/Escribe/)
    expect(parseRate('0').error).toMatch(/mayor que 0/)
    expect(parseRate('0.00001').ok).toBe(false) // se redondea a 0
    expect(parseRate('-3.75').ok).toBe(false)
    expect(parseRate('3.75 soles').ok).toBe(false)
    expect(parseRate('1e3').ok).toBe(false)
    expect(parseRate('1000000').error).toMatch(/demasiado alto/)
  })

  it('isValidRate', () => {
    expect(isValidRate(3.75)).toBe(true)
    expect(isValidRate('3.7500')).toBe(true)
    expect(isValidRate(0)).toBe(false)
    expect(isValidRate(true)).toBe(false)
    expect(isValidRate(null)).toBe(false)
  })
})

describe('toUsdCeil', () => {
  it('sube al dólar entero, deja igual lo exacto y no se rompe sin tasa', () => {
    expect(toUsdCeil(40, 3.75)).toBe(11)
    expect(toUsdCeil(40, 3.5)).toBe(12)
    expect(toUsdCeil(40, 4)).toBe(10)
    expect(toUsdCeil(33, 1.1)).toBe(30) // exacto pese al punto flotante
    for (const bad of [undefined, null, '', 0, -2, NaN, Infinity, 'x']) expect(toUsdCeil(40, bad)).toBe(11)
  })
})
