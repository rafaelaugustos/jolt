import { hydrateRoot } from 'react-dom/client'
import { App } from './App.jsx'
import { hydrated } from '../content.js'
import '../styles.css'

hydrateRoot(document.querySelector('#app'), <App />)
hydrated('React')
