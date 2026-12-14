import '@angular/compiler'
import { provideZonelessChangeDetection } from '@angular/core'
import { bootstrapApplication, provideClientHydration } from '@angular/platform-browser'
import { renderApplication } from '@angular/platform-server'
import { App } from './app.js'

export async function render(document) {
  return {
    document: await renderApplication(
      (context) =>
        bootstrapApplication(
          App,
          { providers: [provideZonelessChangeDetection(), provideClientHydration()] },
          context,
        ),
      { document, url: 'http://localhost/', allowedHosts: ['localhost'] },
    ),
  }
}
