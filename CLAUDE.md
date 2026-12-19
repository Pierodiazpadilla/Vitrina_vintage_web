# Proyecto: Vitrina Vintage — Coleccionistas como tú

Tienda online de **álbumes de figuritas de colección** (Anime, Mundiales de Fútbol, Cultura Pop / Retro).
Objetivo principal: **vender**. Cada pantalla debe acercar al cliente a consultar o comprar (WhatsApp / carrito).

## Recursos
- Logo: `public/images/logo_vitrina_vintage.jpeg` (variantes de la web: `logo.png`, `logo-dark.png`)
- Mascota: `public/images/MASCOTA normal.webp` y `MASCOTA navidad.webp` (se elige en `/admin`)
- Fotos de producto: **Supabase Storage**, bucket público `catalog` (`products/<código>/…-full.webp` y `-thumb.webp`).
  Se suben desde `/admin` (OCR en el navegador) o con `scripts/import-catalog.mjs` a partir de `raw-catalog/` (local, no
  versionado). Son fotos reales: no reemplazarlas por placeholders genéricos.
- Fuente display: `public/fuentes/roneva/` (Roneva; licencia de uso personal: falta la licencia comercial)

## Análisis del logo (de dónde sale la identidad)
- **Ícono:** consola portátil tipo handheld 8-bit en cian, con pantalla blanca, "carita" `^ ^` (ojos felices pixelados), cruceta y botón en azul marino. Esquinas redondeadas pero contorno sólido.
- **Wordmark:** "VITRINA" / "VINTAGE" en tipografía pixel/bitmap bold, mayúsculas, color cian `#1798B7`.
- **Barra divisoria:** línea horizontal gruesa en azul marino que separa ambas palabras → recurso gráfico de la marca.
- **Tagline:** "COLECCIONISTAS COMO TÚ" en azul marino `#1D2B58`, mayúsculas, peso pesado y algo condensado.
- **Sensación:** nostalgia 90s–2000s, limpia, amigable, sin ruido. Dos tintas planas, sin gradientes.

## Estética
Retro-moderno: una **vitrina física de coleccionista** combinada con detalles sutiles de consola portátil 8/16-bit.
Prohibido el look genérico de IA: nada de gradientes morados, glassmorphism, blobs difusos, ni grillas de tarjetas idénticas sin personalidad.

## Paleta de colores (variables CSS obligatorias)
Nunca escribir colores hex sueltos en componentes; usar siempre estas variables. Viven en `src/index.css`
(`:root`); el modo oscuro (`:root[data-theme='dark']`) redefine las de tinta/fondo, no las de marca fija.

```css
:root {
  /* Marca */
  --color-primary: #1798B7;      /* Cian retro del logo: botones principales, links, badges, íconos */
  --color-primary-dark: #127A93; /* Hover/active del primario */
  --color-navy: #1D2B58;         /* Azul marino: texto principal, bordes duros, sombras, divisores */
  --color-surface: #F7F9FC;      /* Fondo "vitrina iluminada" de toda la página */
  --color-card: #FFFFFF;         /* Fondo de tarjetas */
  --color-accent-warm: #F59E0B;  /* Ámbar: SOLO "Edición Limitada", "Raro", "Completo", "Últimas unidades" */

  /* Derivados */
  --color-text: var(--color-navy);
  --color-text-muted: #4A5578;
  --border-hard: 2px solid var(--color-navy);
  --shadow-hard: 4px 4px 0 var(--color-navy);
  --shadow-hard-sm: 2px 2px 0 var(--color-navy);
  --radius: 6px;                 /* Esquinas suaves como la consola del logo; nunca píldoras gigantes */
  --divider: 4px solid var(--color-navy);

  /* Marca fija (igual en claro y oscuro) */
  --color-header: #17A3C0;       /* Turquesa del header y del botón circular de WhatsApp */
  --color-brand-navy: #1D2B58;   /* Azul marino que no se invierte: globito, bordes de la mascota y de WhatsApp */
  --color-brand-white: #FFFFFF;
  --color-eta-red: #D7263D;      /* Números altos del Buscaminas */
}
```

Hay además derivados por mezcla (`--color-primary-tint`, `--color-navy-tint`, `--color-accent-tint`, `--color-scrim`,
`--color-navy-deep`, `--color-card-deep`…) y `--color-shadow` / `--color-ink`, que en oscuro se separan del azul marino.

Reglas de uso:
- El cian es el color de acción (CTA). El azul marino es estructura (texto, bordes, sombras).
- El ámbar es escaso a propósito: si aparece en todas partes deja de comunicar "exclusivo".
- Texto sobre cian: blanco o azul marino, verificando contraste AA.

## Tipografía
Prohibido usar `Inter`, `Roboto` o `Arial` (ni como fallback explícito; usar `system-ui, sans-serif`).

| Rol | Fuente | Uso |
|---|---|---|
| Display / logo-like | `Roneva` (local, `public/fuentes/roneva/`; clase `font-display`) | Títulos de sección, hero, etiquetas cortas tipo sticker. Siempre MAYÚSCULAS, textos breves. |
| Títulos secundarios | `Chakra Petch` 600–700 | Nombres de álbum, encabezados de tarjeta. |
| Cuerpo / UI | `DM Sans` | Descripciones, botones, formularios. |
| Datos técnicos | `JetBrains Mono` | Precios, año, editorial, código de álbum, stock. |

- La fuente display (Roneva) no se usa para párrafos (legibilidad en móvil).
- Precios en mono, grandes y en azul marino; el precio debe ser lo segundo que se ve tras la foto.

## Tarjetas de producto (componente clave)
- Fondo `var(--color-card)`, borde `var(--border-hard)`, sombra `var(--shadow-hard)`, radio `var(--radius)`.
- **Hover/active con sensación táctil de botón:** `transform: translate(2px, 2px)` + sombra a `var(--shadow-hard-sm)`; transición rápida (≤120 ms).
- **Tarjeta compacta del catálogo** (estructura): foto real → nombre → precio → etiquetas bajo el precio (la automática de stock o preventa y las propias, con colores de la paleta fija `--tag-*` / `.vv-tag-*`; se arman en `/admin`) → CTA **"COLECCIONAR"**.
  - Nombre, precio (con el tachado al lado) y etiquetas van juntos; el espacio sobrante queda justo encima del CTA, que se alinea abajo.
  - Sobre la foto solo van avisos comerciales cortos: Preventa, Vendido, −% / OFERTA, y abajo a la derecha los botones de ícono **lupa** (visor ampliado) y **3 rayitas** (modal de detalles).
  - Al coleccionar, el CTA se vuelve un contador inline `− | n | +` topado al stock; en 0 vuelve "COLECCIONAR".
  - **No** se muestran en la tarjeta las etiquetas largas ni los filtros: estado (Sellado, Completo, Para pegar, Tapa dura…), licencia (Original / Licenciado / Réplica), editorial y año.
- **El estado del álbum, la licencia, la editorial y el año viven en el modal / ficha de detalles**, siempre visibles ahí como stickers y en la tabla de datos.
- Variar tarjetas destacadas (ej. "Edición Limitada" con cinta ámbar o tamaño doble) para evitar la grilla monótona.

## Micro-detalles de marca
- Divisores horizontales gruesos (`4px` sólido azul marino), eco de la barra central del logo.
- Etiquetas tipo sticker: borde duro, ligera rotación (−2° a 2°), fondo cian o ámbar.
- Guiño a la consola: la carita `^ ^` del logo para estados vacíos, carga o "gracias por tu compra".
- Animaciones cortas y "mecánicas"; respetar `prefers-reduced-motion`.

## Enfoque comercial y mobile-first
- La mayoría del tráfico llega desde Instagram / TikTok / Facebook **en el celular**: diseñar primero a 360–390 px y escalar hacia arriba.
- CTA principal visible sin scroll y botón de WhatsApp accesible (flotante o fijo abajo) en móvil.
- Áreas táctiles mínimas de 44×44 px; nada de interacciones que dependan solo del hover.
- Imágenes optimizadas (`loading="lazy"`, tamaños responsivos): la tienda debe cargar rápido con datos móviles.
- Filtros simples por categoría (Anime / Mundiales / Retro) y por estado, usables con el pulgar.
