// Barra superior de la consola: Vin (la mascota activa de la tienda) reaccionando, y el volumen a la mano.
import { memo, useContext } from 'react'
import { useCustomer } from '../../lib/customer.jsx'
import { useLocale } from '../../lib/locale.jsx'
import { getPlayerName } from '../../shared/customers.js'
import { ArcadeShell } from './ArcadeFrame.jsx'
import ArcadeIcon from './ArcadeIcons.jsx'
import Mascot from './Mascot.jsx'
import NamedLine from './NamedLine.jsx'
import { isSilent, setVolume, toggleMuted, useAudioSettings } from './retroAudio.js'
import { cue, useVin } from './vin.js'

function VolumeControl() {
  const { t } = useLocale()
  const { root } = useContext(ArcadeShell)
  const settings = useAudioSettings()
  const silent = isSilent(settings)
  const shown = silent ? 0 : settings.volume
  return (
    <div role="group" aria-label={t('arcade.sound')} className="flex shrink-0 items-center">
      <button
        type="button"
        aria-pressed={silent}
        aria-label={t('arcade.mute')}
        title={t(silent ? 'arcade.unmute' : 'arcade.mute')}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => {
          toggleMuted()
          cue('tap') // al activar se oye; al silenciar, no
        }}
        data-testid="arcade-mute"
        className="flex h-11 w-11 items-center justify-center lg:w-8 2xl:w-11"
      >
        <svg width="22" height="22" viewBox="0 0 16 16" fill="currentColor" shapeRendering="crispEdges" aria-hidden="true" focusable="false">
          <path d="M2 6h2V5h1V4h1V3h1V2h1v12H7v-1H6v-1H5v-1H4v-1H2z" />
          {silent
            ? <path fill="var(--color-accent-warm)" d="M10 5h1v1h1v1h1V6h1V5h1v1h-1v1h-1v2h1v1h1v1h-1v-1h-1V9h-1v1h-1v1h-1v-1h1V9h1V7h-1V6h-1z" />
            : <path d="M10 6h1v4h-1zM12 4h1v8h-1z" />}
        </svg>
      </button>
      <input
        type="range"
        min="0"
        max="100"
        step="5"
        value={shown}
        aria-label={t('arcade.volume')}
        aria-valuetext={`${shown} %`}
        onChange={(e) => {
          setVolume(Number(e.target.value))
          cue('tap')
        }}
        // tras arrastrar, las flechas vuelven a ser del juego
        onPointerUp={() => root.current?.focus?.({ preventScroll: true })}
        data-testid="arcade-volume"
        className="vv-arc-volume h-11 w-14 cursor-pointer sm:w-24 lg:w-12 xl:w-[72px] 2xl:w-24"
        style={{ '--level': `${shown}%` }}
      />
    </div>
  )
}

/** memo: los juegos en movimiento repintan el marco en cada cuadro y la barra no cambia. */
export default memo(VinBar)

/** onRanking: función estable (la barra es memo). rankingShown: el final ya muestra el ranking.
 * showName: en el menú Vin ya se presenta ("¡Hola! Soy Vin"), así que la etiqueta VIN sobra; en las partidas, sí va. */
function VinBar({ showName = true, onRanking, rankingOpen = false, rankingShown = false }) {
  const { t } = useLocale()
  const { mood, line, n } = useVin()
  // mismo nombre que el botón de cuenta (alias → primer nombre); cambia solo al entrar, salir o editar el alias
  const { user, profile } = useCustomer()
  const name = getPlayerName({ user, profile })
  return (
    <div className="mb-1.5 flex h-9 items-center gap-2 text-card" data-testid="vin-bar">
      <span className="vv-arc-sway h-10 w-10 shrink-0 lg:h-9 lg:w-9 2xl:h-10 2xl:w-10" data-testid="vin-sway">
        <Mascot key={n} mood={mood} className="vv-arc-vin h-full w-full" />
      </span>
      <p className="min-w-0 flex-1 leading-none">
        {showName && <span className="block font-display text-[11px] lg:hidden 2xl:block" data-testid="vin-name-label">{t('arcade.vin.name')}</span>}
        {line === 'go' && name
          ? <NamedLine textKey="arcade.vin.goName" name={name} testId="vin-line" nameTestId="vin-name" className={`${showName ? 'mt-1 lg:mt-0 2xl:mt-1' : ''} text-xs font-bold leading-tight lg:text-[11px] 2xl:text-xs`} />
          : <span className={`${showName ? 'mt-1 lg:mt-0 2xl:mt-1' : ''} line-clamp-1 text-xs font-bold leading-tight lg:line-clamp-2 lg:text-[11px] 2xl:line-clamp-1 2xl:text-xs`} data-testid="vin-line">{t(`arcade.vin.${line}`)}</span>}
      </p>
      <button
        type="button"
        onClick={onRanking}
        onMouseDown={(e) => e.preventDefault()}
        disabled={rankingShown}
        aria-pressed={rankingOpen || rankingShown}
        aria-label={t('arcade.rank.open')}
        title={t('arcade.rank.open')}
        data-testid="arcade-trophy"
        className="vv-arc-trophy flex h-11 w-11 shrink-0 items-center justify-center rounded-brand lg:w-8 2xl:w-11"
      >
        <ArcadeIcon name="trophy" className="h-6 w-6 lg:h-5 lg:w-5 2xl:h-6 2xl:w-6" />
      </button>
      <VolumeControl />
    </div>
  )
}
