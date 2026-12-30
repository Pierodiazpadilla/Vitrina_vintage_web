// Campaña de la tienda ("Ofertas" / "Deals"): nombre por idioma, si se muestra y qué productos entran.
// Se configura en /admin/promos/ofertas (store_settings.promo_* y products.is_in_promo).
// Mismos límites que supabase/migrations/20261220130000_promo_section.sql.
export const PROMO_TITLE_MAX = 40

export const PROMO_DEFAULTS = Object.freeze({
  promo_section_enabled: true,
  promo_section_title_es: 'Ofertas',
  promo_section_title_en: 'Deals',
  promo_include_discounted: true,
})

const cleanTitle = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()

/** Campos de la campaña de una fila de store_settings; lo que falte o no valga cae al default. */
export function normalizePromo(row) {
  const bool = (key) => (typeof row?.[key] === 'boolean' ? row[key] : PROMO_DEFAULTS[key])
  const title = (key) => cleanTitle(row?.[key]).slice(0, PROMO_TITLE_MAX) || PROMO_DEFAULTS[key]
  return {
    promo_section_enabled: bool('promo_section_enabled'),
    promo_section_title_es: title('promo_section_title_es'),
    promo_section_title_en: title('promo_section_title_en'),
    promo_include_discounted: bool('promo_include_discounted'),
  }
}

/** Formulario del panel → columnas; `ok` es false si falta un nombre o es muy largo. */
export function parsePromoForm(form) {
  const value = {
    promo_section_enabled: !!form.promo_section_enabled,
    promo_section_title_es: cleanTitle(form.promo_section_title_es),
    promo_section_title_en: cleanTitle(form.promo_section_title_en),
    promo_include_discounted: !!form.promo_include_discounted,
  }
  const ok = ['promo_section_title_es', 'promo_section_title_en']
    .every((key) => value[key].length >= 1 && value[key].length <= PROMO_TITLE_MAX)
  return { ok, value }
}

export const promoTitle = (settings, lang = 'es') =>
  (lang === 'en' ? settings.promo_section_title_en : settings.promo_section_title_es)

/** Nombre propio de la campaña ("Navidad"…), o null si sigue con el inicial: entonces cada sitio usa su propio texto. */
export function customPromoTitle(settings, lang = 'es') {
  const title = promoTitle(settings, lang)
  return title && title.toLowerCase() !== promoTitle(PROMO_DEFAULTS, lang).toLowerCase() ? title : null
}

/** Entra por su descuento, sin haberlo agregado a mano. */
export const isAutoPromo = (p, settings = PROMO_DEFAULTS) =>
  !p.is_in_promo && settings.promo_include_discounted && Number(p.discount_percent) > 0

/** Publicado y agregado a mano, o con descuento si la campaña los suma sola. */
export const inPromo = (p, settings = PROMO_DEFAULTS) =>
  p.status === 'published' && (!!p.is_in_promo || isAutoPromo(p, settings))
