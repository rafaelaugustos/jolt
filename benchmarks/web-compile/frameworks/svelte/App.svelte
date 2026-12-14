<script>
  import { animate, hover, inView, press } from '@rafaelaugusto/jolt/web/svelte'
  import { features, plans } from '../content.js'
</script>

<main class="page">
  <header class="hero">
    <p class="eyebrow" use:animate={'fadeIn'}>Compiled motion · Svelte</p>
    <h1 use:animate={'fadeInUp'}>Motion that starts with the first paint</h1>
    <p class="lead" use:animate={['fadeInUp', { delay: 90 }]}>
      Static motion is resolved during the build. The page ships CSS, not animation code.
    </p>
    <div class="actions" use:animate={['zoomIn', { delay: 180 }]}>
      <button class="primary" use:hover={{ scale: 1.05, y: -2 }} use:press={{ scale: 0.94 }}>
        Get started
      </button>
      <button class="secondary" use:press>Read the guide</button>
    </div>
  </header>

  <ul class="features">
    {#each features as feature, i (feature.title)}
      <li
        class="feature"
        style:--i={i}
        use:animate={['fadeInUp', { stagger: 70, delay: 240 }]}
        use:hover={[{ y: -6 }, 'snappy']}
      >
        <h2>{feature.title}</h2>
        <p>{feature.text}</p>
      </li>
    {/each}
  </ul>

  <div class="spacer" aria-hidden="true"></div>

  <section class="pricing">
    <h2 use:inView={'fadeInUp'}>Plans</h2>
    <div class="plans">
      {#each plans as name (name)}
        <article class="plan" use:inView={'zoomIn'} use:press={{ scale: 0.97 }}>
          <h3>{name}</h3>
          <p>Everything in the free tier, and more.</p>
        </article>
      {/each}
    </div>
  </section>
</main>
