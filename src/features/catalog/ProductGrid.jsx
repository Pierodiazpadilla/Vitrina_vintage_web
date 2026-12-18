// Única lista de tarjetas de la tienda (catálogo y estantes de la portada). El ancho de la tarjeta sale de una sola
// fórmula, --card-w en .vv-cards (src/index.css): una columna del catálogo de 4 con los filtros visibles.
import ProductCard from './ProductCard.jsx'

/**
 * @param {{ products: object[], besideFilters?: boolean, carousel?: boolean, testIdPrefix?: string, listRef?: object }} props
 *   besideFilters: el panel de filtros está al lado y ya ocupa su parte del ancho;
 *   carousel: una sola fila que se desliza de lado (estantes), con tarjetas del mismo ancho que el catálogo
 */
export default function ProductGrid({ products, besideFilters = false, carousel = false, testIdPrefix, listRef }) {
  const layout = carousel ? 'vv-cards-row vv-scroll-x' : 'vv-cards-grid'
  return (
    <ul ref={listRef} className={`vv-cards ${layout} ${besideFilters ? 'vv-cards-beside' : ''}`} data-testid="product-grid">
      {products.map((product) => (
        <li key={product.code} className="vv-lift-zone">
          <ProductCard product={product} testIdPrefix={testIdPrefix} />
        </li>
      ))}
    </ul>
  )
}
