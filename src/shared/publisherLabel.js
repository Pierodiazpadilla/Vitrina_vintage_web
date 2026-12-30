// Cómo se llama el dato de products.editorial en la ficha: "Editorial" o "Marca" (products.publisher_label).
export const PUBLISHER_LABELS = ['editorial', 'marca']
export const DEFAULT_PUBLISHER_LABEL = 'editorial'
const LABEL_KEYS = { editorial: 'fact.editorial', marca: 'fact.brand' }

export const publisherLabel = (value) => (PUBLISHER_LABELS.includes(value) ? value : DEFAULT_PUBLISHER_LABEL)
export const publisherLabelKey = (value) => LABEL_KEYS[publisherLabel(value)]
