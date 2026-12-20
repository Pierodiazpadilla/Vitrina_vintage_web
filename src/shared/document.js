// Documento del comprador: obligatorio en envíos al extranjero (DHL) y opcional en el perfil (customer_profiles).
export const DOCUMENT_TYPES = ['identity', 'passport', 'foreigner_card', 'other']
export const DOCUMENT_OTHER_MAX = 60
export const DOCUMENT_NUMBER_MIN = 4
export const DOCUMENT_NUMBER_MAX = 20
export const DOCUMENT_FIELDS = ['documentType', 'documentTypeOther', 'documentNumber']

/** Solo letras y números, en mayúsculas ("12.345.678-9" → "123456789"). */
export const normalizeDocumentNumber = (v) => String(v ?? '').replace(/[^\dA-Za-z]/g, '').toUpperCase().slice(0, DOCUMENT_NUMBER_MAX)

export const isValidDocumentNumber = (v) => normalizeDocumentNumber(v).length >= DOCUMENT_NUMBER_MIN

/** Los tres campos limpios; el nombre del documento solo existe con "Otro". */
export function cleanDocument(state) {
  const documentType = DOCUMENT_TYPES.includes(state?.documentType) ? state.documentType : ''
  return {
    documentType,
    documentTypeOther: documentType === 'other'
      ? String(state.documentTypeOther ?? '').replace(/\s+/g, ' ').trim().slice(0, DOCUMENT_OTHER_MAX).trim()
      : '',
    documentNumber: normalizeDocumentNumber(state?.documentNumber),
  }
}

/** Lo que falta, como claves de i18n. */
export function documentProblems(state) {
  const d = cleanDocument(state)
  const missing = []
  if (!d.documentType) missing.push('missing.documentType')
  if (d.documentType === 'other' && !d.documentTypeOther) missing.push('missing.documentTypeOther')
  if (!isValidDocumentNumber(d.documentNumber)) missing.push('missing.documentNumber')
  return missing
}

/** Datos del documento que viajan con el pedido: solo en envíos al extranjero. */
export const documentData = (state) => (state?.location === 'extranjero' ? cleanDocument(state) : {})
