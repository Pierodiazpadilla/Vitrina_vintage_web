// Estante de la portada (Los más solicitados, Álbumes, Tazos, Cartas, Otros, Colecciones licenciadas):
// título + "Ver todos" al catálogo filtrado; en celular se desliza de lado, en PC es una grilla.
import { Link } from 'react-router-dom'
import ProductCard from './ProductCard.jsx'
import { filtersToParams } from '../../shared/search.js'
import { useLocale } from '../../lib/locale.jsx'

export const shelfHref = (filters) => `/?${filtersToParams(filters).toString()}#catalogo`

export default function ProductShelf({ shelf }) {
  const { t } = useLocale()
  const titleId = `estante-${shelf.id}`
  return (
    <section aria-labelledby={titleId} data-testid={`shelf-${shelf.id}`} className="w-full px-4 py-6 md:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <h2 id={titleId} className="vv-section-title">{t(shelf.titleKey)}</h2>
        <Link to={shelfHref(shelf.filters)} className="inline-flex min-h-[44px] items-center font-bold text-primary-dark underline underline-offset-4">
          {t('shelf.seeAll', { n: shelf.total })}
        </Link>
      </div>
      <hr className="vv-divider mb-4 mt-2" />
      <ul className="vv-scroll-x -mx-4 flex gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:grid sm:grid-cols-3 sm:gap-5 sm:overflow-visible sm:px-0 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
        {shelf.products.map((product) => (
          <li key={product.code} className="vv-lift-zone w-[46%] shrink-0 sm:w-auto">
            <ProductCard product={product} testIdPrefix="shelf-card" />
          </li>
        ))}
      </ul>
    </section>
  )
}
