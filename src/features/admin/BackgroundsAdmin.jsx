// Fondos globales (public.site_backgrounds): activar uno (o ninguno = fondo base), subir nuevos (.webp en
// catalog/backgrounds/) y eliminar los subidos. Los predeterminados solo se activan/desactivan.
import { useEffect, useId, useState } from 'react'
import { useAdminApi } from './adminApi.js'
import { useLocale } from '../../lib/locale.jsx'

export default function BackgroundsAdmin() {
  const api = useAdminApi()
  const { t } = useLocale()
  const id = useId()
  const [list, setList] = useState(null)
  const [busy, setBusy] = useState(null) // id del fondo en curso | 'upload' | 'none'
  const [file, setFile] = useState(null)
  const [label, setLabel] = useState('')
  const [preview, setPreview] = useState(null)
  const [error, setError] = useState(null)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    let cancelled = false
    api.listBackgrounds().then(
      (rows) => !cancelled && setList(rows),
      (e) => !cancelled && setError(t('admin.backgrounds.loadError', { message: e.message })),
    )
    return () => {
      cancelled = true
    }
  }, [api, t])

  useEffect(() => {
    if (!file || typeof URL.createObjectURL !== 'function') return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL?.(url)
  }, [file])

  async function run(kind, action, message) {
    setBusy(kind)
    setError(null)
    setNotice(null)
    try {
      await action()
      setNotice(message)
      return true
    } catch (e) {
      setError(e.message)
      return false
    } finally {
      setBusy(null)
    }
  }

  const active = list?.find((b) => b.is_active) ?? null

  const toggle = (bg) =>
    bg.is_active
      ? run(bg.id, async () => setList(await api.activateBackground(null)), t('admin.backgrounds.deactivated'))
      : run(bg.id, async () => setList(await api.activateBackground(bg.id)), t('admin.backgrounds.activated', { label: bg.label }))

  const remove = (bg) => {
    if (!window.confirm(t('admin.backgrounds.confirmDelete', { label: bg.label }))) return
    run(bg.id, async () => {
      await api.deleteBackground(bg)
      setList((l) => l.filter((x) => x.id !== bg.id))
    }, t('admin.backgrounds.deleted'))
  }

  async function upload(e) {
    e.preventDefault()
    if (!file) return
    const ok = await run('upload', async () => {
      const created = await api.createBackground(file, label)
      setList((l) => [...(l ?? []), created])
    }, t('admin.backgrounds.uploaded'))
    if (ok) {
      setFile(null)
      setLabel('')
    }
  }

  return (
    <section className="space-y-4" aria-label={t('admin.backgrounds.title')}>
      <div>
        <h3 className="text-sm font-bold">{t('admin.backgrounds.title')}</h3>
        <p className="text-xs text-muted">{t('admin.backgrounds.hint')}</p>
      </div>

      {!list && !error && <p className="text-sm text-muted">{t('admin.backgrounds.loading')}</p>}

      {list && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-bold" data-testid="background-current">
              {active ? t('admin.backgrounds.activated', { label: active.label }) : t('admin.backgrounds.noneActive')}
            </p>
            {active && (
              <button type="button" disabled={!!busy} onClick={() => toggle(active)} className="vv-btn vv-btn-ghost min-h-[44px] text-sm">
                {t('admin.backgrounds.useNone')}
              </button>
            )}
          </div>

          <ul className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 md:grid-cols-3" aria-label={t('admin.backgrounds.list')}>
            {list.map((bg) => (
              <li
                key={bg.id}
                data-testid={`background-${bg.id}`}
                className="flex flex-col overflow-hidden rounded-brand bg-card"
                style={{ border: 'var(--border-hard)', boxShadow: bg.is_active ? 'var(--shadow-hard)' : 'var(--shadow-hard-sm)' }}
              >
                <div className="relative">
                  <img src={bg.image_url} alt="" loading="lazy" decoding="async" className="aspect-video w-full object-cover" />
                  {bg.is_active && <span className="vv-sticker absolute left-2 top-2 text-[10px]">{t('admin.backgrounds.active')}</span>}
                </div>
                <div className="flex flex-1 flex-col gap-2 p-2.5" style={{ borderTop: 'var(--border-hard)' }}>
                  <p className="font-title text-sm font-bold leading-tight">
                    {bg.label}
                    {bg.is_preset && <span className="ml-1.5 font-mono text-[11px] font-normal text-muted">· {t('admin.backgrounds.preset')}</span>}
                  </p>
                  <div className="mt-auto flex flex-wrap gap-2">
                    <button
                      type="button"
                      aria-pressed={bg.is_active}
                      aria-label={bg.is_active ? t('admin.backgrounds.deactivateAria', { label: bg.label }) : t('admin.backgrounds.activateAria', { label: bg.label })}
                      disabled={!!busy}
                      onClick={() => toggle(bg)}
                      className={`vv-btn min-h-[44px] flex-1 text-sm ${bg.is_active ? 'vv-btn-navy' : 'vv-btn-primary'}`}
                    >
                      {bg.is_active ? `✓ ${t('admin.backgrounds.active')}` : t('admin.backgrounds.activate')}
                    </button>
                    {!bg.is_preset && (
                      <button
                        type="button"
                        aria-label={t('admin.backgrounds.deleteAria', { label: bg.label })}
                        disabled={!!busy}
                        onClick={() => remove(bg)}
                        className="vv-btn vv-btn-ghost min-h-[44px] text-sm"
                      >
                        {t('admin.backgrounds.delete')}
                      </button>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <form onSubmit={upload} className="space-y-3 pt-4" style={{ borderTop: 'var(--border-hard)' }} aria-label={t('admin.backgrounds.upload')}>
        <div>
          <h4 className="text-sm font-bold">{t('admin.backgrounds.upload')}</h4>
          <p className="text-xs text-muted">{t('admin.backgrounds.uploadHint')}</p>
        </div>
        {preview && <img src={preview} alt="" className="aspect-video w-full max-w-sm rounded-brand object-cover" style={{ border: 'var(--border-hard)' }} />}
        <label htmlFor={`${id}-label`} className="block max-w-sm">
          <span className="mb-1 block text-sm font-bold">{t('admin.backgrounds.label')}</span>
          <input
            id={`${id}-label`}
            type="text"
            maxLength={80}
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={t('admin.backgrounds.labelPlaceholder')}
            className="vv-input min-h-[44px]"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`${id}-file`} className="vv-btn vv-btn-ghost min-h-[44px] cursor-pointer text-sm">
            {t('admin.backgrounds.choose')}
          </label>
          <input
            id={`${id}-file`}
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null)
              setError(null)
              setNotice(null)
            }}
          />
          <button type="submit" disabled={!file || !!busy} className="vv-btn vv-btn-primary">
            {busy === 'upload' ? t('admin.backgrounds.uploading') : t('admin.backgrounds.submit')}
          </button>
          {file && <span className="font-mono text-xs text-muted">{file.name}</span>}
        </div>
      </form>

      {error && <p role="alert" className="text-sm font-bold">{error}</p>}
      {notice && <p role="status" className="text-sm font-bold text-primary-dark">{notice}</p>}
    </section>
  )
}
