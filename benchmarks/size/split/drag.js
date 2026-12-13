import { drag } from '@rafaelaugusto/jolt/web/gestures'
import { motion } from './motion.js'

export const card = drag(motion, document.querySelector('.card'), { axis: 'x' })
