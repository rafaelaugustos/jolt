import { useWebMotion } from '@rafaelaugusto/jolt/web/vue'

export function setup(target) {
  const motion = useWebMotion(target)
  return () => motion.animate('fadeInUp')
}
