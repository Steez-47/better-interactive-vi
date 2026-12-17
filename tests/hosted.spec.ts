import { expect, test } from '@playwright/test'
import { once } from 'node:events'
import { readFile } from 'node:fs/promises'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { makeSlot } from './fixture'

const site = new URL('https://steez-47.github.io/better-interactive-vi/')
const map = resolve('dist/index.html')
// Browser download managers can bypass Playwright's route interception.
// Serve only the public HTML at the same paths GitHub Pages uses.
const server = createServer((req, res) => {
  if (req.method !== 'GET' || ![site.pathname, site.pathname + 'index.html'].includes(req.url ?? '')) {
    res.writeHead(404).end()
    return
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
  res.end(html)
})
let html: Buffer
let origin: string
test.beforeAll(async () => {
  html = await readFile(map)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Missing test port.')
  origin = 'http://127.0.0.1:' + address.port
})
test.afterAll(() => {
  server.close()
})

test('the Pages site scans locally and downloads a clean, portable map after an import', async ({ page }) => {
  const unexpected: string[] = []
  page.on('pageerror', (error) => unexpected.push(error.message))
  await page.route(/^https?:/, async (route) => {
    const request = route.request()
    const url = request.url()
    if (request.method() !== 'GET' || request.postData() || url.includes('private-test'))
      unexpected.push(request.method() + ' ' + url)
    if (url === origin + site.pathname || url === origin + site.pathname + 'index.html')
      return route.continue()
    if (
      !url.startsWith('https://jeanropke.github.io/GTAVIMap/') &&
      !url.startsWith('https://map-tiles.b-cdn.net/')
    )
      unexpected.push(url)
    await route.abort('internetdisconnected')
  })
  await page.goto(origin + site.pathname)
  await expect(page.locator('.import-banner')).toBeVisible()
  await expect(page.locator('.brand img')).toHaveJSProperty('complete', true)
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', site.href)
  await page.getByLabel('Choose PS5 saves').setInputFiles({
    name: 'private-test.jsav',
    mimeType: 'application/octet-stream',
    buffer: makeSlot(),
  })
  await page.getByRole('button', { name: 'Apply progress' }).click()
  await expect(page.locator('.save-title')).toContainText('private-test.jsav')
  await page.reload()
  await expect(page.locator('.save-title')).toContainText('private-test.jsav')
  await page.getByRole('button', { name: 'Settings and data' }).click()
  const download = page.waitForEvent('download')
  await page.getByRole('link', { name: 'Download the offline map' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('Leonida-Atlas-Offline.html')
  expect((await readFile(await file.path())).equals(html)).toBe(true)

  await page.goto(pathToFileURL(map).href)
  await expect(page.locator('.import-banner')).toBeVisible()
  await page.getByRole('button', { name: 'Settings and data' }).click()
  await expect(page.getByRole('link', { name: 'Download the offline map' })).toHaveCount(0)
  expect(unexpected).toEqual([])
})
