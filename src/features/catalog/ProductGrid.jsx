// Única lista de tarjetas de la tienda (catálogo y estantes de la portada): columnas iguales, .vv-cards en src/index.css.
import ProductCard from './ProductCard.jsx'

/**
 * @param {{ products: object[], besideFilters?: boolean, testIdPrefix?: string, listRef?: object }} props
 *   besideFilters: el panel de filtros está al lado y ocupa una de las columnas
 */
export default function ProductGrid({ products, besideFilters = false, testIdPrefix, listRef }) {
  return (
    <ul ref={listRef} className={`vv-cards ${besideFilters ? 'vv-cards-beside' : ''}`} data-testid="product-grid">
      {products.map((product) => (
        <li key={product.code} className="vv-lift-zone">
          <ProductCard product={product} testIdPrefix={testIdPrefix} />
        </li>
      ))}
    </ul>
  )
}
