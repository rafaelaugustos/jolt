import { defineConfig } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const url = 'http://127.0.0.1:' + (process.env.JOLT_EFFECTS_PORT ?? 4297)

export default defineConfig({
  testDir: '.',
  testMatch: '*.spec.ts',
  outputDir: './results',
  timeout: 30000,
  fullyParallel: true,
  workers: 3,
  retries: 0,
  reporter: [
    ['list'],
    [
      'json',
      { outputFile: fileURLToPath(new URL('./results/report.json', import.meta.url)) },
    ],
  ],
  use: {
    baseURL: url,
    viewport: { width: 920, height: 740 },
    trace: 'retain-on-failure',
  },
  projects: ['chromium', 'firefox', 'webkit'].map((browserName) => ({
    name: browserName,
    use: { browserName },
  })),
  webServer: {
    command: `${process.execPath} benchmarks/web-effects/server.mjs`,
    cwd: fileURLToPath(new URL('../../', import.meta.url)),
    url,
    reuseExistingServer: false,
  },
})
