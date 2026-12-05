// Fotos de un producto en el panel: reordenar, elegir portada, quitar y agregar más.
// Sirve para fotos ya subidas ({ path, thumb }) y para archivos locales del alta ({ md5, url }).
import { makeCover, moveItem, removeAt } from '../../shared/imageList.js'
import { useLocale } from '../../lib/locale.jsx'

const btn = 'flex h-11 w-11 items-center justify-center rounded-brand bg-card font-bold disabled:opacity-30'

/**
 * @param {{ items: object[], srcOf: (item) => string, keyOf: (item) => string,
 *   onChange: (items) => void, onAdd?: (files: FileList) => void, onSplit?: (index: number) => void,
 *   busy?: boolean, note?: string }} props
 *   onSplit: si viene, cada foto secundaria (no la portada) muestra "Separar" cuando hay más de 1 foto.
 */
export default function PhotoEditor({ items, srcOf, keyOf, onChange, onAdd, onSplit, busy = false, note }) {
  const { t } = useLocale()
  return (
    <section aria-label="Fotos del producto" className="space-y-2">
      {items.length ? (
        <ol className="flex flex-wrap gap-3" aria-label="Fotos (la primera es la portada)">
          {items.map((item, i) => (
            <li key={keyOf(item) ?? i} className="w-[96px] space-y-2">
              <div className="relative">
                <img src={srcOf(item)} alt={`Foto ${i + 1}`} className="h-24 w-24 rounded-brand bg-card object-cover" style={{ border: 'var(--border-hard)' }} />
                {i === 0 && <span className="vv-sticker absolute -left-1 -top-2 text-[10px]">PORTADA</span>}
              </div>
              <div className="grid grid-cols-2 gap-1" style={{ width: 92 }}>
                <button type="button" disabled={busy || i === 0} onClick={() => onChange(moveItem(items, i, -1))} aria-label={`Mover foto ${i + 1} antes`} className={btn} style={{ border: 'var(--border-hard)' }}>←</button>
                <button type="button" disabled={busy || i === items.length - 1} onClick={() => onChange(moveItem(items, i, 1))} aria-label={`Mover foto ${i + 1} después`} className={btn} style={{ border: 'var(--border-hard)' }}>→</button>
                <button type="button" disabled={busy || i === 0} onClick={() => onChange(makeCover(items, i))} aria-label={`Usar foto ${i + 1} como portada`} title="Usar como portada" className={btn} style={{ border: 'var(--border-hard)' }}>★</button>
                <button type="button" disabled={busy} onClick={() => onChange(removeAt(items, i))} aria-label={`Quitar foto ${i + 1}`} className={btn} style={{ border: 'var(--border-hard)' }}>×</button>
              </div>
              {onSplit && items.length > 1 && i > 0 && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onSplit(i)}
                  aria-label={t('admin.split.aria', { n: i + 1 })}
                  className="flex min-h-[44px] w-[92px] items-center justify-center rounded-brand bg-card text-xs font-bold disabled:opacity-30"
                  style={{ border: 'var(--border-hard)' }}
                >
                  ✂ {t('admin.split.button')}
                </button>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="text-sm text-muted">Sin fotos.</p>
      )}
      {onAdd && (
        <label className={`vv-btn vv-btn-ghost cursor-pointer text-sm ${busy ? 'pointer-events-none opacity-60' : ''}`}>
          + Agregar fotos
          <input
            data-testid="add-photos"
            type="file"
            accept="image/*"
            multiple
            disabled={busy}
            className="sr-only"
            onChange={(e) => {
              onAdd(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
      )}
      {note && <p className="text-xs text-muted">{note}</p>}
    </section>
  )
}
