import { generateHydrationScript, renderToString } from 'solid-js/web'
import { App } from './App.jsx'

export const render = () => ({
  head: generateHydrationScript(),
  html: renderToString(() => <App />),
})
