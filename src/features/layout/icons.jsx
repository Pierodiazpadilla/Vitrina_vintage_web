// Íconos inline de trazo grueso (sin dependencias). currentColor hereda el color del texto.
const base = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': true, focusable: 'false' }

export function IconSearch(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2.5" strokeLinecap="square">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5 21 21" />
    </svg>
  )
}

/** Bolsa/lista de pedido con esquinas cuadradas, en el lenguaje de la consola. */
export function IconBag(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2.5" strokeLinejoin="miter">
      <path d="M4 8h16l-1.2 12H5.2z" />
      <path d="M8.5 8V6a3.5 3.5 0 0 1 7 0v2" />
    </svg>
  )
}

/** Reproducir: triángulo dentro de una pantalla cuadrada. */
export function IconPlay(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2.5" strokeLinejoin="miter">
      <path d="M3 4h18v16H3z" />
      <path d="M10 8.5v7l5.5-3.5z" fill="currentColor" stroke="none" />
    </svg>
  )
}

/** Regalo con lazo, de línea recta. */
export function IconGift(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2" strokeLinejoin="miter">
      <path d="M3 8h18v4H3zM5 12h14v9H5zM12 8v13" />
      <path d="M12 8 7 3.5 6 8M12 8l5-4.5L18 8" />
    </svg>
  )
}

export function IconWhatsApp(props) {
  return (
    <svg {...base} {...props} viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 2.2A9.7 9.7 0 0 0 3.6 16.8L2.3 21.7l5-1.3A9.7 9.7 0 1 0 12 2.2Zm0 17.7a8 8 0 0 1-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8 8 0 1 1 12 19.9Zm4.4-6c-.2-.1-1.4-.7-1.7-.8-.2-.1-.4-.1-.5.1l-.8 1c-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.5-.4h-.5a.9.9 0 0 0-.7.3 2.8 2.8 0 0 0-.9 2.1 4.9 4.9 0 0 0 1 2.6 11.2 11.2 0 0 0 4.3 3.8c1.6.7 2.2.7 3 .6a2.6 2.6 0 0 0 1.7-1.2 2.1 2.1 0 0 0 .2-1.2c-.1-.1-.2-.2-.5-.3Z" />
    </svg>
  )
}

export function IconClose(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="3" strokeLinecap="square">
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  )
}

export function IconArrow({ dir = 'right', ...props }) {
  const rot = { right: 0, left: 180, up: -90, down: 90 }[dir]
  return (
    <svg {...base} {...props} style={{ transform: `rotate(${rot}deg)` }} fill="currentColor">
      {/* flecha pixelada */}
      <path d="M8 4h3v3h3v3h3v4h-3v3h-3v3H8v-4h3v-2h3v-4h-3V8H8z" />
    </svg>
  )
}

export function IconFilter(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2.5" strokeLinecap="square">
      <path d="M4 6h16M7 12h10M10 18h4" />
    </svg>
  )
}

export function IconTrash(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2.2" strokeLinecap="square">
      <path d="M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13" />
    </svg>
  )
}

/** Coleccionista (cuenta): cabeza y hombros cuadrados, en el lenguaje de la consola. */
export function IconUser(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2.5" strokeLinejoin="miter">
      <rect x="8" y="3.5" width="8" height="8" rx="1" />
      <path d="M4 21v-3a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v3" />
    </svg>
  )
}

export function IconChevron(props) {
  return (
    <svg {...base} width="16" height="16" {...props} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}

export function IconMenu(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  )
}

export function IconLink(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2.5" strokeLinecap="square">
      <path d="M10 14a4 4 0 0 0 5.66 0l3.17-3.17a4 4 0 0 0-5.66-5.66L12 6.34" />
      <path d="M14 10a4 4 0 0 0-5.66 0l-3.17 3.17a4 4 0 0 0 5.66 5.66L12 17.66" />
    </svg>
  )
}

export function IconCheck(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="3" strokeLinecap="square">
      <path d="M5 12.5 10 17.5 19 7" />
    </svg>
  )
}

// Redes sociales: glifos simplificados de trazo grueso, en el color del texto (sin los colores de cada marca).
export function IconFacebook(props) {
  return (
    <svg {...base} {...props} fill="currentColor">
      <path d="M13.5 21v-7.5h2.6l.4-3h-3V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4a21 21 0 0 0-2.3-.1c-2.3 0-3.9 1.4-3.9 4V10.5H7.8v3h2.6V21z" />
    </svg>
  )
}

export function IconInstagram(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2.2">
      <rect x="3.5" y="3.5" width="17" height="17" rx="4.5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  )
}

export function IconTikTok(props) {
  return (
    <svg {...base} {...props} fill="currentColor">
      <path d="M16.6 3h-3.1v12.3a2.8 2.8 0 1 1-2.8-2.8c.3 0 .6 0 .9.1V9.4a6 6 0 0 0-.9-.1 6 6 0 1 0 6 6V9.1a7.6 7.6 0 0 0 4.3 1.3V7.3A4.4 4.4 0 0 1 16.6 3Z" />
    </svg>
  )
}

/** YouTube: pantalla redondeada con el triángulo de "play" calado. */
export function IconYouTube(props) {
  return (
    <svg {...base} {...props} fill="currentColor">
      <path fillRule="evenodd" d="M21.6 7.2a2.6 2.6 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4a2.6 2.6 0 0 0-1.8 1.8C2 8.8 2 12 2 12s0 3.2.4 4.8a2.6 2.6 0 0 0 1.8 1.8c1.6.4 7.8.4 7.8.4s6.2 0 7.8-.4a2.6 2.6 0 0 0 1.8-1.8c.4-1.6.4-4.8.4-4.8s0-3.2-.4-4.8ZM10 15.2V8.8l5.4 3.2Z" />
    </svg>
  )
}

/** Threads: la "@" de trazo continuo. */
export function IconThreads(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2.1" strokeLinecap="round">
      <path d="M17.6 7.6C16.5 5.3 14.5 4 12 4 7.6 4 5 7.2 5 12s2.6 8 7 8c3.6 0 6.2-2.1 6.2-5.1 0-2.7-2.1-4.3-5.4-4.3-2.6 0-4 1.2-4 2.9 0 1.6 1.3 2.6 3 2.6 2.6 0 3.8-2 3.8-5.2 0-.6 0-1.1-.1-1.6" />
    </svg>
  )
}

/** X (antes Twitter). */
export function IconX(props) {
  return (
    <svg {...base} {...props} fill="currentColor">
      <path d="M17.5 3.5h3l-6.6 7.5 7.8 9.5h-6.1l-4.8-6-5.5 6h-3l7-7.9L1.8 3.5H8l4.3 5.5Zm-1 15.2h1.7L7.1 5.2H5.3Z" />
    </svg>
  )
}

/** Lupa con "+": abre la imagen ampliada. */
export function IconZoomIn(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2.5" strokeLinecap="square">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5 21 21M10.5 7.5v6M7.5 10.5h6" />
    </svg>
  )
}

export function IconZoomOut(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2.5" strokeLinecap="square">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5 21 21M7.5 10.5h6" />
    </svg>
  )
}

/** Volver al tamaño original (marco con esquinas). */
export function IconFit(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2.5" strokeLinecap="square">
      <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" />
    </svg>
  )
}

/** Globo terráqueo (envíos nacionales e internacionales). */
export function IconGlobe(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3Z" />
    </svg>
  )
}

/** Logo "G" oficial de Google (sus cuatro colores son parte de la marca: no se adaptan a la paleta). */
export function IconGoogle(props) {
  return (
    <svg {...base} {...props} viewBox="0 0 48 48">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  )
}

/** Estrella de favoritos: `filled` la rellena (el color lo pone quien la usa, con currentColor). */
export function IconStar({ filled = false, ...props }) {
  return (
    <svg {...base} {...props} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round">
      <path d="M12 2.8l2.85 5.78 6.38.93-4.62 4.5 1.09 6.35L12 17.36l-5.7 3 1.09-6.35-4.62-4.5 6.38-.93z" />
    </svg>
  )
}

// ───────────── Footer ─────────────
export function IconTruck(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2" strokeLinejoin="miter">
      <path d="M8.5 17H14V5H2v12h2.5M14 9h4l4 4v4h-1.5M16.5 17H14" />
      <circle cx="6.5" cy="17.5" r="2" />
      <circle cx="18.5" cy="17.5" r="2" />
    </svg>
  )
}

export function IconMedal(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2" strokeLinejoin="miter">
      <circle cx="12" cy="9" r="6" />
      <circle cx="12" cy="9" r="2" />
      <path d="M8.5 14 7 22l5-3 5 3-1.5-8" />
    </svg>
  )
}

export function IconPhone(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M4 3h4.5l2 5-2.7 1.8a13 13 0 0 0 6.4 6.4L16 13.5l5 2V20a1.5 1.5 0 0 1-1.6 1.5A17 17 0 0 1 2.5 4.6 1.5 1.5 0 0 1 4 3Z" />
    </svg>
  )
}

export function IconMail(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2" strokeLinejoin="miter">
      <path d="M2.5 5h19v14h-19zM3 5.5l9 7.5 9-7.5" />
    </svg>
  )
}

export function IconMapPin(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M12 22s7-7.2 7-12.5a7 7 0 1 0-14 0C5 14.8 12 22 12 22Z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  )
}

/** Libro de Reclamaciones. */
export function IconBook(props) {
  return (
    <svg {...base} {...props} stroke="currentColor" strokeWidth="2" strokeLinejoin="miter">
      <path d="M12 6C9.5 4.3 6.5 4 3 4v15c3.500 0 6.500.3 9 2 2.500-1.700 5.500-2 9-2V4c-3.500 0-6.500.3-9 2ZM12 6v15" />
    </svg>
  )
}
