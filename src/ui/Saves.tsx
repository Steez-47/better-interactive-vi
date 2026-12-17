import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ArrowRight,
  Check,
  ChevronRight,
  FileUp,
  HardDrive,
  History,
  Import,
  LockKeyhole,
  RefreshCw,
  Watch,
  X,
} from 'lucide-react'
import {
  byId,
  byKey,
  cards,
  categories,
  cardIds,
  discoveries,
  districts,
  scanIds,
  scans,
  tally,
  type Category,
  type Place,
  type XY,
} from '../catalog'
import { pct, savedAt, slotLabel, type Report, type ScanBatch } from '../save/scan'
import { compareReports } from '../save/compare'
import { preview, type Strategy } from '../progress'
import { LayerIcon, groupStyle } from './icons'
import { PlaceLine, sectionTitle } from './Layers'

export function Dialog({
  title,
  kicker,
  close,
  children,
  wide = false,
}: {
  title: string
  kicker: string
  close: () => void
  children: ReactNode
  wide?: boolean
}) {
  const el = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = el.current!
    dialog.showModal()
    return () => {
      dialog.close()
    }
  }, [])
  return (
    <dialog
      ref={el}
      aria-labelledby="dialog-title"
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === el.current) close()
      }}
    >
      <div className="dialog-in">
        <div className="dialog-head">
          <div>
            <small className="overline">{kicker}</small>
            <h2 id="dialog-title">{title}</h2>
          </div>
          <button className="round" aria-label="Close dialog" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
export function SaveBanner({
  report,
  importSave,
  showReport,
}: {
  report?: Report
  importSave: () => void
  showReport: () => void
}) {
  if (!report)
    return (
      <button className="import-banner" onClick={importSave}>
        <span className="banner-icon">
          <FileUp size={20} />
        </span>
        <span>
          <strong>Import PS5 save</strong>
          <small>Decrypted ZIP or save · No upload</small>
        </span>
        <ChevronRight size={17} />
      </button>
    )
  return (
    <div className="save-banner">
      <button className="summary-open" onClick={showReport} aria-label="View save report">
        <span className="save-title">
          <HardDrive size={16} />
          <b className="truncate">{report.name}</b>
          <span className="saved-story">{pct(report.story)} story</span>
        </span>
        <span className="overall">
          <span className="meter">
            <span style={{ width: (report.overall ?? 0) + '%' }} />
          </span>
          {pct(report.overall)} overall
        </span>
      </button>
      <button className="reload" onClick={importSave} title="Import PS5 save" aria-label="Import PS5 save">
        <RefreshCw size={17} />
      </button>
    </div>
  )
}
function Breakdown({ cats, done }: { cats: Category[]; done: Set<string> }) {
  return (
    <div className="breakdown">
      {cats.map((c) => (
        <div key={c.id}>
          <span>{c.name}</span>
          <span>
            {tally(c.ids, done)} / {c.ids.length}
          </span>
        </div>
      ))}
    </div>
  )
}

export function ReportDetails({ r, review }: { r: Report; review?: (p: Place) => void }) {
  const found = new Set(Object.keys(r.found))
  const duplicates = [...cardIds].filter((id) => (r.found[id]?.count ?? 0) > 1)
  const collectibleCats = [...categories.values()].filter(
    (c) => !['collectible_cards', 'waink_locations'].includes(c.group) && c.ids.some((id) => found.has(id)),
  )
  const watches = tally(categories.get('native_luxury_watches')!.ids, found)
  const count = [...found].filter((id) => byId.has(id)).length
  const scoop = categories.get('native_scoop_containers')!.ids.filter((id) => found.has(id))
  const inferred = scoop.filter((id) => r.found[id].detail?.includes('earlier slot')).length
  return (
    <>
      <div className="report-head">
        <div>
          <b>{pct(r.story)}</b>
          <small>Story</small>
        </div>
        <div>
          <b>{pct(r.overall)}</b>
          <small>Overall</small>
        </div>
        <div>
          <b>{count}</b>
          <small>Map ticks</small>
        </div>
        <div>
          <b>{found.size - count}</b>
          <small>Objectives</small>
        </div>
      </div>
      <div className="report-tables">
        <details>
          <summary>
            <LayerIcon group="collectible_cards" />
            Collectible cards{' '}
            <b>
              {r.cards} / {cardIds.size}
            </b>
            <ChevronRight />
          </summary>
          <p>
            {r.pickups} pickups · {r.cards} distinct · {r.held} in pockets
          </p>
          {duplicates.map((key) => (
            <p key={key}>
              {byId.get(key)?.[0].name} ×{r.found[key].count}
            </p>
          ))}
          <Breakdown cats={cards} done={found} />
        </details>
        <details>
          <summary>
            <LayerIcon group="waink_locations" />
            WAiNK locations{' '}
            <b>
              {r.waink} / {scanIds.size}
            </b>
            <ChevronRight />
          </summary>
          <Breakdown cats={scans} done={found} />
        </details>
        <details>
          <summary>
            <LayerIcon group="exploration" />
            Other progress <b>{count - r.cards - r.waink} ticks</b>
            <ChevronRight />
          </summary>
          <Breakdown cats={collectibleCats} done={found} />
          {r.delOcioCoins !== undefined && (
            <p>Del Ocio · {r.delOcioCoins}/10 doubloons in addition to the seven relic sets.</p>
          )}
          {r.meditations !== undefined && (
            <p>{r.meditations} meditation records. A spot can have a record for each character.</p>
          )}
        </details>
        {!!r.watchMatches?.length && (
          <details>
            <summary>
              <Watch size={17} />
              Watch matches to review<b>{r.watchMatches.length}</b>
              <ChevronRight />
            </summary>
            {r.watchMatches.map((m) => (
              <div key={m.id} className="review-item">
                <b>{byKey.get(m.id)!.name}</b>
                <p>
                  {m.reason} {savedAt(m.at)}
                </p>
                {review && (
                  <button className="text-action mint" onClick={() => review(byKey.get(m.id)!)}>
                    Review on map <ChevronRight size={14} />
                  </button>
                )}
              </div>
            ))}
          </details>
        )}
      </div>
      <div className="report-notes">
        <p>
          {r.pickups} card pickups · {r.cards} distinct cards · {r.waink} WAiNK locations
        </p>
        {duplicates.length > 0 && (
          <p>
            Duplicates share a tick.{' '}
            {duplicates
              .slice(0, 3)
              .map((id) => byId.get(id)?.[0].name + ' ×' + r.found[id].count)
              .join(', ')}
          </p>
        )}
        {r.watches !== undefined && r.watches > watches && (
          <p>
            {r.watches} of 34 watches collected. {watches} linked directly. Only confirmed locations are
            ticked automatically.
          </p>
        )}
        {scoop.length > 0 && (
          <p>
            {scoop.length} SCOOP containers linked.
            {inferred
              ? ' ' + inferred + ' positions recovered from matching object IDs in earlier slots.'
              : ''}{' '}
            These records do not establish that every item inside was taken.
          </p>
        )}
        {r.warnings.map((msg) => (
          <p className="warning" key={msg}>
            {msg}
          </p>
        ))}
      </div>
    </>
  )
}

function CompareSaves({ selected, others }: { selected: Report; others: Report[] }) {
  const [choice, setChoice] = useState(0)
  const [expanded, setExpanded] = useState(false)
  const older = others
    .filter((r) => r.timestamp && selected.timestamp && r.timestamp < selected.timestamp)
    .sort((a, b) => b.timestamp! - a.timestamp!)
  const base = older[choice]
  if (!base) return null
  const changes = compareReports(selected, base)
  const { cards, scans, additions, missing } = changes
  return (
    <div className="report-tables compare">
      <details>
        <summary>
          <History size={17} />
          Compare saves<b>{additions.length} new</b>
          <ChevronRight />
        </summary>
        <label>
          Compare {selected.name} with
          <select
            aria-label="Earlier save"
            value={choice}
            onChange={(e) => {
              setChoice(Number(e.target.value))
              setExpanded(false)
            }}
          >
            {older.map((entry, i) => (
              <option value={i} key={i}>
                {entry.name} · {savedAt(entry.timestamp)}
              </option>
            ))}
          </select>
        </label>
        <p className="comparison-counts">
          +{cards} cards · +{scans} WAiNK · +{additions.length - cards - scans} other
        </p>
        <p>
          {changes.compared.toLocaleString()} map entries readable in both.{' '}
          {missing.length > 0 ? missing.length + ' found only in the earlier save.' : ''}
        </p>
        <div className="breakdown">
          {additions.slice(0, expanded ? undefined : 6).map((id) => {
            const p = byId.get(id)![0]
            return (
              <div key={id}>
                <span>{p.name}</span>
                <span>{p.area}</span>
              </div>
            )
          })}
        </div>
        {additions.length > 6 && (
          <button className="text-action" onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Show fewer' : 'Show all ' + additions.length + ' additions'}
          </button>
        )}
      </details>
    </div>
  )
}

export function ImportDialog({
  batch,
  done,
  previous,
  apply,
  close,
}: {
  batch: ScanBatch
  done: Set<string>
  previous?: Report
  apply: (r: Report, method: Strategy) => void
  close: () => void
}) {
  const [index, setIndex] = useState(0)
  const [method, setMethod] = useState<Strategy>('merge')
  const r = batch.reports[index]
  const diff = preview(done, r, method)
  const showSlots = batch.reports.length > 1
  const comparison =
    previous && !batch.reports.some((s) => s.timestamp === previous.timestamp && s.name === previous.name)
      ? [...batch.reports, previous]
      : batch.reports
  return (
    <Dialog
      title={showSlots ? 'Choose a save' : 'Review progress'}
      kicker="PS5 save import"
      close={close}
      wide={showSlots}
    >
      <div className="dialog-body">
        <div className={'import-content ' + (showSlots ? 'multi' : '')}>
          {showSlots && (
            <div className="slotlist">
              <div className="section-label">
                <span>{batch.reports.length} saves</span>
                <span>Newest first</span>
              </div>
              <div className="slot-scroll">
                {batch.reports.map((s, i) => (
                  <button aria-pressed={index === i} key={i} onClick={() => setIndex(i)}>
                    <span className="slot-name">
                      <b>{s.name}</b>
                      {i === 0 && s.timestamp && <span className="newest">Newest</span>}
                      {index === i && <Check size={15} />}
                    </span>
                    <small>{savedAt(s.timestamp)}</small>
                    <small>
                      {pct(s.story)} story · {s.cards} cards · {s.waink} scans
                    </small>
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="report-column">
            <div className="picked">
              <div>
                <b>{r.name}</b> · {slotLabel(r.name)}
              </div>
              <small>{savedAt(r.timestamp)}</small>
              {batch.singleSlotZip && (
                <p className="explain">
                  One readable save in this ZIP. For every slot, choose{' '}
                  <strong>Decrypt all and export</strong> on the GTA VI game row in GarlicTransfer.
                </p>
              )}
            </div>
            <ReportDetails r={r} />
            <CompareSaves selected={r} others={comparison} key={index} />
            {previous?.timestamp && r.timestamp && previous.timestamp > r.timestamp ? (
              <p className="warning">This slot is older than your current save.</p>
            ) : null}
            <div className="option-row">
              <button aria-pressed={method === 'merge'} onClick={() => setMethod('merge')}>
                Add ticks only
              </button>
              <button aria-pressed={method === 'sync'} onClick={() => setMethod('sync')}>
                Sync with save
              </button>
            </div>
            <p className="explain">
              {method === 'merge'
                ? 'Keep existing progress and add new finds.'
                : 'Replace known progress, including manual ticks. Unmatched items and pins stay as they are.'}
            </p>
            <div className="delta">
              <b>+{diff.added} ticks</b>
              <span>−{diff.removed} ticks</span>
              <span>{diff.goals} objective changes</span>
            </div>
          </div>
        </div>
        {batch.skipped.map((msg, i) => (
          <p className="warning" key={i}>
            {msg}
          </p>
        ))}
      </div>
      <div className="dialog-foot">
        <small>
          <LockKeyhole size={13} /> Read locally
        </small>
        <button className="ghost" onClick={close}>
          Cancel
        </button>
        <button onClick={() => apply(r, method)} className="primary">
          Apply progress <ArrowRight size={15} />
        </button>
      </div>
    </Dialog>
  )
}

function RegionList({ regions, jump }: { regions: Record<string, boolean>; jump: (p: XY) => void }) {
  const [q, setQuery] = useState('')
  const entries = Object.entries(regions)
    .map(([key, seen]) => {
      const name = discoveries.regions[key]
      return { key, seen, name, area: districts.find((d) => d.name === name) }
    })
    .sort((a, b) => a.name.localeCompare(b.name))
  if (!entries.length) return <p className="save-hint">No region discovery records in this slot.</p>
  return (
    <div className="compendium">
      <h3>
        {entries.filter((r) => r.seen).length} / {entries.length} regions recorded
      </h3>
      <p>
        Checks reflect the game’s discovery flags. A visit may leave a region unchecked. Select a linked name
        to center the map.
      </p>
      <input
        type="search"
        aria-label="Filter regions"
        placeholder="Find a region"
        value={q}
        onChange={(e) => setQuery(e.target.value)}
      />
      {entries
        .filter((r) => r.name.toLowerCase().includes(q.toLowerCase()))
        .map(({ key, seen, name, area }) => (
          <button
            className="wild-row region-row"
            key={key}
            disabled={!area}
            onClick={() => area && jump(area)}
          >
            {seen ? (
              <Check className="mint" aria-label="Recorded" />
            ) : (
              <span className="ring" aria-label="Unrecorded" />
            )}
            <span className="truncate">{name}</span>
            {area && <ChevronRight size={14} />}
          </button>
        ))}
    </div>
  )
}

export function Progress({
  done,
  report,
  details,
  browse,
  select,
  load,
  onSpawns,
  onWild,
  pins,
  jump,
}: {
  done: Set<string>
  report?: Report
  details: () => void
  browse: (s: string) => void
  select: (p: Place) => void
  load: () => void
  onSpawns: (id: string) => void
  onWild: (key: string) => void
  pins: Place[]
  jump: (p: XY) => void
}) {
  const [section, setSection] = useState<'checklist' | 'vehicles' | 'animals' | 'regions'>('checklist')
  const [query, setQuery] = useState('')
  const recent = report
    ? Object.entries(report.found)
        .filter(([id, e]) => e.at && byId.has(id))
        .sort((a, b) => (b[1].at ?? 0) - (a[1].at ?? 0))
        .slice(0, 6)
    : []
  const items = [
    'collectible_cards',
    'waink_locations',
    'exploration',
    'stunts',
    'sports',
    'activities',
    'illegal_operations',
    'racing',
    'robberies',
  ]
  const compendium = section === 'checklist' || section === 'regions' ? undefined : section
  return (
    <>
      <div className="section-label">
        <span>Your progress</span>
        {report && (
          <button className="simple" onClick={details}>
            Save report <ChevronRight size={15} />
          </button>
        )}
      </div>
      {report && (
        <div className="submodes progress-kind">
          {(['checklist', 'vehicles', 'animals', 'regions'] as const).map((key) => (
            <button
              key={key}
              onClick={() => {
                setSection(key)
                setQuery('')
              }}
              aria-pressed={section === key}
            >
              {key[0].toUpperCase() + key.slice(1)}
            </button>
          ))}
        </div>
      )}
      {report && section === 'regions' ? (
        <RegionList regions={report.regions ?? {}} jump={jump} />
      ) : report && compendium ? (
        <div className="compendium">
          <h3>
            {report[compendium].length} {compendium === 'vehicles' ? 'vehicle' : 'animal'} entries
          </h3>
          <p>
            {compendium === 'vehicles'
              ? (report.vehicleCount ?? '—') + ' base vehicles'
              : (report.animalCount ?? '—') + ' studied animals'}{' '}
            on the game counter. Select a linked entry to see possible spawns. Discoveries don’t identify an
            exact spot.
          </p>
          <input
            type="search"
            placeholder="Find a discovery"
            aria-label="Find a discovery"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {report[compendium]
            .map((id) => {
              const fallback = discoveries.labels[id]
              const [label, key] = discoveries[compendium][id] ?? [
                !fallback
                  ? 'Unidentified · ' + id
                  : fallback === 'Unique kit'
                    ? 'Unique kit · ' + id
                    : fallback,
                null,
              ]
              return { id, label, key }
            })
            .sort((a, b) => a.label.localeCompare(b.label))
            .filter((x) => x.label.toLowerCase().includes(query.toLowerCase()))
            .map((item) => (
              <button
                className="wild-row"
                key={item.id}
                disabled={!item.key}
                onClick={() =>
                  item.key && (compendium === 'vehicles' ? onSpawns(item.key) : onWild(item.key))
                }
              >
                <span className="truncate">{item.label}</span>
                {item.key && <ChevronRight size={14} />}
              </button>
            ))}
        </div>
      ) : (
        <>
          {!report && (
            <button className="text-action" onClick={load}>
              <Import size={15} /> Import your latest PS5 save
            </button>
          )}
          {report && (
            <p className="save-hint">
              {slotLabel(report.name)} · {savedAt(report.timestamp)}
            </p>
          )}
          {items.map((group) => {
            const cats = Array.from(categories.values()).filter((c) => c.group === group)
            const total = cats.reduce((sum, c) => sum + c.ids.length, 0),
              count = cats.reduce((sum, c) => sum + tally(c.ids, done), 0)
            return (
              <button className="progress-row" key={group} onClick={() => browse(group)}>
                <LayerIcon group={group} size={20} />
                <span>
                  <strong>
                    {sectionTitle(group)}
                    <small>
                      {count} / {total}
                    </small>
                  </strong>
                  <span className="meter">
                    <span style={{ width: (count / total) * 100 + '%', background: groupStyle(group)[1] }} />
                  </span>
                </span>
                <ChevronRight size={15} />
              </button>
            )
          })}
          <p className="save-hint">Counts reflect distinct map entries. Some are manual only.</p>
          {!!report?.watchMatches?.length && (
            <>
              <div className="section-label">Possible watch matches</div>
              <p className="save-hint">Select a watch to review the evidence and mark it yourself.</p>
              {report.watchMatches.map((m) => (
                <PlaceLine key={m.id} p={byKey.get(m.id)!} done={done} onSelect={select} />
              ))}
            </>
          )}
          {!!pins.length && (
            <>
              <div className="section-label">My pins</div>
              {pins.map((p) => (
                <PlaceLine key={p.key} p={p} done={done} onSelect={select} />
              ))}
            </>
          )}
          {!!recent.length && (
            <>
              <div className="section-label">Recent finds in save</div>
              {recent.map(([id]) => (
                <PlaceLine p={byId.get(id)![0]} key={id} done={done} onSelect={select} />
              ))}
            </>
          )}
        </>
      )}
    </>
  )
}
