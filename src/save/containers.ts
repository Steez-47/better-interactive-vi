import { categories, links, sqDist } from '../catalog'
import { arr, hash, isObj, list, num, obj, raw, records, type Blocks } from './jsav'
import { coordinates, type Mark } from './collectibles'

const points = categories.get('native_scoop_containers')!.points
const NONE = 65535
type Container = {
  identity?: string
  at?: string
  layout: string
  opened: boolean
  looted: boolean
  retired: boolean
  hasPosition: boolean
}
type Index = Map<string, string | null>

export function containerRecords(blocks: Blocks): Container[] {
  const world = blocks.get('765fb4e3')
  const high = hash(world?.$0x0cce030c),
    low = hash(world?.$0xdda9b934)
  const data = blocks.get('5399d3f4')
  const contents = list(data?.$0xed72c8f1),
    locations = list(data?.$0x1abb83d2),
    bones = list(data?.$0x96fbfaaf)
  const result: Container[] = []
  for (const row of records(data?.$0xf4d28191)) {
    const index = num(row.$0xc70b07dd)
    if (index === undefined || index === NONE || !isObj(contents[index])) continue
    const loot = obj(contents[index])
    const layout = hash(loot.$0x7efea5a0)
    if (!layout) continue
    const pos = coordinates(obj(locations[num(row.$0xfdc448ec) ?? NONE]).$0x0c928991)
    // A layout can occur at unrelated objects. Only accept one exact 3D match
    // (rounded map data has centimetre precision), never the nearest container.
    const matched = pos ? points.filter((p) => sqDist(p, pos) + (p.z - pos.z) ** 2 < 0.05 ** 2) : []
    const at = matched.length === 1 ? matched[0].id : undefined
    const guid = raw(row.$0xd8cbe729)
    const identity =
      high &&
      low &&
      high + low !== '0000000000000000' &&
      typeof guid === 'string' &&
      /^-?[1-9]\d{0,19}$/.test(guid)
        ? [high, low, guid, layout].join('.')
        : undefined
    const seen = new Set<number>()
    let i = num(row.$0xe3c18ce6) ?? NONE,
      opened = false
    while (i !== NONE && isObj(bones[i]) && !seen.has(i)) {
      seen.add(i)
      const bone = obj(bones[i]),
        part = hash(bone.$0x410c5e08),
        ratio = num(bone.$0x38a05778)
      // Some closed or removed lids have FLT_MAX as a sentinel instead.
      if (
        ratio !== undefined &&
        ratio > 0 &&
        ratio <= 1 &&
        (part === '442eaf97' || part === '72a40c6d' || part === '2454c1f5')
      )
        opened = true
      i = num(bone.$0xc79e0379) ?? NONE
    }
    const masks = arr(loot.$0xc846ab4d).map(hash)
    const looted = masks.some((v) => v !== undefined && v !== '00000000')
    const retired = looted && masks.every((m) => m === 'ffffffff')
    result.push({ identity, at, layout, opened, looted, retired, hasPosition: !!pos })
  }
  return result
}

// History contains no completion flags. Older saves can supply missing
// coordinates only for the exact same campaign, 64-bit object ID and layout.
export function rememberPositions(index: Index, containers: Container[]) {
  for (const { at, identity, hasPosition } of containers) {
    if (!identity || !hasPosition) continue
    const previous = index.get(identity)
    index.set(identity, at && (previous === undefined || previous === at) ? at : null)
  }
}
export function markContainers(containers: Container[], history: Index, mark: Mark) {
  for (const c of containers) {
    if (!c.opened && !c.looted) continue
    const historical = c.identity ? history.get(c.identity) : undefined
    if (c.hasPosition && !c.at) continue
    if (!c.at && historical === null) continue
    const id = c.at || historical || links.scoopContainers[c.layout]?.[0]
    if (!id) continue
    const detail =
      (c.opened ? 'Opened' : c.retired ? 'Persistent container record' : 'Loot recorded') +
      ' · ' +
      (c.at
        ? 'Exact position'
        : historical
          ? 'Position from matching object in an earlier slot'
          : 'Linked container layout')
    // Containers can expire from persistence. Absence should never unmark a pin.
    mark(id, true, { source: 'container', detail })
  }
}
