import locations from '../data/locations.json' with { type: 'json' }
import areas from '../data/districts.json' with { type: 'json' }
import groupNames from '../data/groups.json' with { type: 'json' }
import discovery from '../data/discoveries.json' with { type: 'json' }
import refs from '../data/links.json' with { type: 'json' }

import { sqDist, type XY } from './map/geometry'
export { sqDist, type XY } from './map/geometry'
export type XYZ = XY & { z: number }
type Index<T = string> = Record<string, T>
type RawDetails = {
  label?: string
  menuName?: string
  hint?: string
  code?: string
  images?: string[]
  tasks?: [string, string][]
}
type RawCategory = {
  group: string
  name: string
  description?: string
  points: [string, number, number, number, RawDetails?][]
}
export type Place = XYZ &
  RawDetails & {
    key: string
    id: string
    cat: string
    name: string
    area: string
  }
export type Category = {
  id: string
  group: string
  name: string
  description?: string
  points: Place[]
  ids: string[]
}

export const links = refs as unknown as {
  inventory: Index<Index>
  pocketCards: Index
  treasures: Index<string[]>
  watches: string[]
  delOcioCoins: string[]
  stunts: Index
  hoops: Index
  meditations: Index<string[]>
  racingTrials: Index
  poolTables: Index
  operations: Index
  robberies: Index
  robberyTargets: Index<string[]>
  rangeLevels: Index
  scoopContainers: Index<[string, 'doors' | 'lid']>
  drones: Index<[string, string, string, string][]>
  wymanCars: Index
  raceSeries: Index<{ id: string; total: number; markerKeys: string[]; checklistKeys: string[] }>
}
export const discoveries = discovery as unknown as {
  vehicles: Index<[string, string | null]>
  animals: Index<[string, string | null]>
  species: Index
  labels: Index
  regions: Index
}

export const districts = areas
export const groups: Index = groupNames
export const categories = new Map<string, Category>()
export const byGroup = new Map<string, Category[]>()
export const byKey = new Map<string, Place>()
export const byId = new Map<string, Place[]>()
export const places: Place[] = []
export const taskOwners = new Map<string, Place>()
export function district(at: XY) {
  let best = Infinity,
    name = 'Leonida'
  for (const area of districts) {
    const distance = sqDist(area, at)
    if (distance < best) {
      best = distance
      name = area.name
    }
  }
  return name
}

// These groups can use different player names on the physical card and in
// Collections. The pickup key stays authoritative. Never guess a menu colour.
// See https://github.com/NotHGM/save-garage/issues/403
const collectionAliases: Record<string, string> = {
  card_jack_of_hearts_kelly_: 'Zaria “RI RI” Luckett',
  card_nine1nine_serena_: 'Meghan',
  card_ed_comics_side_effect_: 'Right Wing',
}

export const itemId = (hash: string) => 'item.' + hash

for (const [cat, item] of Object.entries(locations as unknown as Index<RawCategory>)) {
  const { name, description, group } = item
  const points = item.points.map(([key, x, y, z, detail]) => {
    const token = links.inventory[cat]?.[key]
    // Multiple pickup spots can award the exact same card, book, watch or relic.
    // Each spot keeps its own position, hints and photo, sharing one progress ID.
    const id = token ? itemId(token) : key
    const point: Place = {
      key,
      cat,
      x,
      y,
      z,
      id,
      area: district({ x, y }),
      name: detail?.label || name,
      ...detail,
    }
    if (group === 'collectible_cards') {
      const alias = Object.keys(collectionAliases).find((prefix) => key.startsWith(prefix))
      if (alias) point.menuName = collectionAliases[alias]
    }
    byKey.set(key, point)
    const copies = byId.get(id)
    if (copies) copies.push(point)
    else byId.set(id, [point])
    for (const [task] of detail?.tasks ?? []) taskOwners.set(task, point)
    places.push(point)
    return point
  })
  const category = { id: cat, name, group, description, points, ids: [...new Set(points.map((p) => p.id))] }
  categories.set(cat, category)
  if (!byGroup.has(group)) byGroup.set(group, [])
  byGroup.get(group)!.push(category)
}

export const cards = byGroup.get('collectible_cards')!
export const scans = byGroup.get('waink_locations')!
export const cardIds = new Set(cards.flatMap((c) => c.ids))
export const scanIds = new Set(scans.flatMap((c) => c.ids))
export function tally(ids: Iterable<string>, done: ReadonlySet<string>) {
  let result = 0
  for (const id of ids) if (done.has(id)) result++
  return result
}
