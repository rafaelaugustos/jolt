import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  resolve: {
    alias: {
      '@nativescript/core/animation-frame': fileURLToPath(
        new URL('./test/shims/frame.ts', import.meta.url),
      ),
      '@nativescript/core/ui/styling/style-properties': fileURLToPath(
        new URL('./test/shims/core.ts', import.meta.url),
      ),
      '@nativescript/core/ui/image': fileURLToPath(
        new URL('./test/shims/core.ts', import.meta.url),
      ),
      '@nativescript/core/ui/text-base': fileURLToPath(
        new URL('./test/shims/core.ts', import.meta.url),
      ),
      '@nativescript/core/utils/layout-helper': fileURLToPath(
        new URL('./test/shims/core.ts', import.meta.url),
      ),
      '@nativescript/core': fileURLToPath(
        new URL('./test/shims/core.ts', import.meta.url),
      ),
      'nativescript-vue': fileURLToPath(new URL('./test/shims/vue.ts', import.meta.url)),
    },
  },
  test: {
    include: [
      'test/**/*.spec.{ts,mjs}',
      'docs/.vitepress/theme/**/*.spec.ts',
      'benchmarks/web-lifecycle/*.unit.ts',
      'benchmarks/web-gestures/*.unit.ts',
      'benchmarks/web-composition-portable/*.unit.ts',
    ],
  },
})
