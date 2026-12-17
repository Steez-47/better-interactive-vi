import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build } from 'vite'
import { fromFiles } from './files'
import { overview } from './overview'
import { offlineIcons } from './icons'
import { embedReport } from './embed'
import { pct, savedAt } from '../src/save/scan'

// Personal builds are private, read-only summaries. Neither the raw save nor
// any slot except the selected one is ever put in the generated HTML.
try {
  const args = process.argv.slice(2)
  const { reports, skipped } = fromFiles(args.filter((a) => a !== '--no-overview'))
  for (const warning of skipped) console.warn(warning)
  const r = reports[0]
  const [base, icons] = await Promise.all([
    args.includes('--no-overview') ? '' : overview(),
    offlineIcons(),
    build({ logLevel: 'error' }),
  ])
  const html = readFileSync('dist/index.html', 'utf8')
  mkdirSync('.local', { recursive: true, mode: 0o700 })
  const path = resolve('.local/Leonida-Atlas.html')
  const out = path + '.' + process.pid + '.tmp'
  try {
    writeFileSync(out, embedReport(html, r, base, icons), { mode: 0o600, flag: 'wx' })
    renameSync(out, path)
  } finally {
    rmSync(out, { force: true })
  }
  console.log(path)
  console.log(
    r.name,
    savedAt(r.timestamp),
    pct(r.story),
    'story ·',
    r.cards,
    'unique cards ·',
    r.waink,
    'WAiNK locations',
  )
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Unable to generate the personal map.')
  process.exitCode = 1
}
