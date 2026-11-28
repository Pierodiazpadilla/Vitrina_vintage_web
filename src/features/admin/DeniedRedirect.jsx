import { useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { useAdminSession } from './auth.js'

/** Cuenta sin permiso de admin: se cierra su sesión y vuelve a la tienda. */
export default function DeniedRedirect() {
  const { signOut } = useAdminSession()
  useEffect(() => {
    signOut()
  }, [signOut])
  return <Navigate to="/" replace state={{ adminDenied: true }} />
}
