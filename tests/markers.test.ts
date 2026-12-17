import { test } from 'node:test'
import assert from 'node:assert/strict'
import { byKey, cards, categories, places, scans, type Place } from '../src/catalog'
import { origin, UNIT } from '../src/map/geometry'
import { markers, projectPins, hitTest, iconSize } from '../src/map/markers'
import { styles, symbolFor, sprites } from '../src/map/symbols'
import manifest from '../data/icons.json' with { type: 'json' }

function around(p: Place, zoom: number) {
  const k = 2 ** zoom / UNIT
  return {
    zoom,
    left: (p.x - origin.x) * k - 400,
    top: (origin.y - p.y) * k - 300,
    width: 800,
    height: 600,
    ox: 0,
    oy: 0,
  }
}

test('every published layer and individual override resolves to a named symbol', () => {
  assert.deepEqual(new Set(Object.keys(manifest.categories)), new Set(categories.keys()))
  for (const [key, symbol] of Object.entries(manifest.markers)) {
    assert.equal(symbolFor(byKey.get(key)!.cat, key), symbol)
  }
  for (const p of places) {
    const name = symbolFor(p.cat, p.key)
    assert.ok(name && Object.hasOwn(styles, name), p.key)
  }
  assert.ok(sprites.every((s) => /^[a-z0-9_-]+$/i.test(s)))
  assert.equal(symbolFor('native_cocaine_flamingos'), 'cocaine_flamingos_blip')
  assert.equal(symbolFor('native_scoop_containers'), 'scoop_containers_blip')
  assert.equal(styles[symbolFor('native_style_magazines')!].tint, '#9eb6f4')
  assert.equal(styles[symbolFor('native_tattoo_magazines')!].tint, '#e386b7')
  for (const set of cards) assert.equal(styles[symbolFor(set.id)!].tint, '#ffd464')
  assert.deepEqual(
    new Set(scans.map((c) => symbolFor(c.id))),
    new Set([
      'landmarks_blip',
      'curiosities_blip',
      'sculptures_blip',
      '1010_murals_blip',
      'no_flusher_tags_blip',
    ]),
  )
})

test('overview retains every physical pin, even with all layers, a repeated collectible and a route', () => {
  const view = { zoom: 2, left: 0, top: 0, ox: 0, oy: 0, width: 1024, height: 1024 }
  const standard = [...cards, ...scans].flatMap((c) => c.points)
  const shared = standard.find((p) => standard.some((q) => p !== q && p.id === q.id))!
  const pair = standard.filter((p) => p.id === shared.id)
  const drawn = projectPins(markers(standard, new Set([shared.id]), [shared], shared), view)
  assert.equal(drawn.length, standard.length)
  assert.equal(new Set(drawn.map((p) => p.marker.place.key)).size, standard.length)
  assert.equal(drawn.filter((p) => p.marker.checked).length, pair.length)
  const selected = drawn.find((p) => p.marker.selected)!.marker
  assert.equal(selected.stop, 1)
  assert.equal(selected.symbol, symbolFor(shared.cat))
  assert.equal(projectPins(markers(places, new Set(), []), view).length, places.length)
})

test('locations at the same entrance have separate click targets and unchanged map coordinates', () => {
  const group = places.filter((p) => p.x === -434.73 && p.y === -522.66)
  assert.ok(group.length > 2)
  const data = markers(group, new Set(), [])
  for (const zoom of [2, 5.4, 9]) {
    const pins = projectPins(data, around(group[0], zoom))
    assert.equal(pins.length, group.length)
    for (const p of pins) {
      assert.ok(Math.abs(p.ax - 400) < 1e-6 && Math.abs(p.ay - 300) < 1e-6)
      assert.ok(Math.hypot(p.x - p.ax, p.y - p.ay) > 8)
      assert.equal(hitTest(pins, p)?.marker.place.key, p.marker.place.key)
    }
    assert.equal(hitTest(pins, { x: 0, y: 0 }), undefined)
  }
})

test('slightly separated pins naturally return to their exact positions on zoom-in', () => {
  const a = cards[0].points[0],
    b = { ...cards[0].points[1], x: a.x + 12, y: a.y }
  const data = markers([a, b], new Set(), [])
  const low = projectPins(data, around(a, 4))
  assert.ok(low[1].x - low[0].x > 18)
  const high = projectPins(data, around(a, 9))
  assert.ok(high.every((p) => p.ax === p.x && p.ay === p.y))
})

test('icons shrink continuously from the city view to maximum zoom, including with every layer active', () => {
  for (const count of [1, 125, 590, places.length, 100000]) {
    for (let z = 5; z < 9; z += 0.125) {
      assert.ok(iconSize(count, z + 0.125) < iconSize(count, z))
    }
    assert.ok(Math.abs(iconSize(count, 4.99999) - iconSize(count, 5)) < 0.001)
    assert.ok(iconSize(count, 9) <= 12)
  }
  assert.equal(iconSize(590, 5), 25)
  assert.equal(iconSize(590, 9), 12)
  assert.ok(iconSize(590, 1.8) < 16)
})

test('selecting a close-up marker exposes its coordinate and keeps the icon and point clickable', () => {
  for (const p of [cards[0].points[0], categories.get('native_cocaine_flamingos')!.points[0]]) {
    const current = markers([p], new Set([p.id]), [p], p)
    const unselected = markers([p], new Set(), [])
    for (const z of [7, 7.75, 9]) {
      const view = around(p, z)
      const visible = projectPins(current, view)
      const pin = visible[0]
      const baseline = projectPins(unselected, view)[0]
      assert.equal(pin.size, baseline.size)
      assert.equal(pin.ax, baseline.x)
      assert.equal(pin.ay, baseline.y)
      assert.ok(pin.ay - pin.y > pin.size * 0.53 + 3)
      assert.equal(hitTest(visible, pin), pin)
      assert.equal(hitTest(visible, { x: pin.ax, y: pin.ay }), pin)
      assert.equal(hitTest(visible, { x: pin.x + 10, y: pin.y }), pin)
    }
  }
})

test('a selected icon leaves the true point visible at every shared location', () => {
  const groups = new Map<string, Place[]>()
  for (const p of places) {
    const key = p.x + ',' + p.y
    const group = groups.get(key)
    if (group) group.push(p)
    else groups.set(key, [p])
  }
  for (const group of groups.values()) {
    if (group.length < 2) continue
    for (const p of group) {
      const data = markers(group, new Set([p.id]), [p], p)
      for (const z of [7, 8, 9]) {
        const pins = projectPins(data, around(p, z))
        const active = pins.find((pin) => pin.marker.selected)!
        assert.ok(Math.hypot(active.x - active.ax, active.y - active.ay) > active.size * 0.53 + 3, p.key)
        assert.equal(hitTest(pins, { x: active.ax, y: active.ay }), active)
        for (const pin of pins) assert.equal(hitTest(pins, pin), pin)
      }
    }
  }
})
