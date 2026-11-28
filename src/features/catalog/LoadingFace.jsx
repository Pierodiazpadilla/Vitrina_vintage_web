import { useLocale } from '../../lib/locale.jsx'

/** La carita de la consola como estado de carga. */
export default function LoadingFace({ label }) {
  const { t } = useLocale()
  return (
    <div role="status" className="flex flex-col items-center justify-center gap-2 py-16 text-navy">
      <span className="font-display text-3xl" aria-hidden="true">
        ^<span className="vv-blink">_</span>^
      </span>
      <span className="text-sm text-muted">{label ?? t('layout.loading')}…</span>
    </div>
  )
}
