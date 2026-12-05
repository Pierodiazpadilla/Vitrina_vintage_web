import ProductCard from './ProductCard.jsx'

/** Todas las tarjetas ocupan 1 columna con la misma estructura (las ofertas solo cambian sus avisos). */
export default function ProductGrid({ products }) {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
      {products.map((product) => (
        <li key={product.code} className="vv-lift-zone">
          <ProductCard product={product} />
        </li>
      ))}
    </ul>
  )
}
