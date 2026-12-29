import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { POLICY_TABS, POLICY_TABS_EN } from '../../src/features/policies/content.js'
import { IZIPAY_FEE_PCT } from '../../src/shared/orderTotals.js'
import { TERMS_VERSION } from '../../src/shared/legal.js'

/** Largo del documento antes de la ampliación legal (fase 4): todo lo anterior no se toca. */
const ORIGINAL_DOC_LENGTH = 9168

describe('Guía de compra y envíos', () => {
  it('tiene las cinco pestañas originales, "Cortesías" y, al final, "Términos legales"', async () => {
    renderApp('/politicas')
    const tabs = await screen.findAllByRole('tab', {}, { timeout: 5000 })
    expect(tabs.map((t) => t.textContent)).toEqual(['Lima', 'Provincias', 'Internacional', 'Preventas', 'Garantía y reclamos', 'Cortesías', 'Términos legales'])
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true')
  })

  it('garantía y reclamos dice 5 días (y nunca 7)', async () => {
    renderApp('/politicas#garantia')
    const panel = await screen.findByRole('tabpanel')
    expect(panel).toHaveTextContent('5 días')
    expect(panel).not.toHaveTextContent(/0?7 días/)
  })

  it('/politicas#preventas abre esa pestaña', async () => {
    renderApp('/politicas#preventas')
    expect(await screen.findByRole('tab', { name: 'Preventas' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tabpanel')).toHaveTextContent('pago total')
  })

  it('las pestañas se recorren con el teclado', async () => {
    renderApp('/politicas')
    const first = await screen.findByRole('tab', { name: 'Lima' })
    first.focus()
    await userEvent.keyboard('{ArrowRight}')
    const second = screen.getByRole('tab', { name: 'Provincias' })
    expect(second).toHaveAttribute('aria-selected', 'true')
    expect(second).toHaveFocus()
    await userEvent.keyboard('{ArrowLeft}{ArrowLeft}')
    expect(screen.getByRole('tab', { name: 'Términos legales' })).toHaveFocus()
    expect(screen.getByTestId('location').textContent).toBe('/politicas#legal')
  })

  it('/politicas#legal muestra las cláusulas 7 a 11 con la versión de términos', async () => {
    renderApp('/politicas#legal')
    expect(await screen.findByRole('tab', { name: 'Términos legales' })).toHaveAttribute('aria-selected', 'true')
    const panel = screen.getByRole('tabpanel')
    for (const heading of [
      '7. Naturaleza de los artículos vintage y de colección',
      '8. Originales, licenciados y réplicas / sin licencia',
      '9. Disponibilidad, errores tipográficos y precios',
      '10. Privacidad, datos personales (Ley N° 29733) y cookies',
      '11. Propiedad intelectual del sitio y atención de reclamos',
    ]) expect(within(panel).getByRole('heading', { name: heading })).toBeInTheDocument()
    expect(panel).toHaveTextContent('2026-12-v1')
    expect(panel).toHaveTextContent('acceso, rectificación, cancelación y oposición')
    expect(panel).toHaveTextContent('05 días')
  })
})

describe('Integridad de las políticas existentes (no se borra ni se reescribe nada)', () => {
  const sha = (text) => createHash('sha256').update(text).digest('hex')

  // Hash actualizado a propósito: Izipay es solo tarjeta con 5 % de comisión, y Yape / Plin indica a qué número se paga.
  it('las 5 pestañas originales (ES y EN) son idénticas byte a byte, salvo el nombre corto de las 3 primeras', () => {
    expect(POLICY_TABS.map((t) => t.label)).toEqual(['Lima', 'Provincias', 'Internacional', 'Preventas', 'Garantía y reclamos', 'Cortesías', 'Términos legales'])
    expect(POLICY_TABS_EN.map((t) => t.label)).toEqual(['Lima', 'Provinces', 'International', 'Pre-orders', 'Warranty and claims', 'Courtesy gifts', 'Legal terms'])
    // los slugs de los enlaces ya compartidos no cambian
    expect(POLICY_TABS.map((t) => t.id)).toEqual(['lima', 'envios-peru', 'internacional', 'preventas', 'garantia', 'cortesias', 'legal'])
    const before = (tabs, labels) => tabs.slice(0, 5).map((t, i) => ({ ...t, label: labels[i] ?? t.label }))
    expect(sha(JSON.stringify(before(POLICY_TABS, ['Lima gratis', 'Envíos Perú', 'Internacional DHL'])))).toBe('410fb3f21e5bace94475365775fddfd7f2d605e93b159f923b11225256bc887e')
    expect(sha(JSON.stringify(before(POLICY_TABS_EN, ['Lima: free', 'Shipping in Peru', 'International DHL'])))).toBe('6abb9da096d279819ad84d162afd98f2c1c77a84a7d986383562cbcdfa7bd6b5')
    expect(POLICY_TABS.at(-1).id).toBe('legal')
    expect(POLICY_TABS[5].id).toBe('cortesias')
    const lima = (tabs) => JSON.stringify(tabs[0])
    expect(lima(POLICY_TABS)).toContain('Yape y Plin: se paga al 981 753 926 (solo pagos); la constancia se envía al WhatsApp 941 392 619.')
    expect(lima(POLICY_TABS)).toContain(`recargo de ${IZIPAY_FEE_PCT} % por comisión`)
    expect(lima(POLICY_TABS_EN)).toContain(`with a ${IZIPAY_FEE_PCT}% fee`)
    expect(JSON.stringify([POLICY_TABS, POLICY_TABS_EN])).not.toMatch(/Mercado Pago|sin recargo|no surcharge/)
    expect(POLICY_TABS_EN.map((t) => t.id)).toEqual(POLICY_TABS.map((t) => t.id))
  })

  it('el documento conserva intactas las secciones 1 a 6 y solo agrega al final las 7 a 11 y Cortesías (12)', () => {
    const doc = readFileSync(resolve(process.cwd(), 'docs/politicas_y_condiciones_de_vitrina_vintage.md'), 'utf8')
    expect(sha(doc.slice(0, ORIGINAL_DOC_LENGTH))).toBe('5d19a7df1c6da12359170a783727a54d0935621601909bf0c379c703161683b0')
    const added = doc.slice(ORIGINAL_DOC_LENGTH)
    const sections = [...added.matchAll(/^## (\d+)\./gm)].map((m) => Number(m[1]))
    expect(sections).toEqual([7, 8, 9, 10, 11, 12])
    expect(added).toContain(TERMS_VERSION)
    expect(added).toMatch(/## 12\. Cortesías/)
  })
})
