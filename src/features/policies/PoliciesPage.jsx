import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { generalMessage, waLink } from '../../shared/whatsapp.js'
import { BRAND } from '../../shared/brand.js'
import { POLICIES_HEAD } from '../../shared/seo.js'
import { useHead } from '../../lib/useHead.js'
import { policyTabs } from './content.js'
import CourtesyList from './CourtesyList.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { IconWhatsApp } from '../layout/icons.jsx'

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

export default function PoliciesPage() {
  const { hash, state, key } = useLocation()
  const navigate = useNavigate()
  const tabRefs = useRef([])
  const tabList = useRef(null)
  const { t, lang } = useLocale()
  const POLICY_TABS = policyTabs(lang)
  const anchorId = hash.slice(1)
  const anchor = Object.hasOwn(POLICY_ANCHORS, anchorId) ? POLICY_ANCHORS[anchorId] : null
  const fromHash = POLICY_TABS.findIndex((t) => t.id === (anchor?.tab ?? anchorId))
  const active = fromHash >= 0 ? fromHash : 0
  const tab = POLICY_TABS[active]

  useHead({ ...POLICIES_HEAD, title: `${t('policies.docTitle')} — ${BRAND.name}` })

  useEffect(() => {
    tabRefs.current[active]?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [active])

  // Al llegar con un enlace (#cortesias, #preventas…) la página baja a las pestañas; al elegir una aquí, no se mueve.
  // Un cuadro después: Layout sube la página al cambiar de ruta.
  const picked = !!state?.policyTab
  useEffect(() => {
    if (fromHash < 0 || picked) return undefined
    const frame = requestAnimationFrame(() => {
      const target = anchor ? document.getElementById(anchorId) : tabList.current
      target?.scrollIntoView?.({ block: 'start' })
    })
    return () => cancelAnimationFrame(frame)
  }, [key, fromHash, picked, anchor, anchorId])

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
      <p className="max-w-prose text-[17px] text-muted">
        {t('policies.intro')}
      </p>

      <div
        ref={tabList}
        role="tablist"
        aria-label={t('policies.tabs')}
        className="vv-scroll-x -mx-4 mt-6 flex scroll-mt-36 gap-2 overflow-x-auto px-4 pb-3 sm:mx-0 sm:flex-wrap sm:px-0"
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
              className={`min-h-[44px] shrink-0 rounded-brand px-3 text-sm font-bold ${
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
        <h2 className="font-title text-2xl font-bold">{tab.label}</h2>
        <p className="mt-2 max-w-prose text-[16px] leading-relaxed">{tab.intro}</p>
        {tab.id === 'cortesias' && <CourtesyList />}
        <div className="mt-6 space-y-6">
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
        </div>
      </section>

      <a href={waLink(generalMessage(lang))} target="_blank" rel="noopener noreferrer" className="vv-btn vv-btn-primary mt-8">
        <IconWhatsApp /> {t('policies.ask')}
      </a>
    </div>
  )
}
