import { unzipSync } from 'fflate'
import { readActivities } from './activities'
import { collectionReport, type Report } from './collectibles'
import { containerRecords, markContainers, rememberPositions } from './containers'
import { assert, MAX_ARCHIVE, MAX_SAVE, readBlocks, readStats } from './jsav'

export type { Report, Evidence } from './collectibles'
export type Input = { name: string; bytes: Uint8Array }
export type ScanBatch = { reports: Report[]; skipped: string[]; singleSlotZip: boolean }
const isZip = ({ bytes }: Input) => bytes[0] === 80 && bytes[1] === 75
const basename = (path: string) => path.split(/[\\/]/).pop() || 'Story save'
const slotName = /^(SARC\d{4}|memory\.dat)$/i

function candidates(input: Input, remaining: number): Input[] {
  const { bytes, name } = input
  if (!isZip(input)) return [{ name: basename(name), bytes }]
  assert(
    bytes.length <= MAX_ARCHIVE,
    'The ZIP exceeds 256 MB. Select the decrypted story files individually.',
  )
  let size = 0,
    count = 0
  const entries = unzipSync(bytes, {
    filter: (info) => {
      if (!slotName.test(basename(info.name))) return false
      size += info.originalSize
      assert(info.compression !== 0 || info.size === info.originalSize, 'Inconsistent ZIP entry size.')
      count++
      assert(
        count <= 32 && size <= Math.min(remaining, 128 * 1024 * 1024) && info.originalSize <= MAX_SAVE,
        'This ZIP contains too much save data. Choose individual files.',
      )
      return true
    },
  })
  const saves = Object.entries(entries).map(([path, bytes]) => ({ name: basename(path), bytes }))
  assert(
    saves.length,
    'No decrypted SARC slots or memory.dat found. In GarlicTransfer, choose Decrypt all and export on the GTA VI game row.',
  )
  return saves
}

function parse({ name, bytes }: Input) {
  const blocks = readBlocks(bytes)
  const stat = readStats(blocks.get('0635cbd9'))
  const { report, covered, mark } = collectionReport(name, blocks, stat)
  readActivities(stat, blocks.get('940e954d') ?? {}, mark)
  const containers = containerRecords(blocks)
  assert(covered.size > 0, 'No recognised map progress in this file.')
  return { report, containers, covered, mark }
}

export function scanFiles(files: Input[]): ScanBatch {
  assert(
    files.length <= 40 && files.reduce((n, f) => n + f.bytes.length, 0) <= MAX_ARCHIVE,
    'Choose up to 40 inputs and 256 MB at a time.',
  )
  const skipped: string[] = [],
    slots: ReturnType<typeof parse>[] = []
  const inputs = new Map<string, Uint8Array[]>()
  let remaining = MAX_ARCHIVE
  const warn = (name: string, error: unknown) =>
    skipped.push(basename(name) + ' · ' + (error instanceof Error ? error.message : 'Unreadable save'))
  for (const input of files) {
    try {
      for (const file of candidates(input, remaining)) {
        try {
          const { name, bytes } = file
          assert(bytes.length <= remaining, 'Too many uncompressed saves. Select individual files.')
          remaining -= bytes.length
          // The same slot often appears both on disk and inside the export.
          // Retain identically named slots whenever their actual bytes differ.
          const key = name.toLowerCase() + '|' + bytes.length
          const seen = inputs.get(key) ?? []
          if (seen.some((other) => bytes.every((value, i) => value === other[i]))) continue
          slots.push(parse(file))
          seen.push(bytes)
          inputs.set(key, seen)
        } catch (error) {
          warn(file.name, error)
        }
      }
    } catch (error) {
      warn(input.name, error)
    }
  }
  if (!slots.length) throw new Error(skipped[0] || 'Select a decrypted story save or ZIP.')
  // Deliberately ignore OS modification dates, ZIP order, slot numbers and
  // percentage. A newly started game can be newer than a 100% playthrough.
  slots.sort((a, b) => (a.report.timestamp ?? 0) - (b.report.timestamp ?? 0))
  const history = new Map<string, string | null>()
  for (let i = 0; i < slots.length;) {
    let end = i + 1
    while (end < slots.length && slots[end].report.timestamp === slots[i].report.timestamp) end++
    for (const { report, containers, mark, covered } of slots.slice(i, end)) {
      if (!report.timestamp)
        report.warnings.push('Save time is unavailable. Check that this is your intended slot.')
      markContainers(containers, report.timestamp ? history : new Map(), mark)
      report.covered = [...covered]
    }
    // Slots with identical timestamps cannot supply one another with history.
    for (const { report, containers } of slots.slice(i, end))
      if (report.timestamp) rememberPositions(history, containers)
    i = end
  }
  const singleSlotZip = slots.length === 1 && files.length === 1 && isZip(files[0])
  return { reports: slots.reverse().map((s) => s.report), skipped, singleSlotZip }
}

export function slotLabel(name: string) {
  if (name.toLowerCase() === 'memory.dat') return 'Autosave'
  const match = /^SARC(\d{4})$/i.exec(name)
  return match ? 'Manual slot ' + (Number(match[1]) + 1) : 'Story save'
}
export function savedAt(timestamp?: number) {
  return timestamp
    ? new Date(timestamp * 1000).toLocaleString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
      })
    : 'Date unavailable'
}
export function pct(value?: number) {
  return value === undefined ? '—' : Number(value.toFixed(2)) + '%'
}
