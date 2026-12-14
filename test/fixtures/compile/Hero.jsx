import { useRef } from 'react'
import { useAnimate, usePress } from '@rafaelaugusto/jolt/web/react'

export function Hero() {
  const title = useRef(null)
  const action = useRef(null)
  useAnimate(title, 'fadeInUp')
  usePress(action)
  return (
    <header className="hero">
      <h1 ref={title}>Launch faster</h1>
      <button ref={action}>Get started</button>
    </header>
  )
}
