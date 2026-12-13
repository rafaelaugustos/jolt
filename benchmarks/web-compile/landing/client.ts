import { createSSRApp } from 'vue'
import App from './App.vue'

declare global {
  interface Window {
    hydrated?: number
  }
}

createSSRApp(App).mount('#app')
window.hydrated = performance.now()
