import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { POLICY_IMAGES } from '../fixtures/policyImages.js'
import { POLICY_TABS } from '../../src/features/policies/content.js'
import { POLICY_ALIASES, POLICY_ANCHORS } from '../../src/features/policies/PoliciesPage.jsx'
import { POLICY_SECTIONS, activePolicyImages, sectionOfImage, toPolicyImagePatch } from '../../src/shared/policyImages.js'
import { fetchPolicyImages } from '../../src/lib/policyImages.js'

const open = (hash = '', policyImages = POLICY_IMAGES) => renderApp(`/politicas${hash}`, { policyImages })
const panel = () => screen.findByRole('tabpanel', {}, { timeout: 5000 })

describe('Reglas de las láminas', () => {
  it('las secciones son las pestañas de la guía', () => {
    expect(POLICY_SECTIONS).toEqual(POLICY_TABS.map((t) => t.id))
  })

  it('solo activas y por sort_order; una sección desconocida cae en general', () => {
    const list = activePolicyImages([...POLICY_IMAGES].reverse())
    expect(list.map((p) => p.id)).toEqual(['p-lima', 'p-pre', 'p-legal'])
    expect(activePolicyImages(null)).toEqual([])
    expect(sectionOfImage({ section_key: 'otra' })).toBeNull()
  })

  it('toPolicyImagePatch limpia y exige etiqueta', () => {
    expect(toPolicyImagePatch({ label: '  A ', alt_text: ' ', section_key: 'x', is_preset: true })).toEqual({ label: 'A', alt_text: null, section_key: null })
    expect(() => toPolicyImagePatch({ label: ' ' })).toThrow('etiqueta')
  })

  it('fetchPolicyImages pide solo activas en orden', async () => {
    const q = { select: vi.fn(() => q), eq: vi.fn(() => q), order: vi.fn(async () => ({ data: POLICY_IMAGES, error: null })) }
    const from = vi.fn(() => q)
    expect(await fetchPolicyImages({ from })).toHaveLength(3)
    expect(from).toHaveBeenCalledWith('policy_images')
    expect(q.eq).toHaveBeenCalledWith('is_active', true)
    expect(q.order).toHaveBeenCalledWith('sort_order', { ascending: true })
  })
})

describe('/politicas con láminas', () => {
  it('muestra solo la lámina, a todo el ancho y con su alt: ni texto ni desplegables', async () => {
    open('#preventas')
    const img = within(await panel()).getByRole('img', { name: 'Políticas de preventa' })
    expect(img).toHaveAttribute('src', '/images/politicas/Politicas%20de%20preventa%20.webp')
    expect(img).toHaveClass('w-full', 'h-auto', 'object-contain')
    expect(screen.getAllByTestId('policy-sheet')).toHaveLength(1)
    expect(img).toHaveAttribute('alt')
    expect(screen.getByRole('tabpanel')).not.toHaveTextContent('pago total')
    expect(screen.getByRole('tabpanel').querySelector('details, h3')).toBeNull()
  })

  it('sin lámina activa la sección se lee directo en texto', async () => {
    open('#garantia')
    expect(await panel()).toHaveTextContent('5 días')
    expect(screen.queryByTestId('policy-sheet')).toBeNull()
  })

  it('si la imagen no carga, vuelve el texto', async () => {
    open('#preventas')
    fireEvent.error(within(await panel()).getByRole('img', { name: 'Políticas de preventa' }))
    expect(screen.queryByTestId('policy-sheet')).toBeNull()
    expect(screen.getByRole('tabpanel')).toHaveTextContent('pago total')
  })

  it('una lámina sin sección va arriba de las pestañas', async () => {
    open('#garantia', [{ ...POLICY_IMAGES[0], section_key: null }])
    const inPanel = await panel()
    const sheet = screen.getByTestId('policy-sheet')
    expect(inPanel).not.toContainElement(sheet)
    expect(sheet.compareDocumentPosition(screen.getByRole('tablist')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it.each([
    ['#pagos', 'Lima', 'pagos'], ['#metodos-pago', 'Lima', 'pagos'],
    ['#privacidad', 'Términos legales', 'privacidad'],
  ])('%s abre su pestaña con la lámina y baja a ella', async (hash, tab, id) => {
    const scroll = vi.fn()
    const before = Element.prototype.scrollIntoView
    Element.prototype.scrollIntoView = scroll
    try {
      const { container } = open(hash)
      expect(within(await panel()).getAllByTestId('policy-sheet')).toHaveLength(1)
      expect(screen.getByRole('tab', { name: tab })).toHaveAttribute('aria-selected', 'true')
      expect(container.querySelector(`#${id}`)).toBeNull()
      await waitFor(() => expect(scroll.mock.contexts).toContain(screen.getByRole('tablist')))
    } finally {
      Element.prototype.scrollIntoView = before
    }
  })

  it('#guia, #cambios y sus otros nombres siguen existiendo', async () => {
    const { container } = open('#cambios-devoluciones')
    await panel()
    expect(screen.getByRole('tab', { name: 'Garantía y reclamos' })).toHaveAttribute('aria-selected', 'true')
    expect(container.querySelector('#cambios')).toBeInTheDocument()
    expect(container.querySelector('h1#guia')).toBeInTheDocument()
    for (const id of Object.values(POLICY_ALIASES)) expect(POLICY_ANCHORS).toHaveProperty(id)
  })
})

describe('Subtítulo de cada sección', () => {
  const sheets = POLICY_SECTIONS.map((s) => ({ ...POLICY_IMAGES[0], id: `p-${s}`, section_key: s }))
  const heading = (name) => within(screen.getByRole('tabpanel')).getByRole('heading', { level: 2, name })

  it.each(POLICY_TABS.map((t) => [t.id, t.label]))('%s: con lámina solo queda para lectores de pantalla y la lámina arranca arriba', async (id, label) => {
    open(`#${id}`, sheets)
    await panel()
    expect(heading(label)).toHaveClass('sr-only')
    const box = screen.getByTestId('policy-sheet').parentElement
    expect(box.className).not.toMatch(/(^| )mt-/)
    expect(box.previousElementSibling).toBe(heading(label))
  })

  it('si la lámina de Términos legales no carga, el subtítulo vuelve con el texto', async () => {
    open('#legal', sheets)
    fireEvent.error(within(await panel()).getByRole('img'))
    expect(screen.queryByTestId('policy-sheet')).toBeNull()
    expect(heading('Términos legales')).not.toHaveClass('sr-only')
  })

  it('sin lámina (Cortesías y cualquier sección en texto) se ve', async () => {
    open('#garantia', [])
    await panel()
    expect(heading('Garantía y reclamos')).not.toHaveClass('sr-only')
    await userEvent.click(screen.getByRole('tab', { name: 'Cortesías' }))
    expect(heading('Cortesías')).not.toHaveClass('sr-only')
    expect(heading('Cortesías').nextElementSibling.tagName).toBe('P')
  })

  it('las pestañas van en una fila que no parte ni encoge los nombres', async () => {
    open()
    await panel()
    const list = screen.getByRole('tablist')
    expect(list.className).not.toMatch(/flex-wrap/)
    expect(list).toHaveClass('overflow-x-auto')
    for (const tab of screen.getAllByRole('tab')) expect(tab).toHaveClass('whitespace-nowrap', 'shrink-0', 'min-h-[44px]')
  })
})

describe('Visor de la lámina', () => {
  async function openSheet() {
    open('#preventas')
    const trigger = within(await panel()).getByRole('button', { name: 'Ampliar la lámina «Políticas de preventa»' })
    await userEvent.click(trigger)
    return { trigger, viewer: screen.getByTestId('image-viewer') }
  }

  it('se abre al tocar y se cierra con la X y con Escape, devolviendo el foco', async () => {
    const { trigger, viewer } = await openSheet()
    expect(within(viewer).getByRole('img')).toHaveAttribute('src', '/images/politicas/Politicas%20de%20preventa%20.webp')
    await userEvent.click(within(viewer).getByRole('button', { name: 'Cerrar imagen ampliada' }))
    expect(screen.queryByTestId('image-viewer')).toBeNull()
    expect(trigger).toHaveFocus()
    await userEvent.click(trigger)
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByTestId('image-viewer')).toBeNull())
  })

  it('un clic fuera de la imagen cierra; dentro de ella, no', async () => {
    const { viewer } = await openSheet()
    const stage = within(viewer).getByTestId('viewer-stage')
    stage.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 })
    const img = within(viewer).getByRole('img')
    Object.defineProperty(img, 'naturalWidth', { value: 1000 })
    Object.defineProperty(img, 'naturalHeight', { value: 1600 })
    fireEvent.click(stage, { clientX: 500, clientY: 250 })
    expect(screen.getByTestId('image-viewer')).toBeInTheDocument()
    fireEvent.click(stage, { clientX: 100, clientY: 250 })
    expect(screen.queryByTestId('image-viewer')).toBeNull()
  })
})
