import type { Color, LayerAdjustment, PixelDocument, Point, Rect, Selection } from '../shared/types'
import { selected } from './selection'
import { inAdjustmentRange } from './adjustment-layer'
import { applyAdjustment } from './color-adjustment'
import { checkMemory, collectUnused, id } from './document'

export function compositeFrame(doc: PixelDocument, frameId: string): Uint8ClampedArray {
  const output = new Uint8ClampedArray(doc.width * doc.height * 4)
  // Apply clipped stacks to their source pixels before blending with the background.
  let base: Uint8ClampedArray | null = null
  let copied = false
  const globalEffects: LayerAdjustment[] = []
  const apply = (pixels: Uint8ClampedArray, effect: LayerAdjustment) => {
    const mask = effect.maskId && !effect.maskDisabled ? doc.contents[effect.maskId] : undefined
    applyAdjustment(pixels, effect.settings, effect.opacity, mask)
  }
  const flush = () => {
    if (base) for (let i = 0; i < output.length; i += 4) blend(output, i, base, i)
    for (const effect of globalEffects) apply(output, effect)
    globalEffects.length = 0
    base = null
    copied = false
  }
  for (const layer of doc.layers) {
    const effect = layer.adjustment
    if (!effect) {
      flush()
      const cid = doc.cels[frameId]?.[layer.id]
      base = layer.visible && cid ? doc.contents[cid] : null
      continue
    }
    if (!layer.visible || !inAdjustmentRange(doc, frameId, effect)) continue
    if (!effect.clipped) { globalEffects.push(effect); continue }
    if (!base) continue
    if (!copied) { base = base.slice(); copied = true }
    apply(base, effect)
  }
  flush()
  return output
}
/** Bake the visible stack through the selected adjustment into one editable pixel layer. */
export function rasterizeAdjustment(doc: PixelDocument, layerId: string) {
  const index = doc.layers.findIndex(layer => layer.id === layerId)
  const target = doc.layers[index]
  if (!target?.adjustment || index < 1) throw new Error('请选择包含下方像素层的调整图层。')
  let start = 0
  if (target.adjustment.clipped) {
    start = index - 1
    while (start > 0 && doc.layers[start].adjustment?.clipped) start--
    if (doc.layers[start].adjustment) throw new Error('请将剪贴调整移到像素层正上方。')
  } else {
    for (const layer of doc.layers.slice(index + 1)) {
      if (!layer.adjustment) break
      if (layer.adjustment.clipped) throw new Error('请先栅格化上方的剪贴调整。')
    }
  }
  const layers = doc.layers.slice(start, index + 1)
  if (layers.some(layer => !layer.visible || layer.locked) || !layers.some(layer => !layer.adjustment))
    throw new Error('请先显示并解锁参与栅格化的图层。')
  const source = { ...doc, layers }
  const rendered = new Map<string, string | null>()
  for (const frame of doc.frames) {
    const row = doc.cels[frame.id]
    const key = JSON.stringify(layers.map(layer => layer.adjustment ? inAdjustmentRange(doc, frame.id, layer.adjustment) : row[layer.id]))
    if (!rendered.has(key)) {
      const pixels = compositeFrame(source, frame.id)
      let cid = null
      if (pixels.some((alpha, i) => i % 4 === 3 && alpha)) {
        checkMemory(doc, pixels.byteLength)
        cid = id()
        doc.contents[cid] = pixels
      }
      rendered.set(key, cid)
    }
    for (const layer of layers) delete row[layer.id]
    row[target.id] = rendered.get(key)!
  }
  doc.layers.splice(start, layers.length, { ...target, adjustment: undefined })
  collectUnused(doc)
}

export function blend(target: Uint8ClampedArray, at: number, source: ArrayLike<number>, offset = 0): void {
  const alpha = source[offset + 3] / 255
  if (!alpha) return
  const oldAlpha = target[at + 3] / 255, nextAlpha = alpha + oldAlpha * (1 - alpha)
  for (let k = 0; k < 3; k++) target[at + k] = (source[offset + k] * alpha + target[at + k] * oldAlpha * (1 - alpha)) / nextAlpha
  target[at + 3] = nextAlpha * 255
}
export const contains = selected
export function rectFromPoints(a: Point, b: Point): Rect {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x) + 1, height: Math.abs(a.y - b.y) + 1 }
}
export function clipRect(rect: Rect, width: number, height: number): Rect {
  const x = Math.max(0, rect.x), y = Math.max(0, rect.y)
  return { x, y, width: Math.max(0, Math.min(width, rect.x + rect.width) - x), height: Math.max(0, Math.min(height, rect.y + rect.height) - y) }
}
export function linePoints(a: Point, b: Point): Point[] {
  let x = a.x, y = a.y
  const dx = Math.abs(b.x - x), sx = x < b.x ? 1 : -1, dy = -Math.abs(b.y - y), sy = y < b.y ? 1 : -1
  let error = dx + dy
  const points: Point[] = []
  for (let step = 0; step < 32768; step++) {
    points.push({ x, y })
    if (x === b.x && y === b.y) break
    const twice = error * 2
    if (twice >= dy) { error += dy; x += sx }
    if (twice <= dx) { error += dx; y += sy }
  }
  return points
}
export function perfectPath(points: Point[]): Point[] {
  const result: Point[] = []
  for (const point of points) {
    const last = result[result.length - 1]
    if (last && last.x === point.x && last.y === point.y) continue
    const a = result[result.length - 2], b = last
    if (a && b && Math.abs(a.x - point.x) === 1 && Math.abs(a.y - point.y) === 1 &&
      ((a.x === b.x && b.y === point.y) || (a.y === b.y && b.x === point.x))) result.pop()
    result.push(point)
  }
  return result
}
export interface PaintOptions {
  color: Color; size: number; opacity?: number; erase?: boolean; selection?: Selection | null; alphaLock?: boolean
}
function paintColor(options: PaintOptions): Color {
  return [options.color[0], options.color[1], options.color[2], options.color[3] * Math.max(0, Math.min(1, options.opacity ?? 1))]
}
export function paintPath(
  original: Uint8ClampedArray, width: number, height: number, points: Point[], options: PaintOptions
): Uint8ClampedArray {
  const output = original.slice(), visited = new Set<number>(), start = -Math.floor((options.size - 1) / 2)
  const opacity = Math.max(0, Math.min(1, options.opacity ?? 1)), color = paintColor(options)
  if (!opacity) return output
  for (const point of points) for (let yy = 0; yy < options.size; yy++) for (let xx = 0; xx < options.size; xx++) {
    const x = point.x + start + xx, y = point.y + start + yy
    if (x < 0 || y < 0 || x >= width || y >= height || !contains(options.selection ?? null, x, y)) continue
    const index = (y * width + x) * 4
    if (visited.has(index) || (options.alphaLock && !original[index + 3])) continue
    visited.add(index)
    if (options.erase) {
      if (!options.alphaLock) {
        output[index + 3] = original[index + 3] * (1 - opacity)
        if (!output[index + 3]) output.fill(0, index, index + 4)
      }
    } else {
      blend(output, index, color)
      if (options.alphaLock) output[index + 3] = original[index + 3]
    }
  }
  return output
}
export function floodFill(
  original: Uint8ClampedArray, width: number, height: number, point: Point, options: PaintOptions
): Uint8ClampedArray {
  if (point.x < 0 || point.y < 0 || point.x >= width || point.y >= height || !contains(options.selection ?? null, point.x, point.y)) return original.slice()
  const start = (point.y * width + point.x) * 4
  const color = original.slice(start, start + 4), visited = new Uint8Array(width * height), ink = paintColor(options)
  const stack = [point.y * width + point.x], output = original.slice()
  if (!ink[3]) return output
  while (stack.length) {
    const index = stack.pop()!, x = index % width, y = Math.floor(index / width), at = index * 4
    if (visited[index]) continue
    visited[index] = 1
    if (!contains(options.selection ?? null, x, y) || (options.alphaLock && !original[at + 3]) ||
      !color.every((v, k) => original[at + k] === v)) continue
    blend(output, at, ink)
    if (options.alphaLock) output[at + 3] = original[at + 3]
    if (x > 0) stack.push(index - 1)
    if (x + 1 < width) stack.push(index + 1)
    if (y > 0) stack.push(index - width)
    if (y + 1 < height) stack.push(index + width)
  }
  return output
}
/** Fill the full cel, or exactly the selected pixels including mask holes. */
export function fillRegion(pixels: Uint8ClampedArray, width: number, height: number, color: Color, selection: Selection | null, alphaLock = false): void {
  if (!color[3]) return
  const area = selection ? clipRect(selection, width, height) : { x: 0, y: 0, width, height }
  for (let y = area.y; y < area.y + area.height; y++) for (let x = area.x; x < area.x + area.width; x++) {
    if (selection?.mask && !contains(selection, x, y)) continue
    const at = (y * width + x) * 4, alpha = pixels[at + 3]
    if (alphaLock && !alpha) continue
    if (color[3] === 255) {
      pixels[at] = color[0]; pixels[at + 1] = color[1]; pixels[at + 2] = color[2]
      if (!alphaLock) pixels[at + 3] = 255
    } else {
      blend(pixels, at, color)
      if (alphaLock) pixels[at + 3] = alpha
    }
  }
}
export function shapePoints(shape: 'line' | 'rectangle' | 'ellipse', a: Point, b: Point, filled: boolean): Point[] {
  if (shape === 'line') return linePoints(a, b)
  const rect = rectFromPoints(a, b), points: Point[] = []
  const cx = (rect.width - 1) / 2, cy = (rect.height - 1) / 2
  const rx = Math.max(0.5, rect.width / 2), ry = Math.max(0.5, rect.height / 2)
  const inside = (x: number, y: number): boolean => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1
  for (let y = 0; y < rect.height; y++) for (let x = 0; x < rect.width; x++) {
    if (shape === 'rectangle') {
      if (filled || !x || !y || x === rect.width - 1 || y === rect.height - 1) points.push({ x: rect.x + x, y: rect.y + y })
    } else if (inside(x, y) && (filled || !inside(x - 1, y) || !inside(x + 1, y) || !inside(x, y - 1) || !inside(x, y + 1)))
      points.push({ x: rect.x + x, y: rect.y + y })
  }
  return points
}
export function translatePixels(
  source: Uint8ClampedArray, width: number, height: number, dx: number, dy: number, wrap: boolean, selection: Selection | null = null
): Uint8ClampedArray {
  const output = selection ? source.slice() : new Uint8ClampedArray(source.length)
  if (selection) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++)
    if (contains(selection, x, y)) output.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 4)
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!contains(selection, x, y)) continue
    const nx = wrap ? ((x + dx) % width + width) % width : x + dx
    const ny = wrap ? ((y + dy) % height + height) % height : y + dy
    if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue
    const src = (y * width + x) * 4, dest = (ny * width + nx) * 4
    output.set(source.subarray(src, src + 4), dest)
  }
  return output
}
export function flipPixels(source: Uint8ClampedArray, width: number, height: number, axis: 'x' | 'y', selection: Selection | null = null): Uint8ClampedArray {
  const rect = clipRect(selection ?? { x: 0, y: 0, width, height }, width, height), output = source.slice()
  if (selection) for (let y = 0; y < height; y++) for (let x = 0; x < width; x++)
    if (contains(selection, x, y)) output.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 4)
  for (let y = 0; y < rect.height; y++) for (let x = 0; x < rect.width; x++) {
    if (!contains(selection, rect.x + x, rect.y + y)) continue
    const dx = rect.x + (axis === 'x' ? rect.width - 1 - x : x), dy = rect.y + (axis === 'y' ? rect.height - 1 - y : y)
    const src = ((rect.y + y) * width + rect.x + x) * 4, dest = (dy * width + dx) * 4
    output.set(source.subarray(src, src + 4), dest)
  }
  return output
}
export function resizePixels(source: Uint8ClampedArray, width: number, height: number, newWidth: number, newHeight: number, resample: boolean, anchorX = 0.5, anchorY = 0.5): Uint8ClampedArray {
  const result = new Uint8ClampedArray(newWidth * newHeight * 4)
  const offsetX = Math.round((newWidth - width) * anchorX), offsetY = Math.round((newHeight - height) * anchorY)
  for (let y = 0; y < newHeight; y++) for (let x = 0; x < newWidth; x++) {
    const sx = resample ? Math.min(width - 1, Math.floor(x * width / newWidth)) : x - offsetX
    const sy = resample ? Math.min(height - 1, Math.floor(y * height / newHeight)) : y - offsetY
    if (sx >= 0 && sy >= 0 && sx < width && sy < height) result.set(source.subarray((sy * width + sx) * 4, (sy * width + sx) * 4 + 4), (y * newWidth + x) * 4)
  }
  return result
}
export function visibleBounds(pixels: Uint8ClampedArray, width: number, height: number): Rect | null {
  let left = width, top = height, right = -1, bottom = -1
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (pixels[(y * width + x) * 4 + 3]) {
    left = Math.min(left, x); top = Math.min(top, y); right = Math.max(right, x); bottom = Math.max(bottom, y)
  }
  return right < 0 ? null : { x: left, y: top, width: right - left + 1, height: bottom - top + 1 }
}
export function cropPixels(source: Uint8ClampedArray, width: number, rect: Selection): Uint8ClampedArray {
  const output = new Uint8ClampedArray(rect.width * rect.height * 4)
  const height = source.length / 4 / width
  for (let y = 0; y < rect.height; y++) for (let x = 0; x < rect.width; x++) {
    const sx = rect.x + x, sy = rect.y + y, at = (sy * width + sx) * 4
    if (sx >= 0 && sy >= 0 && sx < width && sy < height && contains(rect, sx, sy)) output.set(source.subarray(at, at + 4), (y * rect.width + x) * 4)
  }
  return output
}
