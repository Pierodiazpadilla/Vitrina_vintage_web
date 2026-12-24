// Insignias de "MÉTODOS DE PAGO" del footer. Salen de PAYMENT_METHODS (checkoutRules.js): si un método se retira del
// checkout, su insignia desaparece sola. Los bancos y billeteras son los que nombra cada método (y /politicas).
// Tarjeta va genérica: la integración de Izipay no declara qué marcas acepta (eso depende del contrato de la tienda).
import { PAYMENT_METHODS } from './checkoutRules.js'

/** `name`: marca (no se traduce); sin `name`, el texto sale de footer.pay.<id>. */
export const PAYMENT_BADGES = [
  { id: 'card', method: 'izipay' },
  { id: 'yape', method: 'yape-plin', name: 'Yape' },
  { id: 'plin', method: 'yape-plin', name: 'Plin' },
  { id: 'bcp', method: 'transferencia', name: 'BCP' },
  { id: 'bbva', method: 'transferencia', name: 'BBVA' },
  { id: 'interbank', method: 'transferencia', name: 'Interbank' },
  { id: 'scotiabank', method: 'transferencia', name: 'Scotiabank' },
  { id: 'cash', method: 'efectivo' },
  { id: 'paypal', method: 'paypal', name: 'PayPal' },
  { id: 'western-union', method: 'wu-mg', name: 'Western Union' },
  { id: 'moneygram', method: 'wu-mg', name: 'MoneyGram' },
]

export const activePaymentBadges = (methods = PAYMENT_METHODS) =>
  PAYMENT_BADGES.filter((b) => methods.some((m) => m.id === b.method))
