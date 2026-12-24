// Fila de insignias de pago del footer: rectángulos iguales, blancos en claro y oscuro, con el nombre de cada medio en
// SVG local (sin CDN). Son rótulos propios en el color de cada marca (--pay-* en index.css), no sus logotipos oficiales.
import { activePaymentBadges } from '../../shared/paymentBadges.js'
import { useLocale } from '../../lib/locale.jsx'

/** Rótulo de una o dos líneas, centrado en un lienzo de 72 × 24. */
function Wordmark({ id, lines }) {
  const longest = Math.max(...lines.map((l) => l.length))
  const size = lines.length > 1 ? 10 : longest > 8 ? 11.5 : 14
  return (
    <text fill={`var(--pay-${id})`} fontSize={size} fontWeight="700" textAnchor="middle" fontFamily="'Chakra Petch', system-ui, sans-serif">
      {lines.map((line, i) => (
        <tspan key={line} x="36" y={12 + size * 0.35 + (i - (lines.length - 1) / 2) * (size + 0.5)}>{line}</tspan>
      ))}
    </text>
  )
}

const ICONS = {
  card: <path d="M2 6h16v12H2zM2 10h16M5 14.5h4" />,
  cash: <><path d="M2 7h16v10H2z" /><circle cx="10" cy="12" r="2.2" /></>,
}

function BadgeArt({ id, text }) {
  if (ICONS[id]) {
    return (
      <>
        <g transform="translate(4 2.4) scale(0.8)" fill="none" stroke={`var(--pay-${id})`} strokeWidth="2.2">{ICONS[id]}</g>
        <text x="23" y="15.8" fill={`var(--pay-${id})`} fontSize="11" fontWeight="700" fontFamily="'Chakra Petch', system-ui, sans-serif">{text}</text>
      </>
    )
  }
  return <Wordmark id={id} lines={text.split(' ')} />
}

export default function PaymentBadges({ className = '' }) {
  const { t } = useLocale()
  return (
    <section aria-labelledby="footer-pagos" className={className} data-testid="footer-payments">
      <h2 id="footer-pagos" className="font-display text-sm uppercase tracking-wide">{t('footer.payments')}</h2>
      <ul className="mt-3 flex flex-wrap gap-2">
        {activePaymentBadges().map(({ id, name }) => {
          const label = t(`footer.payLabel.${id}`)
          return (
            <li key={id}>
              <span role="img" aria-label={label} title={label} data-testid={`pay-${id}`} className="vv-pay notranslate" translate="no">
                <svg viewBox="0 0 72 24" width="72" height="24" aria-hidden="true" focusable="false">
                  <BadgeArt id={id} text={name ?? t(`footer.pay.${id}`)} />
                </svg>
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
