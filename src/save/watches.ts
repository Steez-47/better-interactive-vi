import { byKey, links } from '../catalog'
import { arr, hash, num, obj, records, type Obj } from './jsav'

export type WatchMatch = { id: string; reason: string; at?: number }

// These collectibles do not have a direct link in the map index. Each rule
// needs a specific Novak collection record AND its matching wardrobe variant.
// Evidence for the association is indirect, so offer a review, never a tick.
const candidates = [
  {
    key: 'watch_novak_laurent_argonaut_steel',
    pickup: '6b28682f',
    garment: '4314ca46',
    owner: 'c0000003',
    reason:
      'The save records Novak 001 and an Argonaut variant in Jason’s wardrobe. Check the Clovis Way pickup in Capri.',
  },
  {
    key: 'watch_novak_laurent_haute_grandeur_gene',
    pickup: '4798a110',
    garment: '1faa9401',
    owner: 'c0000002',
    reason:
      'The save records Novak 003 and a red Haute Grandeur in Lucia’s wardrobe. Check the pickup from Gene’s encounter.',
  },
]

export function watchMatches(block: Obj, items: Map<string, { found: boolean; at?: number }>): WatchMatch[] {
  const worn = new Set<string>()
  for (const row of records(block.$0x789bdd41)) {
    const owner = hash(row.$0x3e226822)
    const wardrobe = obj(row.$0x9098d12e)
    const ids = arr(wardrobe.$0xbe8e255c),
      qty = arr(wardrobe.$0xe3fead7a),
      slots = arr(wardrobe.$0x12ae4287)
    if (!owner || ids.length !== qty.length || slots.length !== ids.length) continue
    for (let i = 0; i < ids.length; i++)
      if (hash(slots[i]) === '01add2ee' && (num(qty[i]) ?? 0) > 0) worn.add(owner + hash(ids[i]))
  }
  const matches: WatchMatch[] = []
  const direct = links.inventory.native_luxury_watches
  for (const { key, pickup, garment, owner, reason } of candidates) {
    if (!byKey.has(key) || direct[key] || Object.values(direct).includes(pickup)) continue
    const entry = items.get(pickup)
    if (entry?.found && worn.has(owner + garment)) matches.push({ id: key, at: entry.at, reason })
  }
  return matches
}
