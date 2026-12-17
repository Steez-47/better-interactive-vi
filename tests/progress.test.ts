import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, basename } from 'node:path'
import { documentsSaves, fromFiles } from '../scripts/files'
import { byKey, itemId, links, places, taskOwners } from '../src/catalog'
import { initialProfile, parseProfile, preview, withSeed } from '../src/progress'
import { compareReports } from '../src/save/compare'
import { scanFiles } from '../src/save/scan'
import { RoadNetwork, meters } from '../src/map/network'
import { bundle, cardKeys, makeSlot, time } from './fixture'

const [a, b, c] = cardKeys
function read(timestamp: number, flags: number[]) {
  return scanFiles([
    { name: 'test', bytes: makeSlot({ timestamp, items: flags.map((v, i) => [cardKeys[i], v]) }) },
  ]).reports[0]
}

test('a merge keeps existing ticks, a sync only replaces confirmed coverage', () => {
  const r = read(time, [1, 0])
  const manual = new Set([itemId(b), itemId(c), 'pin.safe'])
  const merge = preview(manual, r, 'merge'),
    sync = preview(manual, r, 'sync')
  assert.equal(merge.removed, 0)
  assert.equal(merge.added, 1)
  assert.equal(merge.next.size, 4)
  assert.equal(sync.removed, 1)
  assert.deepEqual(sync.next, new Set([itemId(a), itemId(c), 'pin.safe']))
  assert.equal(manual.size, 3)
})

test('a newer build keeps manual additions and removals, a browser with newer data wins', () => {
  const previous = read(time, [1, 0, 0])
  const latest = read(time + 10, [1, 0, 1])
  const current = { ...initialProfile(previous), ticks: [itemId(b)] }
  const next = withSeed(current, latest)
  assert.deepEqual(next.ticks, [itemId(b), itemId(c)])
  assert.equal(next.report?.timestamp, time + 10)
  assert.equal(withSeed(next, previous), next)
  const reprocessed = read(time, [1, 0, 1])
  assert.deepEqual(withSeed(current, reprocessed).ticks, [itemId(b), itemId(c)])
  assert.equal(withSeed(initialProfile(), latest).report, undefined)
})

test('only common, individual map entries are used for save comparisons', () => {
  const changes = compareReports(read(time + 5, [1, 0, 1]), read(time, [0, 1]))
  assert.deepEqual(changes, { additions: [itemId(a)], missing: [itemId(b)], cards: 1, scans: 0, compared: 2 })
})

test('invalid, duplicate and out-of-bounds backup data is rejected', () => {
  const original = initialProfile(read(time, [1, 0, 1]))
  const pin = { key: 'pin.example', name: 'Route start', note: 'Test', x: -1000, y: 2000 }
  const data = {
    ...original,
    pins: [pin],
    route: [pin.key, places[0].key],
    ticks: [...original.ticks, pin.key],
  }
  assert.deepEqual(parseProfile(JSON.stringify(data)), JSON.parse(JSON.stringify(data)))
  for (const p of [
    { version: 2 },
    { active: ['garbage'] },
    { route: ['pin.missing'] },
    { route: [pin.key, pin.key] },
    { pins: [{ ...pin, y: -222222 }] },
    { ticks: ['task.unknown'] },
    { report: { ...original.report, animals: ['constructor'] } },
    { report: { ...original.report, regions: { invalid: 12 } } },
    { report: { ...original.report, found: { garbage: { source: 'set' } } } },
  ]) {
    assert.throws(() => parseProfile(JSON.stringify({ ...data, ...p })), /Invalid Leonida/)
  }
  assert.throws(() => parseProfile('oops'), /No data was changed/)
})

test('the automatic Documents picker limits filenames and ignores filesystem modification times', () => {
  const dir = mkdtempSync(join(tmpdir(), 'atlas-test-'))
  try {
    writeFileSync(join(dir, 'Grand_Theft_Auto_VI_PPSA00000_dec (1).zip'), bundle())
    writeFileSync(join(dir, 'SARC0001'), makeSlot({ timestamp: time - 10 }))
    for (const file of ['unrelated.zip', 'other_dec.zip', 'SARC0001.txt', 'SARC0001.old', 'not-memory.dat'])
      writeFileSync(join(dir, file), 'not used')
    mkdirSync(join(dir, 'SARC0000'))
    const files = documentsSaves(dir)
    assert.deepEqual(files.map((p) => basename(p)).sort(), [
      'Grand_Theft_Auto_VI_PPSA00000_dec (1).zip',
      'SARC0001',
    ])
    assert.equal(fromFiles(files).reports[0].name, 'memory.dat')
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('all mapped activities and objectives resolve to visible checklist entries', () => {
  for (const mapping of [
    links.stunts,
    links.hoops,
    links.meditations,
    links.poolTables,
    links.operations,
    links.robberies,
    links.racingTrials,
    links.treasures,
    links.drones,
  ])
    for (const key of Object.keys(mapping)) assert.ok(byKey.has(key), key)
  for (const [key] of Object.values(links.scoopContainers)) assert.ok(byKey.has(key), key)
  const tasks = [
    ...Object.keys(links.rangeLevels),
    ...Object.keys(links.wymanCars),
    ...Object.values(links.raceSeries).flatMap((s) => s.checklistKeys),
    ...Object.values(links.drones).flatMap((c) => c.flatMap(([, , id, par]) => [id, par])),
  ]
  for (const id of tasks) assert.ok(taskOwners.has(id), id)
})

test('portable road graph supports curved road routes and disconnected water segments', () => {
  const graph = new RoadNetwork(readFileSync('data/roads.gz'))
  assert.ok(graph.nodes.length > 50000)
  const a = { x: -750, y: -180 },
    b = { x: 850, y: 400 }
  const trip = graph.route([a, b])
  assert.ok(trip.legs.some((leg) => leg.road && leg.points.length > 5))
  assert.ok(trip.distance >= meters(a, b) && trip.offroad < trip.distance)
  const water = graph.route([a, { x: 8000, y: 13000 }])
  assert.equal(water.offroad, water.distance)
  assert.equal(graph.route([a, a]).distance, 0)
})

test('the public build rejects private data, duplicate seeds and missing placeholders', async () => {
  const { assertPublicHtml, embedReport } = await import('../scripts/embed')
  const template = readFileSync('index.html', 'utf8')
  assertPublicHtml(template)
  assert.throws(() => assertPublicHtml(embedReport(template, read(time, [1]))), /empty seed/)
  assert.throws(() => assertPublicHtml(template + template), /empty seed/)
  assert.throws(() => assertPublicHtml('<html></html>'), /empty seed/)
  for (const id of ['atlas-icons', 'atlas-overview'])
    assert.throws(() => assertPublicHtml(template + `<script id="${id}">data</script>`), /Private map/)
})

test('the personal build embeds only the selected report and preserves unusual filenames as text', async () => {
  const { embedReport } = await import('../scripts/embed')
  const template = readFileSync('index.html', 'utf8')
  const slot = /<script id="atlas-seed" type="application\/json">([\s\S]*?)<\/script>/
  const report = { ...read(time, [1]), name: '$& </script><b>weird</b>' }
  const built = embedReport(template, report, 'YQ==')
  assert.equal(JSON.parse(template.match(slot)![1]), null)
  assert.equal(JSON.parse(built.match(slot)![1]).name, report.name)
  assert.equal(built.includes('<b>weird</b>'), false)
  assert.throws(() => embedReport(built, report), /empty seed/)
})
