<script setup lang="ts">
const features = [
  {
    title: 'Entrances',
    text: 'Presets and keyframes become @keyframes with spring easings.',
  },
  { title: 'Stagger', text: 'Each row reads its index from a custom property.' },
  { title: 'Hover and press', text: 'Selectors and transitions, no event listeners.' },
  { title: 'In view', text: 'A view timeline follows the element into the viewport.' },
]
const plans = ['Hobby', 'Team', 'Studio']
</script>

<template>
  <main class="page">
    <header class="hero">
      <p class="eyebrow" v-motion="'fadeIn'">Compiled motion</p>
      <h1 v-motion="'fadeInUp'">Motion that starts with the first paint</h1>
      <p class="lead" v-motion="['fadeInUp', { delay: 90 }]">
        Static motion is resolved during the build. The page ships CSS, not animation
        code.
      </p>
      <div class="actions" v-motion="['zoomIn', { delay: 180 }]">
        <button
          class="primary"
          v-motion:hover="{ scale: 1.05, y: -2 }"
          v-motion:press="{ scale: 0.94 }"
        >
          Get started
        </button>
        <button class="secondary" v-motion:press>Read the guide</button>
      </div>
    </header>

    <ul class="features">
      <li
        v-for="(feature, i) in features"
        :key="feature.title"
        class="feature"
        v-motion="['fadeInUp', { stagger: 70, delay: 240 }]"
        v-motion:hover="[{ y: -6 }, 'snappy']"
        :style="{ '--i': i }"
      >
        <h2>{{ feature.title }}</h2>
        <p>{{ feature.text }}</p>
      </li>
    </ul>

    <div class="spacer" aria-hidden="true"></div>

    <section class="pricing">
      <h2 v-motion:inview="'fadeInUp'">Plans</h2>
      <div class="plans">
        <article
          v-for="plan in plans"
          :key="plan"
          class="plan"
          v-motion:inview="'zoomIn'"
          v-motion:press="{ scale: 0.97 }"
        >
          <h3>{{ plan }}</h3>
          <p>Everything in the free tier, and more.</p>
        </article>
      </div>
    </section>
  </main>
</template>

<style>
:root {
  color-scheme: dark;
  font-family:
    system-ui,
    -apple-system,
    'Segoe UI',
    sans-serif;
  background: #0d0f16;
  color: #e9ebf2;
}
body {
  margin: 0;
}
.page {
  max-width: 880px;
  margin: 0 auto;
  padding: 56px 28px 120px;
}
.eyebrow {
  margin: 0 0 12px;
  color: #7dd3fc;
  font-weight: 600;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  font-size: 13px;
}
h1 {
  margin: 0;
  font-size: 44px;
  line-height: 1.08;
  max-width: 620px;
}
.lead {
  margin: 18px 0 28px;
  max-width: 560px;
  color: #b7bccb;
  font-size: 18px;
  line-height: 1.5;
}
.actions {
  display: flex;
  gap: 12px;
}
button {
  font: inherit;
  font-weight: 600;
  border-radius: 12px;
  padding: 12px 20px;
  border: 0;
  cursor: pointer;
}
.primary {
  background: #38bdf8;
  color: #04121c;
}
.secondary {
  background: #1d2231;
  color: #e9ebf2;
}
.features {
  list-style: none;
  padding: 0;
  margin: 48px 0 0;
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 14px;
}
.feature {
  background: #161a26;
  border: 1px solid #242a3a;
  border-radius: 16px;
  padding: 18px 20px;
}
.feature h2 {
  margin: 0 0 6px;
  font-size: 17px;
}
.feature p,
.plan p {
  margin: 0;
  color: #9aa1b4;
  line-height: 1.45;
}
.spacer {
  height: 70vh;
}
.pricing h2 {
  font-size: 30px;
  margin: 0 0 18px;
}
.plans {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 14px;
}
.plan {
  background: linear-gradient(160deg, #1b2236, #121624);
  border: 1px solid #2a3350;
  border-radius: 18px;
  padding: 22px;
  min-height: 140px;
}
.plan h3 {
  margin: 0 0 8px;
  font-size: 20px;
}
</style>
