import { Navigate, useLocation } from 'react-router-dom'
import { useAdminSession } from './auth.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import DeniedRedirect from './DeniedRedirect.jsx'

export default function AdminGuard({ children }) {
  const { status } = useAdminSession()
  const location = useLocation()

  if (status === 'loading') return <LoadingFace label="Revisando tu sesión" />
  if (status === 'unconfigured') {
    return (
      <div className="mx-auto max-w-md px-4 py-16 text-center">
        <h1 className="font-title text-2xl font-bold">Falta configurar Supabase</h1>
        <p className="mt-2 text-muted">Define VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY para usar el panel.</p>
      </div>
    )
  }
  if (status === 'anon') {
    const next = encodeURIComponent(location.pathname + location.search)
    return <Navigate to={`/admin/login?next=${next}`} replace />
  }
  if (status !== 'admin') return <DeniedRedirect />
  return children
}
