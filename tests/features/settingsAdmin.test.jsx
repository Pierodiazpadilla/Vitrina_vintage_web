import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { fakeApi, renderAdmin } from './adminHelpers.jsx'

async function setup(api = fakeApi()) {
  renderAdmin('/admin/configuracion', { api })
  await screen.findByRole('heading', { name: 'CONFIGURACIÓN' }, { timeout: 5000 })
  return api
}

const rateInput = () => screen.getByLabelText('Soles por 1 dólar')

describe('Admin → Configuración (tipo de cambio)', () => {
  it('aparece en la navegación y muestra el valor actual con su ejemplo', async () => {
    await setup()
    expect(within(screen.getByRole('navigation', { name: 'Panel' })).getByRole('link', { name: 'Configuración' }))
      .toHaveAttribute('href', '/admin/configuracion')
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

describe('Admin → Configuración (apariencia)', () => {
  it('alterna la mascota entre navideña y normal', async () => {
    const api = await setup()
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

  it('sube una imagen de fondo y la puede quitar', async () => {
    const api = await setup()
    expect(screen.getByTestId('background-none')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Subir fondo' })).toBeDisabled()
    const file = new File(['x'], 'fondo.png', { type: 'image/png' })
    await userEvent.upload(screen.getByLabelText('Elegir imagen de fondo'), file)
    await userEvent.click(screen.getByRole('button', { name: 'Subir fondo' }))
    await waitFor(() => expect(api.uploadBackground).toHaveBeenCalledWith(file, undefined))
    expect(await screen.findByRole('img', { name: 'Vista previa del fondo actual' })).toHaveAttribute('src', 'https://cdn.test/backgrounds/bg.webp')

    await userEvent.click(screen.getByRole('button', { name: 'Quitar fondo' }))
    await waitFor(() => expect(api.removeBackground).toHaveBeenCalledWith('https://cdn.test/backgrounds/bg.webp'))
    expect(await screen.findByTestId('background-none')).toBeInTheDocument()
  })
})
