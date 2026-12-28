import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { TAXONOMY } from './adminHelpers.jsx'
import { fetchLicenseFilters } from '../../src/lib/licenseFilters.js'

afterEach(() => localStorage.clear())

const options = () => {
  const group = within(screen.getByRole('complementary')).getByRole('group', { name: 'Licencia' })
  return within(group).getAllByRole('radio').map((r) => r.closest('label').textContent)
}

describe('Filtro público de licencia', () => {
  it('sale del gestor, en su orden y sin inactivas', async () => {
    renderApp('/', { licenseFilters: TAXONOMY.filters })
    expect(options()).toEqual(['Todos', 'Sin Licencia', 'Original', 'Remasterizado', 'Edición'])
    await userEvent.click(within(screen.getByRole('complementary')).getByRole('radio', { name: 'Edición' }))
    expect(screen.getByTestId('location').textContent).toMatch(/orig=edicion/)
    expect(screen.getByRole('button', { name: /Edición/ })).toBeInTheDocument()
  })

  it('sin red ni caché quedan las de respaldo', () => {
    renderApp('/')
    expect(options()).toEqual(['Todos', 'Originales', 'Remasterizados', 'Licenciados'])
  })

  it('fetchLicenseFilters pide solo las activas del grupo licencia', async () => {
    const q = { select: vi.fn(() => q), eq: vi.fn(() => q), order: vi.fn(async () => ({ data: TAXONOMY.filters, error: null })) }
    const list = await fetchLicenseFilters({ from: () => q })
    expect(q.eq.mock.calls).toEqual([['filter_group', 'licencia'], ['is_active', true]])
    expect(list.map((f) => f.slug)).toEqual(['sin-licencia', 'original', 'remasterizado', 'edicion'])
  })
})
