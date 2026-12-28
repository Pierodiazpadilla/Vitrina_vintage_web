// Marca del panel: Vin en su recuadro azul marino + "ADMIN". La tienda sigue con BrandLogo.
export const ADMIN_ICON = '/images/admin-vin.svg'

export default function AdminLogo({ className = '', size = 40 }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} data-testid="admin-logo">
      <img src={ADMIN_ICON} alt="Vitrina Vintage" width={size} height={size} />
      <span className="font-display text-sm uppercase tracking-wide text-navy">Admin</span>
    </span>
  )
}
