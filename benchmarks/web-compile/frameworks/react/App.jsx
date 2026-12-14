import { useRef } from 'react'
import { useAnimate, useHover, useInView, usePress } from '@rafaelaugusto/jolt/web/react'
import { features, plans } from '../content.js'

function Feature({ feature, index }) {
  const ref = useRef(null)
  useAnimate(ref, ['fadeInUp', { stagger: 70, delay: 240 }])
  useHover(ref, [{ y: -6 }, 'snappy'])
  return (
    <li ref={ref} className="feature" style={{ '--i': index }}>
      <h2>{feature.title}</h2>
      <p>{feature.text}</p>
    </li>
  )
}

function Plan({ name }) {
  const ref = useRef(null)
  useInView(ref, 'zoomIn')
  usePress(ref, { scale: 0.97 })
  return (
    <article ref={ref} className="plan">
      <h3>{name}</h3>
      <p>Everything in the free tier, and more.</p>
    </article>
  )
}

export function App() {
  const eyebrow = useRef(null)
  const title = useRef(null)
  const lead = useRef(null)
  const actions = useRef(null)
  const primary = useRef(null)
  const secondary = useRef(null)
  const heading = useRef(null)
  useAnimate(eyebrow, 'fadeIn')
  useAnimate(title, 'fadeInUp')
  useAnimate(lead, ['fadeInUp', { delay: 90 }])
  useAnimate(actions, ['zoomIn', { delay: 180 }])
  useHover(primary, { scale: 1.05, y: -2 })
  usePress(primary, { scale: 0.94 })
  usePress(secondary)
  useInView(heading, 'fadeInUp')
  return (
    <main className="page">
      <header className="hero">
        <p ref={eyebrow} className="eyebrow">
          Compiled motion · React
        </p>
        <h1 ref={title}>Motion that starts with the first paint</h1>
        <p ref={lead} className="lead">
          Static motion is resolved during the build. The page ships CSS, not animation
          code.
        </p>
        <div ref={actions} className="actions">
          <button ref={primary} className="primary">
            Get started
          </button>
          <button ref={secondary} className="secondary">
            Read the guide
          </button>
        </div>
      </header>
      <ul className="features">
        {features.map((feature, index) => (
          <Feature key={feature.title} feature={feature} index={index} />
        ))}
      </ul>
      <div className="spacer" aria-hidden="true"></div>
      <section className="pricing">
        <h2 ref={heading}>Plans</h2>
        <div className="plans">
          {plans.map((name) => (
            <Plan key={name} name={name} />
          ))}
        </div>
      </section>
    </main>
  )
}
