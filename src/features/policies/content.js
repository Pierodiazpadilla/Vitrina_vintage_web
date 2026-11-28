// Transcripción de docs/politicas_y_condiciones_de_vitrina_vintage.md §1–5 (reclamos: 5 días).
// Cada bloque: { title, items[] } o { title, text }.
import { PICKUP_POINTS } from '../../shared/checkoutRules.js'

export const POLICY_TABS = [
  {
    id: 'lima',
    label: 'Lima gratis',
    intro: 'Entregas sin costo en puntos de encuentro de Lima. Aquí sí puedes pagar en efectivo al recibir.',
    blocks: [
      { title: 'Puntos de encuentro gratuitos', items: [...PICKUP_POINTS, 'Otras estaciones del Metropolitano, previa consulta.'] },
      {
        title: 'Motorizado gestionado por la tienda (InDrive)',
        text: 'Elegimos conductores verificados. Te cotizamos el envío antes; el envío se paga al recibir y el producto se paga antes del despacho.',
      },
      {
        title: 'Motorizado gestionado por ti',
        text: 'Si pides tu propio motorizado al punto que te indiquemos, asumes toda la responsabilidad del seguimiento, el pago al motorizado y la recepción.',
      },
      {
        title: 'Pagos en Perú',
        items: [
          'Efectivo: solo en entregas gratuitas contraentrega en Lima.',
          'Transferencia bancaria: BCP, BBVA, Interbank o Scotiabank.',
          'Billeteras digitales: Yape y Plin.',
          'Tarjeta de crédito con link seguro de Mercado Pago: se agrega una comisión aproximada del 7 % que cobra la pasarela.',
        ],
      },
    ],
  },
  {
    id: 'envios-peru',
    label: 'Envíos Perú',
    intro: 'Solo trabajamos con Olva Courier y Shalom. El costo de envío lo asume el comprador y el producto se paga antes del envío.',
    blocks: [
      {
        title: 'Olva Courier',
        text: 'Llega a agencia o a domicilio. El producto y el costo de envío (cotizado y aprobado por ti) se depositan antes del envío.',
      },
      {
        title: 'Shalom',
        text: 'Solo llega a la agencia del distrito que elijas. El producto se paga antes de enviarse; el envío se paga contraentrega al recoger en destino.',
      },
      {
        title: 'Si algo pasa en el camino',
        text: 'Ante accidentes, robos, pérdidas o maltrato durante el transporte, la tienda no es responsable directa, pero interviene y gestiona todo lo necesario para que el courier te indemnice o atienda tu reclamo.',
      },
      {
        title: 'Tiempos de entrega',
        text: 'Dependen de cada operador (tráfico, demoras logísticas, programación interna). No podemos acelerar sus procesos, pero te damos seguimiento hasta la entrega.',
      },
    ],
  },
  {
    id: 'internacional',
    label: 'Internacional DHL',
    intro: 'Enviamos al extranjero exclusivamente por DHL. El producto y el envío cotizado se pagan antes del despacho.',
    blocks: [
      {
        title: 'Destinos con envíos comprobados',
        text: 'México, Costa Rica, Chile, Bolivia, España, Argentina, Brasil, Italia, El Salvador, Ecuador, Francia y Estados Unidos.',
      },
      {
        title: 'Tarifa referencial',
        text: 'Aproximadamente $55–80 USD por un paquete de 3 a 4 kg. Varía según peso, volumen, ciudad y código postal.',
      },
      {
        title: 'Para ahorrar en el flete',
        text: 'Agrupa varias colecciones hasta aprovechar el peso cotizado, incluso en compras grupales entre coleccionistas. También enviamos un solo producto.',
      },
      {
        title: 'Pagos desde el extranjero',
        items: [
          'Western Union o MoneyGram: asumes en tu país la comisión por girar el dinero a Perú.',
          'PayPal: comisión fija de $10 USD por retiro (obligatoria) y una comisión aproximada del 8 % por depósito, que aplica normalmente en toda América y no en Europa o Asia (se valida al momento de comprar).',
          'Compara qué te conviene más según las comisiones de tu país.',
        ],
      },
    ],
  },
  {
    id: 'preventas',
    label: 'Preventas',
    intro: 'Aplica a Vitrina Vintage y a REX ¡Colecciónalos!. Al comprar en preventa declaras haber leído y aceptado estas condiciones.',
    blocks: [
      { title: 'Separación', text: 'Cualquier producto en preventa se separa con el pago total.' },
      {
        title: 'Pagos en partes (excepcional)',
        text: 'Si excepcionalmente aceptamos pago fraccionado, completar el pago antes del cierre de la preventa es tu responsabilidad: no enviamos recordatorios. Si no lo completas a tiempo, pierdes el precio de preventa, pagas el precio regular vigente y los montos abonados no se reembolsan.',
      },
      {
        title: 'Preventas sin fecha de cierre',
        text: 'Podemos cerrarlas en cualquier momento sin aviso. Si al cierre no terminaste de pagar, pasas a precio regular y los abonos no se devuelven.',
      },
      {
        title: 'Cancelación o cambio por fuerza mayor',
        text: 'Si la preventa se modifica o cancela por motivos ajenos a la tienda (fabricante, distribuidor, importador, producción, disponibilidad o logística), eliges entre el reembolso total de lo pagado o el cambio por otro producto.',
      },
      {
        title: 'Si no cumplimos',
        text: 'Si el producto no coincide con lo ofrecido o no se entrega en la fecha o rango indicado, puedes pedir el reembolso total o el cambio por otro producto.',
      },
    ],
  },
  {
    id: 'garantia',
    label: 'Garantía y reclamos',
    intro: 'Cada colección se revisa antes de la entrega. La publicación detalla el precio, si está completa o incompleta y qué incluye exactamente.',
    blocks: [
      {
        title: 'Plazo de reclamos: 5 días',
        text: 'Solo se aceptan reclamos dentro de los 5 días calendario posteriores a la entrega o envío de una colección completa, semicolección o lote (álbum con set a pegar, set de cards, taps, etc.), según las condiciones de la publicación original.',
      },
      {
        title: 'Originales y réplicas',
        text: 'La mayoría de los productos son originales. Si un artículo es réplica, reimpresión o no oficial, se aclara en la publicación y lleva la etiqueta Réplica.',
      },
      {
        title: 'Paquetones y sobres sellados',
        text: 'Jamás se abren, manipulan ni "paquetean". No respondemos por el azar: cantidad de especiales, repetidas, figuras pegadas de fábrica o si completas la colección con 1 a 5 paquetones.',
      },
      {
        title: 'Cambios y cancelaciones',
        items: [
          'Si desistes de una compra sin adelanto o quieres un cambio, avísanos el mismo día.',
          'Con depósito o adelanto no se acepta cancelación: el producto se retira de la venta para otros clientes y el adelanto no se devuelve.',
        ],
      },
      {
        title: 'Calificaciones',
        text: 'Puedes ver calificaciones recientes de compradores de Lima, provincias y el extranjero en la sección "Calificación" de nuestro Facebook, además de Instagram y TikTok.',
      },
    ],
  },
]

// English version of the same policies (same tab ids, so /politicas#preventas works in both languages).
export const POLICY_TABS_EN = [
  {
    id: 'lima',
    label: 'Lima: free',
    intro: 'Free deliveries at meeting points in Lima. Here you can pay cash on delivery.',
    blocks: [
      { title: 'Free meeting points', items: [...PICKUP_POINTS, 'Other Metropolitano stations, on request.'] },
      {
        title: 'Motorbike courier arranged by the store (InDrive)',
        text: 'We choose verified drivers. We quote the delivery first; delivery is paid on arrival and the product is paid before dispatch.',
      },
      {
        title: 'Motorbike courier arranged by you',
        text: 'If you book your own courier to the point we indicate, you take full responsibility for tracking, paying the courier and receiving the package.',
      },
      {
        title: 'Payments in Peru',
        items: [
          'Cash: only for free cash-on-delivery handovers in Lima.',
          'Bank transfer: BCP, BBVA, Interbank or Scotiabank.',
          'Digital wallets: Yape and Plin.',
          'Credit card through a secure Mercado Pago link: an approximate 7% fee charged by the gateway is added.',
        ],
      },
    ],
  },
  {
    id: 'envios-peru',
    label: 'Shipping in Peru',
    intro: 'We only work with Olva Courier and Shalom. The buyer covers shipping and the product is paid before shipping.',
    blocks: [
      {
        title: 'Olva Courier',
        text: 'Delivers to an agency or your address. The product and the shipping cost (quoted and approved by you) are paid before shipping.',
      },
      {
        title: 'Shalom',
        text: 'Only delivers to the agency in the district you choose. The product is paid before shipping; shipping is paid on pickup at destination.',
      },
      {
        title: 'If something happens on the way',
        text: 'In case of accidents, theft, loss or damage in transit, the store is not directly responsible, but we step in and handle everything needed so the courier compensates you or addresses your claim.',
      },
      {
        title: 'Delivery times',
        text: "They depend on each carrier (traffic, logistics delays, internal scheduling). We can't speed up their processes, but we follow up until delivery.",
      },
    ],
  },
  {
    id: 'internacional',
    label: 'International DHL',
    intro: 'We ship abroad exclusively with DHL. The product and the quoted shipping are paid before dispatch.',
    blocks: [
      {
        title: 'Destinations with proven shipments',
        text: 'Mexico, Costa Rica, Chile, Bolivia, Spain, Argentina, Brazil, Italy, El Salvador, Ecuador, France and the United States.',
      },
      {
        title: 'Reference rate',
        text: 'About $55–80 USD for a 3 to 4 kg package. It varies with weight, volume, city and postal code.',
      },
      {
        title: 'To save on freight',
        text: 'Group several collections to make the most of the quoted weight, even in group purchases between collectors. We also ship single products.',
      },
      {
        title: 'Payments from abroad',
        items: [
          'Western Union or MoneyGram: you cover, in your country, the fee for sending money to Peru.',
          'PayPal: a fixed $10 USD withdrawal fee (mandatory) and an approximate 8% deposit fee, which normally applies across the Americas and not in Europe or Asia (confirmed at the time of purchase).',
          'Compare which option suits you best based on the fees in your country.',
        ],
      },
    ],
  },
  {
    id: 'preventas',
    label: 'Pre-orders',
    intro: 'Applies to Vitrina Vintage and REX ¡Colecciónalos!. By buying a pre-order you declare that you have read and accepted these conditions.',
    blocks: [
      { title: 'Reservation', text: 'Any pre-order product is reserved with full payment.' },
      {
        title: 'Partial payments (exceptional)',
        text: "If we exceptionally accept split payments, completing the payment before the pre-order closes is your responsibility: we don't send reminders. If you don't complete it in time, you lose the pre-order price, you pay the current regular price and the amounts paid are not refunded.",
      },
      {
        title: 'Pre-orders without a closing date',
        text: "We may close them at any time without notice. If you haven't finished paying by then, you move to the regular price and payments are not refunded.",
      },
      {
        title: 'Cancellation or change due to force majeure',
        text: 'If the pre-order is changed or cancelled for reasons beyond the store (manufacturer, distributor, importer, production, availability or logistics), you choose between a full refund of what you paid or an exchange for another product.',
      },
      {
        title: "If we don't deliver",
        text: "If the product doesn't match what was offered or isn't delivered on the stated date or range, you can ask for a full refund or an exchange for another product.",
      },
    ],
  },
  {
    id: 'garantia',
    label: 'Warranty and claims',
    intro: 'Every collection is checked before delivery. The listing details the price, whether it is complete or incomplete and exactly what it includes.',
    blocks: [
      {
        title: 'Claims period: 5 days',
        text: 'Claims are only accepted within 5 calendar days after delivery or shipping of a complete collection, partial collection or lot (album with sticker set, card set, etc.), according to the conditions of the original listing.',
      },
      {
        title: 'Originals and replicas',
        text: 'Most products are original. If an item is a replica, reprint or unofficial, the listing says so and it carries the Replica label.',
      },
      {
        title: 'Sealed boxes and packs',
        text: "They are never opened or tampered with. We can't answer for chance: number of specials, duplicates, factory-stuck stickers or whether you complete the collection with 1 to 5 boxes.",
      },
      {
        title: 'Exchanges and cancellations',
        items: [
          'If you change your mind about a purchase without a deposit or want an exchange, let us know the same day.',
          'With a deposit or advance payment, cancellation is not accepted: the product is taken off sale for other customers and the deposit is not refunded.',
        ],
      },
      {
        title: 'Ratings',
        text: 'You can see recent ratings from buyers in Lima, the provinces and abroad in the "Ratings" section of our Facebook page, as well as on Instagram and TikTok.',
      },
    ],
  },
]

/** Pestañas de la guía en el idioma activo. */
export const policyTabs = (lang) => (lang === 'en' ? POLICY_TABS_EN : POLICY_TABS)
