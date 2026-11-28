// Confianza y preguntas frecuentes, con el contenido real de las políticas.
import { Link } from 'react-router-dom'
import { BRAND } from '../../shared/brand.js'
import { useLocale } from '../../lib/locale.jsx'

const PROMISES = [
  {
    title: 'Originales, y te decimos cuándo no',
    body: 'La mayoría de lo que vendemos es original. Si algo es réplica o reimpresión, lleva la etiqueta Réplica y lo dice la publicación.',
    href: '/politicas#garantia',
  },
  {
    title: `Reclamos dentro de ${BRAND.claimDays} días`,
    body: `Revisamos cada colección antes de entregarla. Tienes ${BRAND.claimDays} días calendario desde la entrega o el envío para reclamar.`,
    href: '/politicas#garantia',
  },
  {
    title: 'Envíos a todo el Perú y al extranjero',
    body: 'Entrega gratis en puntos de Lima, Olva o Shalom a provincias y DHL al extranjero.',
    href: '/politicas#envios-peru',
  },
  {
    title: 'Preventas con reglas claras',
    body: 'Se separan con el pago total. Si el fabricante la cancela o cambia, eliges reembolso total o cambio por otro producto.',
    href: '/politicas#preventas',
  },
]

const FAQ = [
  {
    q: '¿Cómo hago mi pedido?',
    a: 'Agrega lo que quieras a tu lista, elige entrega y pago, y envíala por WhatsApp. Te confirmamos disponibilidad y el costo de envío.',
  },
  {
    q: '¿Qué medios de pago aceptan?',
    a: 'En Perú: Yape, Plin, transferencia (BCP, BBVA, Interbank, Scotiabank), efectivo solo en entregas gratuitas en Lima y tarjeta con link de Mercado Pago (+7 %). Desde el extranjero: Western Union, MoneyGram o PayPal ($10 USD fijos + 8 % aprox. en América).',
  },
  {
    q: '¿Hacen envíos a provincia?',
    a: 'Sí, con Olva Courier (agencia o domicilio; producto y envío se pagan antes) o Shalom (solo agencia; el envío se paga al recoger).',
  },
  {
    q: '¿Los sobres y paquetones vienen manipulados?',
    a: 'Nunca se abren ni se manipulan. Lo que salga en ellos es azar: no respondemos por repetidas, especiales o si completas la colección.',
  },
  {
    q: '¿Puedo cancelar una separación?',
    a: 'Si no dejaste adelanto, avísanos el mismo día. Con depósito, el producto se retira de la venta y el adelanto no se devuelve.',
  },
]

const PROMISES_EN = [
  {
    title: "Originals, and we tell you when they aren't",
    body: 'Most of what we sell is original. If something is a replica or reprint, it carries the Replica label and the listing says so.',
    href: '/politicas#garantia',
  },
  {
    title: `Claims within ${BRAND.claimDays} days`,
    body: `We check every collection before handing it over. You have ${BRAND.claimDays} calendar days from delivery or shipping to make a claim.`,
    href: '/politicas#garantia',
  },
  {
    title: 'Shipping across Peru and abroad',
    body: 'Free delivery at meeting points in Lima, Olva or Shalom to the provinces and DHL abroad.',
    href: '/politicas#envios-peru',
  },
  {
    title: 'Pre-orders with clear rules',
    body: 'Reserved with full payment. If the manufacturer cancels or changes it, you choose a full refund or an exchange for another product.',
    href: '/politicas#preventas',
  },
]

const FAQ_EN = [
  {
    q: 'How do I place an order?',
    a: 'Add what you want to your list, choose delivery and payment, and send it on WhatsApp. We confirm availability and the shipping cost.',
  },
  {
    q: 'Which payment methods do you accept?',
    a: 'In Peru: Yape, Plin, bank transfer (BCP, BBVA, Interbank, Scotiabank), cash only for free deliveries in Lima and card through a Mercado Pago link (+7%). From abroad: Western Union, MoneyGram or PayPal ($10 USD fixed + about 8% in the Americas).',
  },
  {
    q: 'Do you ship to the provinces?',
    a: 'Yes, with Olva Courier (agency or address; product and shipping are paid first) or Shalom (agency only; shipping is paid on pickup).',
  },
  {
    q: 'Are boxes and packs tampered with?',
    a: "Never opened or tampered with. What comes inside is chance: we can't answer for duplicates, specials or whether you complete the collection.",
  },
  {
    q: 'Can I cancel a reservation?',
    a: "If you didn't leave a deposit, let us know the same day. With a deposit, the product is taken off sale and the deposit is not refunded.",
  },
]

export default function TrustSection() {
  const { t, lang } = useLocale()
  const promises = lang === 'en' ? PROMISES_EN : PROMISES
  const faq = lang === 'en' ? FAQ_EN : FAQ
  return (
    <section aria-labelledby="compra-segura" className="mx-auto max-w-6xl px-4 py-10">
      <h2 id="compra-segura" className="vv-section-title">{t('trust.title')}</h2>
      <hr className="vv-divider mb-6 mt-3" />
      {/* Una sola vitrina dividida en compartimentos, no cuatro tarjetas iguales */}
      <ul className="vv-box grid overflow-hidden sm:grid-cols-2">
        {promises.map((p, i) => (
          <li
            key={p.title}
            className={`border-navy p-5 ${i > 0 ? "border-t-2" : ""} ${i === 1 ? "sm:border-t-0" : ""} ${i % 2 === 1 ? "sm:border-l-2" : ""}`}
          >
            <h3 className="font-title text-lg font-bold leading-snug">{p.title}</h3>
            <p className="mt-1 text-[15px] leading-relaxed text-muted">{p.body}</p>
            <Link to={p.href} className="mt-2 inline-flex min-h-[44px] items-center text-sm font-bold text-primary-dark underline underline-offset-4">
              {t('trust.readPolicy')}
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-10 grid gap-6 lg:grid-cols-[1fr_2fr]">
        <div>
          <h2 className="font-title text-2xl font-bold">{t('trust.faq')}</h2>
          <p className="mt-2 text-muted">{t('trust.faqIntro')}</p>
          <Link to="/politicas" className="vv-btn vv-btn-ghost mt-4">{t('trust.guide')}</Link>
        </div>
        <div>
          {faq.map((item) => (
            <details key={item.q} className="group" style={{ borderTop: 'var(--border-hard)' }}>
              <summary className="flex min-h-[52px] cursor-pointer list-none items-center justify-between gap-4 py-3 font-title text-[17px] font-semibold">
                {item.q}
                <span aria-hidden="true" className="font-mono text-xl group-open:rotate-45">+</span>
              </summary>
              <p className="max-w-prose pb-4 text-[15px] leading-relaxed text-muted">{item.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  )
}
