# Vitrina Vintage — Coleccionistas como tú

**Vitrina Vintage** es una tienda online peruana de artículos de colección: álbumes de figuritas, cartas, tazos,
sobres, combos y preventas de las licencias que marcaron a varias generaciones, como **Dragon Ball**, **Pokémon**,
**Caballeros del Zodiaco**, **Digimon**, los **Mundiales de Fútbol**, el **anime** y la cultura pop y retro de los
años 90 y 2000.

La web funciona como una vitrina de coleccionista: cada pieza aparece con sus fotos reales, su precio, su estado
y la información que un coleccionista necesita para decidir con confianza.

---

## ¿Para qué está hecha?

Coleccionar es buscar una pieza concreta, comprobar en qué estado está y saber si vale la pena. Vitrina Vintage
existe para que ese proceso sea rápido, claro y seguro:

- **Un catálogo ordenado.** Las piezas se agrupan por colección (Dragon Ball, Pokémon, Fútbol, Variados…) y por
  tipo de artículo, con secciones de novedades, preventas, ofertas y lo más pedido.
- **Búsqueda directa.** Se puede buscar por nombre de colección o por el código de cada pieza, y filtrar por
  categoría, estado, precio o licencia con pocos toques desde el celular.
- **Cada pieza, bien descrita.** La ficha de cada artículo indica su estado (sellado, completo, para pegar, tapa
  dura…), si es original, licenciado o réplica, su editorial, su año, su stock y sus variantes, con fotos que se
  pueden ampliar al detalle.
- **Una lista de compra clara.** El cliente arma su colección en un carrito con el subtotal a la vista, aplica
  cupones de descuento y ve el costo de envío según su destino: entregas gratuitas en puntos de Lima, envíos a
  provincias y envíos internacionales con tarifas calculadas.
- **Políticas transparentes.** Entregas, pagos, preventas, cambios y reclamos están explicados en una sección
  propia, y el cliente los acepta antes de confirmar su pedido.
- **Atención cercana.** El pedido final se envía por WhatsApp con todo el detalle ya redactado, y siempre hay un
  botón a mano para escribir a la tienda.
- **Favoritos y cuenta propia.** Los visitantes pueden marcar piezas como favoritas y, si crean una cuenta,
  conservarlas entre dispositivos junto con sus datos de envío.
- **Para todo público.** La tienda está disponible en español e inglés (con traducción automática a otros
  idiomas) y muestra los precios en soles o en dólares.

Además de vender, la web resuelve el trabajo diario de la tienda: un **panel de administración privado** permite
publicar productos, actualizar stock y precios, marcar piezas vendidas, gestionar banners, categorías, cupones y
tarifas de envío, todo con el inventario real.

---

## ¿Cómo funciona?

### La tienda que ve el cliente
Una aplicación web rápida, pensada **primero para el celular** (donde llega la mayoría de visitas desde Instagram,
TikTok y Facebook) y que se adapta también a la computadora. Su diseño recupera la estética de las consolas
portátiles de 8 bits y de una vitrina física de coleccionista: colores planos cian y azul marino, tipografía
pixelada, etiquetas tipo sticker, botones con sensación táctil y una mascota que acompaña la navegación.

### Los datos, en la nube
Productos, fotos, categorías, cuentas de clientes, favoritos y cupones se guardan en una **base de datos y un
almacenamiento de imágenes en la nube**. Cuando la tienda publica o modifica una pieza, el cambio aparece en la
web sin pasos intermedios. Cada tabla tiene reglas de acceso estrictas: el público solo puede ver lo que está
publicado y cada cliente solo puede ver sus propios datos.

### El panel de administración
Un área privada, protegida con inicio de sesión, desde donde la tienda gestiona todo el catálogo. Para cargar
productos más rápido incorpora **lectura automática de texto en imágenes (OCR)**: al subir la foto de un artículo,
el panel lee su ficha y prellena el formulario con el nombre, el código, la editorial o el año, de modo que solo
queda revisar y publicar. Las fotos se optimizan automáticamente para que la tienda cargue rápido incluso con
datos móviles.

### Pagos en línea con Izipay
En "Mis colecciones" el cliente puede pagar al instante con tarjeta, Yape o Plin (Izipay, API REST V4 + Krypton)
o seguir coordinando por WhatsApp. El navegador solo envía qué compra; la Edge Function `izipay-create-payment`
recalcula precios, envío DHL, cupón y tipo de cambio en el servidor con las mismas reglas del carrito
(`src/shared/izipay.js`, `orderTotals.js`), crea la orden `VV-AAAA-NNNN` en `public.orders` y separa el stock
15 minutos. `izipay-webhook` verifica la firma HMAC-SHA-256 de cada respuesta (navegador e IPN) y, si está pagada,
descuenta el stock de forma idempotente. El dueño ve los pedidos en `/admin/pedidos`.

Configuración (una vez):

```bash
# Secretos de las Edge Functions (Back Office Izipay → Configuración → Tienda → Claves de API REST)
supabase secrets set IZIPAY_SHOP_ID=... IZIPAY_REST_PASSWORD=testpassword_... IZIPAY_HMAC_KEY=... \
  IZIPAY_API_URL=https://api.micuentaweb.pe
supabase functions deploy izipay-create-payment --use-api
supabase functions deploy izipay-webhook --no-verify-jwt --use-api   # Izipay llama sin token: la firma es su auth
```

En `.env.local` va solo la clave pública: `VITE_IZIPAY_PUBLIC_KEY=<shopId>:testpublickey_...`. La URL de IPN se envía
en cada pago (`ipnTargetUrl` → `https://<proyecto>.supabase.co/functions/v1/izipay-webhook`). Ojo: la respuesta del
navegador se firma con la **clave HMAC-SHA-256** y la IPN con la **contraseña REST**; el webhook elige la correcta
según `kr-hash-key`.

### Las tecnologías detrás
- **React**, para construir una interfaz ágil e interactiva.
- **Vite**, para que la web se cargue rápido y pese poco.
- **Tailwind CSS**, para el diseño visual y su adaptación a cada tamaño de pantalla.
- **Supabase**, que aporta la base de datos, el almacenamiento de imágenes y el inicio de sesión de clientes y
  administradores.
- **Vercel**, donde se publica la web para que esté disponible en todo momento.
- **Tesseract**, el motor de reconocimiento de texto que alimenta la lectura automática de las fichas.

---

**Vitrina Vintage — Coleccionistas como tú.**
