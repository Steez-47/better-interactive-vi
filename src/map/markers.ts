import type { Place, XY } from '../catalog'
import { origin, UNIT } from './geometry'
import { styles, symbolFor } from './symbols'

export type Viewport = {
  left: number
  top: number
  width: number
  height: number
  zoom: number
  ox: number
  oy: number
}
type Marker = {
  place: Place
  symbol: string
  size: number
  checked: boolean
  selected: boolean
  stop?: number
  offset?: XY
}
export type Pin = XY & { ax: number; ay: number; size: number; marker: Marker }
export const bleed = 64
export const buttonLimit = 850

export function markers(points: Place[], done: Set<string>, route: Place[], current?: Place) {
  const indices = new Map(route.map((p, i) => [p.key, i + 1]))
  const active = new Map(points.map((p) => [p.key, p]))
  for (const p of route) active.set(p.key, p)
  if (current) active.set(current.key, current)
  const occupied = new Map<string, Marker[]>()
  const result: Marker[] = []
  for (const p of active.values()) {
    const symbol = symbolFor(p.cat, p.key) ?? 'personal'
    const marker = {
      place: p,
      symbol,
      size: styles[symbol]?.size ?? (p.cat === 'wildlife' ? 0.75 : 1),
      checked: done.has(p.id),
      selected: p.key === current?.key,
      stop: indices.get(p.key),
    }
    const at = p.x + ',' + p.y
    const same = occupied.get(at)
    if (same) same.push(marker)
    else occupied.set(at, [marker])
    result.push(marker)
  }
  // Shops, activities and other markers can share the exact same entrance.
  // Give each a permanent bearing, even at maximum zoom.
  for (const stack of occupied.values()) {
    if (stack.length === 1) continue
    const radius = 0.46 / Math.sin(Math.PI / stack.length)
    stack.forEach((m, i) => {
      const angle = (2 * Math.PI * i) / stack.length
      m.offset = { x: radius * Math.cos(angle), y: radius * Math.sin(angle) }
    })
  }
  return result
}

// Split only visibly overlapping pairs. The displacement tends to zero as
// they separate on zoom-in. Tethers retain the precise geographic position.
function separate(pins: Pin[], zoom: number) {
  const density = Math.min(1, Math.max(0, (1800 - pins.length) / 900))
  if (!density) return
  const reach = Math.min(1.25, Math.max(0.4, (zoom - 1) / 4)) * density
  const grid = new Map<number, Pin[]>()
  for (let pass = 0; pass < 4; pass++) {
    grid.clear()
    let collisions = 0
    for (const p of pins) {
      const gx = Math.floor(p.x / 48),
        gy = Math.floor(p.y / 48)
      for (let col = gx - 1; col <= gx + 1; col++) {
        for (let row = gy - 1; row <= gy + 1; row++) {
          const near = grid.get(col * 65536 + row)
          if (!near) continue
          for (const q of near) {
            const dx = p.x - q.x,
              dy = p.y - q.y,
              gap = (p.size + q.size) * 0.39
            const d2 = dx * dx + dy * dy
            if (d2 >= gap * gap || d2 === 0) continue
            // Preserve the selected marker's clearance above its true point.
            const share = p.marker.selected ? 0 : q.marker.selected ? 1 : 0.5
            const shift = (gap / Math.sqrt(d2) - 1) * density
            p.x += dx * shift * share
            p.y += dy * shift * share
            q.x -= dx * shift * (1 - share)
            q.y -= dy * shift * (1 - share)
            collisions++
          }
        }
      }
      const bucket = gx * 65536 + gy
      const existing = grid.get(bucket)
      if (existing) existing.push(p)
      else grid.set(bucket, [p])
    }
    if (!collisions) break
    for (const p of pins) {
      if (p.marker.offset || p.marker.selected) continue
      const x = p.x - p.ax,
        y = p.y - p.ay,
        max = p.size * reach
      if (x * x + y * y > max * max) {
        const scale = max / Math.sqrt(x * x + y * y)
        p.x = p.ax + x * scale
        p.y = p.ay + y * scale
      }
    }
  }
}

// Sizes are in screen pixels. Start from the city view's density limit so
// even "Show all" gets smaller when zooming from the city into a street.
export function iconSize(count: number, zoom: number) {
  const root = Math.sqrt(Math.max(1, count))
  const city = Math.min(25, Math.max(10, 2048 / root))
  if (zoom >= 5) {
    const close = Math.min(12, city * 0.75)
    return city + (close - city) * Math.min(1, (zoom - 5) / 4)
  }
  // Retain the space limit for dense island overviews.
  const spacing = 2 ** zoom / root
  const overview = Math.min(680 / root, spacing * 106)
  return Math.min(city + (5 - zoom) * 0.6, spacing * 155, Math.max(10, overview, spacing * 64))
}
export function overviewSheet(count: number, zoom: number) {
  return count >= 3000 && (2 ** zoom * 155) / Math.sqrt(count) <= 10
}
export function projectPins(markers: Marker[], view: Viewport, sheet = false) {
  const scale = 2 ** view.zoom / UNIT
  const size = sheet
    ? (2 ** view.zoom * 155) / Math.sqrt(markers.length)
    : iconSize(markers.length, view.zoom)
  const detail = sheet ? 0 : Math.min(1, Math.max(0, (view.zoom - 5) / 2))
  const pins: Pin[] = []
  const top: Pin[] = []
  const checked: Pin[] = []
  for (const marker of markers) {
    const ax = (marker.place.x - origin.x) * scale - view.left
    const ay = (origin.y - marker.place.y) * scale - view.top
    if (ax < -bleed || ay < -bleed || ax > view.width + bleed || ay > view.height + bleed) continue
    const s = marker.size * size
    // Keep a little room for individual clicks at a shared entrance. Lift a
    // selected symbol off its real location to expose the exact point below.
    const clearance = detail * (s * 0.55 + 6)
    const offset = marker.offset
    const spread = offset ? Math.max(s, detail * 22, clearance / Math.hypot(offset.x, offset.y)) : 0
    pins.push({
      marker,
      ax,
      ay,
      size: s,
      x: ax + (offset ? offset.x * spread : 0),
      y: ay + (offset ? offset.y * spread : marker.selected ? -clearance : 0),
    })
  }
  if (!sheet && !overviewSheet(markers.length, view.zoom)) separate(pins, view.zoom)
  const regular: Pin[] = []
  for (const p of pins) {
    if (p.marker.stop || p.marker.selected) top.push(p)
    else if (p.marker.checked) checked.push(p)
    else regular.push(p)
  }
  top.sort((a, b) => Number(a.marker.selected) - Number(b.marker.selected))
  return checked.concat(regular, top)
}

export function hitTest(pins: Pin[], point: XY) {
  let closest: Pin | undefined,
    distance = Infinity
  for (let i = pins.length - 1; i >= 0; i--) {
    const p = pins[i]
    let d = (p.x - point.x) ** 2 + (p.y - point.y) ** 2
    if (p.marker.selected) d = Math.min(d, (p.ax - point.x) ** 2 + (p.ay - point.y) ** 2)
    if (d < distance && d <= Math.max(12, p.size * 0.43) ** 2) {
      distance = d
      closest = p
    }
  }
  return closest
}
