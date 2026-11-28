import { Link } from 'react-router-dom'
import { BRAND, SOCIAL_LINKS } from '../../shared/brand.js'
import { generalMessage, waLink, WHATSAPP_NUMBER } from '../../shared/whatsapp.js'
import { useLocale } from '../../lib/locale.jsx'
import { IconWhatsApp } from './icons.jsx'

const prettyPhone = (n) => `+${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5, 8)} ${n.slice(8)}`

export default function Footer() {
  const { t, lang } = useLocale()
  const linked = SOCIAL_LINKS.filter((s) => s.url)
  const unlinked = SOCIAL_LINKS.filter((s) => !s.url).map((s) => s.label)

  return (
    <footer className="mt-16 bg-card pb-28 lg:pb-10" style={{ borderTop: 'var(--divider)' }}>
      <div className="mx-auto grid max-w-6xl gap-8 px-4 pt-8 md:grid-cols-[1.2fr_1fr_1fr]">
        <div>
          <img src={BRAND.logo} alt="Vitrina Vintage" width="460" height="182" loading="lazy" className="h-16 w-auto" />
          <p className="mt-3 max-w-xs text-sm text-muted">
            {t('footer.about')}
          </p>
        </div>

        <div>
          <h2 className="font-title text-lg font-bold">{t('footer.buyCalm')}</h2>
          <ul className="mt-2 space-y-1 text-[15px]">
            <li><Link className="inline-block py-2 font-bold text-primary-dark underline-offset-4 hover:underline" to="/politicas">{t('footer.guide')}</Link></li>
            <li><Link className="inline-block py-2 text-navy underline-offset-4 hover:underline" to="/politicas#preventas">{t('footer.preorders')}</Link></li>
            <li><Link className="inline-block py-2 text-navy underline-offset-4 hover:underline" to="/politicas#garantia">{t('footer.claims', { days: BRAND.claimDays })}</Link></li>
          </ul>
        </div>

        <div>
          <h2 className="font-title text-lg font-bold">{t('footer.write')}</h2>
          <a
            href={waLink(generalMessage(lang))}
            target="_blank"
            rel="noopener noreferrer"
            className="vv-btn vv-btn-primary mt-3"
          >
            <IconWhatsApp /> <span className="font-mono">{prettyPhone(WHATSAPP_NUMBER)}</span>
          </a>
          {linked.length > 0 && (
            <>
              <h2 className="mt-6 font-title text-lg font-bold">{t('footer.follow')}</h2>
              <ul className="mt-2 flex flex-wrap gap-2" aria-label={t('footer.social')}>
                {linked.map((s) => (
                  <li key={s.id}>
                    <a className="vv-btn vv-btn-ghost" href={s.url} target="_blank" rel="noopener noreferrer">{s.label}</a>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-sm text-muted">{t('footer.ratings')}</p>
            </>
          )}
          {unlinked.length > 0 && (
            <p className="mt-4 text-sm text-muted">{t('footer.findUs', { list: unlinked.join(', ') })}</p>
          )}
        </div>
      </div>
      <p className="mx-auto mt-8 max-w-6xl px-4 font-display text-xs text-muted">
        © {new Date().getFullYear()} VITRINA VINTAGE · {t('footer.tagline')}
      </p>
    </footer>
  )
}
