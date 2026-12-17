import { useMemo, useState } from 'react'
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  ChevronRight,
  Circle,
  Crosshair,
  Eye,
  List,
  Minus,
  Search,
  X,
} from 'lucide-react'
import {
  byGroup,
  categories,
  discoveries,
  districts,
  groups,
  places,
  sqDist,
  tally,
  type Category,
  type Place,
  type XY,
} from '../catalog'
import { matchesMode, type Mode } from '../progress'
import { distanceText, meters } from '../map/network'
import { Caret, LayerIcon, groupStyle } from './icons'

const ordering = [
  'collectible_cards',
  'waink_locations',
  'exploration',
  'stunts',
  'activities',
  'sports',
  'racing',
  'missions',
  'easter_eggs',
  'random_encounters',
  'robberies',
  'illegal_operations',
  'points_of_interest',
  'locations',
  'vehicles',
  'style',
  'food_drink',
  'vehicle_dropoffs',
  'goods_dropoffs',
  'vehicle_spawns',
  'wildlife',
]

const vehicleGroups = [...byGroup.keys()]
  .filter((k) => k.startsWith('native_vehicle_'))
  .sort((a, b) => groups[a].localeCompare(groups[b]))
const allModels = vehicleGroups.flatMap((k) => byGroup.get(k)!)
export const bySection = (key: string) => (key === 'vehicle_spawns' ? allModels : (byGroup.get(key) ?? []))
export const sectionTitle = (key: string) =>
  key === 'vehicle_spawns'
    ? 'Vehicle spawns'
    : key === 'wildlife'
      ? 'Wildlife'
      : (groups[key] ?? categories.get(key)?.name ?? key)
export const idsIn = (group: string) => (categories.has(group) ? [categories.get(group)!] : bySection(group))
const allIds = [...categories.keys()]
type Select = (place: Place) => void
type Browse = (key: string) => void

function Tick({ state, label, change }: { state: boolean | 'mixed'; label: string; change: () => void }) {
  return (
    <button role="checkbox" aria-checked={state} aria-label={label} onClick={change} className="layer-toggle">
      <span>
        {state === 'mixed' ? (
          <Minus size={13} strokeWidth={3} />
        ) : state ? (
          <Check size={13} strokeWidth={3} />
        ) : null}
      </span>
    </button>
  )
}
function Amount({ n, total }: { n: number; total: number }) {
  return (
    <span className={'amount ' + (n === total ? 'full' : '')}>
      {n > 0 && (
        <>
          <b>{n}</b>
          <i>/</i>
        </>
      )}
      {total.toLocaleString()}
    </span>
  )
}

export function Layers({
  active,
  done,
  update,
  browse,
  wild,
  selectWild,
  open,
  setOpen,
}: {
  active: string[]
  done: Set<string>
  update: (active: string[]) => void
  browse: Browse
  wild?: string
  selectWild: (key?: string) => void
  open: Set<string>
  setOpen: (keys: Set<string>) => void
}) {
  const selected = useMemo(() => new Set(active), [active])
  function change(cats: Category[]) {
    const next = new Set(selected),
      show = cats.some((c) => !selected.has(c.id))
    for (const cat of cats)
      if (show) next.add(cat.id)
      else next.delete(cat.id)
    update([...next])
  }
  function expand(key: string) {
    const next = new Set(open)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setOpen(next)
  }
  function section(key: string, nested = false) {
    const cats = bySection(key)
    const enabled = cats.filter((c) => selected.has(c.id)).length
    const checked = enabled === cats.length ? true : enabled > 0 ? 'mixed' : false
    const total = cats.reduce((n, cat) => n + cat.ids.length, 0)
    const n = cats.reduce((n, cat) => n + tally(cat.ids, done), 0)
    const title = sectionTitle(key)
    return (
      <section
        key={key}
        className={'layer-group ' + (nested ? 'nested ' : '') + (open.has(key) ? 'expanded' : '')}
      >
        <div className="group-title">
          <button className="group-name" onClick={() => expand(key)} aria-expanded={open.has(key)}>
            <LayerIcon group={key} size={19} />
            <span className="truncate">{title}</span>
            <Caret open={open.has(key)} />
          </button>
          <button
            className="count-link"
            title={'Browse ' + title}
            aria-label={'Browse ' + title}
            onClick={() => browse(key)}
          >
            <Amount total={total} n={n} />
          </button>
          <Tick label={'Show ' + title} state={checked} change={() => change(cats)} />
        </div>
        {open.has(key) && (
          <div className="layer-children">
            <div className="sub-actions">
              <button onClick={() => update(cats.map((c) => c.id))}>
                <Eye /> Only this group
              </button>
              <button onClick={() => browse(key)}>
                <List /> Browse
              </button>
            </div>
            {key === 'vehicle_spawns'
              ? vehicleGroups.map((k) => section(k, true))
              : cats.map((cat) => (
                  <div className="category-line" key={cat.id}>
                    <button
                      className="category-label"
                      onClick={() => browse(cat.id)}
                      title={'Browse ' + cat.name}
                    >
                      <LayerIcon group={cat.group} cat={cat.id} size={17} />
                      <span className="truncate">{cat.name}</span>
                      <Amount n={tally(cat.ids, done)} total={cat.ids.length} />
                    </button>
                    <button
                      className="solo"
                      aria-label={'Only ' + cat.name}
                      title="Show only this layer"
                      onClick={() => update([cat.id])}
                    >
                      <Eye size={14} />
                    </button>
                    <Tick
                      label={'Show ' + cat.name}
                      state={selected.has(cat.id)}
                      change={() => change([cat])}
                    />
                  </div>
                ))}
          </div>
        )}
      </section>
    )
  }
  return (
    <>
      <div className="section-label">
        <span>Map layers</span>
        <div className="actions">
          <button onClick={() => update(allIds)}>Show all</button>
          <button
            onClick={() => {
              update([])
              selectWild()
            }}
          >
            Hide all
          </button>
        </div>
      </div>
      {ordering.map((k) =>
        k !== 'wildlife' ? (
          section(k)
        ) : (
          <section className="layer-group" key={k}>
            <div className="group-title">
              <button className="group-name" onClick={() => expand(k)} aria-expanded={open.has(k)}>
                <LayerIcon group={k} size={19} />
                <span>Wildlife</span>
                <Caret open={open.has(k)} />
              </button>
              <span className="amount">{Object.keys(discoveries.species).length} species</span>
            </div>
            {open.has(k) && <Wildlife wild={wild} selectWild={selectWild} />}
          </section>
        ),
      )}
    </>
  )
}
function Wildlife({ wild, selectWild }: { wild?: string; selectWild: (key?: string) => void }) {
  const [q, setQ] = useState('')
  return (
    <div className="layer-children">
      <input
        type="search"
        placeholder="Filter species"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label="Filter species"
      />
      {Object.entries(discoveries.species)
        .filter(([, v]) => simplify(v).includes(simplify(q)))
        .map(([key, name]) => (
          <button
            key={key}
            className="wild-row"
            aria-pressed={wild === key}
            onClick={() => selectWild(key === wild ? undefined : key)}
          >
            {name}
            {wild === key ? <Check /> : <ArrowUpRight />}
          </button>
        ))}
    </div>
  )
}

const simplify = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
let index: { point: Place; text: string; label: string }[] | undefined
export function SearchResults({
  query,
  done,
  onSelect,
  browse,
  jump,
  pins,
  selectWild,
}: {
  query: string
  done: Set<string>
  onSelect: Select
  browse: Browse
  jump: (p: XY) => void
  pins: Place[]
  selectWild: (id: string) => void
}) {
  const q = simplify(query)
  const words = q.split(' ')
  const match = (s: string) => words.every((w) => s.includes(w))
  const [limit, setLimit] = useState(60)
  const results = useMemo(() => {
    index ??= places.map((p) => {
      const c = categories.get(p.cat)!
      return {
        point: p,
        label: simplify(p.name),
        text: simplify(
          [p.name, c.name, groups[c.group], p.area, p.menuName ?? '', p.hint ?? '', p.key].join(' '),
        ),
      }
    })
    const score = (row: { label: string }) =>
      row.label === q ? 0 : row.label.startsWith(q) ? 1 : row.label.includes(q) ? 2 : 3
    return index
      .filter((row) => match(row.text))
      .sort((a, b) => score(a) - score(b))
      .map((row) => row.point)
  }, [q])
  const area = districts.filter((d) => match(simplify(d.name)))
  const layers = [...ordering, ...categories.keys()].filter(
    (k) => match(simplify(sectionTitle(k))) && k !== 'wildlife',
  )
  const species = Object.entries(discoveries.species).filter(([, name]) => match(simplify(name)))
  const entries = [...pins.filter((p) => match(simplify(p.name + ' ' + (p.hint ?? '')))), ...results]
  return (
    <>
      {!!area.length && (
        <>
          <div className="section-label">Districts</div>
          {area.slice(0, 4).map((a) => (
            <button className="result-section" key={a.name + a.x} onClick={() => jump(a)}>
              <Crosshair />
              {a.name}
              <ChevronRight />
            </button>
          ))}
        </>
      )}
      {!!layers.length && (
        <>
          <div className="section-label">Layers</div>
          {layers.slice(0, 10).map((key) => (
            <button className="result-section" key={key} onClick={() => browse(key)}>
              <LayerIcon group={categories.get(key)?.group ?? key} cat={key} />
              <span className="truncate">{sectionTitle(key)}</span>
              <ChevronRight />
            </button>
          ))}
        </>
      )}
      {!!species.length && (
        <>
          <div className="section-label">Wildlife</div>
          {species.slice(0, 8).map(([key, name]) => (
            <button className="result-section" key={key} onClick={() => selectWild(key)}>
              <LayerIcon group="wildlife" />
              {name}
              <ChevronRight />
            </button>
          ))}
        </>
      )}
      <div className="section-label">{entries.length.toLocaleString()} locations</div>
      {!entries.length && !layers.length && !area.length && !species.length && (
        <p className="empty">No matching locations. Try a card name, district or activity.</p>
      )}
      {entries.slice(0, limit).map((p) => (
        <PlaceLine key={p.key} p={p} done={done} onSelect={onSelect} />
      ))}
      {limit < entries.length && (
        <button className="more" onClick={() => setLimit(limit + 80)}>
          More locations
        </button>
      )}
    </>
  )
}

export function PlaceLine({
  p,
  done,
  onSelect,
  toggle,
  from,
}: {
  p: Place
  done: Set<string>
  onSelect: Select
  toggle?: (key: string) => void
  from?: XY
}) {
  const found = done.has(p.id),
    category = categories.get(p.cat)
  return (
    <div className="place-line">
      <button className="place-select" onClick={() => onSelect(p)}>
        <LayerIcon group={category?.group ?? p.cat} cat={p.cat} marker={p.key} size={17} />
        <span>
          <strong className="truncate">{p.name}</strong>
          <small className="truncate">
            {from ? distanceText(meters(from, p)) : category?.name || 'Pin'} · {p.area}
            {p.menuName ? ' · ' + p.menuName : ''}
          </small>
        </span>
        {!toggle && (found ? <Check size={15} className="mint" /> : <ChevronRight size={15} />)}
      </button>
      {toggle && (
        <button
          className="line-tick"
          aria-label={(found ? 'Unmark ' : 'Mark ') + p.name}
          aria-pressed={found}
          onClick={() => toggle(p.id)}
        >
          {found ? <Check /> : <Circle />}
        </button>
      )}
    </div>
  )
}
export function ItemBrowser({
  scope,
  back,
  done,
  from,
  active,
  update,
  onSelect,
  toggle,
  mode,
  onMode,
}: {
  scope: string
  back: () => void
  done: Set<string>
  from: XY
  active: string[]
  update: (ids: string[]) => void
  onSelect: Select
  toggle: (key: string) => void
  mode: Mode
  onMode: (m: Mode) => void
}) {
  const [filter, setFilter] = useState('')
  const [cat, setCat] = useState('')
  const [limit, setLimit] = useState(75)
  const cats = idsIn(scope)
  const chosen = cat ? cats.filter((c) => cat === c.id) : cats
  const coords = chosen.flatMap((c) => c.points)
  const needle = simplify(filter)
  const points = coords
    .filter(
      (p) =>
        matchesMode(mode, done.has(p.id)) &&
        simplify(p.name + ' ' + p.area + ' ' + (p.menuName ?? '')).includes(needle),
    )
    .sort((a, b) => sqDist(a, from) - sqDist(b, from))
  const count = chosen.reduce((v, c) => v + tally(c.ids, done), 0)
  const total = chosen.reduce((v, c) => v + c.ids.length, 0)
  const solo = active.length === chosen.length && chosen.every((c) => active.includes(c.id))
  const color = groupStyle(cats[0]?.group || '')[1]
  return (
    <>
      <div className="section-label">
        <button className="back" onClick={back}>
          <ArrowLeft size={16} /> Back
        </button>
        <button onClick={() => update(chosen.map((c) => c.id))} className="simple" aria-pressed={solo}>
          <Eye size={14} />
          {solo ? 'Showing only this' : 'Show only this'}
        </button>
      </div>
      <div className="list-intro">
        <h2>{sectionTitle(scope)}</h2>
        <div className="inline-bar">
          <div className="meter">
            <div style={{ width: (count / total) * 100 + '%', background: color }} />
          </div>
          <b>
            {count} / {total}
          </b>
        </div>
        {cats.length > 1 && (
          <select
            aria-label="Filter by set"
            value={cat}
            onChange={(e) => {
              setCat(e.target.value)
              setLimit(75)
            }}
          >
            <option value="">All {cats.length} layers</option>
            {cats.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({tally(c.ids, done)}/{c.ids.length})
              </option>
            ))}
          </select>
        )}
        <div className="small-search">
          <Search size={15} />
          <input
            placeholder="Filter by item or area"
            aria-label="Filter by item or area"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          {filter && (
            <button aria-label="Clear item filter" onClick={() => setFilter('')}>
              <X size={14} />
            </button>
          )}
        </div>
        <div className="submodes">
          {(['all', 'remaining', 'found'] as Mode[]).map((m) => (
            <button key={m} aria-pressed={m === mode} onClick={() => onMode(m)}>
              {m}
            </button>
          ))}
        </div>
        <p>{points.length.toLocaleString()} spots · Nearest to map center first</p>
        {coords.length > total && <p>Alternate spots share one tick.</p>}
      </div>
      {points.slice(0, limit).map((p) => (
        <PlaceLine key={p.key} p={p} done={done} onSelect={onSelect} toggle={toggle} from={from} />
      ))}
      {points.length === 0 && <div className="empty">No locations match this filter.</div>}
      {limit < points.length && (
        <button className="more" onClick={() => setLimit(limit + 75)}>
          Show more
        </button>
      )}
    </>
  )
}
