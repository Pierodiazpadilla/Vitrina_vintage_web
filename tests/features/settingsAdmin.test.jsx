import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'

async function setup(api = fakeApi()) {
  renderAdmin('/admin/ajustes/tipo-de-cambio', { api })
  await screen.findByRole('heading', { name: 'TIPO DE CAMBIO' }, { timeout: 5000 })
  return api
}

async function setupLook(api = fakeApi()) {
  renderAdmin('/admin/diseno/apariencia', { api })
  await screen.findByRole('heading', { name: 'Apariencia' }, { timeout: 5000 })
  return api
}

afterEach(() => vi.restoreAllMocks())

const rateInput = () => screen.getByLabelText('Soles por 1 dólar')

describe('Admin → Configuración (tipo de cambio)', () => {
  it('aparece en la navegación y muestra el valor actual con su ejemplo', async () => {
    await setup()
    expect(within(screen.getByRole('navigation', { name: 'Subpestañas de Envíos y Ajustes' })).getByRole('link', { name: 'Tipo de cambio' }))
      .toHaveAttribute('href', '/admin/ajustes/tipo-de-cambio')
    expect(rateInput()).toHaveValue('3.75')
    expect(screen.getByTestId('rate-example')).toHaveTextContent('S/ 100.00 = $ 26.67 USD')
    // sin cambios no hay nada que guardar
    expect(screen.getByRole('button', { name: 'Guardar tipo de cambio' })).toBeDisabled()
  })

  it('el ejemplo se actualiza en vivo antes de guardar', async () => {
    await setup()
    await userEvent.clear(rateInput())
    await userEvent.type(rateInput(), '4')
    expect(screen.getByTestId('rate-example')).toHaveTextContent('S/ 100.00 = $ 25.00 USD')
    await userEvent.type(rateInput(), ',2')
    expect(screen.getByTestId('rate-example')).toHaveTextContent('S/ 100.00 = $ 23.81 USD')
  })

  it('un valor inválido muestra el motivo y no deja guardar', async () => {
    const api = await setup()
    await userEvent.clear(rateInput())
    await userEvent.type(rateInput(), '0')
    expect(screen.getByText('El tipo de cambio debe ser mayor que 0.')).toBeInTheDocument()
    expect(screen.getByTestId('rate-example')).toHaveTextContent('—')
    expect(rateInput()).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('button', { name: 'Guardar tipo de cambio' })).toBeDisabled()
    expect(api.updateExchangeRate).not.toHaveBeenCalled()
  })

  it('guardar envía el número validado y confirma', async () => {
    const api = await setup()
    await userEvent.clear(rateInput())
    await userEvent.type(rateInput(), '3,80')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar tipo de cambio' }))
    await waitFor(() => expect(api.updateExchangeRate).toHaveBeenCalledWith(3.8))
    expect(await screen.findByText(/Tipo de cambio guardado/)).toHaveAttribute('role', 'status')
    expect(rateInput()).toHaveValue('3.80')
  })

  it('si Supabase rechaza el cambio, muestra el error', async () => {
    const api = fakeApi({ updateExchangeRate: vi.fn(async () => { throw new Error('permission denied') }) })
    await setup(api)
    await userEvent.clear(rateInput())
    await userEvent.type(rateInput(), '3.9')
    await userEvent.click(screen.getByRole('button', { name: 'Guardar tipo de cambio' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('permission denied')
  })
})

describe('Admin → Apariencia', () => {
  it('alterna la mascota entre navideña y normal', async () => {
    const api = await setupLook()
    const christmas = screen.getByRole('button', { name: 'Versión navideña' })
    const normal = screen.getByRole('button', { name: 'Versión normal' })
    expect(christmas).toHaveAttribute('aria-pressed', 'true')
    await userEvent.click(normal)
    await waitFor(() => expect(api.updateMascotVariant).toHaveBeenCalledWith('normal'))
    expect(await screen.findByText('Mascota cambiada a: Versión normal.')).toHaveAttribute('role', 'status')
    expect(normal).toHaveAttribute('aria-pressed', 'true')
    // tocar la versión ya activa no vuelve a guardar
    await userEvent.click(normal)
    expect(api.updateMascotVariant).toHaveBeenCalledTimes(1)
  })

  it('fondos: lista los predeterminados y los subidos, con el activo marcado', async () => {
    await setupLook()
    const list = within(await screen.findByRole('list', { name: 'Fondos disponibles' }))
    expect(list.getAllByRole('listitem')).toHaveLength(3)
    expect(screen.getByTestId('background-current')).toHaveTextContent('Fondo activo: Fondo Nieve.')
    expect(list.getByRole('button', { name: 'Desactivar el fondo Fondo Nieve' })).toHaveAttribute('aria-pressed', 'true')
    expect(list.getByRole('button', { name: 'Activar el fondo Fondo Navidad' })).toHaveAttribute('aria-pressed', 'false')
    // los predeterminados no se borran; los subidos sí
    expect(list.queryByRole('button', { name: 'Eliminar el fondo Fondo Navidad' })).toBeNull()
    expect(list.getByRole('button', { name: 'Eliminar el fondo Halloween' })).toBeInTheDocument()
  })

  it('fondos: activar uno deja solo ese activo; "Usar fondo base" desactiva todos', async () => {
    const api = await setupLook()
    const list = within(await screen.findByRole('list', { name: 'Fondos disponibles' }))
    await userEvent.click(list.getByRole('button', { name: 'Activar el fondo Fondo Navidad' }))
    await waitFor(() => expect(api.activateBackground).toHaveBeenCalledWith('bg-navidad'))
    expect(await list.findByRole('button', { name: 'Desactivar el fondo Fondo Navidad' })).toHaveAttribute('aria-pressed', 'true')
    expect(list.getByRole('button', { name: 'Activar el fondo Fondo Nieve' })).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getAllByRole('status').some((s) => s.textContent === 'Fondo activo: Fondo Navidad.')).toBe(true)

    await userEvent.click(screen.getByRole('button', { name: 'Usar fondo base' }))
    await waitFor(() => expect(api.activateBackground).toHaveBeenLastCalledWith(null))
    expect(await screen.findByText('Ahora: fondo base, sin imagen.')).toBeInTheDocument()
    expect(screen.getByText('Se desactivó el fondo: la tienda usa el fondo base.')).toHaveAttribute('role', 'status')
  })

  it('fondos: sube uno nuevo con nombre y elimina uno subido (con confirmación)', async () => {
    const api = await setupLook()
    await screen.findByRole('list', { name: 'Fondos disponibles' })
    expect(screen.getByRole('button', { name: 'Subir fondo' })).toBeDisabled()
    const file = new File(['x'], 'fondo.png', { type: 'image/png' })
    await userEvent.type(screen.getByLabelText('Nombre'), 'Fondo Verano')
    await userEvent.upload(screen.getByLabelText('Elegir imagen de fondo'), file)
    await userEvent.click(screen.getByRole('button', { name: 'Subir fondo' }))
    await waitFor(() => expect(api.createBackground).toHaveBeenCalledWith(file, 'Fondo Verano'))
    expect(await screen.findByText('Fondo subido. Actívalo para mostrarlo en la tienda.')).toHaveAttribute('role', 'status')
    expect(screen.getAllByRole('listitem').length).toBeGreaterThanOrEqual(4)

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(screen.getByRole('button', { name: 'Eliminar el fondo Halloween' }))
    await waitFor(() => expect(api.deleteBackground).toHaveBeenCalledWith(expect.objectContaining({ id: 'bg-custom' })))
    await waitFor(() => expect(screen.queryByTestId('background-bg-custom')).toBeNull())
  })

  it('fondos: un error al activar se muestra en pantalla', async () => {
    await setupLook(fakeApi({ activateBackground: vi.fn(async () => { throw new Error('Solo el administrador puede cambiar el fondo.') }) }))
    const list = within(await screen.findByRole('list', { name: 'Fondos disponibles' }))
    await userEvent.click(list.getByRole('button', { name: 'Activar el fondo Fondo Navidad' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Solo el administrador puede cambiar el fondo.')
  })
})
