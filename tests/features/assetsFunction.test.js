import { onRequest } from '../../functions/assets/[[path]].js'

const run = (response, method = 'GET') => {
  const next = vi.fn(async () => response)
  return onRequest({ request: new Request('https://x.test/assets/index-abc.css', { method }), next }).then((res) => ({ res, next }))
}

async function expectMissing(res, body = 'Archivo no encontrado') {
  expect(res.status).toBe(404)
  expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8')
  expect(res.headers.get('cache-control')).toBe('no-store')
  expect(res.headers.get('etag')).toBeNull()
  expect(await res.text()).toBe(body)
}

describe('functions/assets/[[path]].js', () => {
  it.each(['text/css; charset=utf-8', 'application/javascript', 'application/json'])('archivo existente (%s): pasa intacto', async (type) => {
    const original = new Response('contenido', { headers: { 'Content-Type': type, ETag: '"abc"', 'Cache-Control': 'public, max-age=14400, must-revalidate' } })
    const { res, next } = await run(original)
    expect(res).toBe(original)
    expect(next.mock.calls).toEqual([[]])
  })

  it('304 (el navegador ya tiene el archivo): pasa intacto', async () => {
    const original = new Response(null, { status: 304, headers: { ETag: '"abc"' } })
    expect((await run(original)).res).toBe(original)
  })

  it('index.html con 200 en lugar del archivo: 404 sin caché', async () => {
    const html = new Response('<!doctype html>', { headers: { 'Content-Type': 'Text/HTML; charset=utf-8', ETag: '"home"', 'Cache-Control': 'public, max-age=14400, must-revalidate' } })
    await expectMissing((await run(html)).res)
  })

  it('404 nativo: sigue en 404 y sin caché', async () => {
    await expectMissing((await run(new Response('x', { status: 404, headers: { 'Cache-Control': 'public, max-age=14400' } }))).res)
  })

  it('HEAD: mismas cabeceras, sin cuerpo', async () => {
    await expectMissing((await run(new Response(null, { headers: { 'Content-Type': 'text/html' } }), 'HEAD')).res, '')
  })
})
