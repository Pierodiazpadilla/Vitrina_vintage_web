// Footer a ancho completo: la mascota grande (versión activa en store_settings) con el texto de la tienda al costado, guía de compra con
// Términos y condiciones / Políticas, WhatsApp y redes solo con íconos en los colores de la marca.
import { Link } from 'react-router-dom'
import { BRAND, SOCIAL_LINKS } from '../../shared/brand.js'
import { WHATSAPP_DISPLAY } from '../../shared/contact.js'
import { generalMessage, waLink } from '../../shared/whatsapp.js'
import { useLocale } from '../../lib/locale.jsx'
import { useSettings } from '../../lib/storeSettings.js'
import { IconFacebook, IconInstagram, IconThreads, IconTikTok, IconWhatsApp, IconX, IconYouTube } from './icons.jsx'

const SOCIAL_ICONS = { facebook: IconFacebook, instagram: IconInstagram, tiktok: IconTikTok, youtube: IconYouTube, threads: IconThreads, x: IconX }

export default function Footer() {
  const { t, lang } = useLocale()
  const { mascot_variant: variant } = useSettings()
  const mascot = BRAND.mascots[variant] ?? BRAND.mascot
  const linked = SOCIAL_LINKS.filter((s) => s.url)
  const unlinked = SOCIAL_LINKS.filter((s) => !s.url).map((s) => s.label)
  const link = 'inline-flex min-h-[44px] items-center text-navy underline-offset-4 hover:underline'

  return (
    <footer id="pie-de-pagina" className="vv-anchor mt-16 bg-card pb-28 lg:pb-10" style={{ borderTop: 'var(--divider)' }}>
      <div className="grid w-full gap-8 px-4 pt-8 md:grid-cols-[1.6fr_1fr_1fr] md:px-6 lg:px-8">
        {/* Mascota grande a la izquierda y el texto de la tienda a su costado */}
        <div className="flex items-center gap-4 sm:gap-5" data-testid="footer-about">
          <img
            src={mascot}
            alt={t('footer.mascotAlt')}
            width="208"
            height="208"
            loading="lazy"
            decoding="async"
            className="vv-mascot-img h-28 w-28 shrink-0 object-contain sm:h-36 sm:w-36 md:h-44 md:w-44 lg:h-52 lg:w-52"
            data-testid="footer-mascot"
          />
          <p className="min-w-0 max-w-sm text-sm text-muted sm:text-[15px]">{t('footer.about')}</p>
        </div>

        <div>
          <h2 className="font-title text-lg font-bold">{t('footer.buyCalm')}</h2>
          <ul className="mt-2 text-[15px]">
            <li><Link className={`${link} font-bold !text-primary-dark`} to="/politicas">{t('footer.terms')}</Link></li>
            <li><Link className={link} to="/politicas">{t('footer.guide')}</Link></li>
            <li><Link className={link} to="/politicas#preventas">{t('footer.preorders')}</Link></li>
            <li><Link className={link} to="/politicas#garantia">{t('footer.claims', { days: BRAND.claimDays })}</Link></li>
            <li><Link className={link} to="/politicas#cortesias">{t('footer.courtesies')}</Link></li>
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
            <IconWhatsApp /> <span className="font-mono">+51 {WHATSAPP_DISPLAY}</span>
          </a>
          {linked.length > 0 && (
            <>
              <h2 className="mt-6 font-title text-lg font-bold">{t('footer.follow')}</h2>
              <ul className="mt-2 flex max-w-full flex-wrap gap-2" aria-label={t('footer.social')}>
                {linked.map((s) => {
                  const Icon = SOCIAL_ICONS[s.id]
                  return (
                    <li key={s.id}>
                      <a
                        className="vv-social vv-press inline-flex h-11 w-11 items-center justify-center rounded-brand"
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={s.label}
                        title={s.label}
                        data-testid={`social-${s.id}`}
                      >
                        {Icon ? <Icon width="22" height="22" /> : <span className="font-mono text-xs font-bold">{s.label.slice(0, 2)}</span>}
                      </a>
                    </li>
                  )
                })}
              </ul>
              <p className="mt-3 text-sm text-muted">{t('footer.ratings')}</p>
            </>
          )}
          {unlinked.length > 0 && (
            <p className="mt-4 text-sm text-muted">{t('footer.findUs', { list: unlinked.join(', ') })}</p>
          )}
        </div>
      </div>
      <p className="mt-8 w-full px-4 font-display text-xs text-muted md:px-6 lg:px-8">
        © {new Date().getFullYear()} <span className="notranslate" translate="no" data-testid="footer-brand">VITRINA VINTAGE</span> · {t('footer.tagline')}
      </p>
    </footer>
  )
}
