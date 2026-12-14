import { Component } from '@angular/core'
import {
  JoltAnimateDirective,
  JoltHoverDirective,
  JoltInViewDirective,
  JoltPressDirective,
} from '@rafaelaugusto/jolt/web/angular'
import { features, plans } from '../content.js'

export class App {
  features = features
  plans = plans
}
Component({
  selector: 'app-root',
  imports: [
    JoltAnimateDirective,
    JoltHoverDirective,
    JoltInViewDirective,
    JoltPressDirective,
  ],
  template: `<main class="page">
    <header class="hero">
      <p class="eyebrow" [joltAnimate]="'fadeIn'">Compiled motion · Angular</p>
      <h1 [joltAnimate]="'fadeInUp'">Motion that starts with the first paint</h1>
      <p class="lead" [joltAnimate]="['fadeInUp', { delay: 90 }]">
        Static motion is resolved during the build. The page ships CSS, not animation code.
      </p>
      <div class="actions" [joltAnimate]="['zoomIn', { delay: 180 }]">
        <button class="primary" [joltHover]="{ scale: 1.05, y: -2 }" [joltPress]="{ scale: 0.94 }">
          Get started
        </button>
        <button class="secondary" [joltPress]="{ scale: 0.96 }">Read the guide</button>
      </div>
    </header>
    <ul class="features">
      @for (feature of features; track feature.title; let i = $index) {
        <li
          class="feature"
          [style.--i]="i"
          [joltAnimate]="['fadeInUp', { stagger: 70, delay: 240 }]"
          [joltHover]="[{ y: -6 }, 'snappy']"
        >
          <h2>{{ feature.title }}</h2>
          <p>{{ feature.text }}</p>
        </li>
      }
    </ul>
    <div class="spacer" aria-hidden="true"></div>
    <section class="pricing">
      <h2 [joltInView]="'fadeInUp'">Plans</h2>
      <div class="plans">
        @for (name of plans; track name) {
          <article class="plan" [joltInView]="'zoomIn'" [joltPress]="{ scale: 0.97 }">
            <h3>{{ name }}</h3>
            <p>Everything in the free tier, and more.</p>
          </article>
        }
      </div>
    </section>
  </main>`,
})(App)
