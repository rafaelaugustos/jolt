import { useRef } from 'react'
import { useAnimate, useHover, useInView, usePress } from '@rafaelaugusto/jolt/web/react'

export function Landing() {
  const title = useRef(null)
  const lead = useRef(null)
  const action = useRef(null)
  const plans = useRef(null)
  useAnimate(title, 'fadeInUp')
  useAnimate(lead, ['fadeInUp', { delay: 90 }])
  useHover(action, { scale: 1.05, y: -2 })
  usePress(action, { scale: 0.94 })
  useInView(plans, 'zoomIn')
  return (
    <main>
      <h1 ref={title}>Launch faster</h1>
      <p ref={lead}>Motion resolved while the app builds.</p>
      <button ref={action}>Get started</button>
      <section ref={plans}>Plans</section>
    </main>
  )
}
