import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createAdminApi } from '../../src/features/admin/adminApi.js'
import { fetchActivePopup, markPopupSeen, POPUP_SEEN_KEY, popupSeen } from '../../src/lib/sitePopup.js'
import { popupStatus, toLocalInput, toPopupPatch } from '../../src/shared/popup.js'
import { MESSAGES } from '../../src/shared/i18n/index.js'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'
import { renderApp } from './helpers.jsx'

const HOUR = 3600e3
const at = (ms) => new Date(Date.now() + ms).toISOString()
const popup = (extra = {}) => ({ id: 'p1', image_url: '/pop.webp', alt_text: 'Preventa Mundial', link_url: null, frequency: 'session', is_active: true, starts_at: null, ends_at: null, ...extra })

let image // 'ok' | 'fail' | 'pending'
let pending
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  image = 'ok'
  pending = []
  vi.stubGlobal('Image', class {
    naturalWidth = 800
    naturalHeight = 1000
    set src(_url) {
      if (image === 'pending') pending.push(this)
      else setTimeout(() => (image === 'ok' ? this.onload() : this.onerror()))
    }
  })
})
afterEach(() => vi.unstubAllGlobals())

const settle = () => act(() => new Promise((r) => setTimeout(r, 40)))
const dialog = () => screen.findByRole('dialog', { name: 'Preventa Mundial' })
const none = async () => {
  await settle()
  expect(screen.queryByTestId('site-popup')).toBeNull()
}

describe('Anuncio emergente en la portada', () => {
  it('activo: se abre en "/" solo con la imagen, bloquea el scroll y sin enlace no es un link', async () => {
    renderApp('/', { popup: popup() })
    const box = within(await dialog())
    expect(box.getByRole('img', { name: 'Preventa Mundial' })).toHaveAttribute('src', '/pop.webp')
    expect(box.queryByRole('link')).toBeNull()
    expect(box.getByRole('button', { name: 'Cerrar anuncio' })).toBeInTheDocument()
    expect(document.body.style.overflow).toBe('hidden')
    expect(screen.getByTestId('popup-card').style.getPropertyValue('--ratio')).toBe('0.8')
  })

  it.each([
    ['inactivo', { is_active: false }],
    ['programado', { starts_at: at(HOUR) }],
    ['vencido', { ends_at: at(-HOUR) }],
  ])('%s: no aparece', async (_n, extra) => {
    renderApp('/', { popup: popup(extra) })
    await none()
  })

  it('dentro de su vigencia sí aparece', async () => {
    renderApp('/', { popup: popup({ starts_at: at(-HOUR), ends_at: at(HOUR) }) })
    expect(await dialog()).toBeInTheDocument()
  })

  it.each([
    ['×', () => userEvent.click(screen.getByRole('button', { name: 'Cerrar anuncio' }))],
    ['Escape', () => userEvent.keyboard('{Escape}')],
    ['clic fuera', () => userEvent.click(screen.getByTestId('popup-scrim'))],
  ])('cierra con %s y devuelve el scroll', async (_n, close) => {
    renderApp('/', { popup: popup() })
    await dialog()
    await close()
    expect(screen.queryByTestId('site-popup')).toBeNull()
    expect(document.body.style.overflow).toBe('')
  })

  it('Tab no sale de la ventana', async () => {
    renderApp('/', { popup: popup({ link_url: '/politicas' }) })
    const box = within(await dialog())
    await userEvent.tab()
    expect(box.getByRole('link')).toHaveFocus()
    await userEvent.tab()
    expect(box.getByRole('button')).toHaveFocus()
    await userEvent.tab()
    expect(box.getByRole('link')).toHaveFocus()
  })

  it('enlace interno: navega en la misma pestaña, cierra y queda como visto', async () => {
    renderApp('/', { popup: popup({ link_url: '/politicas' }) })
    const link = within(await dialog()).getByRole('link')
    expect(link).toHaveAttribute('href', '/politicas')
    expect(link).not.toHaveAttribute('target')
    await userEvent.click(link)
    expect(screen.queryByTestId('site-popup')).toBeNull()
    expect(await screen.findByRole('tablist', {}, { timeout: 5000 })).toBeInTheDocument()
    expect(popupSeen(popup())).toBe(true)
  })

  it('enlace externo: pestaña nueva segura, y se cierra', async () => {
    renderApp('/', { popup: popup({ link_url: 'https://instagram.com/x' }) })
    const link = within(await dialog()).getByRole('link')
    expect(link).toHaveAttribute('target', '_blank')
    expect(link).toHaveAttribute('rel', 'noopener noreferrer')
    fireEvent.click(link)
    expect(screen.queryByTestId('site-popup')).toBeNull()
  })

  it.each(['/admin/login', '/politicas', '/politicas?cortesia=ct0001', '/?cortesia=ct0001', '/p/db1082'])('no aparece en %s', async (path) => {
    renderApp(path, { popup: popup() })
    await none()
  })

  it('espera a que cargue la imagen; si falla, se omite y no cuenta como visto', async () => {
    image = 'pending'
    const { unmount } = renderApp('/', { popup: popup() })
    await none()
    await waitFor(() => expect(pending).toHaveLength(1))
    act(() => pending[0].onload())
    expect(await dialog()).toBeInTheDocument()
    unmount()
    sessionStorage.clear()
    image = 'fail'
    renderApp('/', { popup: popup() })
    await none()
    expect(popupSeen(popup())).toBe(false)
  })

  it('con otra ventana abierta espera a que se cierre', async () => {
    document.body.style.overflow = 'hidden'
    renderApp('/', { popup: popup() })
    await none()
    document.body.style.overflow = ''
    expect(await screen.findByTestId('site-popup', {}, { timeout: 2000 })).toBeInTheDocument()
  })

  it('una vez visto no vuelve a abrirse en la misma visita; "always" sí', async () => {
    const first = renderApp('/', { popup: popup() })
    await dialog()
    first.unmount()
    const second = renderApp('/', { popup: popup() })
    await none()
    second.unmount()
    const third = renderApp('/', { popup: popup({ frequency: 'always' }) })
    await dialog()
    third.unmount()
    renderApp('/', { popup: popup({ frequency: 'always' }) })
    expect(await dialog()).toBeInTheDocument()
  })
})

describe('Reglas y lectura', () => {
  it('estado según fechas', () => {
    expect(popupStatus(null)).toBe('inactive')
    expect(popupStatus(popup())).toBe('live')
    expect(popupStatus(popup({ starts_at: at(HOUR) }))).toBe('scheduled')
    expect(popupStatus(popup({ ends_at: at(-1) }))).toBe('expired')
  })

  it('session usa sessionStorage; daily, localStorage por día; otro anuncio cuenta como nuevo', () => {
    markPopupSeen(popup())
    expect(sessionStorage.getItem(POPUP_SEEN_KEY)).toBe('"p1"')
    expect(localStorage.getItem(POPUP_SEEN_KEY)).toBeNull()
    expect(popupSeen(popup({ id: 'p2' }))).toBe(false)
    const daily = popup({ frequency: 'daily' })
    markPopupSeen(daily)
    expect(popupSeen(daily)).toBe(true)
    localStorage.setItem(POPUP_SEEN_KEY, JSON.stringify({ id: 'p1', day: '2020-01-01' }))
    expect(popupSeen(daily)).toBe(false)
  })

  it('sin acceso a storage no se rompe', () => {
    const broken = { getItem: () => { throw new Error('bloqueado') }, setItem: () => { throw new Error('bloqueado') } }
    vi.stubGlobal('sessionStorage', broken)
    vi.stubGlobal('localStorage', broken)
    for (const frequency of ['session', 'daily', 'always']) {
      expect(() => markPopupSeen(popup({ frequency }))).not.toThrow()
      expect(popupSeen(popup({ frequency }))).toBe(false)
    }
  })

  it('toPopupPatch limpia, valida enlace y fechas, y convierte la hora local', () => {
    const patch = toPopupPatch({ alt_text: '  Hola ', link_url: ' ', frequency: 'raro', starts_at: '2026-12-01T10:30', ends_at: '' })
    expect(patch).toEqual({ alt_text: 'Hola', link_url: null, frequency: 'session', starts_at: new Date('2026-12-01T10:30').toISOString(), ends_at: null })
    expect(toLocalInput(patch.starts_at)).toBe('2026-12-01T10:30')
    expect(toLocalInput(null)).toBe('')
    expect(toPopupPatch({ is_active: false })).toEqual({ is_active: false })
    expect(() => toPopupPatch({ link_url: 'javascript:x' })).toThrow(/https/)
    expect(() => toPopupPatch({ starts_at: '2026-12-02T10:00', ends_at: '2026-12-01T10:00' })).toThrow('admin.popup.err.dates')
  })

  it('fetchActivePopup pide solo el activo; error de red lanza y sin cliente es null', async () => {
    const ops = []
    const client = (result) => ({ from: (table) => { ops.push(table); const q = { select: () => q, eq: (...a) => { ops.push(a); return q }, limit: async () => result }; return q } })
    expect(await fetchActivePopup(client({ data: [popup()], error: null }))).toMatchObject({ id: 'p1' })
    expect(ops).toEqual(['site_popups', ['is_active', true]])
    expect(await fetchActivePopup(client({ data: [], error: null }))).toBeNull()
    await expect(fetchActivePopup(client({ data: null, error: { message: 'red' } }))).rejects.toThrow('red')
    expect(await fetchActivePopup(null)).toBeNull()
  })

  it('claves de i18n en paridad ES/EN', () => {
    const own = (k) => /^(admin\.)?popup\./.test(k) || k === 'admin.nav.popup'
    const es = Object.keys(MESSAGES.es).filter(own).sort()
    expect(es.length).toBeGreaterThan(40)
    expect(Object.keys(MESSAGES.en).filter(own).sort()).toEqual(es)
    for (const k of es) expect(typeof MESSAGES.en[k]).toBe(typeof MESSAGES.es[k])
  })
})

describe('Admin → Anuncio emergente', () => {
  const rows = [popup({ link_url: 'https://vitrina-vintage-web.vercel.app/p/10000122' }), popup({ id: 'p2', alt_text: 'Tazos', is_active: false })]

  beforeEach(() => {
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:x')
    globalThis.URL.revokeObjectURL = vi.fn()
  })

  async function setup(list = rows) {
    const api = fakeApi({
      listPopups: vi.fn(async () => list.map((r) => ({ ...r }))),
      updatePopup: vi.fn(async (id, form) => ({ ...list.find((r) => r.id === id), ...toPopupPatch(form) })),
    })
    renderAdmin('/admin/diseno/anuncio', { api })
    await screen.findByRole('heading', { name: 'ANUNCIO EMERGENTE' }, { timeout: 5000 })
    return api
  }

  it('subpestaña de Diseño, guía de medidas y vista previa en PC y celular con la zona de la ×', async () => {
    await setup([])
    expect(within(screen.getByRole('navigation', { name: 'Subpestañas de Diseño' })).getByRole('link', { name: 'Anuncio emergente' })).toHaveAttribute('href', '/admin/diseno/anuncio')
    const form = screen.getByRole('form', { name: 'Nuevo anuncio' })
    expect(form).toHaveTextContent('800 × 1000 px (4:5 vertical)')
    expect(form).toHaveTextContent('72 × 72 px')
    fireEvent.change(screen.getByTestId('popup-file'), { target: { files: [new File(['x'], 'a.png', { type: 'image/png' })] } })
    for (const id of ['pc', 'phone']) {
      const frame = within(await screen.findByTestId(`popup-preview-${id}`))
      expect(frame.getByRole('img')).toHaveAttribute('src', 'blob:x')
      expect(frame.getByTestId('popup-close-zone')).toBeInTheDocument()
    }
  })

  it('subir exige imagen y manda el formulario', async () => {
    const api = await setup([])
    const form = within(screen.getByRole('form', { name: 'Nuevo anuncio' }))
    await userEvent.click(form.getByRole('button', { name: 'Subir anuncio' }))
    expect(form.getByRole('alert')).toHaveTextContent('Elige una imagen')
    const file = new File(['x'], 'a.png', { type: 'image/png' })
    fireEvent.change(screen.getByTestId('popup-file'), { target: { files: [file] } })
    await userEvent.type(form.getByLabelText(/Enlace al tocar/), '/p/1')
    await userEvent.click(form.getByRole('button', { name: 'Subir anuncio' }))
    await waitFor(() => expect(api.createPopup).toHaveBeenCalledWith(expect.objectContaining({ link_url: '/p/1', frequency: 'session', is_active: true }), file))
    expect(await screen.findByTestId('popup-row-0')).toBeInTheDocument()
  })

  it('un clic apaga sin borrar; activar otro apaga el anterior', async () => {
    const api = await setup()
    const sw = (i) => within(screen.getByTestId(`popup-row-${i}`)).getByRole('switch')
    expect(sw(0)).toBeChecked()
    await userEvent.click(sw(1))
    await waitFor(() => expect(api.updatePopup).toHaveBeenCalledWith('p2', { is_active: true }))
    await waitFor(() => expect(sw(1)).toBeChecked())
    expect(sw(0)).not.toBeChecked()
    await userEvent.click(sw(1))
    await waitFor(() => expect(sw(1)).not.toBeChecked())
    expect(api.deletePopup).not.toHaveBeenCalled()
  })

  it('editar enlace, descripción, frecuencia y fechas sin volver a subir la imagen, con el aviso de enlace antiguo', async () => {
    const api = await setup()
    await userEvent.click(screen.getByRole('button', { name: 'Editar anuncio 1' }))
    const form = within(screen.getByRole('form', { name: 'Editar anuncio 1' }))
    expect(form.queryByTestId('popup-file')).toBeNull()
    expect(form.getByRole('status')).toHaveTextContent(/dirección antigua/)
    await userEvent.click(form.getByRole('button', { name: /Usar \/p\/10000122/ }))
    await userEvent.selectOptions(form.getByLabelText(/Cuántas veces/), 'daily')
    fireEvent.change(form.getByLabelText(/Mostrar desde/), { target: { value: '2026-12-02T10:00' } })
    fireEvent.change(form.getByLabelText(/Mostrar hasta/), { target: { value: '2026-12-01T10:00' } })
    await userEvent.click(form.getByRole('button', { name: 'Guardar cambios' }))
    expect(await form.findByRole('alert')).toHaveTextContent('La fecha final debe ser posterior')
    expect(api.updatePopup).not.toHaveBeenCalled()
    fireEvent.change(form.getByLabelText(/Mostrar hasta/), { target: { value: '2099-12-01T10:00' } })
    await userEvent.click(form.getByRole('button', { name: 'Guardar cambios' }))
    await waitFor(() => expect(api.updatePopup).toHaveBeenCalledWith('p1', expect.objectContaining({ link_url: '/p/10000122', frequency: 'daily' })))
    await waitFor(() => expect(screen.queryByRole('form', { name: 'Editar anuncio 1' })).toBeNull())
    expect(api.createPopup).not.toHaveBeenCalled()
  })
})

describe('adminApi — anuncio', () => {
  function client({ fail = false } = {}) {
    const log = []
    const q = new Proxy({}, { get: (_t, p) => (p === 'then'
      ? (ok) => Promise.resolve(fail ? { data: null, error: { message: 'rls' } } : { data: { id: 'p1' }, error: null }).then(ok)
      : (...a) => { log.push([p, ...a]); return q }) })
    return {
      log,
      from: (t) => { log.push(['from', t]); return q },
      storage: { from: (b) => ({
        upload: async (path, _f, opts) => { log.push(['upload', b, path, opts]); return { error: null } },
        remove: async (paths) => { log.push(['remove', b, paths]); return { error: null } },
        getPublicUrl: (path) => ({ data: { publicUrl: `https://cdn.test/${path}` } }),
      }) },
    }
  }
  const deps = { toWebpVariants: vi.fn(async () => ({ full: new Blob(['f'], { type: 'image/webp' }) })), randomId: () => 'r1' }
  const names = (c) => c.log.map(([n]) => n)

  it('sube a catalog/popups/ y crea la fila; si la fila falla borra la imagen', async () => {
    const ok = client()
    await createAdminApi(ok, deps).createPopup({ link_url: '/p/x', is_active: true }, new Blob(['x']))
    expect(ok.log[0]).toEqual(['upload', 'catalog', 'popups/r1.webp', { contentType: 'image/webp', upsert: false }])
    expect(ok.log).toContainEqual(['insert', { link_url: '/p/x', is_active: true, image_url: 'https://cdn.test/popups/r1.webp' }])
    const bad = client({ fail: true })
    await expect(createAdminApi(bad, deps).createPopup({}, new Blob(['x']))).rejects.toThrow('rls')
    expect(bad.log.at(-1)).toEqual(['remove', 'catalog', ['popups/r1.webp']])
  })

  it('enlace inválido o sin imagen: no sube nada', async () => {
    const c = client()
    await expect(createAdminApi(c, deps).createPopup({ link_url: 'javascript:x' }, new Blob(['x']))).rejects.toThrow()
    await expect(createAdminApi(c, deps).createPopup({}, null)).rejects.toThrow('admin.popup.err.image')
    expect(c.log).toEqual([])
  })

  it('eliminar borra solo imágenes de popups/', async () => {
    const base = 'https://x.supabase.co/storage/v1/object/public/catalog/'
    const own = client()
    await createAdminApi(own, deps).deletePopup({ id: 'p1', image_url: `${base}popups/r1.webp` })
    expect(own.log.at(-1)).toEqual(['remove', 'catalog', ['popups/r1.webp']])
    const other = client()
    await createAdminApi(other, deps).deletePopup({ id: 'p1', image_url: `${base}products/a.webp` })
    expect(names(other)).not.toContain('remove')
  })
})
