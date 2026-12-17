import * as L from 'leaflet'
import { bounds } from './tiles'

// Leaflet 1.9 exposes continuous zoom events but setView() rebuilds the
// grid on each call. Use the same frame lifecycle as its native flyTo and
// pinch handlers. Keep the internal API confined to this adapter.
type FrameMap = L.Map & {
  _stop(): void
  _moveStart(zoomChanged: boolean): void
  _move(center: L.LatLng, zoom: number, flags?: { pinch: boolean }): void
  _moveEnd(zoomChanged: boolean): void
  _limitCenter(center: L.LatLng, zoom: number, bounds: L.LatLngBounds): L.LatLng
}

export function viewLimits(zoom: number, inset: number) {
  const limit = bounds.pad(0.04)
  return limit.extend([0, limit.getWest() - inset / 2 ** zoom])
}

type Animation = {
  zoom: number
  start: number
  duration: number
  from: number
  center: (z: number, t: number) => L.LatLng
  anchor?: L.Point
  location?: L.LatLng
}

export function attachCamera(map: L.Map, inset: () => number) {
  const m = map as FrameMap
  const el = map.getContainer()
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let motion: Animation | undefined
  let frame = 0
  let lastFrame = 0
  const clamp = (zoom: number) => Math.min(m.getMaxZoom(), Math.max(m.getMinZoom(), zoom))
  function finish() {
    if (!motion) return
    cancelAnimationFrame(frame)
    motion = undefined
    // Allow the tile layer to prune old levels even on an interrupted gesture.
    m.fire('zoom')
    m._moveEnd(true)
  }
  function step(time: number) {
    if (!motion) return
    lastFrame = time
    const { start, from, duration, zoom, center, anchor } = motion
    const t = reduced.matches ? 1 : Math.min(1, Math.max(0, (time - start) / duration))
    const progress = anchor ? 1 - (1 - t) ** 3 : t * t * (3 - 2 * t)
    const z = from + (zoom - from) * progress
    const point = m._limitCenter(center(z, progress), z, viewLimits(z, inset()))
    m._move(point, z, { pinch: true })
    if (t === 1) finish()
    else frame = requestAnimationFrame(step)
  }
  function animate(next: Animation) {
    if (!motion) {
      m._stop()
      m._moveStart(true)
      lastFrame = next.start
    } else if (next.anchor && motion.anchor) {
      // Wheel events can be delivered immediately before each animation
      // frame. Advance from the last painted frame during continuous input.
      next.start = lastFrame
    }
    motion = next
    cancelAnimationFrame(frame)
    if (reduced.matches) step(next.start)
    else frame = requestAnimationFrame(step)
  }
  function zoomBy(delta: number, anchor = m.getSize().add([inset(), 0]).divideBy(2), duration = 260) {
    const from = m.getZoom()
    const pending = motion?.anchor ? motion.zoom - from : 0
    // Retarget an ongoing scroll. Reversing direction responds immediately.
    const zoom = clamp(from + delta + (delta * pending > 0 ? pending : 0))
    if (Math.abs(from - zoom) < 1e-8) {
      finish()
      return
    }
    const location = motion?.anchor?.equals(anchor) ? motion.location! : m.containerPointToLatLng(anchor)
    const offset = anchor.subtract(m.getSize().divideBy(2))
    animate({
      anchor,
      location,
      from,
      zoom,
      start: performance.now(),
      duration,
      center: (z) => m.unproject(m.project(location, z).subtract(offset), z),
    })
  }
  function to(target: L.LatLng, level: number) {
    const from = m.getZoom(),
      zoom = clamp(level)
    const origin = m.getCenter()
    const span = 1 - 2 ** (from - zoom)
    animate({
      from,
      zoom,
      start: performance.now(),
      duration: 360,
      center: (z, progress) => {
        const f = Math.abs(span) < 1e-6 ? progress : (1 - 2 ** (from - z)) / span
        return L.latLng(
          origin.lat + (target.lat - origin.lat) * f,
          origin.lng + (target.lng - origin.lng) * f,
        )
      },
    })
  }
  function wheel(e: WheelEvent) {
    if (!e.deltaY) return
    e.preventDefault()
    const d = e.deltaY * (e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 240 : 1)
    const factor = e.ctrlKey && Math.abs(d) < 50 ? 0.017 : 0.0055
    zoomBy(-Math.sign(d) * Math.min(1.2, Math.abs(d) * factor), m.mouseEventToContainerPoint(e), 185)
  }
  function keydown(e: KeyboardEvent) {
    if (e.ctrlKey || e.altKey || e.metaKey) return
    if (['+', '=', '-', '_'].includes(e.key)) {
      e.preventDefault()
      e.stopPropagation()
      zoomBy(e.key === '-' || e.key === '_' ? -1 : 1)
    } else if (e.key.startsWith('Arrow')) finish()
  }
  function doubleClick(e: L.LeafletMouseEvent) {
    zoomBy(e.originalEvent.shiftKey ? -1 : 1, e.containerPoint)
  }
  el.addEventListener('wheel', wheel, { passive: false })
  el.addEventListener('keydown', keydown)
  el.addEventListener('pointerdown', finish, true)
  el.addEventListener('touchstart', finish, { passive: true, capture: true })
  m.on('dblclick', doubleClick)
  m.on('resize', finish)
  return {
    zoomBy,
    to,
    remove() {
      cancelAnimationFrame(frame)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('keydown', keydown)
      el.removeEventListener('pointerdown', finish, true)
      el.removeEventListener('touchstart', finish, true)
      m.off('dblclick', doubleClick)
      m.off('resize', finish)
    },
  }
}
