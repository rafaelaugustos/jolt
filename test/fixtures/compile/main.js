import { animate } from '@rafaelaugusto/jolt'
import App from './App.vue'

export { App }
export const enter = (view) => animate(view, { opacity: [0, 1], y: [24, 0] }, 'snappy')
