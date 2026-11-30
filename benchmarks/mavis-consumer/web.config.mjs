import { defineConfig } from '@playwright/test'
const port = Number(process.env.MAVIS_GATE_PORT || 4731)
const suite = process.env.MAVIS_GATE_SUITE || 'web'
export default defineConfig({
  testDir: 'test/browser',
  testMatch: [
    'jolt-*.candidate.ts',
    'gesture-relations.browser.ts',
    'glyph.browser.ts',
    'physical-motion.browser.ts',
    'kanban-drop.browser.ts',
  ],
  grep: /a drag catches the opening Mavis sheet|a synthetic sensor replay stops|carousel keyboard and nested editor|cached drawing edits|caught sheet resumes|Kanban keeps the moving card|a swipe that starts on a pressable card|a drawing batch updates by id|a sample tilt is labelled|a manual clock, recenter|leaving the board in the middle|a column at capacity rejects/,
  forbidOnly: true,
  retries: 0,
  workers: 2,
  reporter: [
    ['list'],
    ['json', { outputFile: `artifacts/mavis-consumer/${suite}.json` }],
  ],
  outputDir: `artifacts/mavis-consumer/${suite}-browser`,
  use: {
    baseURL: 'http://127.0.0.1:' + port,
    viewport: { width: 390, height: 844 },
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },
  projects: ['chromium', 'firefox', 'webkit'].map((browserName) => ({
    name: browserName,
    use: { browserName },
  })),
  webServer: {
    command:
      'npm run preview --workspace mavis-catalog-web -- --port ' + port + ' --strictPort',
    url: 'http://127.0.0.1:' + port + '/playground/',
    reuseExistingServer: false,
  },
})
