import { createWebRuntime } from '../../src/web/public.js'
import { gestures } from '../../src/web/entries/gestures.js'
import { bind } from '../../src/web/entries/values.js'
import { haptic } from '../../src/web/entries/haptics.js'

const motion = createWebRuntime(document)
const viewport = document.getElementById('viewport')!
const scene = document.getElementById('scene')!
const focus = document.getElementById('focus')!
const mode = document.getElementById('mode')!
const pose = document.getElementById('pose')!
const time = document.querySelector('input')!
const cue = document.getElementById('cue')!
const bounds = ({ scale }: { scale: number }) => {
  const dx = (viewport.clientWidth * (scale - 1)) / 2
  const dy = (viewport.clientHeight * (scale - 1)) / 2
  return { left: -dx, right: dx, top: -dy, bottom: dy }
}
const control = gestures(motion, viewport, {
  pan: { bounds, resistance: 0.48 },
  pinch: { min: 1, max: 4 },
  wheel: true,
  spring: { duration: 530, bounce: 0.12 },
  onMove(e) {
    const box = viewport.getBoundingClientRect()
    focus.hidden = false
    focus.style.left = e.clientX - box.left + 'px'
    focus.style.top = e.clientY - box.top + 'px'
    mode.textContent =
      e.contacts === 2
        ? 'Pinch · two contacts'
        : e.contacts
          ? 'Pan · one contact'
          : 'Wheel zoom'
    pose.textContent = e.scale.toFixed(2) + '×'
  },
  onEnd() {
    focus.hidden = true
    mode.textContent = 'Released'
  },
  onSettled() {
    mode.textContent = 'Settled at the edge'
  },
  onCancel() {
    focus.hidden = true
    mode.textContent = 'Cancelled'
  },
})
bind(motion, scene, { x: control.x, y: control.y, scale: control.scale })
document.querySelector('form')!.onsubmit = (event) => {
  event.preventDefault()
  const valid = /^([01]\d|2[0-3]):[0-5]\d$/.test(time.value)
  time.setAttribute('aria-invalid', String(!valid))
  if (valid) {
    cue.textContent = 'Time accepted'
    return
  }
  time.focus()
  motion.animate(time, { x: [0, -12, 11, -8, 5, 0] }, { duration: 350 })
  const impact = haptic(motion, 'light')
  cue.innerHTML = '<strong>Enter a valid time</strong><br>'
  cue.append('Browser vibration · ' + impact.status)
}
window.addEventListener('pagehide', () => motion.dispose(), { once: true })
