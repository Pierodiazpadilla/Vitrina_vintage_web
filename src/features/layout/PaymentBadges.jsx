// Fila de insignias de pago del footer: rectángulos iguales, blancos en claro y oscuro, con el logotipo de cada medio en
// SVG local (public/images/pagos/, sin CDN). Van como archivos aparte para no cargar sus trazos en el JavaScript inicial.
import { activePaymentBadges } from '../../shared/paymentBadges.js'
import { useLocale } from '../../lib/locale.jsx'

export default function PaymentBadges({ className = '' }) {
  const { t } = useLocale()
  return (
    <section aria-labelledby="footer-pagos" className={`flex flex-wrap items-center gap-x-4 gap-y-3 ${className}`} data-testid="footer-payments">
      <h2 id="footer-pagos" className="font-display text-sm uppercase tracking-wide">{t('footer.payments')}</h2>
      <ul className="flex flex-wrap gap-2">
        {activePaymentBadges().map(({ id, logo, full }) => {
          const label = t(`footer.payLabel.${id}`)
          return (
            <li key={id}>
              <span role="img" aria-label={label} title={label} data-testid={`pay-${id}`} data-full={full || undefined} className="vv-pay">
                <img src={`/images/pagos/${logo}.svg`} alt="" loading="lazy" decoding="async" draggable={false} />
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
