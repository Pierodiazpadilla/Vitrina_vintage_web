// /assets/*: un archivo que no existe responde 404 sin caché, en vez del index.html con 200 que Pages da a cualquier
// ruta desconocida. Mientras se propaga un despliegue, el navegador guardaba ese HTML como si fuera el CSS o el JS
// nuevo y la tienda se veía sin estilos hasta 4 horas. Los archivos que sí existen pasan intactos.
// No agregar en _headers un Cache-Control largo para /assets/*: si se agota el cupo de Functions, Pages sirve sin pasar
// por aquí y ese HTML quedaría guardado con la caché larga.
export async function onRequest({ request, next }) {
  const response = await next()
  const isHtml = (response.headers.get('content-type') ?? '').toLowerCase().includes('text/html')
  if (response.status !== 404 && !isHtml) return response
  return new Response(request.method === 'HEAD' ? null : 'Archivo no encontrado', {
    status: 404,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  })
}
