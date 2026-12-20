// Tipo y número de documento: obligatorio al comprar desde el extranjero, opcional en el perfil de /cuenta.
import { useId } from 'react'
import { useLocale } from '../../lib/locale.jsx'
import { DOCUMENT_NUMBER_MAX, DOCUMENT_OTHER_MAX, DOCUMENT_TYPES, normalizeDocumentNumber } from '../../shared/document.js'

const caption = 'mb-1 block text-sm font-bold'

/** `onChange` recibe solo lo que cambió. Con `optional`, sin tipo elegido no se pide el número. */
export default function DocumentFields({ value, onChange, optional = false }) {
  const id = useId()
  const { t } = useLocale()
  const type = value.documentType ?? ''
  return (
    <div className="space-y-3" data-testid="document-fields">
      <div>
        <label htmlFor={`${id}-type`} className={caption}>{t(optional ? 'account.documentType' : 'checkout.documentType')}</label>
        <select
          id={`${id}-type`}
          className="vv-input"
          required={!optional}
          aria-describedby={`${id}-help`}
          value={type}
          onChange={(e) => onChange({
            documentType: e.target.value,
            ...(e.target.value === 'other' ? {} : { documentTypeOther: '' }),
            ...(optional && !e.target.value ? { documentNumber: '' } : {}),
          })}
        >
          <option value="">{t(optional ? 'account.documentNone' : 'checkout.chooseDocument')}</option>
          {DOCUMENT_TYPES.map((d) => <option key={d} value={d}>{t(`document.${d}`)}</option>)}
        </select>
        <p id={`${id}-help`} className="mt-1 text-sm text-muted">{t(optional ? 'account.documentHelp' : 'checkout.documentHelp')}</p>
      </div>
      {type === 'other' && (
        <div>
          <label htmlFor={`${id}-other`} className={caption}>{t('checkout.documentTypeOther')}</label>
          <input
            id={`${id}-other`}
            type="text"
            className="vv-input"
            required
            autoComplete="off"
            maxLength={DOCUMENT_OTHER_MAX}
            value={value.documentTypeOther ?? ''}
            onChange={(e) => onChange({ documentTypeOther: e.target.value })}
          />
        </div>
      )}
      {(type || !optional) && (
        <div>
          <label htmlFor={`${id}-number`} className={caption}>{t('checkout.documentNumber')}</label>
          <input
            id={`${id}-number`}
            type="text"
            className="vv-input font-mono"
            required
            autoComplete="off"
            autoCapitalize="characters"
            // con margen para pegarlo con puntos o guiones: se limpian al escribir
            maxLength={DOCUMENT_NUMBER_MAX + 10}
            value={value.documentNumber ?? ''}
            onChange={(e) => onChange({ documentNumber: normalizeDocumentNumber(e.target.value) })}
          />
        </div>
      )}
    </div>
  )
}
