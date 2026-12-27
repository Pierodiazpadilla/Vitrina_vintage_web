// Insignias de "MÉTODOS DE PAGO" del footer. Salen de PAYMENT_METHODS (checkoutRules.js): si un método se retira del
// checkout, su insignia desaparece sola. Los bancos y billeteras son los que nombra cada método (y /politicas).
// Tarjeta va genérica: la integración de Izipay no declara qué marcas acepta (eso depende del contrato de la tienda).
import { PAYMENT_METHODS } from './checkoutRules.js'

/** `logo`: archivo en public/images/pagos/. `full`: aprovecha casi todo el alto de la insignia. */
export const PAYMENT_BADGES = [
  { id: 'card', method: 'izipay', logo: 'tarjeta' },
  { id: 'yape', method: 'yape-plin', logo: 'yape' },
  { id: 'plin', method: 'yape-plin', logo: 'plin', full: true },
  { id: 'bcp', method: 'transferencia', logo: 'bcp' },
  { id: 'bbva', method: 'transferencia', logo: 'bbva' },
  { id: 'interbank', method: 'transferencia', logo: 'interbank' },
  { id: 'scotiabank', method: 'transferencia', logo: 'scotiabank' },
  { id: 'cash', method: 'efectivo', logo: 'efectivo' },
  { id: 'paypal', method: 'paypal', logo: 'paypal' },
  { id: 'western-union', method: 'wu-mg', logo: 'western-union', full: true },
]

export const activePaymentBadges = (methods = PAYMENT_METHODS) =>
  PAYMENT_BADGES.filter((b) => methods.some((m) => m.id === b.method))
