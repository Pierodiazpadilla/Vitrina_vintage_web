// Footer: franja turquesa de confianza · identidad / atención al coleccionista / información de la empresa / contacto,
// redes y reseñas (4 columnas en PC, 2 en tablet, apilado en móvil) · franja inferior con métodos de pago y copyright.
// Un enlace cuya URL aún no existe (COMPLAINTS_BOOK_URL) no se muestra hasta cargarla.
// Abajo a la derecha se deja libre la columna de la mascota / WhatsApp / "↑ Subir" (pr-* de pagos y copyright).
import { Link } from 'react-router-dom'
import { BRAND, COMPLAINTS_BOOK_URL, REVIEW_LINKS, SOCIAL_LINKS } from '../../shared/brand.js'
import { CONTACT_EMAIL, WHATSAPP_DISPLAY } from '../../shared/contact.js'
import { generalMessage, waLink } from '../../shared/whatsapp.js'
import { useLocale } from '../../lib/locale.jsx'
import { useSettings } from '../../lib/storeSettings.js'
import PaymentBadges from './PaymentBadges.jsx'
import { IconBook, IconFacebook, IconGlobe, IconInstagram, IconMail, IconMedal, IconPhone, IconThreads, IconTikTok, IconTruck, IconX, IconYouTube, LogoFacebook, LogoGoogleMaps } from './icons.jsx'

const SOCIAL_ICONS = { facebook: IconFacebook, instagram: IconInstagram, tiktok: IconTikTok, youtube: IconYouTube, threads: IconThreads, x: IconX }
const REVIEW_LOGOS = { 'google-maps': LogoGoogleMaps, facebook: LogoFacebook }
const NEW_TAB = { target: '_blank', rel: 'noopener noreferrer' }

// 44 px para el dedo; en PC con mouse la fila se compacta
const LINK = 'inline-flex min-h-[44px] items-center gap-2 text-navy underline-offset-4 hover:underline lg:[@media(pointer:fine)]:min-h-[36px]'
const HEADING = 'font-title text-lg font-bold'
const PAGE_X = 'px-4 md:px-6 lg:px-8'

/** Bandera del Perú (el emoji no se dibuja en Windows: sale "PE"). */
function PeruFlag() {
  return (
    <svg viewBox="0 0 18 12" width="21" height="14" aria-hidden="true" focusable="false" className="shrink-0" style={{ border: '1px solid var(--color-navy)' }}>
      <path fill="var(--color-flag-red)" d="M0 0h6v12H0zM12 0h6v12h-6z" />
      <path fill="var(--color-brand-white)" d="M6 0h6v12H6z" />
    </svg>
  )
}

function LinkList({ title, children, testId }) {
  return (
    <section aria-label={title} data-testid={testId}>
      <h2 className={HEADING}>{title}</h2>
      <ul className="mt-1 text-[15px]">{children}</ul>
    </section>
  )
}

export default function Footer() {
  const { t, lang } = useLocale()
  const { mascot_variant: variant } = useSettings()
  const mascot = BRAND.mascots[variant] ?? BRAND.mascot
  const reviews = REVIEW_LINKS.filter((r) => r.url)
  const policy = (hash, key) => <li><Link className={LINK} to={`/politicas#${hash}`}>{t(key)}</Link></li>
  // "Quiénes somos" es el bloque de identidad de este mismo footer: baja ahí sin tocar la URL (ni los filtros)
  const showAbout = (e) => {
    e.preventDefault()
    const about = document.getElementById('quienes-somos')
    about?.scrollIntoView?.({ block: 'center' })
    about?.focus?.({ preventScroll: true })
  }

  return (
    <footer id="pie-de-pagina" className="vv-anchor mt-16 bg-card pb-28 lg:pb-8" style={{ borderTop: 'var(--divider)' }}>
      <ul
        data-testid="footer-trust"
        className={`grid gap-x-6 gap-y-2 bg-[var(--color-header)] py-4 font-title text-[15px] font-bold text-[var(--color-brand-navy)] md:grid-cols-3 ${PAGE_X}`}
        style={{ borderBottom: 'var(--divider)' }}
      >
        {[[IconTruck, t('footer.trustPeru')], [IconGlobe, t('footer.trustWorld')], [IconMedal, t('footer.trustYears', { years: BRAND.yearsActive })]].map(([Icon, text]) => (
          <li key={text} className="flex items-center justify-center gap-2 text-center"><Icon className="shrink-0" /> {text}</li>
        ))}
      </ul>

      <div className={`grid gap-x-8 gap-y-6 py-7 md:grid-cols-2 lg:grid-cols-[1.25fr_1fr_1fr_1.35fr] ${PAGE_X}`}>
        <section id="quienes-somos" tabIndex={-1} aria-label={t('footer.aboutUs')} className="outline-none">
          <div className="flex items-center gap-4 lg:gap-3 xl:gap-4" data-testid="footer-about">
            <img
              src={mascot}
              alt={t('footer.mascotAlt')}
              width="144"
              height="144"
              loading="lazy"
              decoding="async"
              className="vv-mascot-img h-28 w-28 shrink-0 object-contain lg:h-24 lg:w-24 xl:h-28 xl:w-28"
              data-testid="footer-mascot"
            />
            <div className="min-w-0">
              <p className="notranslate font-display text-xl leading-tight text-primary-dark" translate="no" data-testid="footer-brand">VITRINA VINTAGE</p>
              <p className="mt-1 font-title text-sm font-bold leading-tight">{t('footer.tagline')}</p>
              <p className="mt-2 flex items-center gap-2 text-[15px]"><PeruFlag /> {t('footer.location')}</p>
            </div>
          </div>
          <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-muted">{t('footer.about', { year: BRAND.since })}</p>
        </section>

        <LinkList title={t('footer.support')} testId="footer-support">
          {policy('guia', 'footer.guide')}
          {policy('preventas', 'footer.preorders')}
          {policy('pagos', 'footer.paymentMethods')}
          {policy('guia', 'footer.faq')}
          {policy('cambios', 'footer.returns')}
        </LinkList>

        <LinkList title={t('footer.company')} testId="footer-company">
          <li><a className={LINK} href="#quienes-somos" onClick={showAbout}>{t('footer.aboutUs')}</a></li>
          {policy('legal', 'footer.terms')}
          {policy('privacidad', 'footer.privacy')}
          {policy('cortesias', 'footer.courtesies')}
          {COMPLAINTS_BOOK_URL && (
            <li><a className={LINK} href={COMPLAINTS_BOOK_URL} {...NEW_TAB}><IconBook className="shrink-0" /> {t('footer.complaintsBook')}</a></li>
          )}
        </LinkList>

        <div className="space-y-4">
          <LinkList title={t('footer.contact')} testId="footer-contact">
            <li>
              <a className={LINK} href={waLink(generalMessage(lang))} aria-label={`WhatsApp +51 ${WHATSAPP_DISPLAY}`} {...NEW_TAB}>
                <IconPhone className="shrink-0" /> <span className="notranslate font-mono" translate="no">+51 {WHATSAPP_DISPLAY}</span>
              </a>
            </li>
            <li>
              <a className={`${LINK} max-w-full`} href={`mailto:${CONTACT_EMAIL}`}>
                <IconMail className="shrink-0" /> <span className="notranslate min-w-0 break-words" translate="no">{CONTACT_EMAIL}</span>
              </a>
            </li>
          </LinkList>

          <section aria-labelledby="footer-siguenos">
            <h2 id="footer-siguenos" className={HEADING}>{t('footer.follow')}</h2>
            <ul className="mt-2 flex max-w-full flex-wrap gap-2 lg:max-w-[160px] xl:max-w-full" aria-label={t('footer.social')}>
              {SOCIAL_LINKS.map((s) => {
                const Icon = SOCIAL_ICONS[s.id]
                return (
                  <li key={s.id}>
                    <a
                      className="vv-social vv-press inline-flex h-11 w-11 items-center justify-center rounded-brand"
                      href={s.url}
                      {...NEW_TAB}
                      aria-label={s.label}
                      title={s.label}
                      data-testid={`social-${s.id}`}
                    >
                      <Icon width="22" height="22" />
                    </a>
                  </li>
                )
              })}
            </ul>
          </section>

          {reviews.length > 0 && (
            <section aria-labelledby="footer-resenas" data-testid="footer-reviews">
              <h2 id="footer-resenas" className={HEADING}>{t('footer.reviews')}</h2>
              <p className="mt-1 max-w-md text-sm text-muted">{t('footer.reviewsText')}</p>
              <ul className="flex flex-wrap items-center gap-x-5 text-[15px]">
                {reviews.map((r) => {
                  const Logo = REVIEW_LOGOS[r.id]
                  return (
                    <li key={r.id}>
                      <a className={`${LINK} font-bold`} href={r.url} aria-label={t('footer.reviewsOn', { site: r.label })} {...NEW_TAB}>
                        <Logo className="shrink-0" /> {r.label}
                      </a>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>
      </div>

      <PaymentBadges className="border-t border-[color-mix(in_srgb,var(--color-navy)_25%,transparent)] py-4 pl-4 pr-4 md:px-6 lg:pl-8 lg:pr-48" />

      <p className="w-full pl-4 pr-24 text-sm text-muted md:pl-6 lg:pl-8 lg:pr-48" data-testid="footer-copyright">
        © {new Date().getFullYear()} <span className="notranslate" translate="no">{BRAND.name}</span> · {t('footer.copyright')}
      </p>
    </footer>
  )
}
