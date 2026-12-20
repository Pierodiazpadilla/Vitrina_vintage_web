// El único AudioContext de la página. Se abre dentro de un gesto: iOS y Chrome no dejan sonar lo que se abre antes.
let ctx = null

/** Crea o reanuda el audio. Sin Web Audio (o bloqueado) devuelve null y nadie se entera. */
export function openAudio() {
  try {
    const Context = window.AudioContext ?? window.webkitAudioContext
    if (!ctx || ctx.state === 'closed') ctx = Context ? new Context() : null
    // 'suspended' al nacer; iOS usa además 'interrupted' tras una llamada o al cambiar de app
    if (ctx && ctx.state !== 'running') ctx.resume()?.catch?.(() => {})
  } catch {
    ctx = null
  }
  return ctx
}
