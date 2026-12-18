// La mascota activa de la tienda (store_settings.mascot_variant), con una reacción corta.
import { BRAND } from '../../shared/brand.js'
import { useSettings } from '../../lib/storeSettings.js'

export function useMascotUrl() {
  return BRAND.mascots[useSettings().mascot_variant] ?? BRAND.mascot
}

/** mood: 'idle' | 'happy' | 'sad'. Cambiar `key` repite la reacción. */
export default function Mascot({ mood = 'idle', className = '' }) {
  return <img src={useMascotUrl()} alt="" draggable={false} data-testid="arcade-mascot" data-mood={mood} className={`vv-arc-mascot object-contain ${className}`} />
}
