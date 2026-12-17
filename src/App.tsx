import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertCircle,
  Check,
  ChevronRight,
  CircleHelp,
  FileUp,
  Layers,
  ListChecks,
  MapPin,
  Menu,
  PanelLeftClose,
  Route,
  Search,
  Settings2,
  Undo2,
  X,
} from 'lucide-react'
import { byKey, categories, discoveries, district, sqDist, type Place, type XY } from './catalog'
import {
  initialProfile,
  withSeed,
  mapPin,
  matchesMode,
  parseProfile,
  preview,
  type Pin,
  type Profile,
  type Strategy,
} from './progress'
import { scanFiles, savedAt, type Report, type ScanBatch } from './save/scan'
import { MAX_ARCHIVE } from './save/jsav'
import { MapView, type MapControl } from './map/MapView'
import { home, roads } from './map/tiles'
import { Brand } from './ui/icons'
import { Layers as LayerPanel, ItemBrowser, SearchResults } from './ui/Layers'
import { Dialog, ImportDialog, Progress, ReportDetails, SaveBanner } from './ui/Saves'
import { Details, EditPin, RoutePanel } from './ui/Details'
import { Settings } from './ui/Settings'
import { SaveGuide } from './ui/SaveGuide'

const seed: Report | null = JSON.parse(document.getElementById('atlas-seed')?.textContent ?? 'null')
const storageKey = 'leonida.atlas.v1' + (seed ? '.personal' : '')
const narrow = () => window.matchMedia('(max-width:760px)').matches
type Tab = 'layers' | 'progress' | 'route'
type Toast = { message: string; error?: boolean; undo?: Profile }
type Modal =
  | { kind: 'reports'; batch: ScanBatch }
  | { kind: 'settings' | 'summary' | 'save-guide' }
  | { kind: 'pin'; pin: Pin }
  | { kind: 'restore'; data: Profile }
function loadProfile() {
  try {
    const saved = localStorage.getItem(storageKey)
    if (saved) return withSeed(parseProfile(saved), seed ?? undefined)
  } catch {
    /* Private windows or an unreadable old backup. */
  }
  return initialProfile(seed ?? undefined)
}

export function App() {
  const [profile, setProfile] = useState<Profile>(loadProfile)
  const [mobile, setMobile] = useState(narrow)
  const [side, setSide] = useState(!mobile)
  const [tab, setTab] = useState<Tab>('layers')
  const [query, setQuery] = useState('')
  const [scope, setScope] = useState('')
  const [current, setCurrent] = useState<Place>()
  const [center, setCenter] = useState<XY>(home)
  const [expanded, setExpanded] = useState(new Set<string>())
  const [modal, setModal] = useState<Modal>()
  const [wild, setWild] = useState<string>()
  const [sightings, setSightings] = useState<Place[]>([])
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [toast, setToast] = useState<Toast>()
  const [storageError, setStorageError] = useState(false)
  const map = useRef<MapControl>(null)
  const input = useRef<HTMLInputElement>(null)
  const restore = useRef<HTMLInputElement>(null)
  const search = useRef<HTMLInputElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const { active, report, pins, route, mode, startAtSave } = profile
  const done = useMemo(() => new Set(profile.ticks), [profile.ticks])
  const custom = useMemo(() => pins.map(mapPin), [pins])
  const stops = useMemo(
    () => route.map((k) => byKey.get(k) ?? custom.find((p) => p.key === k)).filter((p): p is Place => !!p),
    [route, custom],
  )
  const trip = useMemo(() => {
    if (!stops.length) return
    const path: XY[] = startAtSave && report?.position ? [report.position, ...stops] : stops
    if (path.length >= 2) return roads().route(path)
  }, [stops, report?.position, startAtSave])
  const visible = useMemo(() => {
    const all = active.flatMap((id) => categories.get(id)?.points ?? [])
    const filtered = all.concat(custom).filter((p) => matchesMode(mode, done.has(p.id)))
    return filtered.concat(sightings)
  }, [active, custom, done, mode, sightings])
  const patch = useCallback((values: Partial<Profile>) => {
    // An old undo snapshot should never erase subsequent edits.
    setToast((t) => (t?.undo ? undefined : t))
    setProfile((p) => ({ ...p, ...values }))
  }, [])
  const message = (message: string, undo?: Profile, error = false) => setToast({ message, undo, error })
  const close = () => setModal(undefined)

  useEffect(() => {
    const media = window.matchMedia('(max-width:760px)')
    const resize = () => setMobile(media.matches)
    media.addEventListener('change', resize)
    return () => media.removeEventListener('change', resize)
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(profile))
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }, [profile])
  useEffect(() => {
    if (!toast) return
    const id = setTimeout(() => setToast(undefined), toast.undo ? 11000 : toast.error ? 12000 : 4500)
    return () => clearTimeout(id)
  }, [toast])
  useEffect(() => {
    panel.current?.scrollTo({ top: 0 })
  }, [tab, scope, query])
  useEffect(() => {
    if (!wild) {
      setSightings([])
      return
    }
    const ctrl = new AbortController()
    setSightings([])
    fetch('https://jeanropke.github.io/GTAVIMap/data/gtavi/wildlife/' + encodeURIComponent(wild) + '.json', {
      signal: ctrl.signal,
      credentials: 'omit',
    })
      .then((r) => {
        if (!r.ok) throw new Error()
        return r.json()
      })
      .then((data) => {
        if (ctrl.signal.aborted) return
        if (data.key !== wild || !Array.isArray(data.positions) || data.positions.length > 100000)
          throw new Error()
        const pts: Place[] = data.positions.map(([x, y, z]: number[], i: number) => {
          if (![x, y, z].every(Number.isFinite)) throw new Error()
          const key = 'wildlife.' + wild + '.' + i
          return {
            x,
            y,
            z,
            key,
            id: key,
            cat: 'wildlife',
            name: discoveries.species[wild],
            area: district({ x, y }),
            hint: 'Possible wildlife location. A compendium entry does not identify where you saw this animal.',
          }
        })
        setSightings(pts)
        if (pts.length) map.current?.fit(pts)
      })
      .catch(() => {
        if (!ctrl.signal.aborted) {
          message('Unable to load wildlife positions. Check your connection.', undefined, true)
          setWild(undefined)
        }
      })
    return () => ctrl.abort()
  }, [wild])

  const toggle = (id: string) => {
    const next = new Set(done)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    patch({ ticks: [...next] })
  }
  function toggleMarker(p: Place) {
    if (p.cat === 'wildlife') return
    const found = !done.has(p.id)
    toggle(p.id)
    if (current?.id === p.id && !matchesMode(mode, found)) setCurrent(undefined)
    message((found ? 'Marked found · ' : 'Unmarked · ') + p.name, profile)
  }
  function setFilter(mode: Profile['mode']) {
    patch({ mode })
    setCurrent(undefined)
  }
  function activate(ids: string[]) {
    patch({ active: ids })
    setCurrent(undefined)
  }
  function navigate(next: Tab) {
    setTab(next)
    setQuery('')
    setScope('')
    setSide(true)
  }
  function collapsePhone() {
    if (narrow()) setSide(false)
  }
  function browse(key: string) {
    setQuery('')
    setScope(key)
    setSide(true)
  }
  function choose(p: Place) {
    close()
    setCurrent(p)
    collapsePhone()
    map.current?.focus(p, 7, true)
  }
  function jump(at: XY) {
    setCurrent(undefined)
    collapsePhone()
    map.current?.focus(at, 5.75)
  }
  function selectWild(key?: string) {
    setWild(key)
    if (key) {
      setCurrent(undefined)
      collapsePhone()
    }
  }
  function showSpawns(key: string) {
    setWild(undefined)
    patch({ active: [key], mode: 'all' })
    setCurrent(undefined)
    collapsePhone()
    map.current?.fit(categories.get(key)!.points)
    message('Showing possible spawns · ' + categories.get(key)!.name)
  }
  function fitRoute() {
    collapsePhone()
    setCurrent(undefined)
    map.current?.fit(startAtSave && report?.position ? [report.position, ...stops] : stops)
  }
  function setRoute(keys: string[]) {
    patch({ route: keys })
    if (!keys.length && route.length) message('Route cleared', profile)
  }
  function toggleStop(p: Place) {
    if (route.includes(p.key)) {
      setRoute(route.filter((k) => k !== p.key))
      return
    }
    if (route.length >= 35) {
      message('Routes can include up to 35 stops.')
      return
    }
    patch({ route: [...route, p.key] })
    message('Stop ' + (route.length + 1) + ' added · ' + p.name)
  }
  function nearest() {
    let from: XY = stops.at(-1) ?? (startAtSave && report?.position ? report.position : center)
    const added: Place[] = []
    const excluded = new Set([...done, ...stops.map((p) => p.id)])
    const options = active.flatMap((key) => categories.get(key)!.points)
    for (let i = 0; i < 5 && route.length + i < 35; i++) {
      let nearest: Place | undefined,
        dist = Infinity
      for (const p of options) {
        if (excluded.has(p.id)) continue
        const d = sqDist(p, from)
        if (d < dist) {
          nearest = p
          dist = d
        }
      }
      if (!nearest) break
      from = nearest
      added.push(nearest)
      excluded.add(nearest.id)
    }
    if (!added.length) {
      message('No remaining stops in these layers, or the route is full.')
      return
    }
    patch({ route: route.concat(added.map((p) => p.key)) })
    message('Added ' + added.length + ' stops', profile)
    setCurrent(undefined)
    const points: XY[] = [...stops, ...added]
    if (startAtSave && report?.position) points.unshift(report.position)
    map.current?.fit(points)
    collapsePhone()
  }
  function addPin(p: XY) {
    if (p.x < -15872 || p.x > 8704 || p.y < -11264 || p.y > 13312) return
    const id = crypto.randomUUID?.() ?? Math.random().toString(36).slice(2)
    setModal({ kind: 'pin', pin: { ...p, key: 'pin.' + id, name: '', note: '' } })
  }
  function savePin(pin: Pin) {
    patch({ pins: [...pins.filter((p) => p.key !== pin.key), pin] })
    choose(mapPin(pin))
  }
  function deletePin(pin: Pin) {
    patch({
      pins: pins.filter((p) => p.key !== pin.key),
      ticks: profile.ticks.filter((t) => t !== pin.key),
      route: route.filter((k) => k !== pin.key),
    })
    close()
    setCurrent(undefined)
    message('Pin removed', profile)
  }
  const load = () => {
    close()
    input.current?.click()
  }
  async function importFiles(files: File[]) {
    if (!files.length || busy) return
    setDrag(false)
    setBusy(true)
    try {
      if (files.length === 1 && /\.json$/i.test(files[0].name)) {
        if (files[0].size > 12 * 1024 * 1024) throw new Error('Map backup is too large.')
        setModal({ kind: 'restore', data: parseProfile(await files[0].text()) })
        return
      }
      if (files.reduce((n, f) => n + f.size, 0) > MAX_ARCHIVE || files.length > 40)
        throw new Error('Select up to 256 MB of story files at a time.')
      const inputs = await Promise.all(
        files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })),
      )
      setModal({ kind: 'reports', batch: scanFiles(inputs) })
    } catch (e) {
      message(e instanceof Error ? e.message : 'This file could not be read.', undefined, true)
    } finally {
      setBusy(false)
    }
  }
  function apply(r: Report, method: Strategy) {
    const diff = preview(done, r, method)
    patch({ report: r, ticks: [...diff.next] })
    close()
    setCurrent(undefined)
    navigate('progress')
    message(r.name + ' applied · ' + r.cards + ' cards · ' + r.waink + ' WAiNK', profile)
  }
  function replace(newProfile: Profile, text: string) {
    setProfile(newProfile)
    setCurrent(undefined)
    close()
    navigate('layers')
    message(text, profile)
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modal) return
      if (e.key === 'Escape') {
        if (query) setQuery('')
        else if (current) setCurrent(undefined)
        else if (scope) setScope('')
        else setSide(false)
      }
      if (e.key === '/' && !['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement).tagName)) {
        e.preventDefault()
        setSide(true)
        requestAnimationFrame(() => search.current?.focus())
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modal, query, current, scope])
  const summary = () => setModal({ kind: 'summary' })
  const saveGuide = () => setModal({ kind: 'save-guide' })
  const showSearch = !!query.trim()
  const notification = toast && (
    <div role={toast.error ? 'alert' : 'status'} className={'toast glass ' + (toast.error ? 'error' : '')}>
      {toast.error ? <AlertCircle /> : <Check />}
      <span>{toast.message}</span>
      {toast.undo && (
        <button
          onClick={() => {
            setProfile(toast.undo!)
            setCurrent(undefined)
            setToast(undefined)
          }}
        >
          <Undo2 size={14} />
          Undo
        </button>
      )}
      <button onClick={() => setToast(undefined)} aria-label="Dismiss notification">
        <X size={15} />
      </button>
    </div>
  )
  return (
    <main
      className={'app ' + (side ? 'panel-open ' : '') + (current ? 'has-detail ' : '')}
      onDragOver={(e) => {
        e.preventDefault()
        if (e.dataTransfer.types.includes('Files')) setDrag(true)
      }}
      onDragLeave={(e) => {
        if (!e.relatedTarget) setDrag(false)
      }}
      onDrop={(e) => {
        e.preventDefault()
        setDrag(false)
        void importFiles([...e.dataTransfer.files])
      }}
    >
      <input
        ref={input}
        type="file"
        multiple
        aria-label="Choose PS5 saves"
        hidden
        onChange={(e) => {
          void importFiles([...(e.target.files ?? [])])
          e.target.value = ''
        }}
      />
      <input
        ref={restore}
        type="file"
        accept=".json"
        aria-label="Choose map backup"
        hidden
        onChange={(e) => {
          void importFiles([...(e.target.files ?? [])])
          e.target.value = ''
        }}
      />
      <MapView
        ref={map}
        points={visible}
        done={done}
        current={current}
        position={report?.position}
        labels={profile.labels}
        sidebar={side}
        basemap={profile.basemap}
        mode={mode}
        route={stops}
        trip={trip}
        onBasemap={(basemap) => patch({ basemap })}
        onMode={setFilter}
        onSelect={choose}
        onToggleFound={toggleMarker}
        onClear={() => {
          setCurrent(undefined)
          collapsePhone()
        }}
        onPin={addPin}
        onCenter={setCenter}
      />
      {!side && (
        <button className="open-panel glass" onClick={() => setSide(true)} aria-label="Open map menu">
          <Menu />
          <span>Leonida Atlas</span>
        </button>
      )}
      {side && (
        <>
          <button className="mobile-shade" onClick={() => setSide(false)} aria-label="Dismiss menu" />
          <aside className="sidebar glass" aria-label="Map menu">
            <header className="brand-row">
              <Brand />
              <div className="header-actions">
                <button
                  aria-label="Settings and data"
                  title="Settings and data"
                  onClick={() => setModal({ kind: 'settings' })}
                >
                  <Settings2 />
                </button>
                <button aria-label="Collapse menu" title="Collapse menu" onClick={() => setSide(false)}>
                  <PanelLeftClose />
                </button>
              </div>
            </header>
            <div className="search">
              <Search size={18} />
              <input
                ref={search}
                placeholder="Search locations, cards, areas…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search locations"
              />
              {query ? (
                <button aria-label="Clear search" onClick={() => setQuery('')}>
                  <X size={16} />
                </button>
              ) : (
                <kbd>/</kbd>
              )}
            </div>
            {!showSearch && <SaveBanner report={report} importSave={load} showReport={summary} />}
            <nav aria-label="Map tools">
              {(['layers', 'progress', 'route'] as const).map((name, i) => (
                <button key={name} aria-pressed={!showSearch && name === tab} onClick={() => navigate(name)}>
                  {[<Layers key={0} />, <ListChecks key={1} />, <Route key={2} />][i]}
                  {['Layers', 'Progress', 'Route'][i]}
                  {name === 'route' && route.length > 0 ? <small>{route.length}</small> : null}
                </button>
              ))}
            </nav>
            <div ref={panel} className="scroll-panel">
              {showSearch ? (
                <SearchResults
                  query={query.trim()}
                  onSelect={choose}
                  jump={jump}
                  pins={custom}
                  done={done}
                  browse={browse}
                  selectWild={selectWild}
                />
              ) : scope ? (
                <ItemBrowser
                  key={scope}
                  scope={scope}
                  back={() => setScope('')}
                  done={done}
                  from={center}
                  active={active}
                  update={activate}
                  onSelect={choose}
                  toggle={toggle}
                  mode={mode}
                  onMode={setFilter}
                />
              ) : tab === 'layers' ? (
                <LayerPanel
                  active={active}
                  done={done}
                  update={activate}
                  browse={browse}
                  wild={wild}
                  selectWild={selectWild}
                  open={expanded}
                  setOpen={setExpanded}
                />
              ) : tab === 'progress' ? (
                <Progress
                  done={done}
                  report={report}
                  details={summary}
                  browse={browse}
                  select={choose}
                  load={load}
                  pins={custom}
                  onSpawns={showSpawns}
                  onWild={selectWild}
                  jump={jump}
                />
              ) : (
                <RoutePanel
                  stops={stops}
                  trip={trip}
                  done={done}
                  setRoute={setRoute}
                  select={choose}
                  fit={fitRoute}
                  start={startAtSave}
                  from={report?.position}
                  toggleStart={() => patch({ startAtSave: !startAtSave })}
                  nearby={nearest}
                />
              )}
            </div>
            {mobile && notification}
            <footer className="side-foot">
              <span>
                <MapPin size={14} />
                {visible.length.toLocaleString()} spots
              </span>
              <button
                className="save-guide-link"
                onClick={saveGuide}
                title="Get a decrypted save with GarlicTransfer"
              >
                <CircleHelp size={15} />
                Save guide
              </button>
              <button onClick={load}>
                <FileUp size={15} />
                Import save
              </button>
            </footer>
          </aside>
        </>
      )}
      {!!wild && (
        <button className="wild-badge glass" onClick={() => setWild(undefined)}>
          {sightings.length ? discoveries.species[wild] : 'Loading wildlife…'}
          <X size={14} />
        </button>
      )}
      {current && (
        <Details
          key={current.key}
          p={current}
          route={route}
          done={done}
          report={report}
          toggle={toggle}
          routeToggle={toggleStop}
          close={() => setCurrent(undefined)}
          select={choose}
          edit={() => setModal({ kind: 'pin', pin: pins.find((p) => p.key === current.key)! })}
        />
      )}
      {modal?.kind === 'reports' && (
        <ImportDialog batch={modal.batch} done={done} previous={report} apply={apply} close={close} />
      )}
      {modal?.kind === 'summary' && report && (
        <Dialog kicker={report.name + ' · ' + savedAt(report.timestamp)} title="Save report" close={close}>
          <div className="dialog-body">
            <ReportDetails r={report} review={choose} />
            <p className="explain">
              Save totals exclude manual changes. Your map checklist is under Progress.
            </p>
          </div>
          <div className="dialog-foot">
            <button className="ghost" onClick={load}>
              <FileUp />
              Import save
            </button>
            <button
              className="primary"
              onClick={() => {
                close()
                navigate('progress')
              }}
            >
              View progress <ChevronRight />
            </button>
          </div>
        </Dialog>
      )}
      {modal?.kind === 'save-guide' && <SaveGuide close={close} importSave={load} />}
      {modal?.kind === 'settings' && (
        <Settings
          profile={profile}
          close={close}
          importSave={load}
          saveGuide={saveGuide}
          labels={() => patch({ labels: !profile.labels })}
          restore={() => {
            close()
            restore.current?.click()
          }}
          reset={() => replace({ ...profile, report: undefined, ticks: [] }, 'Progress reset')}
        />
      )}
      {modal?.kind === 'restore' && (
        <Dialog title="Restore this backup?" kicker="Local map data" close={close}>
          <div className="dialog-body">
            <p>
              This replaces the current checklist, pins, route and settings with {modal.data.ticks.length}{' '}
              checks, {modal.data.pins.length} pins and {modal.data.route.length} stops from the backup.
            </p>
          </div>
          <div className="dialog-foot">
            <button className="ghost" onClick={close}>
              Cancel
            </button>
            <button className="primary" onClick={() => replace(modal.data, 'Backup restored')}>
              Restore backup
            </button>
          </div>
        </Dialog>
      )}
      {modal?.kind === 'pin' && (
        <EditPin
          pin={modal.pin}
          close={close}
          save={savePin}
          remove={pins.some((p) => p.key === modal.pin.key) ? () => deletePin(modal.pin) : undefined}
        />
      )}
      {(busy || drag) && (
        <div className="dropzone">
          <div>
            <FileUp size={39} />
            <h2>{busy ? 'Reading saves…' : 'Drop a PS5 save or ZIP'}</h2>
            <p>Read on your device</p>
          </div>
        </div>
      )}
      {storageError && (
        <div className="storage-warn">Browser storage unavailable. Export a backup before closing.</div>
      )}
      {!(mobile && side) && notification}
    </main>
  )
}
