// El único AudioContext de la página. Va aparte del sintetizador (chunk de los minijuegos) porque iOS solo deja
// sonar lo que se abre dentro del propio toque: JUGAR lo llama antes de descargar el resto.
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
