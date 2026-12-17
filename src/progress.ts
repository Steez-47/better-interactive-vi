import {
  byId,
  byKey,
  cards,
  categories,
  discoveries,
  links,
  scans,
  taskOwners,
  type Place,
  type XY,
} from './catalog'
import type { Report } from './save/scan'
import type { Style } from './map/tiles'

export type Mode = 'all' | 'remaining' | 'found'
export type Pin = XY & { key: string; name: string; note: string }
export type Profile = {
  version: 1
  ticks: string[]
  active: string[]
  pins: Pin[]
  route: string[]
  report?: Report
  labels: boolean
  basemap: Style
  mode: Mode
  startAtSave: boolean
}
export const defaultLayers = [...cards, ...scans].map((c) => c.id)
export const initialProfile = (report?: Report): Profile => ({
  version: 1,
  ticks: report ? Object.keys(report.found) : [],
  active: defaultLayers,
  pins: [],
  route: [],
  report,
  labels: true,
  basemap: 'night',
  mode: 'all',
  startAtSave: true,
})
// Rebuilding the private HTML can identify a newer slot, or teach the
// scanner about an additional collection in the same slot. Keep deliberate
// checklist edits, pins and routes, including an explicit reset.
export function withSeed(current: Profile, seed?: Report): Profile {
  const prior = current.report
  if (!seed || !prior || !seed.timestamp || (prior.timestamp ?? 0) > seed.timestamp) return current
  const same = seed.timestamp === prior.timestamp
  if (same && (prior.name !== seed.name || prior.covered.length > seed.covered.length)) return current
  const ticks = new Set(current.ticks)
  for (const id of seed.covered) {
    const before = Object.hasOwn(prior.found, id),
      after = Object.hasOwn(seed.found, id)
    if (before !== ticks.has(id)) continue
    if (after) ticks.add(id)
    else if (!same) ticks.delete(id)
  }
  return { ...current, report: seed, ticks: [...ticks] }
}

export function mapPin(pin: Pin): Place {
  return { ...pin, id: pin.key, z: 0, cat: 'personal', area: 'Personal pin', hint: pin.note }
}
export function taskList(p: Place): [string, string][] {
  const labels: Record<string, string> = {
    cashRegisters: 'Cash registers',
    cashDrawers: 'Cash drawers',
    safes: 'Safes',
    vaults: 'Vaults',
  }
  return p.tasks ?? (links.robberyTargets[p.key] ?? []).map((goal) => [p.key + '.' + goal, labels[goal]])
}
export function matchesMode(mode: Mode, checked: boolean) {
  return mode === 'all' || (mode === 'found') === checked
}

export type Strategy = 'merge' | 'sync'
export function preview(current: ReadonlySet<string>, report: Report, strategy: Strategy) {
  const next = new Set(current)
  let added = 0,
    removed = 0,
    goals = 0
  for (const key of report.covered) {
    if (Object.hasOwn(report.found, key) && !next.has(key)) {
      next.add(key)
      if (key.startsWith('task.')) goals++
      else added++
    } else if (strategy === 'sync' && !Object.hasOwn(report.found, key) && next.delete(key)) {
      if (!key.startsWith('task.')) removed++
      else goals++
    }
  }
  return { next, added, removed, goals }
}

const validTasks = new Set([
  ...taskOwners.keys(),
  ...Object.entries(links.robberyTargets).flatMap(([key, ts]) => ts.map((t) => key + '.' + t)),
])
const validId = (key: unknown): key is string =>
  typeof key === 'string' && (byId.has(key) || (key.startsWith('task.') && validTasks.has(key.slice(5))))
const bad = () => {
  throw new Error('Invalid Leonida Atlas backup. No data was changed.')
}
function validPoint(p: XY) {
  return (
    !!p &&
    Number.isFinite(p.x) &&
    Number.isFinite(p.y) &&
    p.x >= -15872 &&
    p.x <= 8704 &&
    p.y >= -11264 &&
    p.y <= 13312
  )
}
function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((x) => typeof x === 'string')
}
// Backup validation also applies to the data restored from localStorage.
export function parseProfile(text: string): Profile {
  let p: Profile
  try {
    p = JSON.parse(text)
  } catch {
    return bad()
  }
  if (
    !p ||
    p.version !== 1 ||
    !strings(p.ticks) ||
    !strings(p.active) ||
    !Array.isArray(p.pins) ||
    !strings(p.route)
  )
    return bad()
  if (
    !p.pins.every(
      (pin) =>
        validPoint(pin) &&
        typeof pin.name === 'string' &&
        typeof pin.note === 'string' &&
        typeof pin.key === 'string' &&
        /^pin\.[\w-]+$/.test(pin.key),
    )
  )
    return bad()
  const pinKeys = new Set(p.pins.map((pin) => pin.key))
  if (
    p.route.length > 35 ||
    new Set(p.route).size !== p.route.length ||
    new Set(p.ticks).size !== p.ticks.length ||
    new Set(p.active).size !== p.active.length
  )
    return bad()
  if (
    pinKeys.size !== p.pins.length ||
    !p.ticks.every((k) => validId(k) || pinKeys.has(k)) ||
    !p.active.every((k) => categories.has(k)) ||
    !p.route.every((k) => byKey.has(k) || pinKeys.has(k))
  )
    return bad()
  if (
    !['all', 'remaining', 'found'].includes(p.mode) ||
    !['day', 'night', 'roads'].includes(p.basemap) ||
    typeof p.labels !== 'boolean' ||
    typeof p.startAtSave !== 'boolean'
  )
    return bad()
  const r = p.report
  if (r !== undefined) {
    if (
      !r ||
      typeof r.name !== 'string' ||
      !strings(r.covered) ||
      !r.covered.every(validId) ||
      !r.found ||
      typeof r.found !== 'object' ||
      Array.isArray(r.found) ||
      !strings(r.warnings) ||
      !strings(r.animals) ||
      !strings(r.vehicles) ||
      (r.position && !validPoint(r.position))
    )
      return bad()
    if ([...r.animals, ...r.vehicles].some((id) => !/^[a-f0-9]{8}$/.test(id))) return bad()
    const coverage = new Set(r.covered)
    if (
      ![r.cards, r.pickups, r.held, r.waink].every((v) => Number.isSafeInteger(v) && v >= 0) ||
      ![
        r.timestamp,
        r.story,
        r.overall,
        r.vehicleCount,
        r.animalCount,
        r.watches,
        r.meditations,
        r.delOcioCoins,
        r.cardStat,
        r.wainkStat,
      ].every((v) => v === undefined || Number.isFinite(v))
    )
      return bad()
    if (
      r.regions !== undefined &&
      (!r.regions ||
        Array.isArray(r.regions) ||
        typeof r.regions !== 'object' ||
        Object.entries(r.regions).some(
          ([k, v]) => !Object.hasOwn(discoveries.regions, k) || typeof v !== 'boolean',
        ))
    )
      return bad()
    if (
      r.watchMatches !== undefined &&
      (!Array.isArray(r.watchMatches) ||
        !r.watchMatches.every(
          (m) =>
            m &&
            byKey.get(m.id)?.cat === 'native_luxury_watches' &&
            typeof m.reason === 'string' &&
            (m.at === undefined || Number.isFinite(m.at)),
        ))
    )
      return bad()
    for (const [key, ev] of Object.entries(r.found)) {
      if (
        !coverage.has(key) ||
        !validId(key) ||
        !ev ||
        !['collection', 'pocket', 'activity', 'container', 'set', 'objective'].includes(ev.source) ||
        (ev.detail !== undefined && typeof ev.detail !== 'string') ||
        ![ev.at, ev.lucia, ev.jason, ev.count, ev.turnedIn].every(
          (v) => v === undefined || Number.isFinite(v),
        )
      )
        return bad()
    }
  }
  return p
}
export function downloadBackup(profile: Profile) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'leonida-backup-' + new Date().toISOString().slice(0, 10) + '.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
