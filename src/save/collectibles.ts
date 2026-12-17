import { watchMatches, type WatchMatch } from './watches'
import { cardIds, discoveries as catalog, itemId, links, scanIds, tally, type XYZ } from '../catalog'
import { arr, assert, hash, num, obj, records, type Blocks, type Obj, type Stat } from './jsav'

export type Evidence = {
  source: 'collection' | 'pocket' | 'set' | 'activity' | 'container' | 'objective'
  count?: number
  at?: number
  lucia?: number
  jason?: number
  turnedIn?: number
  detail?: string
}
export type Report = {
  name: string
  timestamp?: number
  story?: number
  overall?: number
  position?: XYZ
  found: Record<string, Evidence>
  covered: string[]
  warnings: string[]
  cards: number
  pickups: number
  held: number
  waink: number
  watches?: number
  watchMatches?: WatchMatch[]
  cardStat?: number
  wainkStat?: number
  animals: string[]
  vehicles: string[]
  animalCount?: number
  vehicleCount?: number
  meditations?: number
  delOcioCoins?: number
  regions?: Record<string, boolean>
}
export type Mark = (id: string, status: boolean | undefined, info?: Evidence) => void
type Collectible = {
  found: boolean
  at?: number
  count: number
  turnedIn: number
  lucia?: number
  jason?: number
}

function inventory(block: Obj) {
  const items = new Map<string, Collectible>()
  for (const section of [block.$0xbc515b02, block.$0xa474d047]) {
    if (!section) continue
    const table = obj(section)
    const ids = arr(table.$0x2c99b768)
    const states = arr(table.$0xcab27d5f)
    const dates = arr(table.$0xa7cc5745)
    const counts = arr(table.$0x69e24cfe)
    const traded = arr(table.$0x9607f9af)
    assert(
      ids.length === states.length &&
        [dates, counts, traded].every((a) => !a.length || a.length === ids.length),
      'Mismatched collectible IDs and progress. No changes applied.',
    )
    for (let i = 0; i < ids.length; i++) {
      const id = hash(ids[i])
      const flags = num(states[i])
      const copies = counts.length ? num(counts[i]) : 0
      const turnedIn = traded.length ? num(traded[i]) : 0
      assert(
        id &&
          flags !== undefined &&
          Number.isInteger(flags) &&
          flags >= 0 &&
          flags <= 255 &&
          copies !== undefined &&
          Number.isSafeInteger(copies) &&
          copies >= 0 &&
          turnedIn !== undefined &&
          Number.isSafeInteger(turnedIn) &&
          turnedIn >= 0,
        'Invalid collectible record. No changes applied.',
      )
      const prev = items.get(id)
      // Bit 0 survives turn-in. A count may be the only surviving signal.
      // A timestamp on its own is not proof. The save can repeat a key.
      const found = !!(flags & 1) || copies > 0 || turnedIn > 0 || !!prev?.found
      const timestamp = Math.max(num(dates[i]) ?? 0, prev?.at ?? 0)
      items.set(id, {
        found,
        count: Math.max(found ? 1 : 0, copies, turnedIn, prev?.count ?? 0),
        turnedIn: Math.max(turnedIn, prev?.turnedIn ?? 0),
        at: timestamp > 1_000_000_000 && timestamp < 10_000_000_000 ? timestamp : undefined,
      })
    }
  }
  return items
}

// Only the protagonists' active pocket rows count. The unlock catalog already
// contains card item IDs the player has never picked up.
function readPockets(block: Obj, items: Map<string, Collectible>) {
  const held = new Map<string, { lucia: number; jason: number }>()
  for (const row of records(block.$0x789bdd41)) {
    const owner = hash(row.$0x3e226822)
    if (owner !== 'c0000002' && owner !== 'c0000003') continue
    const pocket = obj(row.$0xfc8f2620)
    const ids = arr(pocket.$0xbe8e255c),
      qty = arr(pocket.$0xe3fead7a),
      slots = arr(pocket.$0x12ae4287)
    assert(
      ids.length === qty.length && (!slots.length || slots.length === ids.length),
      'Incomplete inventory rows.',
    )
    for (let i = 0; i < ids.length; i++) {
      const id = links.pocketCards[hash(ids[i]) ?? '']
      if (!id || (slots.length && hash(slots[i]) !== 'dfb35a06')) continue
      const n = num(qty[i])
      if (!n || !Number.isSafeInteger(n) || n < 1) continue
      const value = held.get(id) ?? { lucia: 0, jason: 0 }
      value[owner === 'c0000002' ? 'lucia' : 'jason'] += n
      held.set(id, value)
    }
  }
  const recovered = new Set<string>()
  for (const [id, amounts] of held) {
    const row = items.get(id)
    if (!row?.found) recovered.add(id)
    items.set(id, {
      found: true,
      ...amounts,
      at: row?.at,
      turnedIn: row?.turnedIn ?? 0,
      count: Math.max(row?.count ?? 0, amounts.jason + amounts.lucia),
    })
  }
  return recovered
}

function discoveries(block: Obj, kind: number) {
  const result = new Set<string>()
  for (const entry of records(block.$0x1b02caf4)) {
    if (entry.$0x53786a88 !== kind) continue
    const ids = arr(entry.$0x872289a1),
      flags = arr(entry.$0x4b621302)
    for (let i = 0; i < ids.length; i++) {
      const h = hash(ids[i])
      if (h && (num(flags[i]) ?? 0) & 1) result.add(h)
    }
  }
  return [...result]
}

export function coordinates(val: unknown): XYZ | undefined {
  const obj3 = obj(val)
  const x = num(obj3.$x),
    y = num(obj3.$y),
    z = num(obj3.$z)
  if (
    x === undefined ||
    y === undefined ||
    z === undefined ||
    x < -15872 ||
    x > 8704 ||
    y < -11264 ||
    y > 13312
  )
    return
  return { x, y, z }
}

export function collectionReport(name: string, blocks: Blocks, stat: Stat) {
  const items = inventory(blocks.get('e4fcc5fa') ?? {})
  const recovered = readPockets(blocks.get('d3f59a5e') ?? {}, items)
  const location = obj(blocks.get('ec2a7ce9')?.$0xdee94c27)
  const timestamp = num(location.$0xebeb1c7f)
  const position = coordinates(location.$0x2118c848)
  const found: Report['found'] = {}
  const covered = new Set<string>()
  const mark: Mark = (key, status, evidence = { source: 'activity' }) => {
    if (status === undefined) return
    covered.add(key)
    if (status) found[key] = evidence
  }
  const warnings: string[] = []
  let pickups = 0,
    held = 0
  for (const mapping of Object.values(links.inventory)) {
    for (const key of new Set(Object.values(mapping))) {
      const row = items.get(key)
      if (!row) continue
      const id = itemId(key)
      mark(id, row.found, {
        source: recovered.has(key) ? 'pocket' : 'collection',
        at: row.at,
        count: row.count,
        turnedIn: row.turnedIn || undefined,
        lucia: row.lucia || undefined,
        jason: row.jason || undefined,
      })
      if (cardIds.has(id)) {
        pickups += row.count
        held += (row.lucia ?? 0) + (row.jason ?? 0)
      }
    }
  }
  for (const [name, keys] of Object.entries(links.treasures)) {
    if (keys.every((k) => items.has(k)))
      mark(
        name,
        keys.every((k) => items.get(k)?.found),
        { source: 'set', detail: 'All ' + keys.length + ' relics recorded' },
      )
  }
  // The eighth dive site uses four stacks of coins, not one flag per
  // relic. The wreck discovery alone is independent of the dig progress.
  const digs = links.delOcioCoins.map((key) => items.get(key))
  let delOcioCoins: number | undefined
  if (digs.every((dig) => dig !== undefined)) {
    const total = digs.reduce((sum, dig) => sum + dig.count, 0)
    if (total <= 10) {
      delOcioCoins = total
      const complete = total === 10
      mark('kenton_treasure_nuestra_senora_del_ocio', complete, {
        source: 'set',
        detail: 'Del Ocio · 10 of 10 doubloons across ' + digs.filter((d) => d.found).length + ' digs',
        at: Math.max(...digs.map((d) => d.at ?? 0)) || undefined,
      })
    } else warnings.push('Unexpected Del Ocio coin count. Check the dive site manually.')
  }
  const regions: Record<string, boolean> = {}
  for (const key of Object.keys(catalog.regions)) {
    const discovered = stat('0f4a0603', key)
    if (discovered !== undefined) regions[key] = discovered > 0
  }
  for (const [task, key] of Object.entries(links.wymanCars))
    mark('task.' + task, items.get(key)?.found, { source: 'objective' })
  const done = new Set(Object.keys(found))
  const cards = tally(cardIds, done),
    waink = tally(scanIds, done)
  const cardStat = stat('845acae3', '17f10552'),
    wainkStat = stat('d3526971', '3854e2d1')
  const watchCount = links.watches.every((k) => items.has(k))
    ? links.watches.filter((k) => items.get(k)?.found).length
    : undefined
  const missingCards = cardIds.size - tally(cardIds, covered),
    missingScans = scanIds.size - tally(scanIds, covered)
  if (missingCards || missingScans)
    warnings.push(
      'No entry for ' +
        missingCards +
        ' cards and ' +
        missingScans +
        ' WAiNK locations. Existing ticks for those items will be kept.',
    )
  if (recovered.size) warnings.push(recovered.size + ' card IDs were recovered from the characters’ pockets.')
  if (cardStat !== undefined && cardStat !== pickups)
    warnings.push(
      'The game reports ' + cardStat + ' card pickups. Only ' + pickups + ' could be tied to specific cards.',
    )
  // WAiNK is stored as progress toward a 100-location target and can cap at 100.
  if (
    wainkStat !== undefined &&
    Math.abs(wainkStat - Math.min(100, waink)) > 0.01 &&
    Math.abs(wainkStat - waink) > 0.01
  )
    warnings.push(
      'The WAiNK counter reads ' + Number(wainkStat.toFixed(2)) + '. Only confirmed locations are marked.',
    )
  const compendium = blocks.get('dbf71c51') ?? {}
  const report: Report = {
    name,
    found,
    covered: [],
    warnings,
    cards,
    pickups,
    held,
    waink,
    watches: watchCount,
    delOcioCoins,
    regions,
    watchMatches: watchMatches(blocks.get('d3f59a5e') ?? {}, items),
    cardStat,
    wainkStat,
    position,
    timestamp: timestamp && timestamp >= 1_000_000_000 && timestamp < 10_000_000_000 ? timestamp : undefined,
    story: stat('d3526971', 'ae6e9c22'),
    overall: stat('d3526971'),
    animals: discoveries(compendium, 1),
    vehicles: discoveries(compendium, 3),
    animalCount: stat('7afe7032', '4fa68fa3'),
    vehicleCount: stat('7afe7032', '2b12592f'),
    meditations: stat('e07dddc2'),
  }
  return { report, mark, covered, items }
}
