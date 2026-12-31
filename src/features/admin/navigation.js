// Menú de /admin: 5 secciones, sus subpestañas y las rutas de antes (marcadores, ?next= del login).
export const ADMIN_HOME = '/admin/pedidos'

export const SECTIONS = [
  { id: 'orders', base: '/admin/pedidos', labelKey: 'admin.nav.orders', tabs: [] },
  {
    id: 'catalog',
    base: '/admin/catalogo',
    labelKey: 'admin.nav.catalog',
    tabs: [
      { to: '/admin/catalogo/productos', labelKey: 'admin.nav.products', also: '/admin/catalogo/nuevo' },
      { to: '/admin/catalogo/revision', labelKey: 'admin.nav.review', drafts: true },
      { to: '/admin/catalogo/categorias', labelKey: 'admin.nav.taxonomy' },
    ],
  },
  {
    id: 'promos',
    base: '/admin/promos',
    labelKey: 'admin.nav.promos',
    tabs: [
      { to: '/admin/promos/ofertas', labelKey: 'admin.nav.promo' },
      { to: '/admin/promos/cupones', labelKey: 'admin.nav.coupons' },
      { to: '/admin/promos/cortesias', labelKey: 'admin.nav.courtesies' },
      { to: '/admin/promos/clientes', labelKey: 'admin.nav.customers' },
    ],
  },
  {
    id: 'design',
    base: '/admin/diseno',
    labelKey: 'admin.nav.design',
    tabs: [
      { to: '/admin/diseno/banners', labelKey: 'admin.nav.banners' },
      { to: '/admin/diseno/anuncio', labelKey: 'admin.nav.popup' },
      { to: '/admin/diseno/apariencia', labelKey: 'admin.nav.appearance' },
      { to: '/admin/diseno/politicas', labelKey: 'admin.nav.policies' },
    ],
  },
  {
    id: 'settings',
    base: '/admin/ajustes',
    labelKey: 'admin.nav.settings',
    tabs: [
      { to: '/admin/ajustes/envios', labelKey: 'admin.nav.dhl' },
      { to: '/admin/ajustes/tipo-de-cambio', labelKey: 'admin.nav.exchange' },
    ],
  },
]

/** Ruta de antes (sin /admin/) → ruta nueva. Una sección sin subpestaña lleva a la primera. */
export const REDIRECTS = {
  revision: '/admin/catalogo/revision',
  nuevo: '/admin/catalogo/nuevo',
  productos: '/admin/catalogo/productos',
  taxonomia: '/admin/catalogo/categorias',
  banners: '/admin/diseno/banners',
  politicas: '/admin/diseno/politicas',
  cortesias: '/admin/promos/cortesias',
  cupones: '/admin/promos/cupones',
  envios: '/admin/ajustes/envios',
  configuracion: '/admin/ajustes/tipo-de-cambio',
  ...Object.fromEntries(SECTIONS.filter((s) => s.tabs.length).map((s) => [s.base.replace('/admin/', ''), s.tabs[0].to])),
}

const within = (path, base) => path === base || path.startsWith(`${base}/`)
export const sectionOf = (path) => SECTIONS.find((s) => within(path, s.base))
export const tabActive = (path, tab) => within(path, tab.to) || (!!tab.also && within(path, tab.also))
