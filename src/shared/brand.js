// Datos de la marca que aparecen en la interfaz.
export const BRAND = {
  name: 'Vitrina Vintage',
  tagline: 'Coleccionistas como tú',
  logo: '/images/logo.png',
  logoDark: '/images/logo-dark.png',
  // Mascota flotante: la versión se elige en /admin/configuracion (store_settings.mascot_variant).
  mascot: '/images/MASCOTA%20navidad.webp',
  mascots: {
    christmas: '/images/MASCOTA%20navidad.webp',
    normal: '/images/MASCOTA%20normal.webp',
  },
  claimDays: 5,
  since: 2018,
  yearsActive: 7, // "Más de N años de trayectoria" (footer)
}

// Redes oficiales.
export const SOCIAL_LINKS = [
  { id: 'facebook', label: 'Facebook', url: 'https://www.facebook.com/vitrinavintageperu' },
  { id: 'instagram', label: 'Instagram', url: 'https://www.instagram.com/vitrinavintageperu/' },
  { id: 'tiktok', label: 'TikTok', url: 'https://www.tiktok.com/@vitrinavintageperu' },
  { id: 'youtube', label: 'YouTube', url: 'https://www.youtube.com/@VitrinaVintage' },
  { id: 'threads', label: 'Threads', url: 'https://www.threads.com/@vitrinavintageperu' },
  { id: 'x', label: 'X', url: 'https://x.com/vitrinavintagep?s=11' },
]

/** Dónde leer reseñas (footer). Sin `url` no se muestra: falta la ficha real de Google Maps. */
export const REVIEW_LINKS = [
  { id: 'google-maps', label: 'Google Maps', url: null },
  { id: 'facebook', label: 'Facebook', url: SOCIAL_LINKS.find((s) => s.id === 'facebook').url },
]

/** Libro de Reclamaciones virtual. null = aún no existe; el footer no lo muestra hasta cargar la URL real. */
export const COMPLAINTS_BOOK_URL = null

export { GENERAL_MESSAGE as GENERAL_WA_MESSAGE } from './whatsapp.js'
