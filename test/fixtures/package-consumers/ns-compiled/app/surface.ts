import { Button, Image, Label, ScrollView, StackLayout } from '@nativescript/core'
import {
  animate,
  animateItems,
  animateLayout,
  animateSize,
  animateText,
  conceal,
  confetti,
  decay,
  drag,
  followKeyboard,
  gradient,
  gradientText,
  haptic,
  imageEffect,
  liquid,
  loader,
  motionBehaviors,
  motionScope,
  motionValue,
  nativeGestureRecognizer,
  onKeyboard,
  pointerFollow,
  press,
  reveal,
  rollTo,
  scrollLinked,
  sequence,
  shimmer,
  springValue,
  symbolEffect,
  timeline,
  viewportEnter,
  withTimelineCues,
  zoomable,
} from '@rafaelaugusto/jolt'

/** The main entry's native APIs, so the compiler translates every module they reach. */
export function useSurface(root: StackLayout) {
  const scroll = new ScrollView()
  const content = new StackLayout()
  const label = new Label()
  label.text = '12'
  const image = new Image()
  const button = new Button()
  const list = new StackLayout()
  content.addChild(label)
  content.addChild(image)
  content.addChild(button)
  content.addChild(list)
  scroll.content = content
  root.addChild(scroll)
  const scope = motionScope()
  scope.add(press(button))
  scope.add(drag(label))
  scope.add(followKeyboard(content))
  scope.add(onKeyboard(() => {}))
  scope.add(scrollLinked(scroll, label, { opacity: [1, 0] }, { range: [0, 200] }))
  scope.add(animateItems(list, 'fadeInUp'))
  scope.add(viewportEnter(label))
  scope.add(pointerFollow(label))
  scope.add(zoomable(image))
  scope.add(animate(label, { scale: 1.2 }, 'bouncy'))
  scope.add(decay(label, { x: 400 }))
  scope.add(animateLayout(list, () => list.addChild(new Label())))
  scope.add(animateSize(list, { height: 300 }))
  scope.add(animateText(label))
  scope.add(rollTo(label, 42))
  scope.add(reveal(image))
  scope.add(conceal(image))
  scope.add(shimmer(label))
  scope.add(loader(button))
  scope.add(liquid(button))
  scope.add(confetti(content))
  scope.add(imageEffect(image, 'ripple'))
  scope.add(symbolEffect(image, 'bounce'))
  scope.add(gradient(content, { type: 'linear', colors: ['#f00', '#00f'] }))
  scope.add(gradientText(label, { colors: ['#f00', '#00f'] }))
  scope.add(sequence([[label, { opacity: 0.5 }]]))
  haptic('light')
  const value = motionValue(0)
  const spring = springValue(value)
  scope.add(animate(value, 10))
  spring.dispose()
  nativeGestureRecognizer(new Object())
  const behaviors = motionBehaviors({
    idle: {
      run(context) {
        context.scope.add(animate(label, { opacity: [0.5, 1] }))
        const tick = context.guard((offset: number) => label.translateX === offset)
        tick(1)
      },
    },
  })
  behaviors.request('idle')
  const cued = withTimelineCues(timeline([[label, { x: [0, 20] }]]), [
    { name: 'hit', at: 100, effect: () => {} },
  ])
  return [scope, behaviors, cued]
}
