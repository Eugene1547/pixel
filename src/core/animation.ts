import type { Clip, PixelDocument } from '../shared/types'

export function frameSequence(frameIds: string[], direction: Clip['direction'], loop: boolean): string[] {
  if (direction === 'reverse') return [...frameIds].reverse()
  if (direction !== 'pingpong' || frameIds.length < 2) return [...frameIds]
  return [...frameIds, ...frameIds.slice(loop ? 1 : 0, -1).reverse()]
}
export function clipSequence(doc: PixelDocument, clip: Clip | null): { frameId: string; durationMs: number }[] {
  const members = new Set(clip?.frameIds ?? doc.frames.map(f => f.id))
  const ids = doc.frames.filter(f => members.has(f.id)).map(f => f.id)
  const durations = new Map(doc.frames.map(f => [f.id, f.durationMs]))
  return frameSequence(ids, clip?.direction ?? 'forward', clip?.loop ?? true)
    .map(frameId => ({ frameId, durationMs: durations.get(frameId)! / (clip?.speedMultiplier ?? 1) }))
}
export function frameAtTime(sequence: { frameId: string; durationMs: number }[], elapsedMs: number, loop: boolean): { frameId: string; finished: boolean } | null {
  if (!sequence.length) return null
  const total = sequence.reduce((sum, f) => sum + f.durationMs, 0)
  if (!loop && elapsedMs >= total) return { frameId: sequence[sequence.length - 1].frameId, finished: true }
  let time = Math.max(0, elapsedMs) % total
  for (const frame of sequence) {
    if (time < frame.durationMs) return { frameId: frame.frameId, finished: false }
    time -= frame.durationMs
  }
  return { frameId: sequence[0].frameId, finished: false }
}
