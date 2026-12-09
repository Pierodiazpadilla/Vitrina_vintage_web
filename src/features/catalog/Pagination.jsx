// Paginación del catálogo (16 por página): anterior · números · siguiente, con áreas táctiles de 44 px.
import { useLocale } from '../../lib/locale.jsx'
import { IconArrow } from '../layout/icons.jsx'

/** Números a mostrar: siempre 1 y la última, la actual y sus vecinas; "…" en los saltos. */
export function pageItems(page, pages) {
  const set = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages))
  const list = [...set].sort((a, b) => a - b)
  const out = []
  list.forEach((n, i) => {
    if (i && n - list[i - 1] > 1) out.push(`gap-${n}`)
    out.push(n)
  })
  return out
}

export default function Pagination({ page, pages, onPage }) {
  const { t } = useLocale()
  if (pages < 2) return null
  const btn = 'vv-btn vv-btn-ghost min-h-[44px] min-w-[44px] px-2 font-mono text-sm'
  return (
    <nav aria-label={t('pagination.label')} className="flex flex-wrap items-center justify-center gap-2 pt-2" data-testid="pagination">
      <button type="button" className={btn} onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label={t('pagination.prev')}>
        <IconArrow dir="left" width="16" height="16" />
      </button>
      {pageItems(page, pages).map((n) => (typeof n === 'number' ? (
        <button
          key={n}
          type="button"
          onClick={() => onPage(n)}
          aria-label={t('pagination.page', { n })}
          aria-current={n === page ? 'page' : undefined}
          className={`${btn} ${n === page ? '!bg-navy !text-card' : ''}`}
        >
          {n}
        </button>
      ) : (
        <span key={n} aria-hidden="true" className="px-1 font-mono text-muted">…</span>
      )))}
      <button type="button" className={btn} onClick={() => onPage(page + 1)} disabled={page >= pages} aria-label={t('pagination.next')}>
        <IconArrow dir="right" width="16" height="16" />
      </button>
      <p className="w-full text-center font-mono text-xs text-muted" aria-live="polite">{t('pagination.status', { page, pages })}</p>
    </nav>
  )
}
