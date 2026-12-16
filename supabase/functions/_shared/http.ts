// Respuestas JSON y CORS para las Edge Functions de pagos.
export const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  })
}

export function env(name: string): string {
  return Deno.env.get(name)?.trim() ?? ''
}

/** URL base de la API de Izipay (Test y Producción usan la misma; cambian las credenciales). */
export const izipayApiUrl = () => (env('IZIPAY_API_URL') || 'https://api.micuentaweb.pe').replace(/\/+$/, '')
