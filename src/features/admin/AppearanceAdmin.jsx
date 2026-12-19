// Apariencia de la tienda: mascota flotante (navideña/normal) y fondos globales (ver BackgroundsAdmin).
import { useEffect, useState } from 'react'
import LoadingFace from '../catalog/LoadingFace.jsx'
import { useAdminApi } from './adminApi.js'
import BackgroundsAdmin from './BackgroundsAdmin.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { BRAND } from '../../shared/brand.js'
import { DEFAULT_MASCOT_VARIANT, MASCOT_VARIANTS } from '../../shared/taxonomy.js'

/** Mascota (interruptor de dos opciones) y fondos globales. */
function AppearanceSettings({ saved, onSaved }) {
  const api = useAdminApi()
  const { t } = useLocale()
  const [busy, setBusy] = useState(null) // 'mascot'
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)
  const variant = MASCOT_VARIANTS.includes(saved.mascot_variant) ? saved.mascot_variant : DEFAULT_MASCOT_VARIANT

  async function run(kind, action, message) {
    setBusy(kind)
    setError(null)
    setNotice(null)
    try {
      onSaved(await action())
      setNotice(message)
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(null)
    }
  }

  const chooseMascot = (next) => {
    if (next === variant || busy) return
    run('mascot', () => api.updateMascotVariant(next), t('admin.appearance.mascotSaved', { name: t(`admin.appearance.mascot.${next}`) }))
  }

  return (
    <section className="vv-box space-y-5 p-4" aria-label={t('admin.appearance.title')}>
      <div>
        <h1 className="font-title text-lg font-bold">{t('admin.appearance.title')}</h1>
        <p className="text-sm text-muted">{t('admin.appearance.intro')}</p>
      </div>

      <fieldset>
        <legend className="mb-2 text-sm font-bold">{t('admin.appearance.mascot')}</legend>
        <div className="grid grid-cols-2 gap-3 sm:max-w-md">
          {MASCOT_VARIANTS.map((v) => {
            const on = variant === v
            return (
              <button
                key={v}
                type="button"
                aria-pressed={on}
                disabled={busy === 'mascot'}
                onClick={() => chooseMascot(v)}
                className={`flex min-h-[44px] flex-col items-center gap-2 rounded-brand p-3 text-sm font-bold ${on ? 'bg-navy text-card' : 'bg-card'}`}
                style={{ border: 'var(--border-hard)', boxShadow: on ? 'var(--shadow-hard-sm)' : 'var(--shadow-hard)' }}
              >
                <img src={BRAND.mascots[v]} alt="" width="96" height="96" loading="lazy" className="h-20 w-20 object-contain" />
                {t(`admin.appearance.mascot.${v}`)}
              </button>
            )
          })}
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm font-bold">{error}</p>}
      {notice && <p role="status" className="text-sm font-bold text-primary-dark">{notice}</p>}

      <div className="pt-5" style={{ borderTop: 'var(--divider)' }}>
        <BackgroundsAdmin />
      </div>
    </section>
  )
}

export default function AppearanceAdmin() {
  const api = useAdminApi()
  const { t } = useLocale()
  const [saved, setSaved] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    api.getSettings().then((row) => alive && setSaved(row), (e) => alive && setError(e.message))
    return () => {
      alive = false
    }
  }, [api])

  if (error) return <p role="alert" className="p-6 font-bold">{t('admin.appearance.loadError', { message: error })}</p>
  if (!saved) return <LoadingFace label={t('admin.appearance.loading')} />
  return (
    <main className="mx-auto max-w-3xl px-4 py-6">
      <AppearanceSettings saved={saved} onSaved={(row) => setSaved((s) => ({ ...s, ...row }))} />
    </main>
  )
}
