import { expect, test, type Page } from '@playwright/test'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { zxyToTileId } from 'pmtiles'

const app = pathToFileURL(resolve('dist/index.html')).href
const offset = { overview: 4096, left: 262144, right: 294912, detail: 327680 }
const levelStart = (z: number) => (4 ** z - 1) / 3

// A synthetic PMTiles v3 archive. A red overview, two green ranges at
// the starting zoom and blue close-ups make regressions visible in pixels.
async function archive(page: Page) {
  const jpegs = await page.evaluate(() =>
    ['red', 'lime', 'lime', 'blue'].map((color) => {
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = 256
      const ctx = canvas.getContext('2d')!
      ctx.fillStyle = color
      ctx.fillRect(0, 0, 256, 256)
      return canvas.toDataURL('image/jpeg').split(',')[1]
    }),
  )
  const images = jpegs.map((s) => Buffer.from(s, 'base64'))
  const starts = [
    levelStart(8),
    levelStart(13),
    zxyToTileId(13, 127 * 32 + 20, 127 * 32 + 17),
    levelStart(14),
  ]
  const offsets = Object.values(offset)
  const data = Buffer.alloc(384 * 1024)
  data.write('PMTiles')
  data[7] = 3
  data.writeUInt32LE(127, 8)
  data.writeUInt32LE(offset.overview, 56)
  data.set([1, 1, 1, 3, 8, 16], 96)
  let pos = 127
  function write(value: number) {
    while (value >= 128) {
      data[pos++] = 128 + (value % 128)
      value = Math.floor(value / 128)
    }
    data[pos++] = value
  }
  write(starts.length)
  starts.forEach((id, i) => write(id - (starts[i - 1] ?? 0)))
  starts.forEach((id, i) => write((starts[i + 1] ?? levelStart(17)) - id))
  images.forEach((image) => write(image.length))
  offsets.forEach((start, i) => {
    write(start - offset.overview + 1)
    images[i].copy(data, start)
  })
  data.writeUInt32LE(pos - 127, 16)
  return data
}

async function serve(page: Page, respond: (start: number) => Promise<boolean>) {
  const data = await archive(page)
  const reads: number[] = []
  await page.route(/^https?:/, async (route) => {
    if (!route.request().url().endsWith('.pmtiles')) return route.abort()
    const range = /^bytes=(\d+)-(\d+)$/.exec(route.request().headers().range)!
    const start = Number(range[1]),
      end = Number(range[2])
    reads.push(start)
    const headers = { 'Access-Control-Allow-Origin': '*' }
    if (!(await respond(start))) return route.fulfill({ status: 503, headers })
    await route.fulfill({ status: 206, headers, body: data.subarray(start, end + 1) })
  })
  await page.goto(app)
  return reads
}

const colors = (page: Page) =>
  page.locator('.leaflet-tile-pane canvas.leaflet-tile').evaluateAll((tiles) =>
    [
      ...new Set(
        tiles.map((tile) => {
          const [r, g, b, a] = (tile as HTMLCanvasElement).getContext('2d')!.getImageData(50, 50, 1, 1).data
          if (!a) return 'blank'
          return r > 150 ? 'red' : g > 150 ? 'green' : b > 150 ? 'blue' : 'roads'
        }),
      ),
    ].sort(),
  )

test('maximum zoom retains the last sharp parent until detail arrives, skipping intermediate levels', async ({
  page,
}) => {
  let release!: () => void
  const pending = new Promise<void>((resolve) => {
    release = resolve
  })
  const reads = await serve(page, async (start) => {
    if (start === offset.detail) await pending
    return true
  })
  await expect.poll(() => colors(page)).toEqual(['green'])
  await page.locator('.world').focus()
  for (let i = 0; i < 4; i++) await page.keyboard.press('+')
  await expect(page.locator('.world')).toHaveAttribute('data-zoom', '9')
  await expect(page.locator('.world')).not.toHaveClass(/in-motion/)
  await expect.poll(() => reads.filter((n) => n === offset.detail).length).toBe(1)
  // Longer than the fallback timeout. A slow tile must not overwrite a parent with streets.
  await page.waitForTimeout(1400)
  expect(await colors(page)).toEqual(['green'])
  release()
  await expect.poll(() => colors(page)).toEqual(['blue'])
  await expect(page.locator('.offline')).toHaveCount(0)
})

test('a failed range keeps good tiles and retry restores the missing detail', async ({ page }) => {
  let recovering = false
  const reads = await serve(page, async (start) => recovering || start !== offset.right)
  const retry = page.getByRole('button', { name: 'Retry imagery' })
  await expect(retry).toBeVisible()
  await expect(page.locator('.world')).toHaveAttribute('data-style', 'night')
  expect(await colors(page)).toEqual(['green', 'red'])
  expect(reads.filter((n) => n === offset.left)).toHaveLength(1)
  expect(reads.filter((n) => n === offset.right)).toHaveLength(2)
  recovering = true
  await retry.click()
  await expect.poll(() => colors(page)).toEqual(['green'])
  await expect(retry).toHaveCount(0)
  expect(reads.filter((n) => n === offset.left)).toHaveLength(1)
  expect(reads.filter((n) => n === 0)).toHaveLength(1)
})

test('a failed archive header recovers on reconnection without changing map style', async ({ page }) => {
  let online = false
  await serve(page, async () => online)
  await expect(page.locator('.offline')).toBeVisible()
  await expect.poll(() => colors(page)).toEqual(['roads'])
  online = true
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect.poll(() => colors(page)).toEqual(['green'])
  await expect(page.locator('.offline')).toHaveCount(0)
})

test('switching styles at maximum zoom recovers city detail when the close-up fails', async ({ page }) => {
  let blocked = false
  await serve(page, async (start) => !blocked || start !== offset.detail)
  await expect.poll(() => colors(page)).toEqual(['green'])
  await page.locator('.world').focus()
  for (let i = 0; i < 4; i++) await page.keyboard.press('+')
  await expect.poll(() => colors(page)).toEqual(['blue'])
  blocked = true
  await page.getByRole('button', { name: 'Map style' }).click()
  await page.getByRole('button', { name: 'Day', exact: true }).click()
  await expect(page.locator('.world')).toHaveAttribute('data-style', 'day')
  const retry = page.getByRole('button', { name: 'Retry imagery' })
  await expect(retry).toBeVisible()
  await expect.poll(() => colors(page)).toEqual(['green'])
  blocked = false
  await retry.click()
  await expect.poll(() => colors(page)).toEqual(['blue'])
  await expect(retry).toHaveCount(0)
})
