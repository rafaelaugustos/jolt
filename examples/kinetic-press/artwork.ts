import type { ViewProps } from 'nitro-ui-renderer'

export type Layout = NonNullable<ViewProps['layout']>
export type Ink = {
  background?: string
  cornerRadius?: number
  borderColor?: string
  rotate?: number
}
export type Command = 'next' | 'transport' | 'notes' | 'close' | 'intro' | 'reduce'
export interface Piece {
  layout: Layout
  style?: Ink
  children?: Piece[]
  key?: string
  motion?: string
  command?: Command
  label?: string
  type?: {
    text: string
    size: number
    color: string
    face: 'display' | 'mono' | 'body'
    bold?: boolean
  }
}

export const paper = '#F6F2E8'
export const ink = '#191B19'
export const prints = [
  {
    title: 'Sunsplice',
    family: 'Solar study',
    caption: 'Light breaks into eight bands.',
    ground: '#F8734E',
    dark: '#221F25',
    light: '#FFE5AF',
    middle: '#AA352E',
    note: 'A sun cut into eight horizontal bands. Watch the two inks drift apart, then fall back into register.',
  },
  {
    title: 'Undertow',
    family: 'Wave study',
    caption: 'Seven columns trace a wave.',
    ground: '#264FAF',
    dark: '#122452',
    light: '#E0F2E9',
    middle: '#95CBE2',
    note: 'Seven columns follow the crest of a wave. Each starts a little later than its neighbour.',
  },
  {
    title: 'Night Bloom',
    family: 'Radial study',
    caption: 'Petals turn around a fixed centre.',
    ground: '#392C45',
    dark: '#261F32',
    light: '#E4F47F',
    middle: '#BEA4E6',
    note: 'Eight petals spiral around a fixed centre. Their rotation and their changing proportions give the flower its pulse.',
  },
] as const
export const box = (
  layout: Layout,
  style: Ink = {},
  children: Piece[] = [],
  extra: Partial<Piece> = {},
): Piece => ({ layout, style, children, ...extra })
export const absolute = (
  left: number,
  top: number,
  width: number,
  height: number,
): Layout => ({ position: 'absolute', left, top, width, height })
export const shape = (
  x: number,
  y: number,
  w: number,
  h: number,
  background: string,
  cornerRadius = 0,
  rotate = 0,
) => box(absolute(x, y, w, h), { background, cornerRadius, rotate })
const count = (n: number, make: (i: number) => Piece) =>
  Array.from({ length: n }, (_, i) => make(i))

/** Each strip clips a full pair of discs so the silhouettes stay circular as the inks separate. */
function solar(): Piece[] {
  const p = prints[0]
  return count(8, (i) =>
    box(
      { ...absolute(10 + (i % 2) * 5, i * 24, 225, 23), overflow: 'hidden' },
      {},
      [
        shape(7, -i * 24, 192, 192, p.dark, 96),
        shape(52, 5 - i * 24, 159, 159, p.middle, 80),
        shape(72, 7 - i * 24, 136, 136, p.light, 68),
      ],
      { motion: 'plate-' + i },
    ),
  )
}
function tide(): Piece[] {
  const p = prints[1]
  return count(7, (i) => {
    const top = Math.round(24 + 19 * Math.cos(i * 0.84))
    return box(
      absolute(5 + i * 33, top, 29, 140),
      {},
      [
        shape(0, 0, 29, 139, p.light, 15),
        shape(6, 18, 17, 116, p.middle, 9),
        shape(10, 35, 9, 95, p.dark, 5),
      ],
      { motion: 'plate-' + i },
    )
  })
}
function bloom(): Piece[] {
  const p = prints[2]
  const petals = count(8, (i) => {
    const angle = (i * Math.PI) / 4
    const left = 120 + Math.sin(angle) * 57 - 25
    const top = 99 - Math.cos(angle) * 52 - 40
    return box(
      absolute(left, top, 50, 80),
      {},
      [
        shape(0, 0, 50, 80, i % 2 ? p.middle : p.light, 25, i * 45),
        shape(18, 23, 12, 34, p.ground, 6, i * 45),
      ],
      { motion: 'plate-' + i },
    )
  })
  petals.push(shape(99, 77, 43, 43, p.dark, 22), shape(112, 90, 17, 17, p.light, 9))
  return petals
}
export function artwork(index: number) {
  return box({ width: 240, height: 194 }, {}, [solar, tide, bloom][index]!(), {
    motion: 'form',
  })
}
