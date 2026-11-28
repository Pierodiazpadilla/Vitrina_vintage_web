import { Link, useParams } from 'react-router-dom'
import { useCatalog } from '../lib/catalogContext.jsx'
import ProductDetail from '../features/product/ProductDetail.jsx'
import LoadingFace from '../features/catalog/LoadingFace.jsx'
import { useLocale } from '../lib/locale.jsx'

export default function ProductPage() {
  const { code = '' } = useParams()
  const { products, loading } = useCatalog()
  const { t } = useLocale()
  const wanted = code.toUpperCase()
  const product = products.find((p) => p.code.toUpperCase() === wanted)

  if (product) return <ProductDetail key={product.code} product={product} />
  if (loading) return <LoadingFace label={t('notFound.searching')} />
  return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <p className="font-display text-4xl" aria-hidden="true">^ ^</p>
      <h1 className="mt-4 font-title text-2xl font-bold">{t('notFound.title')}</h1>
      <p className="mt-2 text-muted">
        {t('notFound.before')} <span className="font-mono">{wanted}</span> {t('notFound.after')}
      </p>
      <Link to="/#catalogo" className="vv-btn vv-btn-primary mt-6">{t('notFound.cta')}</Link>
    </div>
  )
}
