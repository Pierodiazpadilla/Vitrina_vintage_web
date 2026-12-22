// "Imagen de portada" de una categoría en /admin → Categorías: requisitos visibles (WebP, medida, peso), validación
// estricta antes de subir, advertencias de proporción / resolución y vista previa con la misma tarjeta de la portada.
import { useEffect, useId, useState } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import {
  CATEGORY_ASPECT_CLASS, CATEGORY_IMAGE_SPEC, categoryImageError, categoryImageSize, categoryImageWarnings, categoryMaxWeight,
} from '../../shared/categoryImage.js'
import { CATEGORY_IMAGES } from '../catalog/CategoryTiles.jsx'
import { readHead, readImageSize } from './imageProbe.js'

const small = 'vv-btn vv-btn-ghost min-h-[44px] px-3 text-sm'

/** Valores para los textos de la especificación (los mismos de la constante compartida). */
export const specValues = () => ({
  size: categoryImageSize(),
  ratio: CATEGORY_IMAGE_SPEC.ratioText,
  max: categoryMaxWeight(),
  min: CATEGORY_IMAGE_SPEC.minWidth,
})

/**
 * Revisa un archivo elegido: error (bloquea) o advertencias (avisa) y vista previa.
 * @returns {Promise<{ file: File|null, error: string|null, warnings: Array<{key, values}>, size: object|null }>}
 */
export async function inspectCategoryImage(file) {
  const error = categoryImageError(file, await readHead(file))
  if (error) return { file: null, error, warnings: [], size: null }
  const size = await readImageSize(file)
  return { file, error: null, warnings: size ? categoryImageWarnings(size.width, size.height) : [], size }
}

/**
 * @param {{ slug: string, currentUrl: string|null, value: object, onChange: (state) => void,
 *           onRemove?: () => Promise<void>, name: string }} props
 *   value: { file, error, warnings } del archivo elegido (aún sin subir).
 */
export default function CategoryImageField({ slug, currentUrl, value, onChange, onRemove, name }) {
  const { t } = useLocale()
  const id = useId()
  const [preview, setPreview] = useState(null)
  const [removing, setRemoving] = useState(false)
  const [removeError, setRemoveError] = useState(null)

  useEffect(() => {
    if (!value.file) return setPreview(null)
    const url = URL.createObjectURL?.(value.file) ?? null
    setPreview(url)
    return () => url && URL.revokeObjectURL?.(url)
  }, [value.file])

  const fallbackArt = CATEGORY_IMAGES[slug] ?? null
  const shown = preview ?? currentUrl ?? fallbackArt
  const values = specValues()

  async function pick(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    onChange(await inspectCategoryImage(file))
  }

  async function remove() {
    if (!window.confirm(t('admin.categories.image.confirmRemove', { name }))) return
    setRemoving(true)
    setRemoveError(null)
    try {
      await onRemove()
    } catch (err) {
      setRemoveError(err.message)
    } finally {
      setRemoving(false)
    }
  }

  return (
    <fieldset className="rounded-brand bg-card p-3 sm:col-span-2 lg:col-span-4" style={{ border: 'var(--border-hard)' }} data-testid="category-image-field">
      <legend className="px-1 text-sm font-bold">{t('admin.categories.image.title')}</legend>
      <div className="flex flex-wrap items-start gap-4">
        <figure className="w-28 shrink-0">
          {/* misma proporción y marco que "Explora tu vitrina" */}
          <div className={`vv-box relative w-full overflow-hidden ${CATEGORY_ASPECT_CLASS}`} data-testid="category-image-preview">
            {shown ? (
              <img src={shown} alt={t('admin.categories.image.previewAlt', { name })} className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center font-display text-2xl text-navy">^ ^</span>
            )}
          </div>
          <figcaption className="mt-1 text-center text-[11px] text-muted">
            {t(value.file ? 'admin.categories.image.selected' : currentUrl ? 'admin.categories.image.custom' : 'admin.categories.image.default')}
          </figcaption>
        </figure>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="text-sm font-bold" id={`${id}-spec`} data-testid="category-image-spec">{t('admin.categories.image.spec', values)}</p>
          <p className="text-xs text-muted">{t('admin.categories.image.cropNote')}</p>
          <div className="flex flex-wrap gap-2">
            <label className="vv-btn vv-btn-ghost cursor-pointer">
              {t(currentUrl || value.file ? 'admin.categories.image.replace' : 'admin.categories.image.add')}
              <input
                type="file"
                accept="image/webp"
                className="sr-only"
                aria-describedby={`${id}-spec`}
                data-testid="category-image-input"
                onChange={pick}
              />
            </label>
            {value.file && (
              <button type="button" className={small} onClick={() => onChange({ file: null, error: null, warnings: [] })}>
                {t('admin.categories.image.discard')}
              </button>
            )}
            {currentUrl && !value.file && onRemove && (
              <button type="button" className={small} disabled={removing} onClick={remove}>{t('admin.categories.image.remove')}</button>
            )}
          </div>
          {value.file && <p className="text-xs font-bold text-primary-dark">{t('admin.categories.image.pending')}</p>}
          {value.error && <p role="alert" className="text-sm font-bold">{t(value.error, values)}</p>}
          {value.warnings?.length > 0 && (
            <ul role="status" className="space-y-1 rounded-brand bg-[var(--color-accent-tint)] p-2 text-sm font-bold" style={{ border: 'var(--border-hard)' }} data-testid="category-image-warnings">
              {value.warnings.map((w) => <li key={w.key}>⚠ {t(w.key, { ...values, ...w.values })}</li>)}
            </ul>
          )}
          {removeError && <p role="alert" className="text-sm font-bold">{removeError}</p>}
          <p className="text-xs text-muted">{t('admin.categories.image.fallbackNote')}</p>
        </div>
      </div>
    </fieldset>
  )
}
