import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderApp } from './helpers.jsx'
import { POLICY_TABS, POLICY_TABS_EN } from '../../src/features/policies/content.js'
import { TERMS_VERSION } from '../../src/shared/legal.js'

/** Largo del documento antes de la ampliación legal (fase 4): todo lo anterior no se toca. */
const ORIGINAL_DOC_LENGTH = 9174

describe('Guía de compra y envíos', () => {
  it('tiene las cinco pestañas originales y, al final, "Términos legales"', async () => {
    renderApp('/politicas')
    const tabs = await screen.findAllByRole('tab', {}, { timeout: 5000 })
    expect(tabs.map((t) => t.textContent)).toEqual(['Lima gratis', 'Envíos Perú', 'Internacional DHL', 'Preventas', 'Garantía y reclamos', 'Términos legales'])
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
    const first = await screen.findByRole('tab', { name: 'Lima gratis' })
    first.focus()
    await userEvent.keyboard('{ArrowRight}')
    const second = screen.getByRole('tab', { name: 'Envíos Perú' })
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

  // Hash actualizado a propósito: el pago con link de Mercado Pago (+7 %) se reemplazó por Izipay sin recargo.
  it('las 5 pestañas originales (ES y EN) son idénticas byte a byte', () => {
    expect(sha(JSON.stringify(POLICY_TABS.slice(0, 5)))).toBe('34b3ca7127cabdc857e4aa2784102faa26baa927e2cdbef04312ecd8b7e4e39d')
    expect(sha(JSON.stringify(POLICY_TABS_EN.slice(0, 5)))).toBe('4e8a3c179568e62f4b3b048571bdffa27af3f5aaa979d1b2e8c3d70d8eb1e291')
    expect(POLICY_TABS.at(-1).id).toBe('legal')
    expect(POLICY_TABS_EN.map((t) => t.id)).toEqual(POLICY_TABS.map((t) => t.id))
  })

  it('el documento conserva intactas las secciones 1 a 6 y solo agrega al final las 7 a 11', () => {
    const doc = readFileSync(resolve(process.cwd(), 'docs/politicas_y_condiciones_de_vitrina_vintage.md'), 'utf8')
    expect(sha(doc.slice(0, ORIGINAL_DOC_LENGTH))).toBe('625d1443c11515b20536544be8f1423cd55846903a76b6a12494d736dbd4ed56')
    const added = doc.slice(ORIGINAL_DOC_LENGTH)
    const sections = [...added.matchAll(/^## (\d+)\./gm)].map((m) => Number(m[1]))
    expect(sections).toEqual([7, 8, 9, 10, 11])
    expect(added).toContain(TERMS_VERSION)
  })
})
