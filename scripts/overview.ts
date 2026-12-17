import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import urls from '../data/tiles.json' with { type: 'json' }

// The published night v4 archive is clustered. Its initial range contains
// the directory and every overview tile up to PMTiles z13 (map zoom 5).
// Cache just this pinned range for private use. The portable build never
// bundles remote images, and a changed archive falls back to normal loading.
const cache = '.cache/night_v4.z5.pmtiles'
const size = 9140130
const digest = 'dd6d3b36fefd7bcc646254d5088357c22c1a5ce3a07db877f50639803e55695b'
function valid(data: Buffer) {
  return data.length === size && createHash('sha256').update(data).digest('hex') === digest
}

export async function overview() {
  try {
    if (existsSync(cache)) {
      const bytes = readFileSync(cache)
      if (valid(bytes)) return bytes.toString('base64')
    }
    const response = await fetch(urls.night, {
      headers: { Range: 'bytes=0-' + (size - 1) },
      signal: AbortSignal.timeout(20000),
    })
    if (response.status !== 206 || Number(response.headers.get('content-length')) !== size) {
      await response.body?.cancel()
      throw new Error('Map server did not provide the expected range.')
    }
    const bytes = Buffer.from(await response.arrayBuffer())
    if (!valid(bytes)) throw new Error('Map archive has changed.')
    mkdirSync('.cache', { recursive: true })
    writeFileSync(cache, bytes)
    return bytes.toString('base64')
  } catch (error) {
    console.warn(
      'Offline overview unavailable. Roads will still work offline.',
      error instanceof Error ? error.message : '',
    )
    return ''
  }
}
