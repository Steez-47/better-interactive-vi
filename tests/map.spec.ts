import { test, expect, type Page } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { zipSync } from 'fflate'
import { bundle, cardKeys, makeSlot } from './fixture'
import { byId, byKey, itemId } from '../src/catalog'
import { parseProfile } from '../src/progress'

const app = pathToFileURL(resolve('dist/index.html')).href
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first()
const load = (page: Page) =>
  page
    .getByLabel('Choose PS5 saves')
    .setInputFiles({ name: 'demo.zip', mimeType: 'application/zip', buffer: bundle() })
const card = byId.get(itemId(cardKeys[0]))![0]
const errors = new WeakMap<Page, string[]>()
test.beforeEach(async ({ page }) => {
  const issues: string[] = []
  errors.set(page, issues)
  page.on('pageerror', (e) => issues.push(e.message))
  // A save import must work without a server or any successful network call.
  await page.route(/^https?:/, (route) => {
    if (route.request().method() !== 'GET') issues.push(route.request().method())
    return route.abort('internetdisconnected')
  })
  await page.goto(app)
  await expect(page.locator('.world')).toHaveClass(/leaflet-container/)
  await expect(page.locator('.leaflet-tile-loaded').first()).toBeAttached()
})
test.afterEach(({ page }) => {
  expect(errors.get(page)).toEqual([])
})

test('the save guide opens the ZIP picker and explains a single-slot export', async ({ page }) => {
  await button(page, 'Save guide').click()
  const guide = page.locator('.save-guide')
  await expect(guide).toContainText('volunteer console')
  await expect(guide).toContainText('Decrypt all and export')
  await expect(guide.getByRole('link', { name: 'GarlicTransfer' })).toHaveAttribute(
    'href',
    'https://github.com/earthonion/GarlicTransfer/releases/latest',
  )
  const selection = page.waitForEvent('filechooser')
  await button(page, 'Choose decrypted ZIP').click()
  await (
    await selection
  ).setFiles({
    name: 'single.zip',
    mimeType: 'application/zip',
    buffer: Buffer.from(zipSync({ 'root/SARC0000': makeSlot() })),
  })
  await expect(page.locator('.picked')).toContainText('SARC0000')
  await expect(page.locator('.picked')).toContainText('One readable save in this ZIP')
  await button(page, 'Cancel').click()
  await button(page, 'Settings and data').click()
  await button(page, 'Get a decrypted save with GarlicTransfer').click()
  await expect(guide).toBeVisible()
  await button(page, 'Close dialog').click()
  await load(page)
  await expect(page.locator('.picked')).toContainText('memory.dat')
  await expect(page.locator('.picked .explain')).toHaveCount(0)
})

test('previews the newest slot, applies just its records, persists and warns on older imports', async ({
  page,
}) => {
  await load(page)
  await expect(page.locator('.slot-scroll button').first()).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('.picked')).toContainText('memory.dat')
  await expect(page.locator('.report-notes')).toContainText('3 card pickups · 2 distinct cards · 1 WAiNK')
  await page.locator('.compare summary').click()
  await expect(page.getByLabel('Earlier save')).toHaveValue('0')
  await expect(page.locator('.comparison-counts')).toContainText('+2 cards · +0 WAiNK')
  await expect(page.locator('.save-title')).toHaveCount(0)
  await page.locator('.compare summary').click()
  await button(page, 'Apply progress').click()
  await expect(page.locator('.save-title')).toContainText('44% story')
  await expect(page.locator('.progress-row').first()).toContainText('2 / 480')
  await page.reload()
  await expect(page.locator('.save-title')).toContainText('memory.dat')
  await load(page)
  await page.locator('.slot-scroll button').last().click()
  await expect(page.getByText('This slot is older than your current save.')).toBeVisible()
  await button(page, 'Sync with save').click()
  await expect(page.locator('.delta')).toContainText('−2 ticks')
  await button(page, 'Apply progress').click()
  await expect(page.locator('.save-title')).toContainText('SARC0010')
  await button(page, 'Undo').click()
  await expect(page.locator('.save-title')).toContainText('memory.dat')
  await expect(page.locator('.progress-row').first()).toContainText('2 / 480')
})

test('a clicked marker opens, can be checked, filtered, and located by name', async ({ page }) => {
  const visible = page.locator('.dot')
  const index = await visible.evaluateAll((elements) =>
    elements.findIndex((e) => {
      const b = e.getBoundingClientRect()
      return b.left > 440 && b.right < 1200 && b.top > 125 && b.bottom < 680
    }),
  )
  expect(index).toBeGreaterThanOrEqual(0)
  const dot = visible.nth(index)
  const key = await dot.getAttribute('data-key')
  await dot.click()
  await expect(page.locator('.detail')).toBeVisible()
  await button(page, 'Mark found').click()
  await expect(page.locator('.dot.selected')).toHaveClass(/checked/)
  await button(page, 'Close location').click()
  await button(page, 'Remaining').click()
  await expect(page.locator('.dot[data-key="' + key + '"]')).toHaveCount(0)
  await button(page, 'Found').click()
  await expect(page.locator('.dot[data-key="' + key + '"]')).toHaveCount(1)
  await page.keyboard.press('/')
  await page.getByLabel('Search locations').fill(card.name)
  await page.locator('.place-select').first().click()
  await expect(page.locator('.detail h2')).toHaveText(card.name)
  await button(page, 'Add to route').click()
  await page.locator('nav button').last().click()
  await expect(page.locator('.stop-line')).toHaveCount(1)
})

test('can browse by set, plan from the save and restore a local backup', async ({ page }) => {
  await load(page)
  await button(page, 'Apply progress').click()
  await button(page, 'Layers').click()
  await button(page, 'Browse Collectible Cards').click()
  await expect(page.getByLabel('Filter by set').locator('option')).toHaveCount(19)
  await page.locator('.submodes button').last().click()
  await expect(page.locator('.place-line')).toHaveCount(2)
  await page.locator('.place-select').first().click()
  await expect(page.locator('.evidence')).toContainText('Recorded in memory.dat')
  await button(page, 'Close location').click()
  await page.locator('nav button').last().click()
  await button(page, 'Add 5 nearest remaining').click()
  await expect(page.locator('.stop-line')).toHaveCount(5)
  await expect(page.locator('.distance-card')).toBeVisible()
  await expect(page.locator('path.leaflet-interactive, .leaflet-overlay-pane path').first()).toBeAttached()
  await button(page, 'Add a personal pin').click()
  await page.getByLabel('Pin name').fill('Test hideout')
  await page.getByLabel('Note', { exact: true }).fill('Remember the gate')
  await button(page, 'Save pin').click()
  await expect(page.locator('.detail')).toContainText('Remember the gate')
  await button(page, 'Mark found').click()
  await button(page, 'Add to route').click()
  await button(page, 'Settings and data').click()
  const downloaded = page.waitForEvent('download')
  await button(page, 'Export map backup').click()
  const file = await downloaded
  const bytes = await readFile(await file.path())
  const backup = parseProfile(bytes.toString())
  expect(backup.pins.map((p) => p.name)).toEqual(['Test hideout'])
  expect(backup.route).toHaveLength(6)
  await button(page, 'Reset progress').click()
  await button(page, 'Confirm reset of all ticks and save data').click()
  await expect(page.locator('.save-title')).toHaveCount(0)
  await page
    .getByLabel('Choose map backup')
    .setInputFiles({ name: file.suggestedFilename(), mimeType: 'application/json', buffer: bytes })
  await button(page, 'Restore backup').click()
  await expect(page.locator('.save-title')).toContainText('memory.dat')
  await page.reload()
  await page.locator('nav button').last().click()
  await expect(page.locator('.stop-line')).toHaveCount(6)
  await expect(page.locator('.stop-line').last()).toContainText('Test hideout')
})

test('offline fallback and map style switching preserve layout on resize', async ({ page }) => {
  await expect(page.locator('.offline')).toBeVisible()
  await button(page, 'Map style').click()
  await button(page, 'Roads').click()
  await expect(page.locator('.offline')).toHaveCount(0)
  await expect(page.locator('.world')).toHaveClass(/leaflet-container/)
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.locator('.world')).toHaveCSS('height', '844px')
  await expect(page.locator('.side-foot')).toBeInViewport()
  await load(page)
  await expect(page.getByRole('dialog')).toBeInViewport()
  await button(page, 'Apply progress').click()
  const chooser = page.waitForEvent('filechooser')
  await button(page, 'Import save').click()
  await (await chooser).setFiles([])
  await button(page, 'Collapse menu').click()
  await button(page, 'Zoom in').click()
  await expect(page.locator('.world')).toHaveCSS('width', '390px')
  await expect(page.locator('.leaflet-tile-loaded').first()).toBeAttached()
})

test('invalid saves and backups leave existing data intact', async ({ page }) => {
  await load(page)
  await button(page, 'Apply progress').click()
  for (const name of ['memory.dat', 'progress.json', 'story.zip']) {
    await page
      .getByLabel('Choose PS5 saves')
      .setInputFiles({ name, mimeType: 'application/octet-stream', buffer: Buffer.from('broken') })
    await expect(page.getByRole('alert')).toBeVisible()
    await expect(page.locator('.save-title')).toContainText('memory.dat')
    await button(page, 'Dismiss notification').click()
  }
})

test.describe('small touch layout', () => {
  test.use({ viewport: { width: 320, height: 568 }, hasTouch: true })
  test('import, review and navigate on a narrow phone', async ({ page }) => {
    await button(page, 'Open map menu').click()
    await button(page, 'Save guide').click()
    await expect(button(page, 'Choose decrypted ZIP')).toBeInViewport()
    expect(await page.locator('.save-guide').evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    await button(page, 'Close dialog').click()
    await load(page)
    await expect(page.locator('.slot-scroll')).toBeVisible()
    await expect(button(page, 'Apply progress')).toBeInViewport()
    await button(page, 'Apply progress').click()
    await expect(page.locator('.save-title')).toContainText('memory.dat')
    await button(page, 'View save report').click()
    await page.getByText('Collectible cards', { exact: false }).filter({ hasText: '480' }).last().click()
    await expect(page.getByText('3 pickups · 2 distinct · 0 in pockets')).toBeVisible()
    await button(page, 'Close dialog').click()
    await page.getByLabel('Search locations').fill(card.name)
    await page.locator('.place-select').first().click()
    await expect(page.locator('.sidebar')).toHaveCount(0)
    await expect(page.locator('.detail h2')).toHaveText(card.name)
    await expect(page.locator('.detail footer')).toBeInViewport()
  })
})

const zoom = (page: Page) => page.locator('.world').evaluate((el) => Number(el.getAttribute('data-zoom')))
const settled = async (page: Page) => {
  await expect(page.locator('.world')).not.toHaveClass(/in-motion/)
}

async function isolatedMarker(page: Page) {
  const anchor = await page.locator('.dot').evaluateAll((elements) => {
    const centers = elements.map((e) => {
      const rect = e.getBoundingClientRect()
      return { key: e.getAttribute('data-key'), x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 }
    })
    return centers.find(
      (p) =>
        p.x > 460 &&
        p.x < 1200 &&
        p.y > 130 &&
        p.y < 670 &&
        centers.every((q) => q === p || Math.hypot(p.x - q.x, p.y - q.y) > 68),
    )
  })
  expect(anchor).toBeTruthy()
  return anchor!
}

test('middle-click toggles in place, supports undo and persists across filters and reloads', async ({
  page,
}) => {
  const { x, y, key } = await isolatedMarker(page)
  const dot = page.locator('.dot[data-key="' + key + '"]')
  const before = await dot.boundingBox()
  const level = await zoom(page)
  const toggle = () => page.mouse.click(x, y, { button: 'middle' })
  await toggle()
  await expect(dot).toHaveClass(/checked/)
  await expect(page.locator('.detail, .dot.selected, [role="dialog"]')).toHaveCount(0)
  await expect(page.locator('.toast')).toContainText(byKey.get(key!)!.name)
  expect(await zoom(page)).toBe(level)
  expect(await dot.boundingBox()).toEqual(before)
  await toggle()
  await expect(dot).not.toHaveClass(/checked/)
  await expect(page.locator('.toast')).toContainText('Unmarked · ' + byKey.get(key!)!.name)
  await expect(page.locator('.detail, .dot.selected')).toHaveCount(0)
  expect(await dot.boundingBox()).toEqual(before)
  await button(page, 'Undo').click()
  await expect(dot).toHaveClass(/checked/)
  await button(page, 'Found').click()
  await dot.click({ button: 'middle' })
  await expect(dot).toHaveCount(0)
  await button(page, 'Remaining').click()
  await expect(dot).toBeVisible()
  await toggle()
  await expect(dot).toHaveCount(0)
  await button(page, 'Undo').click()
  await expect(dot).toBeVisible()
  await toggle()
  await expect(dot).toHaveCount(0)
  await page.reload()
  await button(page, 'Found').click()
  await expect(dot).toHaveClass(/checked/)
  await dot.click()
  await expect(page.locator('.detail h2')).toHaveText(byKey.get(key!)!.name)
})

test('middle-click can uncheck an imported card in Found and keep it unchecked after a reload', async ({
  page,
}) => {
  await load(page)
  await button(page, 'Apply progress').click()
  await button(page, 'Found').click()
  await button(page, 'Fit Leonida').click()
  await settled(page)
  const dot = page.locator('.dot[data-key="' + card.key + '"]')
  await expect(dot).toHaveClass(/checked/)
  await dot.click()
  await settled(page)
  await dot.click({ button: 'middle' })
  await expect(dot).toHaveCount(0)
  await expect(page.locator('.detail')).toHaveCount(0)
  await expect(page.locator('.progress-row').first()).toContainText('1 / 480')
  await page.reload()
  await button(page, 'Progress').click()
  await expect(page.locator('.progress-row').first()).toContainText('1 / 480')
  await expect(page.locator('.save-title')).toContainText('memory.dat')
})

test('middle-click ignores a drag and toggles the hovered icon in a dense overview', async ({ page }) => {
  const { x, y } = await isolatedMarker(page)
  await page.mouse.move(x, y)
  await page.mouse.down({ button: 'middle' })
  await page.mouse.move(x + 40, y)
  await page.mouse.up({ button: 'middle' })
  await page.mouse.click(x + 40, y, { button: 'middle' })
  await expect(page.locator('.dot.checked, .detail, .toast')).toHaveCount(0)
  await button(page, 'Show all').click()
  await expect(page.locator('.dot')).toHaveCount(0)
  await page.mouse.move(x, y)
  const hovered = page.locator('.dot')
  await expect(hovered).toHaveCount(1)
  const key = await hovered.getAttribute('data-key')
  await page.mouse.click(x, y, { button: 'middle' })
  await expect(hovered).toHaveClass(/checked/)
  await expect(hovered).toHaveAttribute('data-key', key!)
  await expect(page.locator('.detail')).toHaveCount(0)
  await page.mouse.click(x, y, { button: 'middle' })
  await expect(hovered).toHaveAttribute('data-key', key!)
  await expect(hovered).not.toHaveClass(/checked/)
  await button(page, 'Undo').click()
  await button(page, 'Found').click()
  await expect(page.locator('.dot[data-key="' + key + '"]')).toHaveClass(/checked/)
})

test('wheel zoom moves through fractional frames and keeps the chosen icon under the pointer', async ({
  page,
}) => {
  const { x, y, key } = await isolatedMarker(page)
  const before = await zoom(page)
  await page.mouse.move(x, y)
  await page.evaluate(() => {
    const w = document.querySelector<HTMLElement>('.world')!
    const frames: number[] = []
    const observer = new MutationObserver(() => {
      frames.push(Number(w.dataset.zoom))
      w.dataset.samples = frames.join(',')
    })
    observer.observe(w, { attributeFilter: ['data-zoom'] })
  })
  await page.mouse.wheel(0, -80)
  await expect.poll(() => zoom(page)).toBeGreaterThan(before)
  await settled(page)
  const after = await zoom(page)
  const samples = (await page.locator('.world').getAttribute('data-samples'))!.split(',').map(Number)
  expect(samples.filter((z) => z > before && z < after).length).toBeGreaterThan(1)
  expect(samples.every((z, i) => !i || z >= samples[i - 1])).toBeTruthy()
  expect(after * 4).not.toBeCloseTo(Math.round(after * 4), 3)
  const box = (await page.locator('.dot[data-key="' + key + '"]').boundingBox())!
  expect(Math.hypot(box.x + box.width / 2 - x, box.y + box.height / 2 - y)).toBeLessThan(2.5)
  await page.mouse.wheel(0, 80)
  await expect.poll(() => zoom(page)).toBeLessThan(after)
  await settled(page)
  expect(await zoom(page)).toBeCloseTo(before, 3)
})

test('buttons accumulate, keyboard zoom works and reduced motion takes effect', async ({ page }) => {
  const initial = await zoom(page)
  await button(page, 'Zoom in').click()
  await button(page, 'Zoom in').click()
  await settled(page)
  expect(await zoom(page)).toBeCloseTo(initial + 2)
  await page.locator('.world').focus()
  await page.keyboard.press('-')
  await settled(page)
  expect(await zoom(page)).toBeCloseTo(initial + 1)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await button(page, 'Zoom out').click()
  expect(await zoom(page)).toBeCloseTo(initial)
  await expect(page.locator('.world')).not.toHaveClass(/in-motion/)
})

test('individual card, WAiNK and flamingo icons survive overview, checks and dense layers', async ({
  page,
}) => {
  await button(page, 'Fit Leonida').click()
  await settled(page)
  await expect(page.locator('.cluster')).toHaveCount(0)
  await expect(page.locator('.dot')).toHaveCount(590)
  await expect(page.locator('.dot[data-icon="jack_of_hearts_blip"]').first()).toBeAttached()
  await expect(page.locator('.dot[data-icon="landmarks_blip"]').first()).toBeAttached()
  await button(page, 'Exploration').click()
  await button(page, 'Only Cocaine Flamingos').click()
  await expect(page.locator('.dot[data-icon="cocaine_flamingos_blip"]')).toHaveCount(125)
  await expect(page.locator('.category-label img[data-icon="cocaine_flamingos_blip"]')).toHaveCount(1)
  const pick = page.locator('.dot').nth(3)
  await pick.click()
  await button(page, 'Mark found').click()
  await expect(page.locator('.dot.selected.checked')).toHaveAttribute('data-icon', 'cocaine_flamingos_blip')
  await button(page, 'Close location').click()
  await button(page, 'Fit Leonida').click()
  await settled(page)
  await button(page, 'Show all').click()
  await expect(page.locator('canvas.symbols')).toHaveAttribute('data-count', '16528')
  await expect(page.locator('.cluster')).toHaveCount(0)
})

test('each location sharing a single entrance has an independent target', async ({ page }) => {
  const points = Array.from(byKey.values()).filter((p) => p.x === -434.73 && p.y === -522.66)
  await button(page, 'Robberies').click()
  await button(page, 'Only ATM (Towable)').click()
  for (const p of points) {
    const dot = page.locator('.dot[data-key="' + p.key + '"]')
    expect(
      await dot.evaluate((el) => {
        const b = el.getBoundingClientRect()
        return document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2)?.closest('.dot') === el
      }),
    ).toBe(true)
  }
  const middle = points[Math.floor(points.length / 2)]
  await page.locator('.dot[data-key="' + middle.key + '"]').click()
  await settled(page)
  await expect(page.locator('.dot.selected')).toHaveAttribute('data-key', middle.key)
  await expect(page.locator('.detail h2')).toHaveText(middle.name)
})

test('small wheel inputs accumulate during a gesture and reverse immediately', async ({ page }) => {
  const samples = await page.locator('.world').evaluate(async (world) => {
    const zoom = () => Number(world.getAttribute('data-zoom'))
    const values = [zoom()]
    for (const deltaY of [-7, -7, -7, -7, -7, 8, 8, 8, 8, 8]) {
      world.dispatchEvent(
        new WheelEvent('wheel', { deltaY, clientX: 883, clientY: 420, bubbles: true, cancelable: true }),
      )
      await new Promise(requestAnimationFrame)
      values.push(zoom())
    }
    return values
  })
  expect(samples[5]).toBeGreaterThan(samples[0])
  expect(samples[6]).toBeLessThan(samples[5])
  expect(samples[10]).toBeLessThan(samples[6])
  await settled(page)
})

test('painted icons shrink on zoom-in while remaining easy to click', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { x, y, key } = await isolatedMarker(page)
  const dot = page.locator('.dot[data-key="' + key + '"]')
  // Measure opaque pixels on the map, independently of the button hit area.
  const footprint = () =>
    dot.evaluate((el) => {
      const canvas = document.querySelector<HTMLCanvasElement>('canvas.symbols')!
      const map = canvas.getBoundingClientRect(),
        button = el.getBoundingClientRect()
      const scale = canvas.width / map.width
      const cx = Math.round((button.left + button.width / 2 - map.left) * scale)
      const cy = Math.round((button.top + button.height / 2 - map.top) * scale)
      const image = canvas.getContext('2d')!.getImageData(cx - 24, cy - 24, 48, 48).data
      let pixels = 0
      for (let i = 3; i < image.length; i += 4) if (image[i] > 40) pixels++
      return pixels
    })
  const city = await footprint()
  const closer = () =>
    page.locator('.world').evaluate(
      (map, at) => {
        map.dispatchEvent(
          new WheelEvent('wheel', {
            clientX: at.x,
            clientY: at.y,
            deltaY: -190,
            cancelable: true,
            bubbles: true,
          }),
        )
      },
      { x, y },
    )
  await closer()
  await closer()
  const street = await footprint()
  await closer()
  await closer()
  const detail = await footprint()
  expect(await zoom(page)).toBe(9)
  expect(city).toBeGreaterThan(street)
  expect(street).toBeGreaterThan(detail)
  expect(detail).toBeLessThan(city * 0.4)
  expect(detail).toBeGreaterThan(8)
  const box = (await dot.boundingBox())!
  // This is outside the small button but inside the map's generous picking radius.
  await page.mouse.click(box.x + box.width / 2 + 10, box.y + box.height / 2, { button: 'middle' })
  await expect(dot).toHaveClass(/checked/)
  await expect(page.locator('.detail')).toHaveCount(0)
  await page.mouse.click(box.x + box.width / 2 + 10, box.y + box.height / 2)
  await expect(page.locator('.dot.selected')).toHaveAttribute('data-key', key!)
  await expect(page.locator('.detail')).toBeVisible()
  expect(await zoom(page)).toBe(9)
})
