import type { Color, Point, Selection } from '../shared/types'
import { blend, contains } from './pixels'

export const TEXTURE_SHAPES = ['round', 'ellipse', 'cluster', 'taper'] as const
export interface TextureBrushSettings {
  shape: typeof TEXTURE_SHAPES[number]
  size: number
  ratio: number
  edge: number
  edgeRandomness: number
  falloff: number
  scatter: number
  grain: number
}
export const MIN_TEXTURE_SIZE = 4, MAX_TEXTURE_SIZE = 128
export const DEFAULT_TEXTURE_BRUSH: TextureBrushSettings = { shape: 'cluster', size: 24, ratio: 70, edge: 25, edgeRandomness: 0, falloff: 58, scatter: 0, grain: 2 }

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))
export function textureSize(value: number) { return clamp(Math.round(value), MIN_TEXTURE_SIZE, MAX_TEXTURE_SIZE) }
export function newTextureSeed() { return Math.floor(Math.random() * 0x100000000) }
function noise(x: number, y: number, seed: number) {
  let h = Math.imul(x, 0x1b873593) ^ Math.imul(y, 0x85ebca6b) ^ seed
  h = Math.imul(h ^ h >>> 16, 0x7feb352d)
  h = Math.imul(h ^ h >>> 15, 0x846ca68b)
  return ((h ^ h >>> 16) >>> 0) / 0x100000000
}
const smooth = (t: number) => t * t * (3 - 2 * t)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const EDGE_SECTORS = 24, FULL_TURN = 2 * Math.PI

/** Stretch and compress sections of the wave while keeping one complete turn. */
function edgeWarp(seed: number) {
  const angles = [0]
  for (let i = 0; i < EDGE_SECTORS; i++) angles.push(angles[i] + .2 + 1.6 * noise(i, 14, seed))
  const scale = FULL_TURN / angles[EDGE_SECTORS]
  return angles.map(angle => angle * scale - Math.PI)
}
function grainNoise(x: number, y: number, grain: number, seed: number) {
  if (grain === 1) return noise(x, y, seed)
  const u = (x + grain * noise(0, 1, seed)) / grain, v = (y + grain * noise(1, 0, seed)) / grain
  const i = Math.floor(u), j = Math.floor(v), s = smooth(u - i), t = smooth(v - j)
  const value = mix(mix(noise(i, j, seed), noise(i + 1, j, seed), s),
    mix(noise(i, j + 1, seed), noise(i + 1, j + 1, seed), s), t)
  return clamp(.5 + (value - .5) * 1.5, .01, .99)
}
function shapeDistance(x: number, y: number, shape: TextureBrushSettings['shape']) {
  if (shape === 'cluster') return Math.min(
    Math.hypot((x + .24) / .72, (y - .16) / .79),
    Math.hypot((x - .13) / .65, (y + .29) / .70),
    Math.hypot((x - .43) / .55, (y - .22) / .64)
  )
  if (shape === 'taper') return Math.hypot(x / (.63 + .28 * clamp(y, -1, 1)), y)
  return Math.hypot(x, y)
}

export interface TextureStamp { width: number; height: number; anchorX: number; anchorY: number; points: Point[] }
function textureDimensions(settings: TextureBrushSettings) {
  const height = textureSize(settings.size), width = settings.shape === 'ellipse'
    ? Math.max(1, Math.round(height * settings.ratio / 100)) : height
  return { width, height }
}
const scatterReach = (size: number, scatter: number) => size * scatter * .003
// Two retries can move an island 4 px farther; allow room for its footprint and clearance check.
const scatterPadding = (reach: number) => reach > 0 ? Math.ceil(reach) + 9 : 0

/** Add separate islands outside the shape, without moving any of its pixels. */
function scatterTexture(tip: TextureStamp, settings: TextureBrushSettings, seed: number): TextureStamp {
  const amount = settings.scatter / 100
  if (!amount) return tip
  const reach = scatterReach(tip.height, settings.scatter), pad = scatterPadding(reach)
  const width = tip.width + 2 * pad, height = tip.height + 2 * pad
  const anchorX = tip.anchorX + pad, anchorY = tip.anchorY + pad
  const points = tip.points, occupied = new Uint8Array(width * height)
  let extraX = 0, extraY = 0
  const mark = (x: number, y: number) => { occupied[(y + anchorY) * width + x + anchorX] = 1 }
  for (const p of points) mark(p.x, p.y)
  const liesClear = ({ x, y }: Point) => {
    const ix = x + anchorX, iy = y + anchorY
    if (ix < 1 || iy < 1 || ix >= width - 1 || iy >= height - 1) return false
    const u = (x + tip.anchorX + .5) * 2 / tip.width - 1, v = (y + tip.anchorY + .5) * 2 / tip.height - 1
    if (Math.abs(u) <= 1 && Math.abs(v) <= 1 && shapeDistance(u, v, settings.shape) <= 1) return false
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++)
      if (occupied[(iy + dy) * width + ix + dx]) return false
    return true
  }
  const slots = Math.min(42, 8 + Math.round(tip.height * .29))
  const count = Math.max(1, Math.round(slots * .7 * amount))
  const order = Array.from({ length: slots }, (_, i) => ({ i, rank: noise(i, 3, seed) })).sort((a, b) => a.rank - b.rank)
  const offset = noise(0, 4, seed)
  for (const { i } of order.slice(0, count)) {
    const angle = ((i + noise(i, 5, seed) * 1.6) / slots + offset) * 2 * Math.PI
    const u = Math.cos(angle), v = Math.sin(angle)
    // Trace the outline in tip space, then measure the jump in real pixels.
    let lo = 0, hi = 1 / Math.max(Math.abs(u), Math.abs(v))
    for (let n = 0; n < 8; n++) {
      const mid = (lo + hi) * .5
      if (shapeDistance(u * mid, v * mid, settings.shape) <= 1) lo = mid
      else hi = mid
    }
    const x = u * tip.width / 2, y = v * tip.height / 2, length = Math.hypot(x, y)
    const jitter = noise(i, 6, seed)
    const grain = Math.min(settings.grain, Math.max(1, Math.floor(tip.height / 4)))
    const span = 1 + Math.floor(noise(i, 8, seed) * grain)
    // Most skips are short, with a few deliberately farther from the outline.
    const jump = 2 + reach * jitter ** 1.6
    const axisX = noise(i, 9, seed) > .5 ? 1 : 0, axisY = 1 - axisX
    for (let attempt = 0; attempt < 3; attempt++) {
      const r = lo + (jump + attempt * 2) / length
      const cx = Math.round(x * r + (tip.width - 1) / 2 - tip.anchorX)
      const cy = Math.round(y * r + (tip.height - 1) / 2 - tip.anchorY)
      const island = Array.from({ length: span }, (_, j) => ({ x: cx + j * axisX, y: cy + j * axisY }))
      if (span === 3 && noise(i, 10, seed) > .5) island.push({ x: cx + 1, y: cy + 1 })
      if (!island.every(liesClear)) continue
      for (const p of island) {
        mark(p.x, p.y)
        extraX = Math.max(extraX, -p.x - tip.anchorX, p.x + tip.anchorX + 1 - tip.width)
        extraY = Math.max(extraY, -p.y - tip.anchorY, p.y + tip.anchorY + 1 - tip.height)
      }
      points.push(...island)
      break
    }
  }
  return { width: tip.width + extraX * 2, height: tip.height + extraY * 2, anchorX: tip.anchorX + extraX, anchorY: tip.anchorY + extraY, points }
}

/** Generate a binary tip; falloff and scatter change coverage without feathering. */
export function textureStamp(settings: TextureBrushSettings, seed: number): TextureStamp {
  const { width, height } = textureDimensions(settings)
  const anchorX = Math.floor((width - 1) / 2), anchorY = Math.floor((height - 1) / 2)
  const edge = settings.edge / 100, falloff = settings.falloff / 100
  const randomness = settings.edgeRandomness / 100
  const warp = edge > 0 && randomness > 0 ? edgeWarp(seed) : null
  const phases = [2, 3, 4].map(i => noise(i, 7, seed) * Math.PI * 2)
  const points: Point[] = []
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    const u = (x + .5) * 2 / width - 1, v = (y + .5) * 2 / height - 1
    const distance = shapeDistance(u, v, settings.shape)
    let boundary = 1
    if (edge > 0) {
      let angle = Math.atan2(v, u)
      if (warp) {
        const slot = (angle + Math.PI) * EDGE_SECTORS / FULL_TURN
        const i = Math.min(EDGE_SECTORS - 1, Math.floor(slot))
        angle = mix(angle, mix(warp[i], warp[i + 1], slot - i), randomness)
      }
      const wave = .5 * Math.sin(5 * angle + phases[0]) + .3 * Math.sin(9 * angle + phases[1]) + .2 * Math.sin(15 * angle + phases[2])
      boundary += edge * (.18 * wave - .08)
    }
    const radius = distance / boundary, solid = 1 - falloff
    if ((x === anchorX && y === anchorY) || (radius <= 1 && (
      radius <= solid || grainNoise(x, y, settings.grain, seed) < 1 - smooth((radius - solid) / falloff)
    ))) points.push({ x: x - anchorX, y: y - anchorY })
  }
  return scatterTexture({ width, height, anchorX, anchorY, points }, settings, seed)
}

export interface TexturePaintTarget {
  width: number; height: number; color: Color; selection: Selection | null; alphaLock?: boolean
}

/** Stroke state owns the draft pixels and distance carry between pointer events. */
export function beginTextureStroke(settings: TextureBrushSettings, seed: number, target: TexturePaintTarget, start: Point, original?: Uint8ClampedArray) {
  const { width, height, color, selection, alphaLock } = target
  const pixels = original?.slice() ?? new Uint8ClampedArray(width * height * 4)
  const visited = new Uint8Array(Math.ceil(width * height / 8))
  const stamps = [textureStamp(settings, seed)]
  const body = textureDimensions(settings)
  const spacing = Math.max(2, Math.min(body.height * .45, body.width * .7))
  const margin = Math.max(settings.size, Math.ceil(body.height / 2) + scatterPadding(scatterReach(body.height, settings.scatter)))
  let index = 0, last = start, remaining = spacing, changed = false
  const stamp = (center: Point) => {
    const cx = Math.floor(center.x + 1e-8), cy = Math.floor(center.y + 1e-8)
    if (cx < -margin || cy < -margin || cx >= width + margin || cy >= height + margin) return
    const i = index++ % 8
    const tip = stamps[i] ?? (stamps[i] = textureStamp(settings, seed ^ Math.imul(i, 0x9e3779b9)))
    for (const p of tip.points) {
      const x = cx + p.x, y = cy + p.y
      if (x < 0 || y < 0 || x >= width || y >= height || !contains(selection, x, y)) continue
      const pixel = y * width + x, at = pixel * 4, bit = 1 << (pixel & 7), cell = pixel >>> 3
      const alpha = pixels[at + 3]
      if ((visited[cell] & bit) || (alphaLock && !alpha) || !color[3]) continue
      visited[cell] |= bit
      if (pixels[at] === color[0] && pixels[at + 1] === color[1] && pixels[at + 2] === color[2] && (alphaLock || alpha === 255)) continue
      blend(pixels, at, color)
      if (alphaLock) pixels[at + 3] = alpha
      changed = true
    }
  }
  stamp(start)
  return {
    pixels,
    get changed() { return changed },
    move(point: Point) {
      // Pointer capture can travel outside the canvas, especially zoomed far out.
      const next = { x: clamp(point.x, -margin, width + margin), y: clamp(point.y, -margin, height + margin) }
      const dx = next.x - last.x, dy = next.y - last.y, length = Math.hypot(dx, dy)
      if (length === 0) return false
      let distance = remaining, stamped = false
      for (; distance <= length + 1e-8; distance += spacing) {
        stamp({ x: last.x + dx * distance / length, y: last.y + dy * distance / length })
        stamped = true
      }
      remaining = distance - length
      last = next
      return stamped
    }
  }
}
