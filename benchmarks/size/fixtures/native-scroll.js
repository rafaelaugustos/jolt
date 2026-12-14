import { scrollLinked } from '@rafaelaugusto/jolt'

export function link(scrollView, bar) {
  return scrollLinked(scrollView, bar, { scaleX: [0, 1] }, { range: [0, 400] })
}
