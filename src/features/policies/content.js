// Transcripción de docs/politicas_y_condiciones_de_vitrina_vintage.md §1–5 (reclamos: 5 días) y, en la
// última pestaña ("legal"), la ampliación §7–11 (versión 2026-12-v1). Las 5 primeras pestañas no se tocan.
// Cada bloque: { title, items[] } o { title, text }.
import { PICKUP_POINTS } from '../../shared/checkoutRules.js'
import { WHATSAPP_DISPLAY, YAPE_DISPLAY } from '../../shared/contact.js'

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
          `Yape y Plin: se paga al ${YAPE_DISPLAY} (solo pagos); la constancia se envía al WhatsApp ${WHATSAPP_DISPLAY}.`,
          'Pago en línea con tarjeta (Izipay): se paga en la web, con un recargo de 5 % por comisión.',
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
  {
    // Las cortesías activas se cargan de la base (/admin → Cortesías); aquí solo van las condiciones generales.
    id: 'cortesias',
    label: 'Cortesías',
    intro: 'Por compras a partir de S/ 40.00. Si deseas puedes elegir GRATIS 1 póster gigante o 4 armables A4. Aplica por monto total de compra, no por colección adquirida. Son los únicos modelos.',
    blocks: [
      {
        title: 'Condiciones generales',
        items: [
          'Aplica desde S/ 40.00 de compra en productos (sin contar envío ni comisión de tarjeta), por monto total de compra, no por colección adquirida.',
          'Máximo 1 artículo gratis por pedido: 1 póster gigante o el pack de 4 armables A4. Son los únicos modelos.',
          'Las unidades adicionales tienen costo extra según la tarifa vigente; si un modelo aún no tiene tarifa, el adicional queda por confirmar.',
          'La eliges en tu carrito al llegar al monto mínimo; si luego la compra baja del mínimo, la cortesía gratis se retira.',
          'Se entregan mientras haya stock. No se cambian por dinero ni por descuentos.',
        ],
      },
    ],
  },
  {
    id: 'legal',
    label: 'Términos legales',
    intro: 'Cláusulas 7 a 11, que se suman a las anteriores (no reemplazan ninguna). Versión de términos 2026-12-v1, vigente desde el 8 de diciembre de 2026. Al crear tu cuenta las aceptas y guardamos la fecha de tu aceptación.',
    blocks: [
      {
        title: '7. Naturaleza de los artículos vintage y de colección',
        items: [
          'Gran parte del catálogo son piezas antiguas, descontinuadas o de segunda mano. Las piezas abiertas, usadas o fabricadas hace años pueden tener desgaste natural propio de su antigüedad: papel amarillento, marcas de almacenamiento, esquinas o lomos gastados, decoloración, restos de pegamento o pequeñas imperfecciones de fábrica.',
          'Cada publicación muestra fotografías reales de la pieza. El estado visible en esas fotos, junto con el texto de la publicación, es la descripción del producto que aceptas al comprar.',
          'Si necesitas más fotos, videos o el detalle de alguna imperfección, pídelos por WhatsApp antes de comprar o separar. El desgaste natural que se ve en las fotos o se informa en la publicación no es un defecto para efectos de reclamo.',
          'Esto no limita el plazo de reclamos (05 días) para diferencias reales entre lo publicado y lo entregado.',
        ],
      },
      {
        title: '8. Originales, licenciados y réplicas / sin licencia',
        items: [
          'En la ficha de cada artículo informamos su clasificación: Original (producto oficial de su editorial o fabricante), Licenciado (producido o distribuido bajo licencia del titular de la marca) o Réplica / Reimpresión / Sin licencia (no oficial). Compras conociendo esa clasificación.',
          'Los nombres, personajes, logotipos, marcas y obras de las franquicias pertenecen a sus respectivos titulares de derechos. Los mencionamos solo para identificar cada artículo.',
          'Vitrina Vintage es una tienda independiente: que una marca aparezca en el catálogo no implica afiliación, patrocinio ni respaldo oficial de su titular, salvo en los artículos señalados expresamente como distribución licenciada.',
        ],
      },
      {
        title: '9. Disponibilidad, errores tipográficos y precios',
        items: [
          'Muchos artículos son piezas únicas o de stock muy limitado, y el stock se actualiza a mano: puede no reflejar al instante una venta por WhatsApp, redes o en persona.',
          'Si dos o más clientes compran o separan la misma pieza única a la vez, es de quien complete primero el pago o la separación confirmada por la tienda. A los demás les avisamos y les reembolsamos íntegramente lo pagado (o les ofrecemos otro producto).',
          'Si por error de digitación o de sistema se publica un precio, descuento o tipo de cambio claramente equivocado, podemos anular el pedido y reembolsarte íntegramente antes del despacho. Puedes optar por comprar al precio correcto.',
          'Los montos en dólares son referenciales, con el tipo de cambio configurado por la tienda; el monto final se confirma al coordinar el pago.',
        ],
      },
      {
        title: '10. Privacidad, datos personales (Ley N° 29733) y cookies',
        items: [
          'Tratamos tus datos conforme a la Ley N° 29733, Ley de Protección de Datos Personales, y su Reglamento (D.S. N° 003-2013-JUS).',
          'Datos: nombre, correo, teléfono (opcional), los datos de entrega y pago que compartes en un pedido, y la fecha y versión de los términos que aceptaste.',
          'Libreta de direcciones (opcional): si tienes cuenta, puedes guardar en tu perfil direcciones de envío (dirección, agencia, referencia, código postal y DNI u otro documento) para llenar tus pedidos más rápido. No es obligatoria para comprar y puedes editarla o eliminarla cuando quieras desde "Mi cuenta" (/cuenta), pestaña Direcciones.',
          'Finalidades: crear y administrar tu cuenta; gestionar pedidos, pagos, separaciones, preventas, envíos y reclamos; validar cupones para miembros. Solo si lo autorizas de forma expresa y separada, enviarte publicidad, novedades y cupones por correo o WhatsApp. Esa autorización es opcional, no condiciona tu compra y puedes retirarla cuando quieras desde "Mi cuenta" o por WhatsApp.',
          'Los datos se guardan en la plataforma de base de datos y autenticación de la web (Supabase) y se comparten con couriers (Olva, Shalom, DHL) y pasarelas de pago solo en lo necesario para entregar y cobrar cada pedido. No los vendemos ni cedemos para publicidad de terceros.',
          'Cookies y almacenamiento local: solo usamos almacenamiento técnico esencial del navegador para mantener tu sesión, guardar tu lista de pedido, recordar idioma, moneda y tema, y cargar el catálogo más rápido. No usamos cookies publicitarias ni de rastreo de terceros. Puedes borrarlo desde tu navegador, pero perderás tu lista y tus preferencias.',
          'Derechos ARCO (acceso, rectificación, cancelación y oposición): escríbenos al WhatsApp oficial +51 941 392 619 o por mensaje directo a nuestras redes, con tu nombre y el correo de tu cuenta. Respondemos dentro de los plazos de ley (hasta 20 días hábiles para acceso; hasta 10 para rectificación, cancelación u oposición). Si no quedas conforme, puedes acudir a la Autoridad Nacional de Protección de Datos Personales del Ministerio de Justicia y Derechos Humanos.',
        ],
      },
      {
        title: '11. Propiedad intelectual del sitio y atención de reclamos',
        items: [
          'Las fotos y videos del catálogo tomados por la tienda, los textos de las publicaciones, el diseño de la web, el logotipo, la mascota y la marca Vitrina Vintage — Coleccionistas como tú son propiedad de la tienda.',
          'Está prohibido copiar, descargar, reproducir o usar con fines comerciales el catálogo fotográfico propio de la tienda (por ejemplo, para revender los mismos artículos o publicarlos en otras tiendas o redes) sin autorización escrita. Compartir el enlace de una publicación para recomendarla sí está permitido.',
          'Canal oficial de consultas, quejas y reclamos: WhatsApp +51 941 392 619, con el detalle del pedido, el problema y fotos o videos del producto recibido. Aplica el plazo de reclamos de 05 días calendario desde la entrega o envío, sin perjuicio de tus derechos según el Código de Protección y Defensa del Consumidor (Ley N° 29571).',
        ],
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
          `Yape and Plin: pay to ${YAPE_DISPLAY} (payments only); send the receipt to our WhatsApp ${WHATSAPP_DISPLAY}.`,
          'Online payment by card (Izipay): paid on the website, with a 5% fee.',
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
  {
    id: 'cortesias',
    label: 'Courtesy gifts',
    intro: 'On purchases from S/ 40.00. If you wish, you can choose 1 giant poster or 4 A4 build-it-yourself cutouts for FREE. It applies to the total purchase amount, not per collection purchased. These are the only models.',
    blocks: [
      {
        title: 'General conditions',
        items: [
          'Applies from S/ 40.00 in products (shipping and card fee not included), based on the total purchase amount, not per collection purchased.',
          'Maximum 1 free item per order: 1 giant poster or the pack of 4 A4 cutouts. These are the only models.',
          'Extra units have an additional cost according to the current rate; if a model has no rate yet, the extra price is to be confirmed.',
          'You choose it in your cart once you reach the minimum amount; if the purchase later drops below the minimum, the free gift is removed.',
          'Given while stock lasts. They cannot be exchanged for money or discounts.',
        ],
      },
    ],
  },
  {
    id: 'legal',
    label: 'Legal terms',
    intro: 'Clauses 7 to 11, added to the previous ones (they replace none of them). Terms version 2026-12-v1, effective December 8, 2026. When you create your account you accept them and we record the date of your acceptance.',
    blocks: [
      {
        title: '7. Nature of vintage and collectible items',
        items: [
          'Much of the catalog consists of old, discontinued or second-hand pieces. Opened, used or older items may show natural wear due to their age: yellowed paper, storage marks, worn corners or spines, fading, glue residue or small factory flaws.',
          'Each listing shows real photos of the item. The condition visible in those photos, together with the listing text, is the product description you accept when you buy.',
          'If you need more photos, videos or details of any flaw, ask on WhatsApp before buying or reserving. Natural wear shown in the photos or stated in the listing is not a defect for claim purposes.',
          'This does not limit the claims period (05 days) for real differences between what was listed and what was delivered.',
        ],
      },
      {
        title: '8. Originals, licensed items and replicas / unlicensed',
        items: [
          'Each product page states its classification: Original (official product of its publisher or maker), Licensed (produced or distributed under license from the brand owner) or Replica / Reprint / Unlicensed (unofficial). You buy knowing that classification.',
          'Names, characters, logos, trademarks and works of the franchises belong to their respective rights holders. We mention them only to identify each item.',
          'Vitrina Vintage is an independent store: a brand appearing in the catalog does not imply affiliation, sponsorship or official endorsement by its owner, except for items expressly marked as licensed distribution.',
        ],
      },
      {
        title: '9. Availability, typos and prices',
        items: [
          'Many items are one-of-a-kind or very limited, and stock is updated by hand: it may not instantly reflect a sale made on WhatsApp, social media or in person.',
          'If two or more customers buy or reserve the same unique item at the same time, it goes to whoever first completes the payment or the reservation confirmed by the store. The others are notified and fully refunded (or offered another product).',
          'If a clearly wrong price, discount or exchange rate is published due to a typo or system error, we may cancel the order and fully refund you before shipping. You may choose to buy at the correct price.',
          'Dollar amounts are for reference, using the exchange rate set by the store; the final amount is confirmed when arranging payment.',
        ],
      },
      {
        title: '10. Privacy, personal data (Peruvian Law No. 29733) and cookies',
        items: [
          'We process your data under Law No. 29733, the Personal Data Protection Law of Peru, and its Regulations (Supreme Decree No. 003-2013-JUS).',
          'Data: name, email, phone (optional), the delivery and payment details you share in an order, and the date and version of the terms you accepted.',
          'Address book (optional): if you have an account, you can save shipping addresses in your profile (address, courier branch, reference, postal code and DNI or other ID document) to fill in your orders faster. It is not required to buy, and you can edit or delete it at any time from "My account" (/cuenta), Addresses tab.',
          'Purposes: creating and managing your account; handling orders, payments, reservations, pre-orders, shipping and claims; validating member coupons. Only if you authorize it expressly and separately, sending you advertising, news and coupons by email or WhatsApp. That authorization is optional, does not condition your purchase and can be withdrawn at any time from "My account" or on WhatsApp.',
          'Data is stored on the website\'s database and authentication platform (Supabase) and shared with couriers (Olva, Shalom, DHL) and payment gateways only as needed to deliver and charge each order. We do not sell it or share it for third-party advertising.',
          'Cookies and local storage: we only use essential technical browser storage to keep you signed in, save your order list, remember language, currency and theme, and load the catalog faster. We do not use advertising or third-party tracking cookies. You can clear it from your browser, but you will lose your list and preferences.',
          'ARCO rights (access, rectification, cancellation and objection): message our official WhatsApp +51 941 392 619 or our official social media, with your name and account email. We reply within the legal deadlines (up to 20 business days for access; up to 10 for rectification, cancellation or objection). If you are not satisfied, you may contact Peru\'s National Personal Data Protection Authority (Ministry of Justice and Human Rights).',
        ],
      },
      {
        title: '11. Website intellectual property and claims',
        items: [
          'The catalog photos and videos taken by the store, listing texts, website design, logo, mascot and the Vitrina Vintage — Coleccionistas como tú brand are the store\'s property.',
          'Copying, downloading, reproducing or commercially using the store\'s own photo catalog (for example, to resell the same items or post them in other stores or social media) without written permission is prohibited. Sharing a listing link to recommend it is allowed.',
          'Official channel for questions, complaints and claims: WhatsApp +51 941 392 619, with the order details, the issue and photos or videos of the product received. The 05-calendar-day claims period from delivery or shipping applies, without prejudice to your rights under Peru\'s Consumer Protection and Defense Code (Law No. 29571).',
        ],
      },
    ],
  },
]

/** Pestañas de la guía en el idioma activo. */
export const policyTabs = (lang) => (lang === 'en' ? POLICY_TABS_EN : POLICY_TABS)
