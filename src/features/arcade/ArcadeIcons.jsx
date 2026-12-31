// Íconos planos de los minijuegos, en la cuadrícula de 16 px de la consola. Colores: variables de la marca.
const T = 'var(--color-header)'
const N = 'var(--color-brand-navy)'
const W = 'var(--color-brand-white)'
const A = 'var(--color-accent-warm)'
const C = 'var(--color-arcade-coral)'
const M = 'var(--color-arcade-mint)'

/** Auto visto desde arriba. El de quien juega lleva el parabrisas adelante y faros blancos. */
const car = (color, mine = false) => (
  <>
    <path fill={W} opacity="0.85" d="M1 3h2v3H1zM13 3h2v3h-2zM1 10h2v4H1zM13 10h2v4h-2z" />
    <path fill={color} d="M5 0h6v1h2v14h-2v1H5v-1H3V1h2z" />
    <path fill={N} d={mine ? 'M5 4h6v3H5zM5 12h6v2H5z' : 'M5 9h6v3H5zM5 2h6v2H5z'} />
    <path fill={W} d={mine ? 'M4 1h2v1H4zM10 1h2v1h-2z' : 'M4 14h2v1H4zM10 14h2v1h-2z'} />
  </>
)

/** Tanque visto desde arriba, con el cañón hacia arriba (se gira con CSS según hacia dónde mira). */
const tank = (color) => (
  <>
    <path fill={N} d="M1 3h4v12H1zM11 3h4v12h-4z" />
    <path fill={W} opacity="0.6" d="M2 5h2v1H2zM2 8h2v1H2zM2 11h2v1H2zM12 5h2v1h-2zM12 8h2v1h-2zM12 11h2v1h-2z" />
    <path fill={color} d="M5 4h6v10H5z" />
    <path fill={N} d="M6 7h4v4H6zM7 0h2v7H7z" />
    <path fill={W} d="M7 8h1v1H7z" />
  </>
)

/** Sobre de figuritas volador (Salto con Vin): dos cuadros de aleteo. */
const flyer = (wingsUp) => (
  <>
    <path fill={N} d="M4 3h8v11H4z" />
    <path fill={C} d="M5 4h6v9H5z" />
    <path fill={A} d="M5 4h6v2H5zM5 11h6v2H5z" />
    <path fill={W} d="M6 7h1v1H6zM9 7h1v1H9z" />
    {wingsUp
      ? <><path fill={N} d="M0 2h4v1H3v1H2v1H0zM12 2h4v3h-2V4h-1V3h-1z" /><path fill={W} d="M1 3h2v1H1zM13 3h2v1h-2z" /></>
      : <><path fill={N} d="M0 8h2v1h1v1h1v1H0zM14 8h2v3h-4v-1h1V9h1z" /><path fill={W} d="M1 9h1v1H1zM14 9h1v1h-1z" /></>}
  </>
)

/** Polilla del papel (Come-Fichas): alas abiertas, antenas y cuerpo. */
const moth = (wing, eye = W) => (
  <>
    <path fill={N} d="M4 0h2v2h1v2h2V2h1V0h2v2h-1v2h4v1h1v6h-2v3h-4v-1h-1v2H6v-2H5v1H1v-3H0V5h1V4h4V2H4z" />
    <path fill={wing} d="M1 5h5v4H1zM10 5h5v4h-5zM2 10h4v3H2zM10 10h4v3h-4z" />
    <path fill={W} opacity="0.7" d="M2 6h2v2H2zM12 6h2v2h-2z" />
    <path fill={eye} d="M7 5h1v1H7zM8 7h1v1H8zM7 9h2v1H7z" />
  </>
)

const ART = {
  mothCoral: moth(C),
  mothMint: moth(M),
  mothAmber: moth(A),
  mothTeal: moth(T),
  mothScared: moth(W, C),
  // cápsula de poder, en diagonal
  capsule: <><path fill={N} d="M9 1h4v1h1v1h1v4h-1v2h-2v2h-2v2H8v1H7v1H3v-1H2v-1H1V9h1V7h2V5h2V3h2V2h1z" /><path fill={C} d="M9 2h4v1h1v4h-1v1h-2v1H9V8H8V7H7V5h1V3h1z" /><path fill={W} d="M6 6h1v2h1v1h1v2H8v1H7v2H3v-1H2V9h1V8h2V7h1z" /><path fill={W} d="M10 3h2v1h-2z" /></>,
  // petardo redondo con la mecha encendida
  bomb: <><path fill={N} d="M5 5h1V4h3v1h2v1h1v1h1v5h-1v2h-2v1H4v-1H3v-1H2v-1H1V8h1V6h2V5z" /><path fill={W} d="M4 7h2v1H5v2H4z" /><path fill={A} d="M9 3h1V2h2v1h-1v1H9z" /><path fill={C} d="M12 0h2v1h2v2h-1v1h-2V3h-1z" /></>,
  // pelusa: bola de polvo con ojos
  fluff: <><path fill={N} d="M3 1h2v1h2V0h2v2h2V1h2v2h2v2h-1v2h2v2h-2v2h1v2h-2v2h-2v-1H9v2H7v-2H5v1H3v-2H1v-2h1V9H0V7h2V5H1V3h2z" /><path fill={C} d="M4 3h8v1h1v8h-1v1H4v-1H3V4h1z" /><path fill={W} d="M4 6h3v3H4zM9 6h3v3H9z" /><path fill={N} d="M5 7h1v2H5zM10 7h1v2h-1zM6 11h4v1H6z" /></>,
  // Come-Fichas en el menú: pasillo con fichas y Vin
  maze: <><path fill={T} stroke={N} d="M.5.5h15v3H.5zM.5 12.5h15v3H.5z" /><path fill={N} d="M1 4h7v8H1z" /><path fill={T} d="M2 5h5v6H2z" /><path fill={W} d="M3 6h3v3H3z" /><path fill={N} d="M3 7h1v1H3zM5 7h1v1H5z" /><path fill={A} stroke={N} d="M9.5 6.5h2v2h-2zM13.5 6.5h2v2h-2z" /></>,
  // sobre de figuritas
  pack: <><path fill={N} d="M3 1h10v14H3z" /><path fill={A} d="M4 2h8v2H4zM4 12h8v2H4z" /><path fill={C} d="M4 5h8v6H4z" /><path fill={W} d="M6 7h1v1H6zM9 7h1v1H9z" /></>,
  // sticker con la punta doblada
  sticker: <><path fill={N} d="M2 2h12v8l-4 4H2z" /><path fill={W} d="M3 3h10v6H9v4H3z" /><path fill={T} d="M5 5h1v2H5zM9 5h1v2H9zM6 8h3v1H6z" /></>,
  // carta con cruz
  card: <><path fill={N} d="M3 1h10v14H3z" /><path fill={M} d="M4 2h8v12H4z" /><path fill={N} d="M7 5h2v2h2v2H9v2H7V9H5V7h2z" /></>,
  trophy: <><path fill={W} d="M3 1h10v2h2v4h-1v1h-2v1h-1v1H9v2h2v1h1v2H4v-2h1v-1h2v-2H5V9H4V8H2V7H1V3h2z" /><path fill={A} d="M4 2h8v5h-1v1h-1v1H6V8H5V7H4zM2 4h1v2H2zM13 4h1v2h-1zM7 9h2v4H7zM5 13h6v1H5z" /></>,
  star: <path fill={A} stroke={N} d="M7 1h2v4h5v2h-3v2h2v5h-2v-2H9v-1H7v1H5v2H3V9h2V7H2V5h5z" />,
  heart: <path fill={C} stroke={N} d="M3 2h4v2h2V2h4v2h2v4h-2v2h-2v2H9v2H7v-2H5v-2H3V8H1V4h2z" />,
  console: <><path fill={N} d="M3 1h10v14H3z" /><path fill={T} d="M4 2h8v12H4z" /><path fill={W} d="M5 3h6v5H5z" /><path fill={N} d="M6 5h1v1H6zM9 5h1v1H9zM6 9h1v1h1v1H7v1H6v-1H5v-1h1zM10 10h1v2h-1z" /></>,
  bolt: <path fill={A} stroke={N} d="M8 1h4L9 6h4l-7 9 2-6H4z" />,
  // Eco de Luz: cuatro luces en cruz, una encendida, y el botón del centro
  echo: <><path fill={N} d="M5 0h6v5h5v6h-5v5H5v-5H0V5h5z" /><path fill={C} d="M6 1h4v4H6z" /><path fill={T} d="M1 6h4v4H1z" /><path fill={M} d="M6 11h4v4H6z" /><path fill={A} d="M11 6h4v4h-4z" /><path fill={W} d="M12 7h2v2h-2zM6 6h4v4H6z" /><path fill={N} d="M7 7h2v2H7z" /></>,
  coin: <><path fill={N} d="M5 1h6v1h2v2h1v8h-1v2h-2v1H5v-1H3v-2H2V4h1V2h2z" /><path fill={A} d="M5 2h6v2h2v8h-2v2H5v-2H3V4h2z" /><path fill={N} d="M7 4h2v8H7z" /></>,
  mine: <><path fill={N} d="M7 1h2v2h2v1h1v1h1v2h2v2h-2v2h-1v1h-1v1H9v2H7v-2H5v-1H4v-1H3V9H1V7h2V5h1V4h1V3h2z" /><path fill={W} d="M5 5h2v2H5z" /></>,
  flag: <><path fill={N} d="M4 1h2v12h3v2H2v-2h2z" /><path fill={A} d="M6 2h4v1h3v3h-3v1H6z" /></>,
  // gusanito de segmentos (cola afinada abajo) que sube hasta la cabeza y saca la lengua hacia la manzana
  snake: (
    <>
      <path fill={N} d="M2 11h10V7h4v8H2v-1H1v-2h1z" />
      <path fill={M} d="M2 12h2v2H2zM5 12h3v2H5zM9 12h3v2H9zM13 11h2v3h-2zM13 8h2v2h-2z" />
      <path fill={N} d="M8 1h8v7H8z" />
      <path fill={M} d="M9 2h6v5H9z" />
      <path fill={W} d="M10 3h2v2h-2z" />
      <path fill={N} d="M10 3h1v1h-1zM9 6h2v1H9z" />
      <path fill={C} d="M6 6h2v1H6z" />
      <path fill={N} d="M3 2h1v2H3z" />
      <path fill={M} d="M4 2h1v1H4z" />
      <path fill={C} d="M1 4h2v1h1V4h2v4H5v1H2V8H1z" />
      <path fill={W} d="M2 5h1v1H2z" />
    </>
  ),
  blocks: <><path fill={T} stroke={N} d="M1.5 9.5h4v4h-4zM5.5 9.5h4v4h-4zM9.5 9.5h4v4h-4z" /><path fill={A} stroke={N} d="M5.5 5.5h4v4h-4z" /></>,
  pairs: <><path fill={C} stroke={N} d="M1.5 2.5h8v10h-8z" /><path fill={W} stroke={N} d="M6.5 4.5h8v10h-8z" /><path fill={N} d="M8 8h1v1H8zM12 8h1v1h-1z" /></>,
  bricks: <><path fill={C} stroke={N} d="M1.5 2.5h6v3h-6zM8.5 2.5h6v3h-6z" /><path fill={A} stroke={N} d="M4.5 6.5h6v3h-6z" /><path fill={N} d="M7 10h2v2H7zM4 13h8v2H4z" /></>,
  road: <><path fill={N} d="M1 1h14v14H1z" /><path fill={W} d="M7 1h2v3H7zM7 6h2v3H7zM7 11h2v3H7z" /><path fill={C} d="M3 3h3v5H3z" /><path fill={T} d="M10 8h3v5h-3z" /></>,
  defense: <><path fill={M} stroke={N} d="M3.5 1.5h9v4h-2v1h-5v-1h-2z" /><path fill={A} d="M7 8h2v3H7z" /><path fill={T} stroke={N} d="M6.5 11.5h3v1h3v2h-9v-2h3z" /></>,
  duel: <><path fill={C} stroke={N} d="M2.5 1.5h8v2h-8z" /><path fill={T} stroke={N} d="M5.5 12.5h8v2h-8z" /><path fill={A} stroke={N} d="M7.5 6.5h3v3h-3z" /></>,
  ship: <><path fill={W} d="M7 0h2v5H7z" /><path fill={T} d="M5 5h6v4h3v3h2v4h-4v-2H4v2H0v-4h2V9h3z" /><path fill={W} d="M6 8h1v2H6zM9 8h1v2H9z" /></>,
  foeA: <path fill={C} fillRule="evenodd" d="M4 2h8v2h2v3h2v5h-3v2h-3v-2H6v2H3v-2H0V7h2V4h2zM4 6v3h2V6zM10 6v3h2V6z" />,
  foeB: <path fill={A} fillRule="evenodd" d="M2 1h3v2h6V1h3v4h2v6h-2v4h-3v-3H5v3H2v-4H0V5h2zM4 6v3h3V6zM9 6v3h3V6z" />,
  foeC: <path fill={M} fillRule="evenodd" d="M6 1h4v2h3v3h3v5h-4v3H9v-2H7v2H4v-3H0V6h3V3h3zM5 6v3h2V6zM9 6v3h2V6z" />,
  // Tanques: el tuyo turquesa, los enemigos coral, y la explosión
  tankMe: tank(T),
  tankFoe: tank(C),
  boom: <><path fill={C} d="M6 1h4v3h2V2h2v2h-2v2h3v4h-3v2h2v2h-2v-2h-2v3H6v-3H4v2H2v-2h2v-2H1V6h3V4H2V2h2v2h2z" /><path fill={A} d="M6 4h4v2h2v4h-2v2H6v-2H4V6h2z" /><path fill={W} d="M7 6h2v4H7zM6 7h4v2H6z" /></>,
  // Barreras: un muro con su abertura y Vin (la consola del logo, como en Salto) a punto de cruzarla
  cross: (
    <>
      <path fill={C} stroke={N} d="M.5 1.5h3v3h-3zM12.5 1.5h3v3h-3z" />
      <path fill={A} d="M7 2h2v1H7zM6 3h4v1H6z" />
      <path fill={N} d="M4 6h8v10H4z" />
      <path fill={T} d="M5 7h6v8H5z" />
      <path fill={W} d="M6 8h4v3H6z" />
      <path fill={N} d="M6 9h1v1H6zM9 9h1v1H9zM6 12h1v1H6zM9 12h1v2H9z" />
    </>
  ),
  // Relleno: la masa con su hueco, el bloque en vuelo y el cañón
  fill: <><path fill={T} stroke={N} d="M.5 1.5h5v3h-5zM5.5 1.5h5v3h-5zM10.5 1.5h5v3h-5zM.5 4.5h5v3h-5zM10.5 4.5h5v3h-5z" /><path fill={A} stroke={N} d="M6.5 8.5h3v3h-3z" /><path fill={N} d="M7 12h2v1h2v3H5v-3h2z" /></>,
  cannon: <><path fill={N} d="M5 0h6v6h5v10H0V6h5z" /><path fill={C} d="M7 2h2v6h5v6H2V8h5z" /><path fill={W} d="M4 10h2v2H4zM10 10h2v2h-2z" /></>,
  // Salto con Vin: la consola del logo saltando un cactus
  jump: (
    <>
      <path fill={N} d="M0 15h16v1H0z" />
      <path fill={N} d="M10 6h4v9h-4zM8 9h3v4h-3zM8 11h3v3h-3zM13 7h3v4h-3zM13 9h3v3h-3z" />
      <path fill={M} d="M11 7h2v8h-2zM9 10h1v3h-1zM9 12h2v1h-2zM14 8h1v3h-1zM13 10h2v1h-2z" />
      <path fill={N} d="M1 1h7v9H1z" />
      <path fill={T} d="M2 2h5v7H2z" />
      <path fill={W} d="M3 3h3v3H3z" />
      <path fill={N} d="M3 4h1v1H3zM5 4h1v1H5zM3 7h1v1H3zM5 7h1v1H5z" />
      <path fill={A} d="M1 12h1v1H1zM3 13h1v1H3zM6 12h1v1H6z" />
    </>
  ),
  cactus: <><path fill={N} d="M6 0h4v1h1v6h2V3h3v7h-1v1h-4v5H5v-6H1V5h3v3h1V1h1z" /><path fill={M} d="M7 1h2v1h1v14H6V2h1zM2 6h1v3h3v1H2zM14 4h1v5h-1v1h-4V8h4z" /><path fill={W} opacity="0.6" d="M7 3h1v2H7zM7 8h1v2H7z" /></>,
  cactus2: <><path fill={N} d="M2 2h4v14h-4zM0 5h3v4h-3zM0 7h3v3h-3zM5 3h3v4h-3zM5 5h3v3h-3zM10 6h4v10h-4zM8 9h3v4h-3zM8 11h3v3h-3zM13 7h3v4h-3zM13 9h3v3h-3z" /><path fill={M} d="M3 3h2v13h-2zM1 6h1v3h-1zM1 8h2v1h-2zM6 4h1v3h-1zM5 6h2v1h-2zM11 7h2v9h-2zM9 10h1v3h-1zM9 12h2v1h-2zM14 8h1v3h-1zM13 10h2v1h-2z" /></>,
  flyerUp: flyer(true),
  flyerDown: flyer(false),
  // Gol Retro: el arco con la pelota (menú), la pelota y los dos rivales
  soccer: (
    <>
      <path fill={N} d="M0 1h16v11h-2V3H2v9H0z" />
      <path fill={T} d="M4 3h1v7H4zM7 3h1v3H7zM11 3h1v7h-1zM2 5h12v1H2zM2 8h3v1H2zM11 8h3v1h-3z" />
      <path fill={N} d="M6 7h4v1h1v1h1v4h-1v1h-1v1H6v-1H5v-1H4V9h1V8h1z" />
      <path fill={W} d="M6 8h4v1h1v4h-1v1H6v-1H5V9h1z" />
      <path fill={N} d="M7 10h2v2H7zM5 9h1v1H5zM10 9h1v1h-1zM7 13h2v1H7z" />
    </>
  ),
  ball: <><path fill={N} d="M5 0h6v1h2v2h2v2h1v6h-1v2h-2v2h-2v1H5v-1H3v-2H1v-2H0V5h1V3h2V1h2z" /><path fill={W} d="M5 1h6v1h2v3h2v6h-2v2h-2v2H5v-2H3v-2H1V5h2V2h2z" /><path fill={N} d="M6 6h4v4H6zM6 1h4v2H6zM1 6h2v3H1zM13 6h2v3h-2zM3 12h3v2H3zM10 12h3v2h-3z" /></>,
  rival: <><path fill={N} d="M5 0h6v5H5zM3 5h10v6H3zM4 11h3v5H4zM9 11h3v5H9z" /><path fill={W} d="M6 2h4v2H6z" /><path fill={C} d="M4 6h8v4H4z" /><path fill={W} d="M7 6h2v4H7z" /></>,
  rivalKeeper: <><path fill={N} d="M5 1h6v4H5zM0 3h3v3h10V3h3v5h-3v4H3V8H0zM4 12h3v4H4zM9 12h3v4H9z" /><path fill={W} d="M6 3h1v1H6zM9 3h1v1H9zM1 4h1v2H1zM14 4h1v2h-1z" /><path fill={C} d="M4 7h8v4H4z" /></>,
  carMe: car(T, true),
  carCoral: car(C),
  carAmber: car(A),
  carMint: car(M),
}

export default function ArcadeIcon({ name, className = '' }) {
  return <svg viewBox="0 0 16 16" data-icon={name} aria-hidden="true" focusable="false" shapeRendering="crispEdges" className={className}>{ART[name]}</svg>
}

/** Comida del Gusanito, por `food.kind`. */
export const FOOD_ICONS = ['pack', 'sticker', 'card']
/** Respaldo de cada cara de Memoria. */
export const FACE_ICONS = ['console', 'star', 'pack', 'heart', 'bolt', 'coin', 'card', 'sticker']
/** Ícono de cada juego en el menú. */
export const GAME_ICONS = {
  snake: 'snake', mines: 'mine', blocks: 'blocks', memory: 'pairs', bricks: 'bricks', road: 'road', defense: 'defense', duel: 'duel',
  tanks: 'tankMe', cross: 'cross', jump: 'jump', fill: 'fill',
  maze: 'maze', boom: 'bomb', echo: 'echo', soccer: 'soccer',
}
