export interface Box {
  left: number
  top: number
  right: number
  bottom: number
  area: number
}
export interface Measurement {
  video?: {
    width: number
    height: number
    frames: number
    scaleX: number
    scaleY: number
  }
  times: number[]
  boxes: Record<string, Box>
  changes: Record<string, number[]>
}
export interface Span {
  intervals: number
  changed: number
  longestStillMs: number
  updating: boolean
}
export function measureVideo(
  video: string,
  regions: Record<string, { x: number; y: number; width: number; height: number }>,
  screen: { width: number; height: number },
): Promise<Measurement>
export function summarizeTrial(
  measurement: Measurement,
  mode: 'idle' | 'main',
  options?: { reference?: string; delayMs?: number; workMs?: number },
):
  | { error: string }
  | {
      mode: 'idle' | 'main'
      startMs: number
      window: { fromMs: number; toMs: number; durationMs: number }
      beforeWork: Record<string, Span>
      duringWork: Record<string, Span>
    }
