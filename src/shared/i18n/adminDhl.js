// Textos del margen de Envíos DHL. Van aparte de es.js / en.js porque esos diccionarios se descargan en la tienda
// pública; este archivo solo lo carga la pantalla de /admin (DhlAdmin.jsx). Misma paridad ES/EN.
export const ADMIN_DHL_MESSAGES = {
  es: {
    'admin.dhl.paramsHint': 'El porcentaje se aplica sobre el envío completo en todas las zonas y pesos. Solo visible en /admin; al comprador le sale únicamente el total final.',
    'admin.dhl.margin': 'Margen adicional (%)',
    'admin.dhl.defaultWeightHint': 'Se usa en productos sin peso cargado.',
    'admin.dhl.calcSubtotal': 'Subtotal de envío',
    'admin.dhl.calcMargin': ({ pct }) => `Margen adicional (+${pct} %)`,
    'admin.dhl.adminOnly': 'Solo admin',
    'admin.dhl.calcTotal': 'Total final al comprador',
    'admin.dhl.ratesHint': 'Tarifas base de DHL en USD, antes de los recargos de DHL y del margen adicional. Edita una celda y pulsa Enter o sal de ella para guardar.',
  },
  en: {
    'admin.dhl.paramsHint': 'The percentage applies to the full shipping cost in every zone and weight. Only visible in /admin; buyers only see the final total.',
    'admin.dhl.margin': 'Additional margin (%)',
    'admin.dhl.defaultWeightHint': 'Used for products with no weight.',
    'admin.dhl.calcSubtotal': 'Shipping subtotal',
    'admin.dhl.calcMargin': ({ pct }) => `Additional margin (+${pct}%)`,
    'admin.dhl.adminOnly': 'Admin only',
    'admin.dhl.calcTotal': 'Final total for the buyer',
    'admin.dhl.ratesHint': 'DHL base rates in USD, before DHL surcharges and the additional margin. Edit a cell and press Enter or leave it to save.',
  },
}
