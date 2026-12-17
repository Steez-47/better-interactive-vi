import * as L from 'leaflet'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Navigation } from 'lucide-react'
import { categories, districts, type Place, type XY } from '../catalog'
import { artwork, observeIcons } from './artwork'
import { LayerIcon } from '../ui/icons'
import {
  bleed,
  buttonLimit,
  hitTest,
  iconSize,
  overviewSheet,
  markers,
  projectPins,
  type Pin,
  type Viewport,
} from './markers'
import { latLng } from './tiles'

// At overview scales, every icon on a dense map can move on one surface.
const island: Viewport = { zoom: 3, left: 0, top: 0, width: 2048, height: 2048, ox: 0, oy: 0 }
export function viewport(map: L.Map): Viewport {
  const corner = map.getPixelBounds().min!
  const offset = map.containerPointToLayerPoint([0, 0])
  const size = map.getSize()
  return {
    left: corner.x,
    top: corner.y,
    width: size.x,
    height: size.y,
    zoom: map.getZoom(),
    ox: offset.x,
    oy: offset.y,
  }
}

function badge(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, stop?: number) {
  ctx.save()
  ctx.translate(x, y)
  const ratio = stop ? Math.min(1, Math.max(0.75, size / 27)) : Math.min(1, size / 26)
  ctx.scale(ratio, ratio)
  ctx.lineWidth = 1.6
  ctx.strokeStyle = '#08171f'
  ctx.fillStyle = '#65f6cf'
  ctx.beginPath()
  ctx.arc(0, 0, stop ? (stop > 9 ? 10 : 9) : 7, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  if (stop) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = '#091c20'
    ctx.font = 'bold 11px sans-serif'
    ctx.fillText(String(stop), 0, 0.5)
  } else {
    ctx.beginPath()
    ctx.lineWidth = 2
    ctx.lineCap = ctx.lineJoin = 'round'
    ctx.moveTo(-3, 0)
    ctx.lineTo(-0.7, 2.3)
    ctx.lineTo(3.4, -2.3)
    ctx.stroke()
  }
  ctx.restore()
}

function paint(canvas: HTMLCanvasElement, pins: Pin[], v: Viewport) {
  // One high-DPI surface for all artwork, including large vehicle layers.
  // Pan with the Leaflet pane and only repaint once its extra margin runs out.
  const dpr = v === island ? 1 : Math.min(devicePixelRatio, 2)
  const width = v.width + 2 * bleed,
    height = v.height + 2 * bleed
  if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    canvas.style.width = width + 'px'
    canvas.style.height = height + 'px'
  }
  L.DomUtil.setPosition(canvas, L.point(v.ox - bleed, v.oy - bleed))
  const ctx = canvas.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, bleed * dpr, bleed * dpr)
  ctx.imageSmoothingQuality = pins.length < buttonLimit ? 'high' : 'low'
  ctx.clearRect(-bleed, -bleed, width, height)
  ctx.beginPath()
  for (const p of pins) {
    if ((p.ax - p.x) ** 2 + (p.ay - p.y) ** 2 < 25) continue
    ctx.moveTo(p.ax, p.ay)
    ctx.lineTo(p.x, p.y)
  }
  ctx.lineWidth = 2.6
  ctx.strokeStyle = '#0a0f20b0'
  ctx.stroke()
  ctx.lineWidth = 1.1
  ctx.strokeStyle = '#ffeecaae'
  ctx.stroke()
  for (const { marker, x, y, ax, ay, size: s } of pins) {
    const image = artwork(marker.symbol).image
    if (marker.selected) {
      ctx.beginPath()
      ctx.arc(x, y, s * 0.53, 0, 2 * Math.PI)
      ctx.fillStyle = '#122131c7'
      ctx.fill()
      ctx.lineWidth = Math.min(2, s * 0.09)
      ctx.strokeStyle = '#fff'
      ctx.stroke()
      if ((ax - x) ** 2 + (ay - y) ** 2 > (s * 0.53 + 3) ** 2) {
        ctx.beginPath()
        ctx.arc(ax, ay, 2.6, 0, 2 * Math.PI)
        ctx.fillStyle = '#fff'
        ctx.fill()
        ctx.lineWidth = 1.4
        ctx.strokeStyle = '#07111c'
        ctx.stroke()
      }
    }
    if (marker.checked && !marker.selected) ctx.globalAlpha = 0.72
    ctx.drawImage(image, x - s / 2, y - s / 2, s, s)
    // Keep badges on the outside of a shared entrance.
    const side = marker.offset && x < ax - 1 ? -1 : 1
    const up = marker.offset && y > ay + 1 ? -1 : 1
    if (marker.checked) {
      ctx.globalAlpha = 1
      badge(ctx, x + side * s * 0.37, y + up * s * 0.32, s)
    }
    if (marker.stop) {
      const offset = s * 0.32 + 4
      badge(ctx, x + side * offset, y - up * offset, s, marker.stop)
    }
  }
  canvas.dataset.count = String(pins.length)
}

function districtLabels(map: L.Map, view: Viewport, pins: Pin[], player?: XY) {
  const occupied = pins.map((p) => ({ x: p.x + view.ox, y: p.y + view.oy }))
  if (player) occupied.push(map.latLngToLayerPoint(latLng(player)))
  const placed: { top: number; left: number; half: number }[] = []
  return districts
    .filter((d) => view.zoom >= d.zoom && (d.zoom > 0 || view.zoom < 4.6))
    .map((area) => {
      const pos = map.latLngToLayerPoint(latLng(area))
      const half = area.name.length * (area.zoom === 0 ? 6.8 : 5.1)
      if (
        pos.x < view.ox - half ||
        pos.x > view.ox + view.width + half ||
        pos.y < view.oy - 65 ||
        pos.y > view.oy + view.height + 65
      )
        return null
      for (const dy of [0, -23, 23, -42, 42]) {
        const top = pos.y + dy,
          left = pos.x
        if (occupied.some((p) => Math.abs(p.x - left) < half + 17 && Math.abs(p.y - top) < 26)) continue
        if (placed.some((p) => Math.abs(p.left - left) < half + p.half + 6 && Math.abs(p.top - top) < 25))
          continue
        placed.push({ top, left, half })
        return (
          <span
            className={'district ' + (area.zoom === 0 ? 'major' : '')}
            key={area.name + area.x}
            style={{ top, left }}
          >
            {area.name}
          </span>
        )
      }
      return null
    })
}

type Props = {
  map: L.Map
  view: Viewport
  points: Place[]
  route: Place[]
  current?: Place
  done: Set<string>
  labels: boolean
  position?: XY
  onPlayer: () => void
  onSelect: (p: Place) => void
  onToggleFound: (p: Place) => void
  onClear: () => void
}
export function MarkerLayer({
  map,
  view,
  points,
  route,
  current,
  done,
  labels,
  position,
  onPlayer,
  onSelect,
  onToggleFound,
  onClear,
}: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const player = useRef<HTMLButtonElement>(null)
  const symbols = useMemo(() => markers(points, done, route, current), [points, done, route, current])
  const pins = useMemo(() => projectPins(symbols, view), [symbols, view])
  const [hover, setHover] = useState<string>()
  const middleStart = useRef<string | undefined>(undefined)
  const dense = pins.length > buttonLimit
  const surface = useRef<{ source: typeof symbols; area: Viewport; count: number } | null>(null)
  useLayoutEffect(() => {
    const layer = canvas.current!
    let frame = 0
    let last = view
    function draw(v: Viewport) {
      last = v
      const cache = surface.current
      const full = overviewSheet(symbols.length, v.zoom)
      const moving = map.getContainer().classList.contains('in-motion')
      let reused = false
      if (
        cache &&
        cache.source === symbols &&
        (cache.area === island ? full : moving && cache.count > 1800 && v.zoom <= 5 && cache.area.zoom <= 5)
      ) {
        const a = cache.area
        const scale = 2 ** (v.zoom - a.zoom)
        const x = (a.left - bleed) * scale - v.left
        const y = (a.top - bleed) * scale - v.top
        // Dense spawn layers can reuse their pixels while the viewport
        // stays inside the painted bounds. Always refine when motion ends.
        const ratio = (scale * iconSize(symbols.length, a.zoom)) / iconSize(symbols.length, v.zoom)
        if (
          a === island ||
          (ratio > 0.82 &&
            ratio < 1.22 &&
            scale < 1.8 &&
            x <= 0 &&
            y <= 0 &&
            x + (a.width + bleed * 2) * scale >= v.width &&
            y + (a.height + bleed * 2) * scale >= v.height)
        ) {
          L.DomUtil.setTransform(layer, L.point(v.ox + x, v.oy + y), scale)
          reused = true
        }
      }
      if (!reused) {
        const area = full ? island : v
        const visible = area === view ? pins : projectPins(symbols, area, full)
        paint(layer, visible, area)
        surface.current = { source: symbols, area, count: visible.length }
        if (full) {
          const scale = 2 ** (v.zoom - island.zoom)
          L.DomUtil.setTransform(
            layer,
            L.point(v.ox - v.left - bleed * scale, v.oy - v.top - bleed * scale),
            scale,
          )
        }
      }
      if (v === view) layer.dataset.count = String(pins.length)
      if (player.current && position) {
        const pt = map.latLngToLayerPoint(latLng(position))
        player.current.style.left = pt.x + 'px'
        player.current.style.top = pt.y + 'px'
        player.current.style.setProperty('--player-scale', String(iconSize(1, v.zoom) / 27))
      }
    }
    function zoom() {
      draw(viewport(map))
    }
    function pan() {
      const pt = map.containerPointToLayerPoint([0, 0])
      if (Math.abs(last.ox - pt.x) > bleed / 2 || Math.abs(last.oy - pt.y) > bleed / 2) zoom()
    }
    const unsubscribe = observeIcons(() => {
      surface.current = null
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0
          zoom()
        })
    })
    draw(map.getContainer().classList.contains('in-motion') ? viewport(map) : view)
    map.on('zoom', zoom)
    map.on('move', pan)
    return () => {
      unsubscribe()
      cancelAnimationFrame(frame)
      map.off('zoom', zoom)
      map.off('move', pan)
    }
  }, [map, view, symbols, pins, position])

  // Normally use real keyboard-accessible location buttons. In an all-layers
  // overview, use nearest-icon picking instead of thousands of DOM controls.
  useLayoutEffect(() => {
    const container = map.getContainer()
    function click(e: L.LeafletMouseEvent) {
      const p = hitTest(pins, e.containerPoint)
      if (p) onSelect(p.marker.place)
      else onClear()
    }
    function middleClick(e: MouseEvent) {
      if (e.button !== 1) return
      const start = middleStart.current
      middleStart.current = undefined
      if (!(e.target instanceof Element) || player.current?.contains(e.target)) return
      const key = e.target.closest<HTMLButtonElement>('.dot')?.dataset.key
      const pin = key
        ? pins.find((p) => p.marker.place.key === key)
        : hitTest(pins, map.mouseEventToContainerPoint(e))
      if (!pin) return
      // Block autoscroll on press and toggle only when the click ends on the same icon.
      e.preventDefault()
      e.stopPropagation()
      const place = pin.marker.place
      if (e.type === 'mousedown') middleStart.current = place.key
      else if (start === place.key) onToggleFound(place)
    }
    function move(e: L.LeafletMouseEvent) {
      setHover(hitTest(pins, e.containerPoint)?.marker.place.key)
    }
    function leave() {
      setHover(undefined)
    }
    map.on('click', click)
    container.addEventListener('mousedown', middleClick, true)
    container.addEventListener('auxclick', middleClick, true)
    if (dense) map.on('mousemove', move).on('mouseout movestart', leave)
    return () => {
      map.off('click', click)
      container.removeEventListener('mousedown', middleClick, true)
      container.removeEventListener('auxclick', middleClick, true)
      map.off('mousemove', move).off('mouseout movestart', leave)
    }
  }, [map, pins, dense, onSelect, onToggleFound, onClear])

  const names = useMemo(
    () => (labels ? districtLabels(map, view, pins, position) : null),
    [labels, map, view, pins, position],
  )
  const targets = dense
    ? pins.filter((p) => p.marker.place.key === hover || p.marker.selected || p.marker.stop)
    : pins
  return (
    <>
      {names}
      <canvas className="symbols" ref={canvas} aria-hidden="true" />
      {targets.map((pin) => (
        <MarkerButton key={pin.marker.place.key} pin={pin} view={view} dense={dense} onSelect={onSelect} />
      ))}
      {position && (
        <button
          className="player"
          ref={player}
          aria-label="Last saved position"
          onClick={(e) => {
            e.stopPropagation()
            onPlayer()
          }}
        >
          <span className="player-icon">
            <Navigation size={20} strokeWidth={2.4} fill="#efffff" />
          </span>
          <span className="tooltip">Last saved position</span>
        </button>
      )}
    </>
  )
}

function MarkerButton({
  pin,
  view,
  dense,
  onSelect,
}: {
  pin: Pin
  view: Viewport
  dense: boolean
  onSelect: Props['onSelect']
}) {
  const [show, setShow] = useState(false)
  const { x, y, size, marker } = pin
  const { place: p, checked, selected, stop } = marker
  const target = Math.max(dense ? 24 : 14, size * 0.86)
  return (
    <button
      className={'dot' + (checked ? ' checked' : '') + (selected ? ' selected' : '') + (stop ? ' stop' : '')}
      style={{ left: x + view.ox, top: y + view.oy, width: target, height: target }}
      aria-label={p.name + (checked ? ', found' : '') + (stop ? ', route stop ' + stop : '')}
      data-key={p.key}
      data-icon={marker.symbol}
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
      onFocus={() => setShow(true)}
      onBlur={() => setShow(false)}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(p)
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      {(show || dense) && (
        <span
          className="tooltip"
          style={{
            ...(y < 125 ? { bottom: 'auto', top: 'calc(100% + 9px)' } : {}),
            left:
              'calc(50% + clamp(var(--side) + ' + (158 - x) + 'px, 0px, ' + (view.width - x - 158) + 'px))',
          }}
        >
          <LayerIcon group={categories.get(p.cat)?.group ?? p.cat} cat={p.cat} marker={p.key} size={24} />
          <span>
            {p.name}
            {checked ? ' ✓' : ''}
          </span>
        </span>
      )}
    </button>
  )
}
