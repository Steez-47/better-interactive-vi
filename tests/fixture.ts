// Small artificial JSAV v3 files. No player saves or console data are used.
import { strToU8, zipSync } from 'fflate'
import { cardIds, links, scanIds } from '../src/catalog'
import { STORY, ZERO, type Obj } from '../src/save/jsav'

export const cardKeys = [...cardIds].map((id) => id.slice(5))
export const scanKeys = [...scanIds].map((id) => id.slice(5))
export const pocketItem = (key: string) =>
  Object.keys(links.pocketCards).find((k) => links.pocketCards[k] === key)!
export const integer = (hex: string) => parseInt(hex, 16) | 0
export const field = (...values: unknown[]) => ({ $data: values })
export type Item = [id: string, flags: number, counts?: number, traded?: number, at?: number]
export type StatRow = [name: string, qualifier: string, value: number | boolean, owner?: string]
export function inventory(rows: Item[]) {
  return {
    $0x2c99b768: field(...rows.map((r) => integer(r[0]))),
    $0xcab27d5f: field(...rows.map((r) => r[1])),
    $0x69e24cfe: field(...rows.map((r) => r[2] ?? 0)),
    $0x9607f9af: field(...rows.map((r) => r[3] ?? 0)),
    $0xa7cc5745: field(...rows.map((r) => r[4] ?? 0)),
  }
}
export function stats(rows: StatRow[]) {
  const values = [...rows].reverse()
  const dict = (keys: string[]) => [...new Set([ZERO, ...keys])].reverse()
  const bases = dict(values.map((r) => r[0])),
    items = dict(values.map((r) => r[1])),
    owners = dict(values.map((r) => r[3] ?? STORY))
  return {
    $0x50983a95: field(...bases.map(integer)),
    $0x592f1d24: field(...items.map(integer)),
    $0xe93457ea: field(...owners.map(integer)),
    statRow: {
      $0x92f37a48: field(...values.map((r) => bases.indexOf(r[0]))),
      $0x4d20ff5b: field(...values.map((r) => items.indexOf(r[1]))),
      $0x46be9d78: field(...values.map((r) => owners.indexOf(r[3] ?? STORY))),
      $0x450ce2f0: field(...values.map((r) => r[2])),
    },
  }
}

export function jsav(code: Record<string, Obj>, script: Record<string, Obj> = {}) {
  const sections = [...Object.entries(code), ...Object.entries(script)]
  const codeCount = Object.keys(code).length
  const data = sections.map(([tag, row], i) =>
    Buffer.from(
      JSON.stringify(
        i < codeCount
          ? { $0x7a47cb05: { ['$0x' + tag]: row } }
          : { $0x24d043f2: { ['$0x' + tag]: { $0x45a134ec: row } } },
      ).replace(/"big:(-?\d+)"/g, '$1'),
    ),
  )
  const header = Buffer.alloc(16 + sections.length * 20 + 13)
  header.write('JSAV')
  header.writeUInt32LE(3, 4)
  header.writeUInt32LE(codeCount, 8)
  header.writeUInt32LE(sections.length - codeCount, 12)
  let offset = header.length
  sections.forEach(([tag], i) => {
    const start = 16 + i * 20
    header.writeUInt32LE(parseInt(tag, 16), start)
    header.writeUInt32LE(offset, start + 12)
    header.writeUInt32LE(data[i].length, start + 16)
    offset += data[i].length
  })
  return Buffer.concat([header, ...data, Buffer.alloc(32)])
}
export const time = 1_740_000_000
export function makeSlot(
  opts: {
    timestamp?: number
    items?: Item[]
    stats?: StatRow[]
    extra?: Record<string, Obj>
    story?: number
  } = {},
) {
  const {
    timestamp = time,
    items = [
      [cardKeys[0], 5, 1],
      [scanKeys[0], 5],
    ],
    stats: other = [],
    extra = {},
    story = 75,
  } = opts
  return jsav(
    {
      e4fcc5fa: { $0xa474d047: inventory(items) },
      '0635cbd9': stats([['d3526971', 'ae6e9c22', story], ['d3526971', ZERO, 57.2549], ...other]),
      ...extra,
    },
    { ec2a7ce9: { $0xdee94c27: { $0xebeb1c7f: timestamp, $0x2118c848: { $x: -150, $y: 520, $z: 15 } } } },
  )
}

export function bundle() {
  return Buffer.from(
    zipSync({
      'root/memory.dat': makeSlot({
        story: 44,
        timestamp: time + 5,
        items: [
          [cardKeys[0], 5, 2],
          [cardKeys[1], 5, 1],
          [scanKeys[1], 5],
        ],
      }),
      'root/SARC0010': makeSlot({
        story: 100,
        items: [
          [cardKeys[0], 0],
          [cardKeys[1], 0],
          [scanKeys[0], 7],
        ],
      }),
      'root/notes.txt': strToU8('Ignored'),
      'root/SARC0003': strToU8('Invalid'),
    }),
  )
}
