import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createAdminApi, POLICY_IMAGE_MAX } from '../../src/features/admin/adminApi.js'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'

const PATH = '/admin/diseno/politicas'
const png = () => new File(['x'], 'lamina.png', { type: 'image/png' })
const row = (i) => screen.findByTestId(`policy-row-${i}`, {}, { timeout: 5000 })

afterEach(() => vi.restoreAllMocks())

describe('/admin → Diseño → Políticas', () => {
  it('es una subpestaña de Diseño y lista las láminas en orden, con la inactiva', async () => {
    renderAdmin(PATH)
    expect(await row(0)).toHaveTextContent('Envíos locales')
    expect(await row(3)).toHaveTextContent('Inactiva')
    expect(within(screen.getByRole('navigation', { name: 'Subpestañas de Diseño' })).getByRole('link', { name: 'Políticas' })).toHaveAttribute('href', PATH)
  })

  it('agrega una lámina al final; sin imagen avisa', async () => {
    const { api } = renderAdmin(PATH)
    const form = await screen.findByRole('form', { name: 'Nueva lámina' }, { timeout: 5000 })
    await userEvent.type(within(form).getByLabelText('Etiqueta'), 'Cortesías')
    await userEvent.selectOptions(within(form).getByLabelText('Sección'), 'cortesias')
    await userEvent.click(within(form).getByRole('button', { name: 'Subir lámina' }))
    expect(within(form).getByRole('alert')).toHaveTextContent('Elige la imagen')
    expect(api.createPolicyImage).not.toHaveBeenCalled()
    const file = png()
    await userEvent.upload(screen.getByTestId('policy-file'), file)
    await userEvent.click(within(form).getByRole('button', { name: 'Subir lámina' }))
    expect(api.createPolicyImage).toHaveBeenCalledWith({ label: 'Cortesías', alt_text: '', section_key: 'cortesias', is_active: true, sort_order: 4 }, file)
    expect(await row(4)).toHaveTextContent('Cortesías')
  })

  it('edita etiqueta, texto alternativo y sección', async () => {
    const { api } = renderAdmin(PATH)
    await userEvent.click(within(await row(0)).getByRole('button', { name: 'Editar «Envíos locales»' }))
    const form = screen.getByRole('form', { name: 'Editar «Envíos locales»' })
    await userEvent.clear(within(form).getByLabelText('Etiqueta'))
    await userEvent.type(within(form).getByLabelText('Etiqueta'), 'Lima')
    await userEvent.selectOptions(within(form).getByLabelText('Sección'), '')
    await userEvent.click(within(form).getByRole('button', { name: 'Guardar' }))
    expect(api.updatePolicyImage).toHaveBeenCalledWith(expect.objectContaining({ id: 'p-lima' }), { label: 'Lima', alt_text: 'Puntos de entrega en Lima', section_key: null }, undefined)
    await waitFor(() => expect(screen.getByTestId('policy-row-0')).toHaveTextContent('General (arriba de las pestañas)'))
  })

  it('reemplaza, reordena, activa y elimina con confirmación', async () => {
    const { api } = renderAdmin(PATH)
    const file = png()
    await userEvent.upload(within(await row(0)).getByLabelText('Reemplazar la imagen de «Envíos locales»'), file)
    expect(api.updatePolicyImage).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'p-lima' }), {}, file)
    await userEvent.click(await screen.findByRole('button', { name: 'Bajar «Envíos locales»' }))
    expect(api.reorderPolicyImages).toHaveBeenCalledWith([{ id: 'p-pre', sort_order: 0 }, { id: 'p-lima', sort_order: 1 }])
    await waitFor(() => expect(screen.getByTestId('policy-row-1')).toHaveTextContent('Envíos locales'))
    await userEvent.click(screen.getByRole('button', { name: 'Activar «Garantía vieja»' }))
    expect(api.updatePolicyImage).toHaveBeenLastCalledWith(expect.objectContaining({ id: 'p-off' }), { is_active: true }, undefined)
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true)
    await userEvent.click(await screen.findByRole('button', { name: 'Eliminar «Términos»' }))
    expect(api.deletePolicyImage).not.toHaveBeenCalled()
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar «Términos»' }))
    expect(confirm).toHaveBeenCalledTimes(2)
    await waitFor(() => expect(screen.queryByText('Términos')).toBeNull())
  })

  it('un error de la base se muestra y no se pierde la lista', async () => {
    renderAdmin(PATH, { api: fakeApi({ deletePolicyImage: vi.fn(async () => { throw new Error('rls') }) }) })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(within(await row(0)).getByRole('button', { name: 'Eliminar «Envíos locales»' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('rls')
    expect(await row(0)).toHaveTextContent('Envíos locales')
  })
})

describe('adminApi: láminas y Storage', () => {
  const STORED = 'https://x.supabase.co/storage/v1/object/public/catalog/politicas/old.webp'
  function setup(error = null) {
    const log = []
    const q = new Proxy({}, {
      get: (_t, prop) => prop === 'then'
        ? (ok, ko) => Promise.resolve({ data: error ? null : { id: 'p' }, error }).then(ok, ko)
        : (...args) => { log.push([prop, ...args]); return q },
    })
    const bucket = {
      upload: async (path) => { log.push(['upload', path]); return { error: null } },
      remove: async (paths) => { log.push(['remove', ...paths]); return { error: null } },
      getPublicUrl: (path) => ({ data: { publicUrl: `https://cdn.test/${path}` } }),
    }
    const toWebpVariants = vi.fn(async () => ({ full: new Blob(['f'], { type: 'image/webp' }) }))
    const api = createAdminApi({ from: () => q, storage: { from: () => bucket } }, { toWebpVariants, randomId: () => 'new' })
    const calls = (name) => log.filter(([n]) => n === name)
    return { api, calls, log, toWebpVariants }
  }

  it('crear convierte a webp y sube a politicas/; si la fila falla, limpia', async () => {
    const ok = setup()
    await ok.api.createPolicyImage({ label: 'A', section_key: 'lima' }, png())
    expect(ok.toWebpVariants).toHaveBeenCalledWith(expect.any(File), {}, expect.objectContaining({ fullMax: POLICY_IMAGE_MAX }))
    expect(ok.calls('insert')).toEqual([['insert', { label: 'A', section_key: 'lima', image_url: 'https://cdn.test/politicas/new.webp', is_preset: false }]])
    const bad = setup({ message: 'rls' })
    await expect(bad.api.createPolicyImage({ label: 'A' }, png())).rejects.toThrow('rls')
    expect(bad.calls('remove')).toEqual([['remove', 'politicas/new.webp']])
    await expect(ok.api.createPolicyImage({}, png())).rejects.toThrow('etiqueta')
  })

  it('reemplazar borra la anterior solo si estaba en Storage, y después de guardar', async () => {
    const own = setup()
    await own.api.updatePolicyImage({ id: 'p', image_url: STORED }, {}, png())
    expect(own.log.map(([n]) => n)).toEqual(['upload', 'update', 'eq', 'select', 'single', 'remove'])
    expect(own.calls('remove')).toEqual([['remove', 'politicas/old.webp']])
    const preset = setup()
    await preset.api.updatePolicyImage({ id: 'p', image_url: '/images/politicas/Terminos.webp' }, {}, png())
    expect(preset.calls('remove')).toEqual([])
    expect(preset.calls('update')).toEqual([['update', { image_url: 'https://cdn.test/politicas/new.webp', is_preset: false }]])
    const bad = setup({ message: 'rls' })
    await expect(bad.api.updatePolicyImage({ id: 'p', image_url: STORED }, {}, png())).rejects.toThrow('rls')
    expect(bad.calls('remove')).toEqual([['remove', 'politicas/new.webp']])
  })

  it('eliminar borra el archivo subido, nunca uno local ni de otra carpeta', async () => {
    const own = setup()
    await own.api.deletePolicyImage({ id: 'p', image_url: STORED })
    expect(own.calls('remove')).toEqual([['remove', 'politicas/old.webp']])
    for (const image_url of ['/images/politicas/Terminos.webp', STORED.replace('politicas/', 'products/')]) {
      const other = setup()
      await other.api.deletePolicyImage({ id: 'p', image_url })
      expect(other.calls('remove')).toEqual([])
    }
  })
})
