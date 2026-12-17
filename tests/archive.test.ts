import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MapArchive } from '../src/map/archive'

const url = 'https://example.invalid/night.pmtiles'
const bytes = Uint8Array.from({ length: 1024 * 1024 }, (_, i) => i % 251)

test('the overview and directory share one request and nearby tiles get the correct bytes', async (t) => {
  const requests: string[] = []
  t.mock.method(globalThis, 'fetch', async (_url: string, init: RequestInit) => {
    const range = new Headers(init.headers).get('Range')!
    requests.push(range)
    const [, start, end] = /^bytes=(\d+)-(\d+)$/.exec(range)!
    return new Response(bytes.slice(Number(start), Number(end) + 1), { status: 206 })
  })
  const source = new MapArchive(url)
  const read = async (start: number, length: number) => {
    const { data } = await source.getBytes(start, length)
    assert.deepEqual(new Uint8Array(data), bytes.slice(start, start + length))
  }
  await read(0, 16384)
  await Promise.all([read(127, 500), read(86000, 10240)])
  assert.deepEqual(requests, ['bytes=0-163839'])
  await Promise.all([
    read(300400, 200),
    read(300000, 500),
    read(300400, 200),
    read(301000, 200),
    read(400000, 200000),
    read(600000, 100000),
  ])
  assert.deepEqual(requests.slice(1), ['bytes=300000-301199', 'bytes=400000-599999', 'bytes=600000-699999'])
})

test('a whole-file response or a short range cannot corrupt an archive or prevent a retry', async (t) => {
  const source = new MapArchive(url)
  const responses = [
    new Response(bytes, { status: 200 }),
    new Response(bytes.slice(0, 3), { status: 206 }),
    new Response(bytes.slice(0, 160 * 1024), { status: 206 }),
  ]
  t.mock.method(globalThis, 'fetch', async () => responses.shift()!)
  await assert.rejects(source.getBytes(0, 127), /byte range/)
  await assert.rejects(source.getBytes(0, 127), /Incomplete/)
  assert.deepEqual(new Uint8Array((await source.getBytes(0, 127)).data), bytes.slice(0, 127))
})

test(
  'complete tiles are usable even if the rest of their download stalls and cuts out',
  { timeout: 2000 },
  async (t) => {
    let stream!: ReadableStreamDefaultController<Uint8Array>
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        stream = controller
      },
    })
    t.mock.method(globalThis, 'fetch', async () => new Response(body, { status: 206 }))
    const source = new MapArchive(url)
    const first = source.getBytes(200000, 40)
    const second = source.getBytes(200040, 100)
    stream.enqueue(bytes.slice(200000, 200050))
    assert.deepEqual(new Uint8Array((await first).data), bytes.slice(200000, 200040))
    stream.close()
    await assert.rejects(second, /Incomplete/)
  },
)
