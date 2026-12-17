import { useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Check,
  ChevronRight,
  Circle,
  Images,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  RotateCcw,
  Route,
  Trash2,
  X,
} from 'lucide-react'
import { byId, categories, type Place, type XY } from '../catalog'
import { distanceText, meters, type Trip } from '../map/network'
import { taskList, type Pin } from '../progress'
import { savedAt, type Report } from '../save/scan'
import { Dialog } from './Saves'
import { LayerIcon, groupStyle } from './icons'
import { sectionTitle } from './Layers'

function Photo({ images, name }: { images: string[]; name: string }) {
  const [index, setIndex] = useState(0)
  const [failed, setFailed] = useState(false)
  const [large, setLarge] = useState(false)
  if (failed || !images.length) return null
  const img = (
    <img
      src={'https://map-tiles.b-cdn.net/media/gtavi/' + images[index]}
      alt={'Location hint for ' + name}
      onError={() => setFailed(true)}
      referrerPolicy="no-referrer"
    />
  )
  return (
    <div className="place-photo">
      <button className="open-photo" onClick={() => setLarge(true)} aria-label="Enlarge location photo">
        {img}
        <Images size={16} />
      </button>
      {images.length > 1 && (
        <button
          className="photo-next"
          onClick={() => setIndex((index + 1) % images.length)}
          aria-label="Next photo"
        >
          <ChevronRight />
        </button>
      )}
      {large && (
        <Dialog kicker="Location photo" title={name} close={() => setLarge(false)} wide>
          <div className="dialog-body large-photo">{img}</div>
        </Dialog>
      )}
    </div>
  )
}

export function Details({
  p,
  route,
  done,
  report,
  toggle,
  routeToggle,
  close,
  select,
  edit,
}: {
  p: Place
  route: string[]
  done: Set<string>
  report?: Report
  toggle: (id: string) => void
  routeToggle: (p: Place) => void
  close: () => void
  select: (p: Place) => void
  edit: () => void
}) {
  const c = categories.get(p.cat)
  const group = c?.group ?? p.cat
  const title = c?.name ?? (p.cat === 'personal' ? 'Personal pin' : 'Wildlife')
  const evidence = report?.found[p.id],
    found = done.has(p.id),
    onRoute = route.includes(p.key)
  const match = report?.watchMatches?.find((m) => m.id === p.key)
  const other = (byId.get(p.id) ?? []).filter((loc) => loc.key !== p.key)
  const tasks = taskList(p)
  const wild = group === 'wildlife'
  return (
    <section className="detail glass" aria-label="Location details">
      <header>
        <div style={{ color: groupStyle(group)[1] }}>
          <LayerIcon group={group} cat={p.cat} marker={p.key} size={16} />
          <span className="truncate">{title !== p.name ? title : sectionTitle(group)}</span>
        </div>
        <button className="close" onClick={close} aria-label="Close location">
          <X />
        </button>
      </header>
      <div className="detail-scroll">
        <h2>{p.name}</h2>
        <small className="location-area">
          <MapPin size={13} /> {p.area} <span>·</span> {Math.round(p.x)}, {Math.round(p.y)}{' '}
          {p.cat !== 'personal' && <span>· {Math.round(p.z)} m</span>}
        </small>
        {p.menuName && (
          <p>
            The Collections menu may list this card under <b>{p.menuName}</b>. The name and colour above
            identify the pickup.
          </p>
        )}
        {p.images?.length ? <Photo images={p.images} name={p.name} /> : null}
        {p.code && (
          <p>
            Keypad code <b>{p.code}</b>
          </p>
        )}
        {(p.hint || c?.description) && <p>{p.hint || c?.description}</p>}
        {!!other.length && (
          <div className="alts">
            <small>Same item · one shared tick</small>
            {other.map((alt) => (
              <button key={alt.key} onClick={() => select(alt)}>
                Other spot near {alt.area}
                <ArrowUpRight size={14} />
              </button>
            ))}
          </div>
        )}
        {evidence && (
          <div className="evidence">
            <b>
              <Check size={14} />{' '}
              {evidence.detail ||
                (evidence.source === 'pocket' ? 'In character inventory' : 'Recorded in ' + report?.name)}
            </b>
            {evidence.at && <small>{savedAt(evidence.at)}</small>}
            {(evidence.count ?? 0) > 1 && (
              <small>Picked up ×{evidence.count} · Counts as one distinct item</small>
            )}
            {!!(evidence.lucia || evidence.jason || evidence.turnedIn) && (
              <small>
                {[
                  evidence.lucia ? 'Lucia ×' + evidence.lucia : null,
                  evidence.jason ? 'Jason ×' + evidence.jason : null,
                  evidence.turnedIn ? 'Turned in ×' + evidence.turnedIn : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </small>
            )}
          </div>
        )}
        {match && (
          <div className="evidence review">
            <b>Possible wardrobe match</b>
            <small>{match.reason}</small>
            <small>{savedAt(match.at)} · Manual confirmation</small>
          </div>
        )}
        {!evidence && !match && !!report && c && (
          <small className="support-note">
            {report.covered.includes(p.id)
              ? 'Not marked in this save'
              : p.cat === 'native_scoop_containers'
                ? 'No confirmed opening in this save. Older records can expire.'
                : 'Manual tracking · no matching progress record'}
          </small>
        )}
        {tasks.map(([id, label]) => (
          <button
            key={id}
            className="task"
            aria-pressed={done.has('task.' + id)}
            onClick={() => toggle('task.' + id)}
          >
            {done.has('task.' + id) ? <Check /> : <Circle />}
            <span>{label}</span>
          </button>
        ))}
      </div>
      <footer>
        {!wild && (
          <button
            className={found ? 'found-action' : 'primary'}
            onClick={() => toggle(p.id)}
            aria-pressed={found}
          >
            {found ? <Check /> : <Circle />}
            {found ? 'Found' : 'Mark found'}
          </button>
        )}
        {!wild && (
          <button className="ghost" onClick={() => routeToggle(p)}>
            <Route />
            {onRoute ? 'Remove stop' : 'Add to route'}
          </button>
        )}
        {p.cat === 'personal' && (
          <button className="round" aria-label="Edit pin" onClick={edit}>
            <Pencil size={15} />
          </button>
        )}
      </footer>
    </section>
  )
}

export function EditPin({
  pin,
  close,
  save,
  remove,
}: {
  pin: Pin
  close: () => void
  save: (p: Pin) => void
  remove?: () => void
}) {
  const [name, setName] = useState(pin.name),
    [note, setNote] = useState(pin.note)
  const [confirm, setConfirm] = useState(false)
  return (
    <Dialog title={remove ? 'Edit pin' : 'Add a pin'} kicker="Personal locations" close={close}>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (name.trim()) save({ ...pin, name: name.trim(), note: note.trim() })
        }}
      >
        <div className="dialog-body form">
          <label>
            Pin name
            <input
              required
              autoFocus
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Name this location"
            />
          </label>
          <label>
            Note
            <textarea
              rows={3}
              maxLength={600}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="What should you remember here?"
            />
          </label>
          <small>
            Game coordinates · {pin.x.toFixed(1)}, {pin.y.toFixed(1)}
          </small>
        </div>
        <div className="dialog-foot">
          {remove && (
            <button
              type="button"
              className="danger text-action"
              onClick={() => (confirm ? remove() : setConfirm(true))}
            >
              <Trash2 size={14} />
              {confirm ? 'Confirm delete' : 'Delete'}
            </button>
          )}
          <button type="button" className="ghost" onClick={close}>
            Cancel
          </button>
          <button type="submit" className="primary" disabled={!name.trim()}>
            Save pin
          </button>
        </div>
      </form>
    </Dialog>
  )
}

export function RoutePanel({
  stops,
  trip,
  done,
  setRoute,
  select,
  fit,
  start,
  from,
  toggleStart,
  nearby,
}: {
  stops: Place[]
  trip?: Trip
  done: Set<string>
  setRoute: (ids: string[]) => void
  select: (p: Place) => void
  fit: () => void
  start: boolean
  from?: XY
  toggleStart: () => void
  nearby: () => void
}) {
  function shift(index: number, delta: number) {
    const ids = stops.map((p) => p.key)
    ;[ids[index], ids[index + delta]] = [ids[index + delta], ids[index]]
    setRoute(ids)
  }
  return (
    <div className="route-panel">
      <div className="section-label">
        <span>
          {stops.length} {stops.length === 1 ? 'stop' : 'stops'}
        </span>
        {stops.length > 0 && (
          <button className="simple" onClick={() => setRoute([])}>
            <RotateCcw size={14} />
            Clear
          </button>
        )}
      </div>
      {from && (
        <button className="task begin-save" onClick={toggleStart} aria-pressed={start}>
          {start ? <Check /> : <Circle />}Start from saved position
        </button>
      )}
      {!stops.length && (
        <div className="empty route-empty">
          <Navigation size={28} />
          <h3>Plan a collection run</h3>
          <p>
            Open a marker and choose “Add to route” or start with the nearest remaining items in your active
            layers.
          </p>
        </div>
      )}
      {!!stops.length && (
        <>
          <div className="distance-card">
            <Route size={23} />
            <div>
              <strong>{trip ? distanceText(trip.distance) : '1 destination'}</strong>
              <small>Estimated route</small>
            </div>
            <button onClick={fit}>View route</button>
          </div>
          {stops.map((p, i) => {
            const prev = i ? stops[i - 1] : start ? from : undefined
            return (
              <div className="stop-line" key={p.key}>
                <button className="place-select" onClick={() => select(p)}>
                  <b className="stop-n">{i + 1}</b>
                  <span>
                    <strong className="truncate">{p.name}</strong>
                    <small className="truncate">
                      {done.has(p.id) ? 'Found · ' : ''}
                      {p.area}
                      {prev ? ' · ' + distanceText(meters(prev, p)) + ' direct' : ''}
                    </small>
                  </span>
                </button>
                <button
                  aria-label={'Move stop ' + (i + 1) + ' up'}
                  disabled={i === 0}
                  onClick={() => shift(i, -1)}
                >
                  <ArrowUp size={14} />
                </button>
                <button
                  aria-label={'Move stop ' + (i + 1) + ' down'}
                  disabled={i === stops.length - 1}
                  onClick={() => shift(i, 1)}
                >
                  <ArrowDown size={14} />
                </button>
                <button
                  aria-label={'Remove stop ' + (i + 1)}
                  onClick={() => setRoute(stops.filter((s) => s !== p).map((s) => s.key))}
                >
                  <X size={14} />
                </button>
              </div>
            )
          })}
          {trip && (
            <p className="save-hint">
              Solid lines follow roads. Dashed sections ({distanceText(trip.offroad)}) connect stops directly
              and may cross water or obstacles.
            </p>
          )}
        </>
      )}
      <button className="primary fill" onClick={nearby}>
        <Plus size={17} /> Add 5 nearest remaining
      </button>
      <p className="save-hint">
        {stops.length
          ? 'Starting at the last stop'
          : start && from
            ? 'Starting at your saved position'
            : 'Starting at the map center'}{' '}
        · Uses visible layers
      </p>
    </div>
  )
}
