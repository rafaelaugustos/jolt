import { vi } from 'vitest'
import './android-driver.cases.js'

vi.mock('@nativescript/core', async () => ({
  ...(await import('./shims/core.js')),
  isAndroid: true,
  isIOS: false,
}))
