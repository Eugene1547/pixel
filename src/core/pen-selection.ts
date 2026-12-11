import type { Point, Selection } from '../shared/types'
import { selectionFromMask } from './selection'
import { linePoints } from './pixels'

export interface PenAnchor extends Point { incoming: Point; outgoing: Point }
export const MAX_PEN_ANCHORS = 512
export function penAnchor(point: Point): PenAnchor { return { ...point, incoming: { ...point }, outgoing: { ...point } } }
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x, dy = b.y - a.y, length = dx * dx + dy * dy
  const t = length ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length)) : 0
  return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2
}
/** Flatten cubic segments to a fraction of one pixel. Selections close by default. */
export function flattenPenPath(anchors: PenAnchor[], closed = true): Point[] {
  if (anchors.length < (closed ? 3 : 2) || anchors.length > MAX_PEN_ANCHORS)
    throw new Error(closed ? '钢笔选区需要 3–512 个锚点。' : '钢笔描边需要 2–512 个锚点。')
  if (anchors.some(a => [a, a.incoming, a.outgoing].some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || Math.abs(p.x) > 8192 || Math.abs(p.y) > 8192)))
    throw new Error('钢笔路径坐标无效，请调整锚点或控制柄。')
  const points: Point[] = [{ x: anchors[0].x, y: anchors[0].y }]
  const flatten = (a: Point, b: Point, c: Point, d: Point, depth: number) => {
    if (points.length >= 65536) throw new Error('钢笔路径过于复杂，请减少锚点或缩短控制柄。')
    if (depth === 12 || Math.max(distanceToSegment(b, a, d), distanceToSegment(c, a, d)) <= .125 ** 2) { points.push({ x: d.x, y: d.y }); return }
    const ab = middle(a, b), bc = middle(b, c), cd = middle(c, d), abc = middle(ab, bc), bcd = middle(bc, cd), center = middle(abc, bcd)
    flatten(a, ab, abc, center, depth + 1); flatten(center, bcd, cd, d, depth + 1)
  }
  for (let i = 0; i < anchors.length - (closed ? 0 : 1); i++) {
    const a = anchors[i], b = anchors[(i + 1) % anchors.length]
    flatten(a, a.outgoing, b.incoming, b, 0)
  }
  return points
}
/** Join flattened segments with pixel lines and deduplicate overlaps before painting. */
export function penStrokePoints(anchors: PenAnchor[], width: number, height: number, size: number, closed = false): Point[] {
  const flattened = flattenPenPath(anchors, closed), result: Point[] = [], seen = new Set<string>()
  let steps = 0
  for (let i = 1; i < flattened.length; i++) {
    const a = flattened[i - 1], b = flattened[i]
    const segment = linePoints({ x: Math.round(a.x), y: Math.round(a.y) }, { x: Math.round(b.x), y: Math.round(b.y) })
    steps += segment.length
    if (steps > 1048576) throw new Error('钢笔路径过于复杂，请减少锚点或缩短控制柄。')
    for (const point of segment) {
      if (point.x < -size || point.y < -size || point.x >= width + size || point.y >= height + size) continue
      const key = `${point.x},${point.y}`
      if (!seen.has(key)) { seen.add(key); result.push(point) }
    }
  }
  return result
}
/** Even-odd scanline fill selects pixel centers, without antialiasing or feathering. */
export function penSelection(anchors: PenAnchor[], width: number, height: number): Selection {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > 1024 || height > 1024)
    throw new Error('画布尺寸需为 1–1024 的整数。')
  const points = flattenPenPath(anchors), mask = new Uint8Array(width * height)
  const top = Math.max(0, Math.ceil(Math.min(...points.map(p => p.y)) - .5)), bottom = Math.min(height, Math.ceil(Math.max(...points.map(p => p.y)) - .5))
  for (let y = top; y < bottom; y++) {
    const scan = y + .5, crossings: number[] = []
    for (let i = 1; i < points.length; i++) {
      const a = points[i - 1], b = points[i]
      if ((a.y <= scan && b.y > scan) || (b.y <= scan && a.y > scan)) crossings.push(a.x + (scan - a.y) * (b.x - a.x) / (b.y - a.y))
    }
    crossings.sort((a, b) => a - b)
    for (let i = 0; i + 1 < crossings.length; i += 2) {
      const left = Math.max(0, Math.ceil(crossings[i] - .5)), right = Math.min(width, Math.ceil(crossings[i + 1] - .5))
      if (right > left) mask.fill(1, y * width + left, y * width + right)
    }
  }
  return selectionFromMask(mask, width, height)
}
