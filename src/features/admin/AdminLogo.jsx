// Marca del panel: la mascota activa de la tienda (store_settings.mascot_variant) + "ADMIN".
import { BRAND } from '../../shared/brand.js'
import { DEFAULT_SETTINGS, useSettings } from '../../lib/storeSettings.js'

/** Hasta conocer los ajustes (primera visita o sin red) sale la normal, no la navideña por defecto. */
function useAdminMascot() {
  const settings = useSettings()
  return (settings !== DEFAULT_SETTINGS && BRAND.mascots[settings.mascot_variant]) || BRAND.mascots.normal
}

/** `large`: pantalla de login. */
export default function AdminLogo({ className = '', large = false }) {
  const src = useAdminMascot()
  const size = large ? 144 : 60
  return (
    <span className={`inline-flex items-center ${large ? 'gap-1' : ''} ${className}`} data-testid="admin-logo">
      {/* La imagen trae aire transparente alrededor: los márgenes negativos lo descuentan, sin recortar el aura */}
      <img
        src={src}
        alt="Mascota de Vitrina Vintage"
        width={size}
        height={size}
        draggable={false}
        className={`max-w-none shrink-0 select-none object-contain ${large ? '-my-3 -ml-5 h-36 w-36' : '-my-2 -ml-2 h-[60px] w-[60px]'}`}
      />
      <span className={`font-display uppercase tracking-wide text-navy ${large ? 'text-2xl' : 'text-sm'}`}>Admin</span>
    </span>
  )
}
