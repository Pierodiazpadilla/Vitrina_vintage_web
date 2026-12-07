// Logo de la marca: versión clara o la de fondo oscuro según el tema activo.
// onColor: siempre la versión de letras blancas (sobre el header turquesa el wordmark cian desaparecería).
import { BRAND } from '../../shared/brand.js'
import { useTheme } from '../../lib/theme.jsx'

export default function BrandLogo({ className = '', loading, onColor = false }) {
  const { theme } = useTheme()
  const dark = onColor || theme === 'dark'
  return (
    <img
      src={dark ? BRAND.logoDark : BRAND.logo}
      alt="Vitrina Vintage"
      width={dark ? 267 : 260}
      height={dark ? 119 : 113}
      loading={loading}
      className={className}
    />
  )
}
