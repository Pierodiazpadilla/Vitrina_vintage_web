import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { generalMessage, waLink } from '../../shared/whatsapp.js'
import { BRAND } from '../../shared/brand.js'
import { POLICIES_HEAD } from '../../shared/seo.js'
import { useHead } from '../../lib/useHead.js'
import { policyTabs } from './content.js'
import CourtesyList from './CourtesyList.jsx'
import CourtesyDetail from './CourtesyDetail.jsx'
import { useCourtesies } from '../../lib/courtesies.js'
import { useSettings } from '../../lib/storeSettings.js'
import { COURTESY_PARAM, courtesyMinPen, findCourtesy } from '../../shared/courtesies.js'
import PolicySheets from './PolicySheets.jsx'
import { usePolicyImages } from '../../lib/policyImages.js'
import { sectionOfImage } from '../../shared/policyImages.js'
import { useLocale } from '../../lib/locale.jsx'
import { IconWhatsApp } from '../layout/icons.jsx'
import LoadingFace from '../catalog/LoadingFace.jsx'

/**
 * Enlaces directos a un punto de la guía (footer): #ancla → pestaña y posición de su bloque en content.js.
 * Sin `block`, el inicio de la página.
 */
export const POLICY_ANCHORS = {
  guia: { tab: 'lima' },
  pagos: { tab: 'lima', block: 3 },
  cambios: { tab: 'garantia', block: 3 },
  privacidad: { tab: 'legal', block: 3 },
}

/** Otros nombres que abren el mismo punto. */
export const POLICY_ALIASES = { 'guia-compra': 'guia', 'metodos-pago': 'pagos', 'cambios-devoluciones': 'cambios' }

export default function PoliciesPage() {
  const { hash, search, state, key } = useLocation()
  const navigate = useNavigate()
  const tabRefs = useRef([])
  const tabList = useRef(null)
  const { t, lang } = useLocale()
  const POLICY_TABS = policyTabs(lang)
  // Enlace directo a una cortesía (?cortesia=ct0001#cortesias); si una app recorta el #, igual abre su pestaña.
  const courtesyParam = new URLSearchParams(search).get(COURTESY_PARAM)
  const hashId = hash.slice(1) || (courtesyParam ? 'cortesias' : '')
  const anchorId = Object.hasOwn(POLICY_ALIASES, hashId) ? POLICY_ALIASES[hashId] : hashId
  const anchor = Object.hasOwn(POLICY_ANCHORS, anchorId) ? POLICY_ANCHORS[anchorId] : null
  const fromHash = POLICY_TABS.findIndex((t) => t.id === (anchor?.tab ?? anchorId))
  const active = fromHash >= 0 ? fromHash : 0
  const tab = POLICY_TABS[active]
  const onCourtesies = tab.id === 'cortesias'
  const { courtesies, loading: courtesiesLoading } = useCourtesies({ enabled: onCourtesies })
  const minPen = courtesyMinPen(useSettings())
  const detail = onCourtesies ? findCourtesy(courtesies, courtesyParam) : null
  const missing = onCourtesies && !!courtesyParam && !detail && !courtesiesLoading
  // Abierto desde su tarjeta, cerrar es volver atrás; desde un enlace directo, solo se limpia la URL.
  const closeDetail = () => {
    if (state?.courtesyModal) return navigate(-1)
    const params = new URLSearchParams(search)
    params.delete(COURTESY_PARAM)
    navigate({ search: params.toString(), hash: 'cortesias' }, { replace: true, state: { policyTab: true } })
  }
  const [failed, setFailed] = useState([])
  const { images, loading } = usePolicyImages()
  const sheets = images.filter((p) => !failed.includes(p.image_url))
  const general = sheets.filter((p) => !sectionOfImage(p))
  const own = sheets.filter((p) => sectionOfImage(p) === tab.id)
  // Con lámina se muestra solo la imagen; el texto de content.js queda para las pestañas que no la tienen
  // (o si no carga), para no dejar ninguna en blanco.
  const waiting = loading && !own.length
  // El nombre de la pestaña ya encabeza: sobre la lámina no se repite, solo queda para lectores de pantalla.
  // Las secciones que se leen en texto (sin lámina, o si no carga) sí lo muestran.
  const quietHeading = own.length > 0 || waiting
  const onSheetError = (p) => setFailed((l) => [...l, p.image_url])

  useHead({ ...POLICIES_HEAD, title: `${t('policies.docTitle')} — ${BRAND.name}` })

  useEffect(() => {
    tabRefs.current[active]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [active])

  // Al llegar con un enlace (#cortesias, #preventas…) la página baja a las pestañas; al elegir una aquí, no se mueve.
  // Un cuadro después: Layout sube la página al cambiar de ruta.
  // Las láminas llegan y se cargan después: se vuelve a encuadrar mientras el cliente no se haya movido.
  // Abrir o cerrar el detalle de una cortesía no es una llegada: la página se queda donde estaba.
  const nav = useRef({ key, courtesyParam, arrival: key })
  if (nav.current.key !== key) {
    nav.current = { key, courtesyParam, arrival: nav.current.courtesyParam === courtesyParam ? key : nav.current.arrival }
  }
  const { arrival } = nav.current
  const picked = !!state?.policyTab
  const touched = useRef(false)
  const [layout, setLayout] = useState(0)
  useEffect(() => {
    touched.current = false
    const stop = () => { touched.current = true }
    const events = ['wheel', 'touchstart', 'pointerdown', 'keydown']
    for (const e of events) window.addEventListener(e, stop, { passive: true })
    return () => { for (const e of events) window.removeEventListener(e, stop) }
  }, [arrival])
  useEffect(() => {
    if (fromHash < 0 || picked || touched.current) return undefined
    const frame = requestAnimationFrame(() => {
      const target = (anchor && document.getElementById(anchorId)) || tabList.current
      target?.scrollIntoView?.({ block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [arrival, fromHash, picked, anchor, anchorId, sheets.length, loading, layout])
  const onSheetLoad = () => setLayout((n) => n + 1)

  const blockId = (tabId, i) => Object.keys(POLICY_ANCHORS).find((id) => POLICY_ANCHORS[id].tab === tabId && POLICY_ANCHORS[id].block === i)

  const select = (i, focus = false) => {
    navigate({ hash: POLICY_TABS[i].id }, { replace: true, state: { policyTab: true } })
    if (focus) tabRefs.current[i]?.focus()
  }

  const onKeyDown = (e) => {
    const last = POLICY_TABS.length - 1
    const moves = { ArrowRight: active === last ? 0 : active + 1, ArrowLeft: active === 0 ? last : active - 1, Home: 0, End: last }
    if (e.key in moves) {
      e.preventDefault()
      select(moves[e.key], true)
    }
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 id="guia" className="vv-anchor font-display text-[26px] leading-tight sm:text-[36px]">{t('policies.title')}</h1>
      <hr className="vv-divider my-4 w-24" />
      {!own.length && !waiting && <p className="max-w-prose text-[17px] text-muted">{t('policies.intro')}</p>}
      {general.length > 0 && <PolicySheets className="mt-5" images={general} onLoad={onSheetLoad} onError={onSheetError} />}

      <div
        ref={tabList}
        role="tablist"
        aria-label={t('policies.tabs')}
        className="vv-scroll-x -mx-4 mt-5 flex scroll-mt-36 gap-2 overflow-x-auto px-4 pb-3 pt-1 lg:-mx-1 lg:gap-1.5 lg:px-1"
        onKeyDown={onKeyDown}
      >
        {POLICY_TABS.map((t, i) => {
          const selected = i === active
          return (
            <button
              key={t.id}
              ref={(el) => { tabRefs.current[i] = el }}
              role="tab"
              id={`tab-${t.id}`}
              type="button"
              aria-selected={selected}
              aria-controls={`panel-${t.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => select(i)}
              className={`min-h-[44px] shrink-0 whitespace-nowrap rounded-brand px-3 text-sm font-bold ${
                selected ? 'bg-navy text-card shadow-hard-sm' : 'bg-card text-navy'
              }`}
              style={{ border: 'var(--border-hard)' }}
            >
              {t.label}
            </button>
          )
        })}
      </div>

      <section
        role="tabpanel"
        id={`panel-${tab.id}`}
        aria-labelledby={`tab-${tab.id}`}
        tabIndex={0}
        className="vv-box mt-3 p-5 sm:p-8"
      >
        <h2 className={quietHeading ? 'sr-only' : 'font-title text-2xl font-bold'}>{tab.label}</h2>
        {missing && (
          <div role="status" data-testid="courtesy-missing" className="mb-4 mt-3 rounded-brand bg-[var(--color-navy-tint)] p-4" style={{ border: 'var(--border-hard)' }}>
            <p className="font-title font-bold"><span aria-hidden="true" className="mr-2 font-display">^ ^</span>{t('courtesies.missingTitle')}</p>
            <p className="mt-1 text-sm">{t('courtesies.missingText')}</p>
          </div>
        )}
        {own.length > 0 && <PolicySheets key={tab.id} className="-mx-3 sm:mx-0" images={own} onLoad={onSheetLoad} onError={onSheetError} />}
        {waiting && <LoadingFace />}
        {!own.length && !waiting && <p className="mt-2 max-w-prose text-[16px] leading-relaxed">{tab.intro}</p>}
        {onCourtesies && <CourtesyList courtesies={courtesies} loading={courtesiesLoading} />}
        {!own.length && !waiting && <div className="mt-6 space-y-6">
          {tab.blocks.map((b, i) => (
            <div key={b.title} id={blockId(tab.id, i)} className="vv-anchor max-w-prose">
              <h3 className="font-title text-lg font-bold">{b.title}</h3>
              {b.text && <p className="mt-1 leading-relaxed text-muted">{b.text}</p>}
              {b.items && (
                <ul className="mt-2 space-y-1.5">
                  {b.items.map((item) => (
                    <li key={item} className="flex gap-2 leading-relaxed text-muted">
                      <span aria-hidden="true" className="mt-[0.55em] h-2 w-2 shrink-0 bg-primary-dark" />
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>}
      </section>

      {detail && <CourtesyDetail key={detail.id} courtesy={detail} minPen={minPen} onClose={closeDetail} />}

      <a href={waLink(generalMessage(lang))} target="_blank" rel="noopener noreferrer" className="vv-btn vv-btn-primary mt-8">
        <IconWhatsApp /> {t('policies.ask')}
      </a>
    </div>
  )
}
