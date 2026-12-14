import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const port = Number(process.env.JOLT_NATIVE_SCROLL_PORT ?? 4331)
// JOLT_SHEET_ENTRIES=split runs the sheets from the single-execution entries.
const results =
  process.env.JOLT_SHEET_ENTRIES === 'split' ? './results/split' : './results'

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: results,
  timeout: 30000,
  fullyParallel: true,
  workers: 3,
  retries: 0,
  reporter: [['list'], ['json', { outputFile: `${results}/report.json` }]],
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 920, height: 740 },
    trace: 'retain-on-failure',
  },
  projects: ['chromium', 'firefox', 'webkit'].map((browserName) => ({
    name: browserName,
    use: { browserName },
  })),
  webServer: {
    command: `${process.execPath} benchmarks/web-native-scroll/server.mjs`,
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false,
  },
})
