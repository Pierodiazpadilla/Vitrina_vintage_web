const PATHS = {
  pause: 'M6 4h4v16H6zM14 4h4v16h-4z',
  play: 'M7 4h3v2h3v2h3v2h3v4h-3v2h-3v2h-3v2H7z',
  menu: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  back: 'M11 4v5h9v6h-9v5H9v-3H6v-3H3v-4h3V7h3V4z',
  expand: 'M4 4h7v3H7v4H4zM20 20h-7v-3h4v-4h3zM13 4h7v7h-3V7h-4zM4 13h3v4h4v3H4z',
  shrink: 'M8 4h3v7H4V8h4zM13 4h3v4h4v3h-7zM4 13h7v7H8v-4H4zM13 13h7v3h-4v4h-3z',
}

/** Botón chico de la consola (Pausa, Menú, Ampliar). No le quita el foco a la pantalla. */
export function PadButton({ icon, label, onClick, disabled = false, text = '' }) {
  return (
    <button
      type="button"
      onClick={onClick}
      onMouseDown={(e) => e.preventDefault()}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={`vv-arc-mini flex h-11 items-center justify-center gap-1.5 rounded-brand lg:h-8 ${text ? 'min-w-0 flex-1 px-1.5' : 'w-11 lg:w-9'}`}
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" focusable="false" className="shrink-0"><path d={PATHS[icon]} /></svg>
      {text && <span className="text-xs font-bold">{text}</span>}
    </button>
  )
}
