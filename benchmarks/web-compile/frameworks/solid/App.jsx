import { For } from 'solid-js'
import { animate, hover, inView, press } from '@rafaelaugusto/jolt/web/solid'
import { features, plans } from '../content.js'

export function App() {
  return (
    <main class="page">
      <header class="hero">
        <p class="eyebrow" use:animate={'fadeIn'}>
          Compiled motion · Solid
        </p>
        <h1 use:animate={'fadeInUp'}>Motion that starts with the first paint</h1>
        <p class="lead" use:animate={['fadeInUp', { delay: 90 }]}>
          Static motion is resolved during the build. The page ships CSS, not animation
          code.
        </p>
        <div class="actions" use:animate={['zoomIn', { delay: 180 }]}>
          <button
            class="primary"
            use:hover={{ scale: 1.05, y: -2 }}
            use:press={{ scale: 0.94 }}
          >
            Get started
          </button>
          <button class="secondary" use:press={{ scale: 0.96 }}>
            Read the guide
          </button>
        </div>
      </header>
      <ul class="features">
        <For each={features}>
          {(feature, index) => (
            <li
              class="feature"
              style={{ '--i': index() }}
              use:animate={['fadeInUp', { stagger: 70, delay: 240 }]}
              use:hover={[{ y: -6 }, 'snappy']}
            >
              <h2>{feature.title}</h2>
              <p>{feature.text}</p>
            </li>
          )}
        </For>
      </ul>
      <div class="spacer" aria-hidden="true"></div>
      <section class="pricing">
        <h2 use:inView={'fadeInUp'}>Plans</h2>
        <div class="plans">
          <For each={plans}>
            {(name) => (
              <article class="plan" use:inView={'zoomIn'} use:press={{ scale: 0.97 }}>
                <h3>{name}</h3>
                <p>Everything in the free tier, and more.</p>
              </article>
            )}
          </For>
        </div>
      </section>
    </main>
  )
}
