import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests',
  testMatch: '**/*.spec.ts',
  reporter: 'list',
  timeout: 20000,
  expect: { timeout: 5000 },
  workers: 2,
  use: { browserName: 'chromium', viewport: { width: 1366, height: 820 }, timezoneId: 'Pacific/Auckland' },
})
