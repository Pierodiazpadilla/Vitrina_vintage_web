/** Láminas como quedan tras la migración policy_images (una inactiva y una subida desde el panel). */
export const POLICY_IMAGES = [
  { id: 'p-lima', section_key: 'lima', label: 'Envíos locales', alt_text: 'Puntos de entrega en Lima', image_url: '/images/politicas/Envios%20Locales.webp', sort_order: 0, is_active: true, is_preset: true },
  { id: 'p-pre', section_key: 'preventas', label: 'Políticas de preventa', alt_text: null, image_url: '/images/politicas/Politicas%20de%20preventa%20.webp', sort_order: 1, is_active: true, is_preset: true },
  { id: 'p-legal', section_key: 'legal', label: 'Términos', alt_text: 'Antes de comprar', image_url: '/images/politicas/Terminos.webp', sort_order: 2, is_active: true, is_preset: true },
  { id: 'p-off', section_key: 'garantia', label: 'Garantía vieja', alt_text: null, image_url: 'https://x.supabase.co/storage/v1/object/public/catalog/politicas/off.webp', sort_order: 3, is_active: false, is_preset: false },
]
