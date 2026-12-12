import type { PixelDocument, Selection } from '../shared/types'
import { checkMemory, collectUnused, draftDocument, id } from './document'
import { oklab } from './color'
import { selected } from './selection'

export interface SmoothingResult {
  doc: PixelDocument
  beforeColors: number
  afterColors: number
  palette: string[]
  changedPixels: number
}
const rgbKey = (p: Uint8ClampedArray, i: number) => (p[i] << 16) | (p[i + 1] << 8) | p[i + 2]
const hex = (rgb: number) => `#${rgb.toString(16).padStart(6, '0')}`

/** Merge RGB shades, keeping original representatives, geometry and every alpha byte. */
export function smoothColors(source: PixelDocument, frameIds: string[], strength: number,
  progress: (stage: string, value: number) => void = () => {}, selection: Selection | null = null): SmoothingResult {
  if (!Number.isInteger(strength) || strength < 0 || strength > 100) throw new Error('平滑强度需为 0–100 的整数。')
  const frames = new Set(frameIds), valid = new Set(source.frames.map(f => f.id))
  if (!frames.size || [...frames].some(f => !valid.has(f))) throw new Error('请选择有效的处理帧。')
  const targets = new Set<string>(), contents = new Map<string, number>()
  for (const frame of frames) for (const layer of source.layers) {
    const content = source.cels[frame]?.[layer.id]
    if (!content) continue
    if (layer.locked) throw new Error('颜色平滑范围包含锁定图层，请先解锁或缩小范围。')
    targets.add(`${frame}:${layer.id}`)
    contents.set(content, (contents.get(content) ?? 0) + 1)
  }
  const histogram = new Map<number, number>()
  let done = 0
  progress('正在统计颜色…', 0)
  for (const [content, references] of contents) {
    const pixels = source.contents[content]
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3] || (selection && !selected(selection, (i / 4) % source.width, Math.floor(i / 4 / source.width)))) continue
      const key = rgbKey(pixels, i)
      histogram.set(key, (histogram.get(key) ?? 0) + pixels[i + 3] * references)
      if (histogram.size > 1_048_576) throw new Error('处理范围的颜色超过 1048576 种，请减少处理帧。')
    }
    progress('正在统计颜色…', ++done / Math.max(1, contents.size) * .35)
  }
  const entries = [...histogram].sort((a, b) => b[1] - a[1] || a[0] - b[0])
  const mapping = new Map<number, number>(), weights = new Map<number, number>()
  const tolerance = strength / 100 * .2, distanceLimit = tolerance ** 2
  const buckets = new Map<number, { rgb: number; lab: [number, number, number] }[]>()
  const bucketKey = (x: number, y: number, z: number) => (x + 2048) * 4096 * 4096 + (y + 2048) * 4096 + z + 2048
  progress('正在合并相近颜色…', .35)
  for (let n = 0; n < entries.length; n++) {
    const [rgb, weight] = entries[n]
    let representative = rgb
    if (strength) {
      const lab = oklab([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255])
      const [x, y, z] = lab.map(v => Math.floor(v / tolerance))
      let nearest = distanceLimit + Number.EPSILON
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
        for (const candidate of buckets.get(bucketKey(x + dx, y + dy, z + dz)) ?? []) {
          const d = lab.reduce((sum, value, axis) => sum + (value - candidate.lab[axis]) ** 2, 0)
          if (d < nearest || (d === nearest && candidate.rgb < representative)) { nearest = d; representative = candidate.rgb }
        }
      }
      if (representative === rgb) {
        const key = bucketKey(x, y, z), bucket = buckets.get(key) ?? []
        bucket.push({ rgb, lab }); buckets.set(key, bucket)
      }
    }
    mapping.set(rgb, representative)
    weights.set(representative, (weights.get(representative) ?? 0) + weight)
    if (n % 4096 === 0) progress('正在合并相近颜色…', .35 + n / Math.max(1, entries.length) * .4)
  }
  const doc = draftDocument(source), changedContents = new Map<string, Uint8ClampedArray>()
  let changedPixels = 0
  done = 0
  for (const [content, references] of contents) {
    const pixels = source.contents[content]
    let output: Uint8ClampedArray | undefined
    for (let i = 0; i < pixels.length; i += 4) {
      if (!pixels[i + 3] || (selection && !selected(selection, (i / 4) % source.width, Math.floor(i / 4 / source.width)))) continue
      const rgb = rgbKey(pixels, i), mapped = mapping.get(rgb)
      if (mapped === undefined || mapped === rgb) continue
      output ??= pixels.slice()
      output[i] = mapped >> 16; output[i + 1] = (mapped >> 8) & 255; output[i + 2] = mapped & 255
      changedPixels += references
    }
    if (output) changedContents.set(content, output)
    progress('正在生成平滑预览…', .75 + ++done / Math.max(1, contents.size) * .2)
  }
  // Detach only changed links that also have references outside the requested scope.
  const outside = new Set<string>()
  for (const [frame, row] of Object.entries(source.cels)) for (const [layer, content] of Object.entries(row)) {
    if (content && !targets.has(`${frame}:${layer}`)) outside.add(content)
  }
  for (const [content, pixels] of changedContents) {
    if (!outside.has(content)) doc.contents[content] = pixels
    else {
      checkMemory(doc, pixels.byteLength)
      const next = id()
      doc.contents[next] = pixels
      for (const frame of frames) for (const layer of source.layers) if (doc.cels[frame][layer.id] === content) doc.cels[frame][layer.id] = next
    }
  }
  collectUnused(doc); checkMemory(doc); progress('正在生成平滑预览…', 1)
  return {
    doc, beforeColors: histogram.size, afterColors: weights.size, changedPixels,
    palette: [...weights].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([rgb]) => hex(rgb))
  }
}
