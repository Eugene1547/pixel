import type { PixelDocument, Selection } from '../shared/types'
import { checkMemory, draftDocument, id } from './document'
import { selected } from './selection'

const parameterCounts = { hsl: 3, brightness: 2, contrast: 1, balance: 3, temperature: 1, grayscale: 0, invert: 0 } as const
export type AdjustmentMode = keyof typeof parameterCounts | 'curves'
export interface ColorAdjustment { mode: AdjustmentMode; values: number[] }
export interface AdjustmentResult { doc: PixelDocument; changedPixels: number }
export const MAX_CURVE_POINTS = 16
export const adjustmentDefaults = (mode: AdjustmentMode): ColorAdjustment => ({ mode, values: mode === 'curves' ? [0, 0, 255, 255] : Array(parameterCounts[mode]).fill(0) })
const clamp = (value: number) => Math.max(0, Math.min(255, Math.round(value)))

export function curveLookup(values: number[]): Uint8Array {
  const count = values.length / 2
  if (!Number.isInteger(count) || count < 2 || count > MAX_CURVE_POINTS || values[0] !== 0 || values[values.length - 2] !== 255 ||
      values.some((value, i) => !Number.isInteger(value) || value < 0 || value > 255 || (i >= 2 && i % 2 === 0 && value <= values[i - 2])))
    throw new Error('颜色调整参数无效，请检查数值范围。')
  const points = Array.from({ length: count }, (_, i) => ({ x: values[2 * i], y: values[2 * i + 1] }))
  const slopes = points.slice(1).map((end, i) => (end.y - points[i].y) / (end.x - points[i].x))
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0]
    if (i === count - 1) return slopes[i - 1]
    const left = slopes[i - 1], right = slopes[i]
    return left * right > 0 ? 2 / (1 / left + 1 / right) : 0
  })
  const lookup = new Uint8Array(256)
  for (let i = 0; i < count - 1; i++) {
    const start = points[i], end = points[i + 1], width = end.x - start.x
    for (let x = start.x; x <= end.x; x++) {
      const u = (x - start.x) / width, v = 1 - u
      lookup[x] = clamp(v * v * ((1 + 2 * u) * start.y + u * width * tangents[i]) +
        u * u * ((1 + 2 * v) * end.y - v * width * tangents[i + 1]))
    }
  }
  return lookup
}

function adjustRGB(r: number, g: number, b: number, settings: ColorAdjustment, lookup: Uint8Array | null): number[] {
  const [a, c, d] = settings.values
  switch (settings.mode) {
    case 'invert': return [255 - r, 255 - g, 255 - b]
    case 'grayscale': { const v = clamp(.2126 * r + .7152 * g + .0722 * b); return [v, v, v] }
    case 'balance': return [clamp(r + a * 2.55), clamp(g + c * 2.55), clamp(b + d * 2.55)]
    case 'temperature': return [clamp(r + a * .6), clamp(g + a * .1), clamp(b - a * .75)]
    case 'curves': return [lookup![r], lookup![g], lookup![b]]
    case 'contrast':
    case 'brightness': {
      const contrast = (settings.mode === 'contrast' ? a : c) * 2.55, factor = 259 * (contrast + 255) / (255 * (259 - contrast))
      const brightness = settings.mode === 'brightness' ? a * 2.55 : 0
      return [r, g, b].map(v => clamp(factor * (v + brightness - 128) + 128))
    }
    case 'hsl': {
      if (!a && !c && !d) return [r, g, b]
      const rgb = [r / 255, g / 255, b / 255], max = Math.max(...rgb), min = Math.min(...rgb), delta = max - min
      let lightness = (max + min) / 2, saturation = delta ? delta / (1 - Math.abs(2 * lightness - 1)) : 0
      let hue = !delta ? 0 : max === rgb[0] ? ((rgb[1] - rgb[2]) / delta + 6) % 6 : max === rgb[1] ? (rgb[2] - rgb[0]) / delta + 2 : (rgb[0] - rgb[1]) / delta + 4
      hue = ((hue + a / 60) % 6 + 6) % 6
      saturation = c < 0 ? saturation * (1 + c / 100) : saturation + (1 - saturation) * c / 100
      lightness = d < 0 ? lightness * (1 + d / 100) : lightness + (1 - lightness) * d / 100
      const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation, x = chroma * (1 - Math.abs(hue % 2 - 1)), m = lightness - chroma / 2
      const channels = hue < 1 ? [chroma, x, 0] : hue < 2 ? [x, chroma, 0] : hue < 3 ? [0, chroma, x] : hue < 4 ? [0, x, chroma] : hue < 5 ? [x, 0, chroma] : [chroma, 0, x]
      return channels.map(v => clamp((v + m) * 255))
    }
  }
}
export function adjustmentLookup(settings: ColorAdjustment) {
  if (!settings || !Array.isArray(settings.values)) throw new Error('颜色调整参数无效，请检查数值范围。')
  const lookup = settings.mode === 'curves' ? curveLookup(settings.values) : null
  if (settings.mode !== 'curves' && (!Object.hasOwn(parameterCounts, settings.mode) || settings.values.length !== parameterCounts[settings.mode] ||
    settings.values.some((v, i) => !Number.isFinite(v) || Math.abs(v) > (settings.mode === 'hsl' && i === 0 ? 180 : 100))))
    throw new Error('颜色调整参数无效，请检查数值范围。')
  return lookup
}

export function applyAdjustment(pixels: Uint8ClampedArray, settings: ColorAdjustment, opacity: number, mask?: Uint8ClampedArray) {
  const lookup = adjustmentLookup(settings)
  if (!opacity || (!lookup && settings.values.length && settings.values.every(v => !v))) return
  const cache = new Map<number, number[]>()
  for (let i = 0; i < pixels.length; i += 4) {
    if (!pixels[i + 3]) continue
    const strength = mask ? opacity * mask[i] * mask[i + 3] / 65025 : opacity
    if (!strength) continue
    const key = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]
    let rgb = cache.get(key)
    if (!rgb) {
      rgb = adjustRGB(pixels[i], pixels[i + 1], pixels[i + 2], settings, lookup)
      if (cache.size < 65536) cache.set(key, rgb)
    }
    for (let c = 0; c < 3; c++) pixels[i + c] += (rgb[c] - pixels[i + c]) * strength
  }
}

/** Change RGB within the requested mask. Alpha, hidden RGB and outside links stay intact. */
export function adjustColors(source: PixelDocument, frames: string[], layers: string[], selection: Selection | null, settings: ColorAdjustment,
  progress: (stage: string, value: number) => void = () => {}): AdjustmentResult {
  const lookup = adjustmentLookup(settings)
  const frameIds = new Set(frames), layerIds = new Set(layers)
  if (!frameIds.size || [...frameIds].some(f => !source.frames.some(v => v.id === f)) || !layerIds.size || [...layerIds].some(l => !source.layers.some(v => v.id === l)))
    throw new Error('请选择有效的处理帧与图层。')
  const targets = new Set<string>(), counts = new Map<string, number>()
  for (const frame of frameIds) for (const layer of source.layers.filter(l => layerIds.has(l.id))) {
    const content = source.cels[frame][layer.id]
    if (!content) continue
    if (layer.locked) throw new Error('颜色调整范围包含锁定图层，请先解锁或缩小范围。')
    targets.add(`${frame}:${layer.id}`); counts.set(content, (counts.get(content) ?? 0) + 1)
  }
  const outside = new Set<string>()
  for (const [frame, row] of Object.entries(source.cels)) for (const [layer, content] of Object.entries(row))
    if (content && !targets.has(`${frame}:${layer}`)) outside.add(content)
  const doc = draftDocument(source), cache = new Map<number, number[]>()
  let changedPixels = 0, done = 0
  for (const [content, references] of counts) {
    const pixels = source.contents[content]
    let output: Uint8ClampedArray | undefined
    for (let i = 0; i < pixels.length; i += 4) {
      const at = i / 4
      if (!pixels[i + 3] || !selected(selection, at % source.width, Math.floor(at / source.width))) continue
      const key = (pixels[i] << 16) | (pixels[i + 1] << 8) | pixels[i + 2]
      let rgb = cache.get(key)
      if (!rgb) {
        rgb = adjustRGB(pixels[i], pixels[i + 1], pixels[i + 2], settings, lookup)
        if (cache.size < 100000) cache.set(key, rgb)
      }
      if (rgb.every((v, axis) => v === pixels[i + axis])) continue
      output ??= pixels.slice(); output.set(rgb, i); changedPixels += references
    }
    if (output) {
      if (!outside.has(content)) doc.contents[content] = output
      else {
        checkMemory(doc, output.byteLength)
        const next = id(); doc.contents[next] = output
        for (const frame of frameIds) for (const layer of layerIds) if (doc.cels[frame][layer] === content) doc.cels[frame][layer] = next
      }
    }
    progress('正在调整颜色…', ++done / Math.max(1, counts.size))
  }
  checkMemory(doc)
  return { doc, changedPixels }
}
