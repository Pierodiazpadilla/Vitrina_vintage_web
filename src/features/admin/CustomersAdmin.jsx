// Clientes registrados: ver, buscar, copiar correos (solo quienes aceptan novedades) o exportar la lista.
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { customersToCsv, filterCustomers, limaDate, marketingEmails } from '../../shared/customers.js'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { copyText } from '../../lib/clipboard.js'
import { fmtDate } from './format.js'
import { useAdminApi } from './adminApi.js'

/** Descarga un archivo generado en el navegador. */
function download(filename, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }))
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function CustomersPanel({ api }) {
  const id = useId()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState(null)
  const [query, setQuery] = useState('')
  const [notice, setNotice] = useState(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  useEffect(() => {
    let alive = true
    api.listCustomers().then((r) => alive && setRows(r), (e) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [api])

  const visible = useMemo(() => filterCustomers(rows ?? [], query), [rows, query])

  if (error && !rows) return <p role="alert" className="font-bold">No se pudieron cargar los clientes: {error}</p>
  if (!rows) return <LoadingFace label="Cargando clientes" />

  const emails = marketingEmails(visible)
  const flash = (text) => {
    setNotice(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => setNotice(null), 3000)
  }

  return (
    <section aria-label="Clientes registrados" className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-[220px] flex-1">
          <label htmlFor={`${id}-q`} className="mb-1 block text-sm font-bold">Buscar cliente</label>
          <input id={`${id}-q`} type="search" className="vv-input" placeholder="Nombre, correo o teléfono" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <button
          type="button"
          className="vv-btn vv-btn-primary"
          disabled={emails.length === 0}
          onClick={async () => flash((await copyText(emails.join(', '))) ? `${emails.length} correos copiados (solo quienes aceptan novedades).` : 'No se pudo copiar.')}
        >
          Copiar correos ({emails.length})
        </button>
        <button
          type="button"
          className="vv-btn vv-btn-ghost"
          disabled={visible.length === 0}
          onClick={() => download(`clientes-vitrina-vintage-${limaDate(new Date().toISOString())}.csv`, customersToCsv(visible))}
        >
          Exportar CSV
        </button>
      </div>
      {notice && <p role="status" className="text-sm font-bold text-primary-dark">{notice}</p>}
      <p className="text-sm text-muted">
        <span className="font-mono">{visible.length}</span> de <span className="font-mono">{rows.length}</span> clientes ·{' '}
        <span className="font-mono">{marketingEmails(rows).length}</span> aceptan novedades
      </p>
      {visible.length === 0 ? (
        <p className="py-6 text-center text-muted"><span className="font-display text-2xl" aria-hidden="true">^ ^</span><br />{rows.length ? 'Sin resultados para esa búsqueda.' : 'Aún no hay clientes registrados.'}</p>
      ) : (
        <div className="vv-scroll-x overflow-x-auto rounded-brand bg-card" style={{ border: 'var(--border-hard)' }}>
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="bg-navy text-card">
              <tr>
                <th scope="col" className="px-3 py-2">Nombre</th>
                <th scope="col" className="px-3 py-2">Correo</th>
                <th scope="col" className="px-3 py-2">Teléfono</th>
                <th scope="col" className="px-3 py-2">Novedades</th>
                <th scope="col" className="px-3 py-2">Registro</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((r) => (
                <tr key={r.user_id} className="border-t-2 border-[var(--color-navy)]" data-testid={`customer-${r.email}`}>
                  <td className="px-3 py-2 font-bold">{r.full_name}</td>
                  <td className="break-all px-3 py-2 font-mono text-xs">{r.email}</td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{r.phone || '—'}</td>
                  <td className="px-3 py-2">
                    <span className={`vv-sticker ${r.accepts_marketing ? 'vv-sticker-cyan' : ''}`}>{r.accepts_marketing ? 'Suscrito' : 'No'}</span>
                  </td>
                  <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{fmtDate(r.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

export default function CustomersAdmin() {
  const api = useAdminApi()
  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-6">
      <div>
        <h1 className="font-display text-2xl">CLIENTES REGISTRADOS</h1>
        <p className="text-sm text-muted">La lista de correos de tus coleccionistas.</p>
      </div>
      <CustomersPanel api={api} />
    </main>
  )
}
