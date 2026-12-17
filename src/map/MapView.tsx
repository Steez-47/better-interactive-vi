import { CardCredit } from '../ui/Credits'
import * as L from 'leaflet'
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Check,
  Crosshair,
  Focus,
  MapPinPlus,
  Minus,
  Plus,
  Route,
  Moon,
  Sun,
  Layers,
  ChevronDown,
  CheckCheck,
} from 'lucide-react'
import type { Place, XY } from '../catalog'
import { AtlasTiles, home, land, world, latLng, UNIT, type Style } from './tiles'
import { attachCamera, viewLimits } from './camera'
import { MarkerLayer, viewport } from './MarkerLayer'
import type { Viewport } from './markers'
import type { Trip } from './network'
import type { Mode } from '../progress'

export type MapControl = {
  focus: (p: XY, zoom?: number, detail?: boolean) => void
  fit: (points: XY[]) => void
  center: () => XY
}
type Props = {
  points: Place[]
  done: Set<string>
  current?: Place
  position?: XY
  labels: boolean
  sidebar: boolean
  basemap: Style
  mode: Mode
  route: Place[]
  trip?: Trip
  onBasemap: (s: Style) => void
  onMode: (s: Mode) => void
  onSelect: (p: Place) => void
  onToggleFound: (p: Place) => void
  onClear: () => void
  onPin: (p: XY) => void
  onCenter: (p: XY) => void
}
const layers: Record<Style, [typeof Moon, string]> = {
  night: [Moon, 'Night'],
  day: [Sun, 'Day'],
  roads: [Route, 'Roads'],
}
const pad = (open: boolean) => (open && window.innerWidth > 760 ? 362 : 0)

function Controls({
  map,
  props,
  fit,
  zoomBy,
  focus,
  offline,
  retry,
}: {
  map: L.Map
  props: Props
  fit: () => void
  zoomBy: (delta: number) => void
  focus: MapControl['focus']
  offline: boolean
  retry: () => void
}) {
  const [open, setOpen] = useState(false)
  const [Icon, title] = layers[props.basemap]
  return (
    <>
      <div className="mode-switch glass" role="group" aria-label="Show progress">
        {(['all', 'remaining', 'found'] as const).map((key, i) => (
          <button key={key} onClick={() => props.onMode(key)} aria-pressed={props.mode === key}>
            {[<Layers key="all" />, <span className="ring" key="remaining" />, <CheckCheck key="found" />][i]}
            {['All', 'Remaining', 'Found'][i]}
          </button>
        ))}
      </div>
      <div className="styleswitch">
        <button
          className="glass layer-button"
          onClick={() => setOpen(!open)}
          aria-label="Map style"
          aria-expanded={open}
        >
          <Icon size={17} />
          <span>{title}</span>
          <ChevronDown size={14} />
        </button>
        {open && (
          <>
            <button className="dismiss" aria-label="Close styles" onClick={() => setOpen(false)} />
            <div className="style-menu glass">
              {Object.entries(layers).map(([id, [Glyph, name]]) => (
                <button
                  key={id}
                  onClick={() => {
                    props.onBasemap(id as Style)
                    setOpen(false)
                  }}
                  aria-pressed={id === props.basemap}
                >
                  <Glyph size={16} />
                  {name}
                  {id === props.basemap && <Check size={16} />}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="map-tools">
        <div className="glass">
          <button title="Zoom in" aria-label="Zoom in" onClick={() => zoomBy(1)}>
            <Plus />
          </button>
          <button title="Zoom out" aria-label="Zoom out" onClick={() => zoomBy(-1)}>
            <Minus />
          </button>
        </div>
        <div className="glass">
          <button title="Fit Leonida" aria-label="Fit Leonida" onClick={fit}>
            <Focus />
          </button>
          {props.position && (
            <button
              title="Go to saved position"
              aria-label="Go to saved position"
              onClick={() => focus(props.position!, 6)}
            >
              <Crosshair />
            </button>
          )}
          <button
            title="Add a personal pin"
            aria-label="Add a personal pin"
            onClick={() =>
              props.onPin(
                world(
                  map.containerPointToLatLng(
                    map
                      .getSize()
                      .divideBy(2)
                      .add([pad(props.sidebar) / 2, 0]),
                  ),
                ),
              )
            }
          >
            <MapPinPlus />
          </button>
        </div>
      </div>
      {offline && (
        <div className="offline" role="status">
          Some map detail is unavailable. <button onClick={retry}>Retry imagery</button>
        </div>
      )}
      <footer className="attribution">
        <span>
          Data & icons{' '}
          <a href="https://jeanropke.github.io/GTAVIMap/" rel="noreferrer" target="_blank">
            Jeanropke
          </a>{' '}
          · Imagery © Rockstar Games ·{' '}
          <a href="https://leafletjs.com/" target="_blank" rel="noreferrer">
            Leaflet
          </a>
        </span>
        <CardCredit />
      </footer>
    </>
  )
}

export const MapView = forwardRef<MapControl, Props>(function MapView(props, ref) {
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<L.Map>()
  const [view, setView] = useState<Viewport>()
  const [missing, setMissing] = useState(false)
  const tiles = useRef<AtlasTiles | null>(null)
  const camera = useRef<ReturnType<typeof attachCamera> | null>(null)
  const live = useRef(props)
  live.current = props

  const mapCenter = () =>
    map
      ? world(
          map.containerPointToLatLng(
            map
              .getSize()
              .divideBy(2)
              .add([pad(live.current.sidebar) / 2, 0]),
          ),
        )
      : home
  const focus = (p: XY, zoom = 7, detail = false) => {
    if (!map) return
    if (detail) zoom = Math.max(zoom, map.getZoom())
    const shiftY = detail ? Math.min(138, map.getSize().y * 0.2) : 0
    const center = map.project(latLng(p), zoom).subtract([pad(live.current.sidebar) / 2, -shiftY])
    camera.current?.to(map.unproject(center, zoom), zoom)
  }
  const fit = (points: XY[]) => {
    if (!map) return
    if (points.length === 1) {
      focus(points[0], 6)
      return
    }
    const target = points.length ? L.latLngBounds(points.map(latLng)) : land
    const left = pad(live.current.sidebar) + 46
    const z = Math.min(7, map.getBoundsZoom(target, false, L.point(left + 55, 131)))
    const center = map.project(target.getCenter(), z).add([(55 - left) / 2, -1.5])
    camera.current?.to(map.unproject(center, z), z)
  }
  useImperativeHandle(ref, () => ({ focus, fit, center: mapCenter }))

  useEffect(() => {
    const el = container.current!
    const z = window.innerWidth <= 760 ? 4.75 : 5
    const m = L.map(el, {
      crs: L.CRS.Simple,
      maxBounds: viewLimits(z, pad(live.current.sidebar)),
      maxBoundsViscosity: 0.8,
      minZoom: 1.5,
      maxZoom: 9,
      zoomSnap: 0,
      scrollWheelZoom: false,
      bounceAtZoomLimits: false,
      attributionControl: false,
      zoomControl: false,
      zoomAnimation: false,
      fadeAnimation: true,
      doubleClickZoom: false,
      boxZoom: false,
    })
    const origin = m.project(latLng(home), z).subtract([pad(live.current.sidebar) / 2, 0])
    m.setView(m.unproject(origin, z), z)
    camera.current = attachCamera(m, () => pad(live.current.sidebar))
    const updateZoom = () => {
      m.options.maxBounds = viewLimits(m.getZoom(), pad(live.current.sidebar))
      el.dataset.zoom = String(m.getZoom())
    }
    updateZoom()
    m.on('zoom', updateZoom)
    m.on('movestart', () => {
      el.classList.add('in-motion')
    })
    const refresh = () => {
      el.classList.remove('in-motion')
      setView(viewport(m))
      live.current.onCenter(
        world(
          m.containerPointToLatLng(
            m
              .getSize()
              .divideBy(2)
              .add([pad(live.current.sidebar) / 2, 0]),
          ),
        ),
      )
    }
    const observer = new ResizeObserver(() => m.invalidateSize({ pan: false }))
    observer.observe(el)
    setMap(m)
    refresh()
    m.on('moveend resize', refresh)
    m.on('contextmenu', (e) => live.current.onPin(world(e.latlng)))
    return () => {
      camera.current?.remove()
      camera.current = null
      observer.disconnect()
      m.remove()
    }
  }, [])
  const inset = pad(props.sidebar)
  useEffect(() => {
    if (map) map.setMaxBounds(viewLimits(map.getZoom(), inset))
  }, [map, inset])
  useEffect(() => {
    if (!map) return
    setMissing(false)
    const base = new AtlasTiles(props.basemap, setMissing)
    tiles.current = base
    base.addTo(map)
    return () => {
      tiles.current = null
      base.remove()
    }
  }, [map, props.basemap])
  useEffect(() => {
    if (!map || !props.trip) return
    const lines = L.layerGroup()
    for (const leg of props.trip.legs) {
      const ll = leg.points.map(latLng)
      if (leg.road)
        L.polyline(ll, { color: '#09262a', opacity: 0.75, weight: 8, interactive: false }).addTo(lines)
      L.polyline(ll, {
        color: '#6af6d2',
        opacity: 1,
        weight: leg.road ? 4 : 3,
        dashArray: leg.road ? undefined : '4 7',
        interactive: false,
      }).addTo(lines)
    }
    lines.addTo(map)
    return () => {
      lines.remove()
    }
  }, [map, props.trip])
  const unit = view ? UNIT / 2 ** view.zoom : 1
  const legend = [25, 50, 100, 200, 500, 1000, 2000, 5000].find((n) => n / unit >= 52) ?? 5000
  return (
    <>
      <div
        ref={container}
        className="world"
        data-style={props.basemap}
        role="region"
        aria-label="Interactive map of Leonida"
      />
      {map && view && (
        <>
          {createPortal(
            <MarkerLayer
              map={map}
              view={view}
              points={props.points}
              done={props.done}
              route={props.route}
              current={props.current}
              position={props.position}
              labels={props.labels}
              onSelect={props.onSelect}
              onToggleFound={props.onToggleFound}
              onClear={props.onClear}
              onPlayer={() => focus(props.position!, 7)}
            />,
            map.getPane('markerPane')!,
          )}
          <Controls
            props={props}
            map={map}
            fit={() => {
              props.onClear()
              fit([])
            }}
            zoomBy={(delta) => camera.current?.zoomBy(delta)}
            focus={focus}
            offline={missing}
            retry={() => tiles.current?.retry()}
          />
          <div className="map-scale">
            <span style={{ width: legend / unit }}>
              {legend >= 1000 ? legend / 1000 + ' km' : legend + ' m'}
            </span>
          </div>
        </>
      )}
    </>
  )
})
