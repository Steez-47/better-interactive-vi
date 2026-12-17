// JSAV v3 has two counts, then a directory of 20-byte little-endian records.
// Read the directory even on autosaves, which may contain padding. Never scan
// for arbitrary JSON or match raw byte substrings inside unrelated sections.
export const MAX_SAVE = 32 * 1024 * 1024
export const MAX_ARCHIVE = 256 * 1024 * 1024
export type Obj = Record<string, unknown>
export type Blocks = Map<string, Obj>
const wanted = new Set([
  'e4fcc5fa',
  '0635cbd9',
  'd3f59a5e',
  '940e954d',
  '5399d3f4',
  'dbf71c51',
  'ec2a7ce9',
  '765fb4e3',
])
const decoder = new TextDecoder('utf-8', { fatal: true })
export function isObj(val: unknown): val is Obj {
  return !!val && typeof val === 'object' && !Array.isArray(val)
}
export function obj(val: unknown): Obj {
  return isObj(val) ? val : {}
}
export function num(val: unknown): number | undefined {
  return typeof val === 'number' && Number.isFinite(val) ? val : undefined
}
export function list(val: unknown) {
  return Array.isArray(val) ? (val as unknown[]) : []
}
export const records = (val: unknown) => list(val).filter(isObj)
export function raw(val: unknown): unknown {
  return isObj(val) ? val.$data : val
}
export function arr(val: unknown) {
  return list(raw(val))
}
export function hash(val: unknown): string | undefined {
  const v = raw(val)
  if (typeof v === 'number' && Number.isInteger(v) && v >= -2147483648 && v <= 4294967295)
    return (v >>> 0).toString(16).padStart(8, '0')
  if (typeof v === 'string' && /^(?:0x)?[a-f\d]{1,8}$/i.test(v))
    return v.toLowerCase().replace(/^0x/, '').padStart(8, '0')
}
export function assert(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message)
}
export function readBlocks(bytes: Uint8Array): Blocks {
  assert(bytes.length <= MAX_SAVE, 'This file exceeds the 32 MB story-save limit.')
  const magic = String.fromCharCode(...bytes.subarray(0, 4))
  assert(
    magic === 'JSAV',
    'Choose a decrypted GTA VI story save (SARC0000–0014 or memory.dat) or a decrypted ZIP. PS5 disk images cannot be scanned.',
  )
  assert(bytes.length >= 16, 'The JSAV header is truncated.')
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u32 = (pos: number) => view.getUint32(pos, true)
  const version = u32(4),
    code = u32(8),
    count = code + u32(12)
  assert(version === 3, 'Unsupported JSAV version ' + version + '. Expected version 3.')
  const end = 16 + 20 * count
  assert(count > 0 && count <= 2048 && end <= bytes.length, 'The JSAV directory is missing or truncated.')
  const sections: Blocks = new Map()
  const spans: [number, number][] = []
  const seen = new Set<string>()
  for (let i = 0; i < count; i++) {
    const off = 16 + 20 * i,
      tag = hash(u32(off))!,
      pos = u32(off + 12),
      length = u32(off + 16)
    assert(
      pos >= end && length > 0 && pos + length <= bytes.length,
      'A JSAV section is missing or truncated.',
    )
    spans.push([pos, pos + length])
    assert(!seen.has(tag), 'The JSAV directory contains a duplicate section.')
    seen.add(tag)
    if (!wanted.has(tag)) continue
    let envelope: Obj
    try {
      let text = decoder.decode(bytes.subarray(pos, pos + length))
      // Object GUIDs can be larger than 2^53. Preserve all digits so that
      // two nearby containers never alias when matching a previous snapshot.
      if (tag === '5399d3f4') text = text.replace(/("\$0xd8cbe729"\s*:\s*)(-?\d+)(?=\s*[,}])/g, '$1"$2"')
      envelope = obj(JSON.parse(text))
    } catch {
      throw new Error('Unreadable JSAV section ' + tag + '. Try exporting the save again.')
    }
    const parent = obj(envelope[i < code ? '$0x7a47cb05' : '$0x24d043f2'])
    const row = parent['$0x' + tag]
    assert(isObj(row), 'A JSAV section does not match its directory entry.')
    sections.set(tag, i < code ? row : obj(row.$0x45a134ec))
  }
  spans.sort((a, b) => a[0] - b[0])
  for (let i = 1; i < spans.length; i++) assert(spans[i][0] >= spans[i - 1][1], 'Overlapping JSAV sections.')
  assert(
    sections.has('e4fcc5fa') || sections.has('0635cbd9'),
    'No supported story progress found in this file.',
  )
  return sections
}

export const STORY = '5b5eeffe'
export const ZERO = '00000000'
export type Stat = (name: string, qualifier?: string, owner?: string) => number | undefined
const selectedStats = new Set([
  'd3526971',
  '845acae3',
  '6f7f6305',
  '9164bfef',
  '66593d26',
  'a74bee3d',
  '41f14d28',
  'fcc85334',
  '88b7a27f',
  '7b9f9321',
  '3cc7fbb1',
  'd70bb3fc',
  '7afe7032',
  'e07dddc2',
  '0f4a0603',
])
export function readStats(block: Obj = {}): Stat {
  const bases = arr(block.$0x50983a95).map(hash)
  const items = arr(block.$0x592f1d24).map(hash)
  const owners = arr(block.$0xe93457ea).map(hash)
  const data = new Map<string, number>()
  // These are indices into this save's own dictionaries, not fixed offsets.
  for (const row of Object.values(block)) {
    if (!isObj(row) || !('$0x450ce2f0' in row)) continue
    const base = arr(row.$0x92f37a48),
      item = arr(row.$0x4d20ff5b)
    const owner = arr(row.$0x46be9d78),
      values = arr(row.$0x450ce2f0)
    assert(
      [base, item, owner].every((a) => a.length === values.length),
      'Mismatched rows in the statistics table.',
    )
    for (let i = 0; i < values.length; i++) {
      const name = bases[base[i] as number],
        qual = items[item[i] as number],
        who = owners[owner[i] as number]
      assert(name && qual && who, 'Invalid reference in the statistics table.')
      if (!selectedStats.has(name)) continue
      const value = values[i]
      if (typeof value === 'boolean' || num(value) !== undefined) data.set(name + qual + who, Number(value))
    }
  }
  return (base, qual = ZERO, owner = STORY) => data.get(base + qual + owner)
}
