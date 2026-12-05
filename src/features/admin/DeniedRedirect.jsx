import { Navigate } from 'react-router-dom'

/**
 * Cuenta sin permiso de admin (p. ej. un cliente registrado): vuelve a la tienda sin cerrar su sesión,
 * así sigue con su cuenta y sus cupones. El panel queda bloqueado igual (y la RLS sigue siendo la barrera real).
 */
export default function DeniedRedirect() {
  return <Navigate to="/" replace state={{ adminDenied: true }} />
}
