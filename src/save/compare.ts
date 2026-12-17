import { byId, cardIds, scanIds } from '../catalog'
import type { Report } from './scan'

// Both snapshots have to say something about an item. Older persistence
// records dropping out of the save do not imply a lost collectible.
export function compareReports(now: Report, before: Report) {
  const baseline = new Set(before.covered)
  const comparable = now.covered.filter((id) => baseline.has(id) && byId.has(id))
  const additions = comparable.filter((k) => now.found[k] && !before.found[k])
  additions.sort((a, b) => (now.found[b].at ?? 0) - (now.found[a].at ?? 0))
  const missing = comparable.filter((k) => before.found[k] && !now.found[k])
  return {
    additions,
    missing,
    cards: additions.filter((k) => cardIds.has(k)).length,
    scans: additions.filter((k) => scanIds.has(k)).length,
    compared: comparable.length,
  }
}
