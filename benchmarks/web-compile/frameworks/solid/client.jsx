import { hydrate } from 'solid-js/web'
import { App } from './App.jsx'
import { hydrated } from '../content.js'
import '../styles.css'

hydrate(() => <App />, document.querySelector('#app'))
hydrated('Solid')
