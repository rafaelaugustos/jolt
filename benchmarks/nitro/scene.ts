import type { NitroMotion } from '@rafaelaugusto/jolt-nitro'

export const page = {
  flexGrow: 1,
  justifyContent: 'center',
  paddingHorizontal: 28,
  gap: 14,
} as const
export const track = { height: 108, justifyContent: 'center', paddingLeft: 16 } as const
export const tile = { width: 58, height: 58 } as const
export const button = {
  height: 54,
  justifyContent: 'center',
  alignItems: 'center',
} as const
export const ink = '#11251e'
export const paper = '#eff4e8'
export const mint = '#c7f477'
export const trackColor = '#d6e1d4'

export function travel(owner: NitroMotion, right: boolean) {
  const x = owner.animate(
    { x: right ? 170 : 0 },
    { type: 'spring', duration: 1150, bounce: 0.32 },
  )
  console.log('jolt:nitro:travel', right ? 'right' : 'left', owner.read('x'))
  void x.finished.then((finished) => console.log('jolt:nitro:end', finished))
  return x
}
export function pulse(owner: NitroMotion) {
  const fade = owner.preset('fadeIn')
  const scale = owner.animate(
    { scale: [1, 1.32, 1] },
    { duration: 1300, ease: 'easeInOut' },
  )
  void Promise.all([fade.finished, scale.finished]).then(([opacity, size]) => {
    console.log('jolt:nitro:pulse', opacity, size)
  })
  return scale
}
