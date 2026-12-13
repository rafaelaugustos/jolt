<script>
import { animate } from '@rafaelaugusto/jolt'
export const show = (view) => animate(view, 'popIn', { duration: 300 })
export default {}
</script>
<template>
  <section class="hero" v-motion="'fadeInUp'">
    <button v-motion:press>Go</button>
  </section>
</template>
