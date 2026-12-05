// Logo de la marca: versión clara o la de fondo oscuro según el tema activo.
import { BRAND } from '../../shared/brand.js'
import { useTheme } from '../../lib/theme.jsx'

export default function BrandLogo({ className = '', loading }) {
  const { theme } = useTheme()
  const dark = theme === 'dark'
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
