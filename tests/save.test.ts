import { test } from 'node:test'
import assert from 'node:assert/strict'
import { strToU8, zipSync } from 'fflate'
import { byId, byKey, cards, cardIds, categories, itemId, links, scans, scanIds } from '../src/catalog'
import { hash, MAX_SAVE, readBlocks, readStats, ZERO } from '../src/save/jsav'
import { scanFiles, slotLabel } from '../src/save/scan'
import { initialProfile, parseProfile } from '../src/progress'
import {
  bundle,
  cardKeys,
  field,
  integer,
  inventory,
  jsav,
  makeSlot,
  pocketItem,
  scanKeys,
  stats,
  time,
  type Item,
} from './fixture'

const scan = (bytes: Uint8Array) => scanFiles([{ bytes, name: 'SARC0001' }]).reports[0]
const [a, b, c, d] = cardKeys
const [s, t] = scanKeys

test('each card and WAiNK ID resolves, including alternate pickup spots', () => {
  assert.equal(cardIds.size, 480)
  assert.equal(scanIds.size, 108)
  assert.equal(cards.flatMap((c) => c.points).length, 482)
  assert.equal(new Set(Object.values(links.pocketCards)).size, 480)
  assert.equal([...cardIds].filter((id) => byId.get(id)!.length > 1).length, 2)
  for (const id of cardIds) assert.ok(pocketItem(id.slice(5)))
  for (const id of [...cardIds, ...scanIds])
    assert.ok(byId.get(id)?.every((p) => byKey.get(p.key)?.id === id))
  assert.deepEqual(
    scans.map((x) => x.ids.length).sort((a, b) => a - b),
    [4, 15, 23, 31, 35],
  )
  const all = scan(
    makeSlot({
      items: [...cardKeys, ...scanKeys].map((k) => [k, 5]),
      stats: [['d3526971', '3854e2d1', 100]],
    }),
  )
  assert.equal(all.cards, 480)
  assert.equal(all.waink, 108)
  assert.deepEqual(all.warnings, [])
})

test('the JSAV directory, buffer offset and signed stat references determine the fields', () => {
  const bytes = makeSlot({ stats: [['845acae3', '17f10552', 1]] })
  const source = Buffer.concat([Buffer.alloc(7), bytes, Buffer.alloc(8)])
  const r = scan(source.subarray(7, 7 + bytes.length))
  assert.equal(r.timestamp, time)
  assert.equal(r.story, 75)
  assert.equal(r.overall, 57.2549)
  assert.equal(r.cardStat, 1)
  assert.deepEqual(r.position, { x: -150, y: 520, z: 15 })
  assert.equal(hash(-1), 'ffffffff')
  assert.equal(hash({ $data: '0xABC' }), '00000abc')
  assert.equal(hash(0x100000000), undefined)
  assert.equal(readStats(stats([['845acae3', ZERO, false]]))('845acae3'), 0)
})

test('sort raw files and ZIP members by embedded time even when a newer save has less progress', () => {
  const { reports, skipped } = scanFiles([{ name: 'export.zip', bytes: bundle() }])
  assert.deepEqual(
    reports.map((r) => r.name),
    ['memory.dat', 'SARC0010'],
  )
  assert.equal(reports[0].story, 44)
  assert.equal(reports[0].cards, 2)
  assert.equal(reports[0].pickups, 3)
  assert.equal(reports[0].waink, 1)
  assert.ok(!reports[0].found[itemId(s)])
  assert.ok(reports[1].found[itemId(s)])
  assert.equal(skipped.length, 1)
  assert.match(skipped[0], /SARC0003/)
  const newest = makeSlot({ timestamp: time + 60 })
  const raw = { name: 'path\\SARC0000', bytes: newest }
  const combined = scanFiles([
    raw,
    { name: 'duplicate.zip', bytes: zipSync({ 'x/SARC0000': newest }) },
    { name: 'B.zip', bytes: bundle() },
    { name: 'SARC0000', bytes: makeSlot() },
  ])
  assert.deepEqual(
    combined.reports.map((r) => r.timestamp),
    [time + 60, time + 5, time, time],
  )
  assert.equal(combined.reports[0].name, 'SARC0000')
  assert.equal(slotLabel('SARC0000'), 'Manual slot 1')
  assert.equal(slotLabel('MEMORY.DAT'), 'Autosave')
})

test('undated progress stays accessible but never outranks a dated save', () => {
  const { reports } = scanFiles([
    { name: 'memory.dat', bytes: makeSlot() },
    { name: 'SARC0014', bytes: makeSlot({ timestamp: 0 }) },
  ])
  assert.equal(reports[0].name, 'memory.dat')
  assert.equal(reports[1].timestamp, undefined)
  assert.match(reports[1].warnings.join(' '), /time is unavailable/)
})

test('counts, flags, trade-ins and repeated rows share one distinct collectible tick', () => {
  const rows: Item[] = [
    [c, 0, 0, 2],
    [a, 5, 2, 0, time - 1],
    [a, 0],
    [b, 4],
    [s, 0, 0, 0, time],
    [t, 7],
    [d, 0, 1],
  ]
  const r = scan(makeSlot({ items: rows }))
  assert.equal(r.cards, 3)
  assert.equal(r.pickups, 5)
  assert.equal(r.waink, 1)
  assert.equal(r.found[itemId(c)].turnedIn, 2)
  assert.equal(r.found[itemId(a)].at, time - 1)
  assert.equal(r.found[itemId(a)].count, 2)
  assert.equal(r.found[itemId(b)], undefined)
  assert.equal(r.found[itemId(s)], undefined)
  assert.equal(r.found[itemId(t)].source, 'collection')
  assert.equal(new Set(r.covered).size, r.covered.length)
})

test('read active pockets for both protagonists, exclude other owners, empty and non-pocket slots', () => {
  const pocket = (who: string, ids: string[], counts: number[], slots: string[]) => ({
    $0x3e226822: integer(who),
    $0xfc8f2620: {
      $0xbe8e255c: field(...ids.map((k) => integer(pocketItem(k)))),
      $0xe3fead7a: field(...counts),
      $0x12ae4287: field(...slots.map(integer)),
    },
  })
  const valid = 'dfb35a06'
  const r = scan(
    makeSlot({
      items: [
        [a, 5, 2],
        [b, 0],
        [c, 0],
        [d, 0],
      ],
      extra: {
        d3f59a5e: {
          $0x789bdd41: [
            pocket('c0000003', [a, b, d], [2, 1, 0], [valid, valid, valid]),
            pocket('c0000002', [b, c], [1, 1], [valid, ZERO]),
            pocket('c0000004', [d], [3], [valid]),
          ],
        },
      },
    }),
  )
  assert.deepEqual([r.cards, r.held, r.pickups], [2, 4, 4])
  assert.equal(r.found[itemId(a)].source, 'collection')
  assert.equal(r.found[itemId(a)].jason, 2)
  assert.equal(r.found[itemId(b)].source, 'pocket')
  assert.equal(r.found[itemId(b)].jason, 1)
  assert.equal(r.found[itemId(b)].lucia, 1)
  assert.ok(!r.found[itemId(c)] && !r.found[itemId(d)])
})

test('aggregate counters never invent exact locations', () => {
  const r = scan(
    makeSlot({
      stats: [
        ['845acae3', '17f10552', 17],
        ['d3526971', '3854e2d1', 12],
      ],
    }),
  )
  assert.deepEqual([r.cards, r.waink], [1, 1])
  assert.match(r.warnings.join(' '), /17 card pickups/)
  assert.match(r.warnings.join(' '), /WAiNK counter reads 12/)
})

test('a wardrobe match requires both sources and never overwrites a manual decision', () => {
  const key = 'watch_novak_laurent_haute_grandeur_gene'
  const read = (pickup: number, qty: number, person: string) =>
    scan(
      makeSlot({
        items: [
          [a, 0],
          ['4798a110', pickup],
        ],
        extra: {
          d3f59a5e: {
            $0x789bdd41: [
              {
                $0x3e226822: integer(person),
                $0x9098d12e: {
                  $0xbe8e255c: field(integer('1faa9401')),
                  $0xe3fead7a: field(qty),
                  $0x12ae4287: field(integer('01add2ee')),
                },
              },
            ],
          },
        },
      }),
    )
  const owner = 'c0000002'
  assert.deepEqual(read(0, 1, owner).watchMatches, [])
  assert.deepEqual(read(1, 0, owner).watchMatches, [])
  assert.deepEqual(read(1, 1, 'c0000003').watchMatches, [])
  const r = read(1, 1, owner)
  assert.equal(r.watchMatches?.[0]?.id, key)
  assert.ok(!r.covered.includes(key) && !r.found[key])
  assert.equal(parseProfile(JSON.stringify(initialProfile(r))).report?.watchMatches?.length, 1)
})

test('invalid files, unexpected JSAV structures and oversized input fail cleanly', () => {
  assert.throws(() => scan(strToU8('unreadable')), /decrypted/)
  assert.throws(() => scan(strToU8('JSAV')), /truncated/)
  assert.throws(() => scan(makeSlot().subarray(0, 60)), /directory/)
  assert.throws(() => scan(new Uint8Array(MAX_SAVE + 1)), /limit/)
  assert.throws(() => scan(zipSync({ 'screenshot.png': strToU8('no save') })), /No decrypted/)
  assert.throws(
    () =>
      scan(
        zipSync(
          Object.fromEntries(
            Array.from({ length: 33 }, (_, i) => ['SARC' + String(i).padStart(4, '0'), strToU8('x')]),
          ),
        ),
      ),
    /too much/,
  )
  assert.throws(() => scanFiles(Array(41).fill({ name: 's', bytes: makeSlot() })), /40 inputs/)
  const unsupported = makeSlot()
  unsupported.writeUInt32LE(20, 4)
  assert.throws(() => readBlocks(unsupported), /version/)
  const truncated = makeSlot()
  truncated.writeUInt32LE(0xffffffff, 32)
  assert.throws(() => scan(truncated), /missing or truncated/)
  const duplicate = makeSlot()
  duplicate.writeUInt32LE(duplicate.readUInt32LE(16), 36)
  assert.throws(() => scan(duplicate), /duplicate/)
  const malformed = makeSlot()
  malformed[malformed.readUInt32LE(28)] = 0xff
  assert.throws(() => scan(malformed), /Unreadable JSAV/)
  const overlap = jsav({ e4fcc5fa: {}, '00000001': {} })
  overlap.writeUInt32LE(overlap.readUInt32LE(28), 48)
  assert.throws(() => scan(overlap), /Overlapping/)
  const inv = inventory([[a, 5]])
  inv.$0xcab27d5f = field()
  assert.throws(() => scan(jsav({ e4fcc5fa: { $0xbc515b02: inv } })), /Mismatched/)
  assert.throws(() => scan(makeSlot({ items: [[b, 256]] })), /Invalid collectible/)
  assert.throws(() => scan(makeSlot({ items: [] })), /recognised map progress/)
  const table = stats([['d3526971', ZERO, 42]])
  table.statRow.$0x4d20ff5b = field(99)
  assert.throws(() => readStats(table), /Invalid reference/)
  table.statRow.$0x4d20ff5b = field()
  assert.throws(() => readStats(table), /Mismatched/)
})

test('activity completion, objectives and discovery are separate', () => {
  const [stunt, ref] = Object.entries(links.stunts)[0]
  const [shop, store] = Object.entries(links.robberies).find(([k]) =>
    links.robberyTargets[k]?.includes('safes'),
  )!
  const [hoop, basket] = Object.entries(links.hoops)[0]
  const series = Object.values(links.raceSeries).find((r) => r.total > 1 && r.checklistKeys.length)!
  const r = scan(
    makeSlot({
      stats: [
        ['9164bfef', ref, 4],
        ['41f14d28', basket, 1],
        ['3cc7fbb1', store, 0],
        ['d70bb3fc', series.id, 1],
      ],
      extra: { '940e954d': { $0xe7c7e525: [{ $0xacec22be: integer(store), $0x56df0684: 1024 }] } },
    }),
  )
  assert.ok(r.covered.includes(stunt) && !r.found[stunt])
  assert.ok(r.found[hoop])
  assert.ok(r.found[shop] && r.found['task.' + shop + '.safes'])
  assert.ok(!r.found['task.' + shop + '.cashDrawers'])
  assert.ok(!r.covered.includes('task.' + series.checklistKeys[0]))
  assert.equal(scan(makeSlot({ stats: [['9164bfef', ref, 1]] })).found[stunt].source, 'activity')
})

test('container evidence requires the right 3D location or a matching campaign, layout and exact 64-bit ID', () => {
  const p = categories.get('native_scoop_containers')!.points[0]
  const first = '9007199254740992',
    second = '9007199254740993'
  function box(
    timestamp: number,
    { position = false, guid = first, layout = 'abcdef00', world = 1, opened = 0, mask = 0, height = 0 } = {},
  ) {
    return makeSlot({
      timestamp,
      extra: {
        '765fb4e3': { $0x0cce030c: world, $0xdda9b934: 12 },
        '5399d3f4': {
          $0xf4d28191: [
            { $0xc70b07dd: 0, $0xfdc448ec: position ? 0 : 65535, $0xe3c18ce6: 0, $0xd8cbe729: 'big:' + guid },
          ],
          $0xed72c8f1: [{ $0x7efea5a0: layout, $0xc846ab4d: field(mask) }],
          $0x1abb83d2: [{ $0x0c928991: { $x: p.x, $y: p.y, $z: p.z + height } }],
          $0x96fbfaaf: [{ $0x410c5e08: '442eaf97', $0x38a05778: opened, $0xc79e0379: 0 }],
        },
      },
    })
  }
  const older = box(time, { position: true, opened: 1 })
  const check = (latest: Buffer) =>
    scanFiles([
      { name: 'SARC0009', bytes: older },
      { name: 'SARC0000', bytes: latest },
    ]).reports[0].found[p.id]
  assert.equal(scan(older).found[p.id].source, 'container')
  assert.equal(scan(box(time, { position: true, opened: 3.4e38 })).found[p.id], undefined)
  assert.equal(check(box(time + 5)), undefined)
  assert.equal(check(box(time + 5, { mask: 1, guid: second })), undefined)
  assert.equal(check(box(time + 5, { mask: 1, world: 2 })), undefined)
  assert.equal(check(box(time + 5, { mask: 1, layout: 'abcde000' })), undefined)
  assert.equal(check(box(time + 5, { position: true, height: 0.2, opened: 1 })), undefined)
  assert.equal(check(box(time, { mask: 1 })), undefined)
  assert.match(check(box(time + 5, { mask: -1 })).detail!, /earlier slot/)
  assert.match(check(box(time + 5, { opened: 0.5 })).detail!, /Opened/)
})

test('Del Ocio is a quantity target distinct from the underwater wreck and regular gold doubloons', () => {
  const key = 'kenton_treasure_nuestra_senora_del_ocio'
  const wreck = byKey.get('underwater_nuestra_senora_del_ocio')!.id
  const coins = (values: number[]) =>
    scan(
      makeSlot({
        items: [
          [wreck.slice(5), 5],
          ...values.map((n, i): Item => [links.delOcioCoins[i], n > 0 ? 5 : 0, n]),
        ],
      }),
    )
  assert.deepEqual(links.delOcioCoins, ['62d8e946', '398596a0', '4753323b', 'cd743e73'])
  const early = coins([3, 3, 3, 0])
  assert.equal(early.delOcioCoins, 9)
  assert.ok(early.found[wreck] && !early.found[key])
  const full = coins([3, 3, 3, 1])
  assert.equal(full.delOcioCoins, 10)
  assert.match(full.found[key].detail!, /10 of 10/)
  assert.ok(!categories.get('native_doubloons')!.ids.some((id) => full.found[id]))
  assert.equal(coins([3, 3, 3]).delOcioCoins, undefined)
  assert.ok(!coins([3, 3, 3, 3]).covered.includes(key))
})

test('region and compendium flags stay separate from collectible and spawn pins', () => {
  const row = (kind: number, ids: string[], flags: number[]) => ({
    $0x53786a88: kind,
    $0x872289a1: field(...ids.map(integer)),
    $0x4b621302: field(...flags),
  })
  const r = scan(
    makeSlot({
      items: [[a, 0]],
      stats: [
        ['0f4a0603', '3d22d248', 1],
        ['0f4a0603', '4fbd2782', 0],
      ],
      extra: {
        dbf71c51: {
          $0x1b02caf4: [
            row(1, ['11111111', '22222222', '33333333'], [1, 3, 0]),
            row(3, ['deadbeef', 'deadbeef'], [1, 1]),
          ],
        },
      },
    }),
  )
  assert.deepEqual(r.animals, ['11111111', '22222222'])
  assert.deepEqual(r.vehicles, ['deadbeef'])
  assert.deepEqual(r.regions, { '3d22d248': true, '4fbd2782': false })
  assert.deepEqual(r.found, {})
})
