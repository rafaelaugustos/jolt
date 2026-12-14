import '@angular/compiler'
import { provideZonelessChangeDetection } from '@angular/core'
import { bootstrapApplication, provideClientHydration } from '@angular/platform-browser'
import { App } from './app.js'
import { hydrated } from '../content.js'
import '../styles.css'

await bootstrapApplication(App, {
  providers: [provideZonelessChangeDetection(), provideClientHydration()],
})
hydrated('Angular')
