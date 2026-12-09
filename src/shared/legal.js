// Versión vigente de Términos, Políticas y Cookies (docs/politicas_y_condiciones_de_vitrina_vintage.md §7–11).
// Debe coincidir con public.current_terms_version() en supabase/schema.sql: el servidor registra esa versión
// y la fecha (now()) al aceptar; el navegador nunca envía fechas.
export const TERMS_VERSION = '2026-12-v1'
export const TERMS_EFFECTIVE = '2026-12-08'

/** Pestaña de /politicas con las cláusulas legales (§7–11). */
export const LEGAL_TAB_ID = 'legal'

/** Formato que acepta la base (check de customer_profiles.terms_version). */
export const isTermsVersion = (v) => /^\d{4}-\d{2}-v\d+$/.test(String(v ?? ''))

/** El perfil todavía no registró su aceptación de Términos / Políticas / Cookies. */
export const needsTermsAcceptance = (profile) => !profile?.accepted_terms_at
