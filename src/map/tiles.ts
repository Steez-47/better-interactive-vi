import * as L from 'leaflet'
import { PMTiles } from 'pmtiles'
import type { XY } from '../catalog'
import urls from '../../data/tiles.json' with { type: 'json' }
import roadData from '../../data/roads.gz?inline'
import { RoadNetwork } from './network'
import { MapArchive } from './archive'
import { LEFT, TOP, UNIT } from './geometry'
import { paintRoads, type TilePosition } from './streets'
import StreetWorker from './streets.worker?worker&inline'

export type Style = 'night' | 'day' | 'roads'
let network: RoadNetwork
export function roads() {
  if (!network) network = new RoadNetwork(decode(roadData.split(',')[1]))
  return network
}

export { UNIT } from './geometry'
export const latLng = ({ x, y }: XY) => L.latLng((y - TOP) / UNIT, (x - LEFT) / UNIT)
export const world = ({ lat, lng }: L.LatLng) => ({ x: lng * UNIT + LEFT, y: lat * UNIT + TOP })
export const bounds = L.latLngBounds([
  [-256, 0],
  [0, 256],
])
export const home = { x: -55, y: 40 }
export const land = L.latLngBounds(latLng({ x: -9500, y: -8400 }), latLng({ x: 4100, y: 10500 }))
type Imagery = Exclude<Style, 'roads'>
const archives: Partial<Record<Imagery, Promise<PMTiles>>> = {}

async function openArchive(style: Imagery) {
  const archive = new PMTiles(new MapArchive(urls[style]))
  try {
    await archive.getHeader()
    return archive
  } catch (error) {
    // PMTiles caches even rejected header promises. Retry a failed open
    // from scratch, but keep a good index when only a tile request fails.
    delete archives[style]
    throw error
  }
}

function decode(text: string) {
  const encoded = atob(text)
  const bytes = new Uint8Array(encoded.length)
  for (let i = 0; i < encoded.length; i++) bytes[i] = encoded.charCodeAt(i)
  return bytes
}

function readOverview() {
  const el = document.getElementById('atlas-overview')
  if (!el?.textContent) return
  const bytes = decode(el.textContent)
  el.remove()
  return new PMTiles({
    getKey: () => urls.night + '#overview',
    async getBytes(offset, length) {
      if (offset + length > bytes.length) throw new Error('Tile outside cached overview.')
      return { data: bytes.slice(offset, offset + length).buffer }
    },
  })
}
const overview = readOverview()

// Several child tiles often share one overview image. Coalesce concurrent
// reads and keep a bounded set of recent 256px bitmaps for reverse zooms.
const decoded = new Map<string, Promise<ImageBitmap | undefined>>()
function cachedImage(key: string, load: () => Promise<ImageBitmap | undefined>) {
  let result = decoded.get(key)
  if (result) decoded.delete(key)
  else
    result = load().catch((error) => {
      if (decoded.get(key) === result) decoded.delete(key)
      throw error
    })
  decoded.set(key, result)
  if (decoded.size > 128) decoded.delete(decoded.keys().next().value!)
  return result
}

function bitmap(style: Imagery, coords: L.Coords, zoom: number, cachedOnly = false) {
  const factor = 2 ** (coords.z - zoom)
  const offset = 127 * 2 ** zoom
  const x = Math.floor(coords.x / factor) + offset
  const y = Math.floor(coords.y / factor) + offset
  const key = [style, zoom, x, y].join('/')
  if (cachedOnly) return decoded.get(key)
  return cachedImage(key, async () => {
    const archive =
      style === 'night' && overview && zoom <= 5 ? overview : await (archives[style] ??= openArchive(style))
    const response = await archive.getZxy(zoom + 8, x, y)
    if (!response) throw new Error('No imagery at this location.')
    const image = await createImageBitmap(new Blob([response.data], { type: 'image/jpeg' }))
    if (style === 'day') return image
    // Apply the night contrast once per decoded tile.
    const tile = document.createElement('canvas')
    tile.width = image.width
    tile.height = image.height
    const context = tile.getContext('2d')!
    context.filter = 'saturate(0.8) brightness(0.89) contrast(1.08)'
    context.drawImage(image, 0, 0)
    image.close()
    return createImageBitmap(tile)
  })
}

function drawImage(canvas: HTMLCanvasElement, coords: L.Coords, image: ImageBitmap, zoom: number) {
  const factor = 2 ** (coords.z - zoom)
  const width = image.width / factor,
    height = image.height / factor
  const ctx = canvas.getContext('2d')!
  ctx.resetTransform()
  ctx.drawImage(
    image,
    (coords.x % factor) * width,
    (coords.y % factor) * height,
    width,
    height,
    0,
    0,
    canvas.width,
    canvas.height,
  )
}

// Rendering thousands of road segments at once can stall the next zoom
// frame. Use a local worker on browsers with OffscreenCanvas support.
let worker: Worker | undefined
const waiting = new Map<number, (image?: ImageBitmap) => void>()
let sequence = 0
let useWorker = typeof OffscreenCanvas !== 'undefined' && 'transferToImageBitmap' in OffscreenCanvas.prototype
function stopWorker() {
  useWorker = false
  worker?.terminate()
  for (const resolve of waiting.values()) resolve()
  waiting.clear()
}
function renderStreet(position: TilePosition) {
  if (!useWorker) return
  try {
    if (!worker) {
      worker = new StreetWorker()
      worker.onerror = stopWorker
      worker.onmessage = ({ data }) => {
        waiting.get(data.id)?.(data.image)
        waiting.delete(data.id)
      }
      const bytes = decode(roadData.split(',')[1])
      worker.postMessage(bytes, [bytes.buffer])
    }
    const id = ++sequence
    const result = new Promise<ImageBitmap | undefined>((resolve) => waiting.set(id, resolve))
    worker.postMessage({ position, id })
    return result
  } catch {
    stopWorker()
  }
}
async function streetTile(canvas: HTMLCanvasElement, coords: L.Coords, show = () => true) {
  const { x, y, z } = coords
  const dpr = Math.min(devicePixelRatio, 2)
  const key = ['roads', x, y, z, dpr].join('/')
  const position = { x, y, z, dpr }
  const image = await cachedImage(key, async () => renderStreet(position))
  if (!canvas.isConnected || !show()) return
  if (!image) paintRoads(canvas, position, roads())
  else {
    canvas.width = image.width
    canvas.height = image.height
    canvas.getContext('2d')!.drawImage(image, 0, 0)
  }
}

export class AtlasTiles extends L.GridLayer {
  private stopped = false
  private failed = new Map<HTMLElement, () => void>()
  private retryDelay?: Promise<void>

  constructor(
    private style: Style,
    private unavailable: (missing: boolean) => void,
  ) {
    super({
      tileSize: 256,
      minZoom: 0,
      maxZoom: 10,
      // The imagery ends at PMTiles z16. Leaflet scales the same native
      // tiles for the final zoom step, even with fractional wheel input.
      maxNativeZoom: 8,
      noWrap: true,
      bounds,
      keepBuffer: 1,
      updateWhenIdle: true,
      updateWhenZooming: false,
      className: 'map-' + style,
    })
    this.on('tileunload', ({ tile }) => {
      if (this.failed.delete(tile) && !this.failed.size && !this.stopped) this.unavailable(false)
    })
  }

  retry = () => {
    if (!this.failed.size) return
    const pending = [...this.failed.values()]
    this.failed.clear()
    this.unavailable(false)
    for (const retry of pending) retry()
  }

  onAdd(map: L.Map) {
    this.stopped = false
    window.addEventListener('online', this.retry)
    return super.onAdd(map)
  }

  onRemove(map: L.Map) {
    this.stopped = true
    window.removeEventListener('online', this.retry)
    this.failed.clear()
    return super.onRemove(map)
  }

  protected createTile(coords: L.Coords, done: L.DoneCallback) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    const style = this.style
    const live = () => !this.stopped && canvas.isConnected
    if (style === 'roads') {
      streetTile(canvas, coords).then(() => {
        if (live()) done(undefined, canvas)
      })
      return canvas
    }

    let ready = false
    let quality = -1
    const show = () => {
      if (ready || !live()) return
      ready = true
      done(undefined, canvas)
    }
    const paint = (image: ImageBitmap | undefined, level: number) => {
      // Old previews, failed neighbours and the street worker must never
      // replace sharper imagery, irrespective of completion order.
      if (!image || !live() || quality >= level) return
      quality = level
      drawImage(canvas, coords, image, level)
      canvas.dataset.quality = level === coords.z ? 'detail' : 'preview'
      show()
    }
    const streets = async () => {
      if (!live() || quality >= 0) return
      await streetTile(canvas, coords, () => live() && quality < 0)
      if (!live() || quality >= 0) return
      quality = 0
      canvas.dataset.quality = 'roads'
      show()
    }

    const preview = (z: number, cachedOnly = false) =>
      bitmap(style, coords, z, cachedOnly)?.then(
        (image) => paint(image, z),
        () => {},
      )
    const load = async (retryOnce: boolean) => {
      if (!live()) return
      const timer = setTimeout(streets, 1200)
      try {
        const image = await bitmap(style, coords, coords.z)
        paint(image, coords.z)
      } catch {
        if (!live()) return
        if (retryOnce && navigator.onLine) {
          // A jump to a distant marker or a style change can leave only
          // the island overview. Recover a city-scale crop for that area.
          if (coords.z > 5 && quality < 5 && archives[style]) preview(5)
          // Let all tiles in a failed range retry together in one batch.
          this.retryDelay ??= new Promise((resolve) => {
            setTimeout(() => {
              this.retryDelay = undefined
              resolve()
            }, 600)
          })
          void this.retryDelay.then(() => load(false))
        } else {
          this.failed.set(canvas, () => void load(false))
          this.unavailable(true)
        }
        await streets()
      } finally {
        clearTimeout(timer)
      }
    }
    // Leaflet attaches the tile synchronously after createTile returns.
    queueMicrotask(() => {
      if (!live()) return
      // Carry the best available parent through the zoom. The small
      // overview comes from the first remote range or the private build.
      const low = style === 'night' && overview ? 5 : 1
      for (let z = coords.z - 1; z >= low; z--) preview(z, z !== low)
      void load(true)
    })
    return canvas
  }
}
