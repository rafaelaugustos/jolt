export default defineNuxtConfig({
  compatibilityDate: '2026-11-02',
  devtools: { enabled: false },
  experimental: { defaults: { nuxtLink: { prefetch: false } } },
  vite: {
    define: { __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: true },
    // Nuxt's generated absolute and bare unctx imports must agree in Vite 8 SSR.
    ssr: { noExternal: ['unctx'] },
  },
})
