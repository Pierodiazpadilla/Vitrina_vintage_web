// Fotos de un producto en el panel: reordenar, elegir portada, quitar y agregar más.
// Sirve para fotos ya subidas ({ path, thumb }) y para archivos locales del alta ({ md5, url }).
import { makeCover, moveItem, removeAt } from '../../shared/imageList.js'
import { useLocale } from '../../lib/locale.jsx'

const btnBase = 'flex items-center justify-center rounded-brand bg-card font-bold disabled:opacity-30'

/**
 * @param {{ items: object[], srcOf: (item) => string, keyOf: (item) => string,
 *   onChange: (items) => void, onAdd?: (files: File[]) => void, onSplit?: (index: number) => void,
 *   busy?: boolean, uploading?: boolean, error?: string, note?: string, compact?: boolean,
 *   selected?: number, onSelect?: (index: number) => void }} props
 *   uploading: el botón de agregar dice "Subiendo foto…" y queda deshabilitado.
 *   error: mensaje (role="alert") justo debajo del botón de agregar, donde el usuario está mirando.
 *   onSplit: si viene, cada foto secundaria (no la portada) muestra "Separar" cuando hay más de 1 foto.
 *   onSelect: si viene, tocar la miniatura la muestra en grande (revisión rápida); `selected` la resalta.
 *   compact: miniaturas y controles más chicos (revisión rápida en escritorio).
 */
export default function PhotoEditor({ items, srcOf, keyOf, onChange, onAdd, onSplit, busy = false, uploading = false, error, note, compact = false, selected, onSelect }) {
  const { t } = useLocale()
  const btn = `${btnBase} ${compact ? 'h-8 w-8 text-sm' : 'h-11 w-11'}`
  const thumb = compact ? 'h-[72px] w-[72px]' : 'h-24 w-24'
  const width = compact ? 72 : 92
  return (
    <section aria-label="Fotos del producto" className="space-y-2">
      {items.length ? (
        <ol className={`flex flex-wrap ${compact ? 'gap-2' : 'gap-3'}`} aria-label="Fotos (la primera es la portada)">
          {items.map((item, i) => (
            <li key={keyOf(item) ?? i} className={compact ? 'w-[76px] space-y-1' : 'w-[96px] space-y-2'}>
              <div className="relative">
                {onSelect ? (
                  <button
                    type="button"
                    onClick={() => onSelect(i)}
                    aria-pressed={i === selected}
                    aria-label={t('admin.photos.view', { n: i + 1 })}
                    className={`block overflow-hidden rounded-brand ${i === selected ? 'shadow-hard-sm' : 'opacity-70'}`}
                  >
                    <img src={srcOf(item)} alt={`Foto ${i + 1}`} className={`${thumb} rounded-brand bg-card object-cover`} style={{ border: 'var(--border-hard)' }} />
                  </button>
                ) : (
                  <img src={srcOf(item)} alt={`Foto ${i + 1}`} className={`${thumb} rounded-brand bg-card object-cover`} style={{ border: 'var(--border-hard)' }} />
                )}
                {i === 0 && <span className="vv-sticker pointer-events-none absolute -left-1 -top-2 text-[10px]">PORTADA</span>}
              </div>
              <div className="grid grid-cols-2 gap-1" style={{ width: width }}>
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
                  className={`flex items-center justify-center rounded-brand bg-card text-xs font-bold disabled:opacity-30 ${compact ? 'min-h-[32px]' : 'min-h-[44px]'}`}
                  style={{ border: 'var(--border-hard)', width }}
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
        <label aria-busy={uploading || undefined} className={`vv-btn vv-btn-ghost cursor-pointer text-sm ${compact ? 'min-h-[36px] px-3' : ''} ${busy || uploading ? 'pointer-events-none opacity-60' : ''}`}>
          {uploading ? 'Subiendo foto…' : '+ Agregar fotos'}
          <input
            data-testid="add-photos"
            type="file"
            accept="image/*"
            multiple
            disabled={busy || uploading}
            className="sr-only"
            onChange={(e) => {
              // Copia ANTES de limpiar el input: `files` es una FileList viva y `value = ''` la vacía.
              // Si se pasa la FileList y el que la recibe espera (await) antes de leerla, llega vacía
              // y "no pasa nada" (fallo silencioso visto en producción).
              const files = Array.from(e.target.files ?? [])
              e.target.value = ''
              if (files.length) onAdd(files)
            }}
          />
        </label>
      )}
      {error && <p role="alert" className="text-sm font-bold">{error}</p>}
      {note && <p className="text-xs text-muted">{note}</p>}
    </section>
  )
}
