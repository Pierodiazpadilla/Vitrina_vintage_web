// Fila de insignias de pago del footer: rectángulos iguales, blancos en claro y oscuro, con el logotipo de cada medio en
// SVG local (public/images/pagos/, sin CDN). Van como archivos aparte para no cargar sus trazos en el JavaScript inicial.
import { activePaymentBadges } from '../../shared/paymentBadges.js'
import { useLocale } from '../../lib/locale.jsx'

export default function PaymentBadges({ className = '' }) {
  const { t } = useLocale()
  return (
    <section aria-labelledby="footer-pagos" className={`flex flex-wrap items-center gap-x-4 gap-y-3 lg:gap-x-3 lg:gap-y-2 xl:flex-nowrap ${className}`} data-testid="footer-payments">
      <h2 id="footer-pagos" className="shrink-0 whitespace-nowrap font-display text-sm uppercase tracking-wide">{t('footer.payments')}</h2>
      <ul className="flex flex-wrap gap-2 lg:gap-1.5 xl:min-w-0 xl:flex-1 xl:flex-nowrap">
        {activePaymentBadges().map(({ id, logo, full }) => {
          const label = t(`footer.payLabel.${id}`)
          return (
            <li key={id} className="xl:min-w-0 xl:max-w-[80px] xl:flex-1">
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
