import { byKey, links } from '../catalog'
import { hash, num, records, ZERO, type Obj, type Stat } from './jsav'
import { type Mark } from './collectibles'

const positive = (n?: number) => (n === undefined ? undefined : n > 0)
const complete = (n?: number) => (n === undefined ? undefined : (n & 1) !== 0)

export function readActivities(stat: Stat, discovery: Obj, mark: Mark) {
  const task = (key: string, value: boolean | undefined) =>
    mark('task.' + key, value, { source: 'objective' })
  for (const [key, ref] of Object.entries(links.stunts)) {
    const state = stat('9164bfef', ref)
    const count = stat('6f7f6305', ref)
    const done =
      complete(state) || positive(count) || (state !== undefined || count !== undefined ? false : undefined)
    mark(key, done, { source: 'activity', detail: 'Stunt completed' })
    if (state !== undefined) for (const [id] of byKey.get(key)?.tasks ?? []) task(id, !!(state & 2))
  }
  for (const [key, refs] of Object.entries(links.meditations)) {
    const visits = refs.map((ref) => stat('a74bee3d', ref))
    const yes = visits.filter(Boolean).length
    if (yes || visits.every((n) => n !== undefined))
      mark(key, yes > 0, { source: 'activity', detail: yes + ' of ' + refs.length + ' meditation records' })
  }
  for (const [key, ref] of Object.entries(links.hoops))
    mark(key, positive(stat('41f14d28', ref)), { source: 'activity', detail: 'Basket scored' })
  for (const [key, ref] of Object.entries(links.poolTables)) mark(key, positive(stat('fcc85334', ref)))
  for (const [key, ref] of Object.entries(links.operations))
    mark(key, positive(stat('7b9f9321', ZERO, ref)), { source: 'activity', detail: 'Operation cleared' })
  for (const [key, ref] of Object.entries(links.racingTrials)) mark(key, positive(stat('88b7a27f', ref)))
  for (const [key, courses] of Object.entries(links.drones)) {
    const states = courses.map(([owner, ref, id, par]) => {
      const state = stat('9164bfef', ref, owner)
      if (state !== undefined) {
        task(id, complete(state))
        task(par, !!(state & 2))
      }
      return state
    })
    if (states.every((v) => v !== undefined)) mark(key, states.every(complete))
  }
  const rangeMedals = new Map<string, boolean[]>()
  for (const [id, ref] of Object.entries(links.rangeLevels)) {
    const [scope, level] = ref.split('/')
    const earned = positive(stat('88b7a27f', level, scope))
    task(id, earned)
    const key = id.slice(0, id.lastIndexOf('_'))
    if (earned !== undefined) {
      const levels = rangeMedals.get(key) ?? []
      levels.push(earned)
      rangeMedals.set(key, levels)
    }
  }
  for (const [key, medals] of rangeMedals)
    if (medals.length === byKey.get(key)?.tasks?.length) mark(key, medals.every(Boolean))
  for (const row of Object.values(links.raceSeries)) {
    const count = stat('d70bb3fc', row.id)
    // A partial aggregate cannot tell us which individual race was won.
    if (count === row.total || count === 0) {
      for (const id of row.markerKeys) mark(id, count > 0)
      for (const id of row.checklistKeys) task(id, count > 0)
    }
  }
  const flags = new Map<string, number>()
  for (const row of records(discovery.$0xe7c7e525)) {
    const key = hash(row.$0xacec22be)
    const mask = num(row.$0x56df0684)
    if (key && mask !== undefined) flags.set(key, mask)
  }
  const bits: Record<string, number> = { cashRegisters: 512, cashDrawers: 512, safes: 1024, vaults: 2048 }
  for (const [key, ref] of Object.entries(links.robberies)) {
    const n = stat('3cc7fbb1', ref)
    const mask = flags.get(ref)
    const goals = links.robberyTargets[key] ?? []
    const taken = goals.filter((goal) => (bits[goal] & (mask ?? 0)) !== 0)
    if (mask !== undefined) for (const goal of goals) task(key + '.' + goal, taken.includes(goal))
    // A recorded hit and individual objectives are separate. Never award
    // every objective simply because the shop was hit once.
    const hit = positive(n) || (taken.length > 0 ? true : n === undefined ? undefined : false)
    mark(key, hit, {
      source: 'activity',
      detail: taken.length
        ? 'Recorded loot · ' + taken.length + ' of ' + goals.length + ' targets'
        : 'Robbery recorded',
    })
  }
}
