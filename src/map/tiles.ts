import * as L from 'leaflet'
import { PMTiles } from 'pmtiles'
import type { XY } from '../catalog'
import urls from '../../data/tiles.json' with { type: 'json' }
import roadData from '../../data/roads.gz?inline'
import { RoadNetwork } from './network'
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
const archives = { night: new PMTiles(urls.night), day: new PMTiles(urls.day) }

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

function bitmap(archive: PMTiles, zoom: number, x: number, y: number) {
  const key = [archive.source.getKey(), zoom, x, y].join('/')
  return cachedImage(key, async () => {
    const response = await archive.getZxy(zoom + 8, x, y)
    if (!response) return
    const image = await createImageBitmap(new Blob([response.data], { type: 'image/jpeg' }))
    if (archive === archives.day) return image
    // Apply the night contrast once. Filtering every visible map tile
    // during each zoom frame otherwise requires a new compositing pass.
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

async function drawImage(canvas: HTMLCanvasElement, coords: L.Coords, archive: PMTiles, zoom = coords.z) {
  const offset = 127 * 2 ** zoom,
    factor = 2 ** (coords.z - zoom)
  const image = await bitmap(
    archive,
    zoom,
    Math.floor(coords.x / factor) + offset,
    Math.floor(coords.y / factor) + offset,
  )
  if (!image || !canvas.isConnected) return false
  const width = image.width / factor,
    height = image.height / factor
  canvas
    .getContext('2d')!
    .drawImage(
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
  return true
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
  private settled?: Promise<void>
  constructor(
    private style: Style,
    private unavailable: () => void,
  ) {
    super({
      tileSize: 256,
      minZoom: 0,
      maxZoom: 10,
      maxNativeZoom: 8,
      noWrap: true,
      bounds,
      keepBuffer: 1,
      updateWhenIdle: true,
      className: 'map-' + style,
    })
  }
  protected createTile(coords: L.Coords, done: L.DoneCallback) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 256
    if (this.style === 'roads') {
      streetTile(canvas, coords).then(() => {
        if (!this.stopped && canvas.isConnected) done(undefined, canvas)
      })
      return canvas
    }
    // When zooming in, paint a crop immediately, then refine it in place.
    // The private overview never makes a network request at map zoom 5 or below.
    const cached = this.style === 'night' && overview
    const archive = archives[this.style]
    let ready = false
    const show = () => {
      if (ready || this.stopped || !canvas.isConnected) return
      ready = true
      done(undefined, canvas)
    }
    const timer = setTimeout(() => {
      if (!ready && !this.stopped && canvas.isConnected) {
        streetTile(canvas, coords, () => !ready && !this.stopped).then(show)
      }
    }, 550)
    const paint = async () => {
      if (cached && (await drawImage(canvas, coords, cached, Math.min(5, coords.z)))) {
        show()
        if (coords.z <= 5 || !navigator.onLine || this.stopped) return
        // The local crop covers intermediate zoom levels. Download detail
        // only for the level where the wheel or pinch gesture actually ends.
        const map = this._map
        if (map.getContainer().classList.contains('in-motion')) {
          this.settled ??= new Promise<void>((resolve) => {
            map.once('moveend', () => {
              this.settled = undefined
              resolve()
            })
          })
          await this.settled
        }
        if (this.stopped || coords.z !== Math.min(8, Math.round(map.getZoom()))) return
      }
      if (this.stopped || !canvas.isConnected) return
      if (!(await drawImage(canvas, coords, archive)) && !ready && canvas.isConnected)
        await streetTile(canvas, coords)
    }
    // Leaflet attaches the tile synchronously after createTile returns.
    queueMicrotask(() =>
      paint()
        .catch(() => {
          if (!this.stopped && canvas.isConnected && !(cached && ready)) this.unavailable()
        })
        .finally(() => {
          clearTimeout(timer)
          show()
        }),
    )
    return canvas
  }
  onRemove(map: L.Map) {
    this.stopped = true
    return super.onRemove(map)
  }
}
