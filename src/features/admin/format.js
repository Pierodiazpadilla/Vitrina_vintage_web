/** Fecha corta en hora de Lima; "—" si no hay. */
export function fmtDate(iso) {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString('es-PE', { dateStyle: 'medium', timeZone: 'America/Lima' })
  } catch {
    return iso
  }
}
