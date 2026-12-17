import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { iconRoot, sprites } from '../src/map/symbols'

const dir = '.cache/icons'
function png(data: Buffer) {
  return (
    data.length >= 45 &&
    data.readBigUInt64BE(data.length - 8) === 0x49454e44ae426082n &&
    data.length < 128 * 1024 &&
    data.readBigUInt64BE() === 0x89504e470d0a1a0an &&
    data.toString('ascii', 12, 16) === 'IHDR' &&
    [64, 96].includes(data.readUInt32BE(16)) &&
    data.readUInt32BE(16) === data.readUInt32BE(20)
  )
}
async function readSprite(id: string) {
  const path = dir + '/' + id + '.png'
  const cached = await readFile(path).catch(() => undefined)
  if (cached && png(cached)) return cached
  const response = await fetch(iconRoot + id + '.png', { signal: AbortSignal.timeout(7500) })
  if (!response.ok) throw new Error('Icon unavailable')
  const data = Buffer.from(await response.arrayBuffer())
  if (!png(data)) throw new Error('Unexpected icon format')
  await writeFile(path, data)
  return data
}

// Like the night overview, only the private copy gets the offline artwork.
// Stop attempting downloads on network failure, but keep using cached icons.
export async function offlineIcons() {
  await mkdir(dir, { recursive: true })
  const result: Record<string, string> = {}
  const queue = [...sprites]
  let online = true
  async function worker() {
    for (let id; (id = queue.shift());) {
      if (!/^[a-z0-9_-]+$/i.test(id)) throw new Error('Invalid icon name.')
      try {
        const data = online ? await readSprite(id) : await readFile(dir + '/' + id + '.png')
        if (png(data)) result[id] = data.toString('base64')
      } catch (error) {
        if (error instanceof TypeError || error instanceof DOMException) online = false
      }
    }
  }
  await Promise.all(Array.from({ length: 4 }, worker))
  const missing = sprites.length - Object.keys(result).length
  if (missing) console.warn(missing + ' icons unavailable offline. Using built-in symbols where needed.')
  return result
}
