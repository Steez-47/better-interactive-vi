import { fromFiles } from './files'
import { byId, categories, tally } from '../src/catalog'
import { pct, savedAt } from '../src/save/scan'
process.stdout.on('error', (error) => {
  if ((error as NodeJS.ErrnoException).code === 'EPIPE') process.exit(0)
  throw error
})
const args = process.argv.slice(2)
try {
  const { reports, skipped } = fromFiles(args.filter((a) => !a.startsWith('--')))
  const first = reports[0]
  if (args.includes('--json')) {
    console.log(JSON.stringify({ selected: first.name, reports, skipped }, null, 2))
  } else {
    for (const warning of skipped) console.warn(warning)
    console.table(
      reports.map((r, i) => ({
        selected: i === 0 ? '✓' : '',
        slot: r.name,
        saved: savedAt(r.timestamp),
        story: pct(r.story),
        overall: pct(r.overall),
        cards: r.cards,
        pickups: r.pickups,
        WAiNK: r.waink,
      })),
    )
    const found = new Set(Object.keys(first.found))
    console.log('Using ' + first.name + ' · ' + savedAt(first.timestamp))
    for (const cat of categories.values()) {
      const n = tally(cat.ids, found)
      if (!n) continue
      console.log('  ' + cat.name + '   ' + n + '/' + cat.ids.length)
      if (args.includes('--items'))
        for (const id of cat.ids) {
          if (!found.has(id)) continue
          const place = byId.get(id)![0],
            e = first.found[id]
          console.log(
            '    ' +
              place.name +
              ' · ' +
              place.area +
              (e.count && e.count > 1 ? ' ×' + e.count : '') +
              (e.detail ? ' · ' + e.detail : ''),
          )
        }
    }
    console.log(
      first.watches ?? 'Unknown',
      'watches ·',
      first.watchMatches?.length ?? 0,
      'possible matches to review',
    )
    if (args.includes('--items')) for (const m of first.watchMatches ?? []) console.log('    ' + m.reason)
    console.log(first.vehicles.length + ' vehicle entries · ' + first.animals.length + ' animal entries')
    for (const msg of first.warnings) console.warn(msg)
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Could not scan the input.')
  process.exitCode = 1
}
