import { hydrate } from 'svelte'
import App from './App.svelte'
import { hydrated } from '../content.js'
import '../styles.css'

hydrate(App, { target: document.querySelector('#app') })
hydrated('Svelte')
