import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests/electron',
  workers: 1,
  timeout: 60000,
  outputDir: '/tmp/pixel-workshop-test-results',
  reporter: 'list'
})
