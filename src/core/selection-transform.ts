import type { PixelDocument, Point, Rect, Selection } from '../shared/types'
import { checkMemory, detachPartialLinks, editablePixels, MAX_CANVAS_DIMENSION, MAX_CANVAS_PIXELS, validateSize } from './document'
import { blend, compositeFrame, cropPixels, flipPixels, resizePixels } from './pixels'
import { flipSelection, selected } from './selection'

interface FloatingSource {
  frameId: string
  layerId: string
  original: Uint8ClampedArray
  basis: Uint8ClampedArray
  pixels: Uint8ClampedArray
}
export interface FloatingSelection extends Rect {
  pixels: Uint8ClampedArray
  mask?: Uint8Array
  cut: boolean
  sourceRect: Selection | null
  sources?: FloatingSource[]
  previewIndex?: number
  basisPixels?: Uint8ClampedArray
  basisMask?: Uint8Array
  basisWidth?: number
  basisHeight?: number
}
export type TransformHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'
export const TRANSFORM_HANDLES: [TransformHandle, number, number][] = [
  ['nw', 0, 0], ['n', .5, 0], ['ne', 1, 0], ['e', 1, .5],
  ['se', 1, 1], ['s', .5, 1], ['sw', 0, 1], ['w', 0, .5]
]
export function transformHit(rect: Rect, point: Point, tolerance: number): TransformHandle | 'move' | null {
  for (const [handle, x, y] of TRANSFORM_HANDLES)
    if (Math.abs(point.x - rect.x - rect.width * x) <= tolerance && Math.abs(point.y - rect.y - rect.height * y) <= tolerance) return handle
  return point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height ? 'move' : null
}
export function stretchRect(rect: Rect, handle: TransformHandle, delta: Point, keepAspect: boolean): Rect {
  let width = rect.width + (handle.includes('e') ? delta.x : handle.includes('w') ? -delta.x : 0)
  let height = rect.height + (handle.includes('s') ? delta.y : handle.includes('n') ? -delta.y : 0)
  if (keepAspect) {
    const ratio = rect.width / rect.height
    if (handle === 'n' || handle === 's' || (handle.length === 2 && Math.abs(height / rect.height - 1) > Math.abs(width / rect.width - 1))) width = height * ratio
    else height = width / ratio
    const scale = Math.min(MAX_CANVAS_DIMENSION / rect.width, MAX_CANVAS_DIMENSION / rect.height, Math.sqrt(MAX_CANVAS_PIXELS / (rect.width * rect.height)), Math.max(1 / Math.min(rect.width, rect.height), width / rect.width))
    width = rect.width * scale; height = rect.height * scale
  }
  width = Math.max(1, Math.min(MAX_CANVAS_DIMENSION, Math.round(width)))
  height = Math.max(1, Math.min(MAX_CANVAS_DIMENSION, Math.round(height)))
  if (width * height > MAX_CANVAS_PIXELS) {
    if (handle === 'n' || handle === 's') height = Math.floor(MAX_CANVAS_PIXELS / width)
    else width = Math.floor(MAX_CANVAS_PIXELS / height)
  }
  return {
    x: Math.round(handle.includes('w') ? rect.x + rect.width - width : handle === 'n' || handle === 's' ? rect.x + (rect.width - width) / 2 : rect.x),
    y: Math.round(handle.includes('n') ? rect.y + rect.height - height : handle === 'e' || handle === 'w' ? rect.y + (rect.height - height) / 2 : rect.y),
    width, height
  }
}
export function createSelectionFloat(doc: PixelDocument, frameIds: string[], layerIds: string[], rect: Selection, frameId: string, layerId: string): FloatingSelection | null {
  if (doc.layers.some(layer => layerIds.includes(layer.id) && layer.locked)) throw new Error('变换范围包含锁定图层，请先解锁。')
  if (!rect.width || !rect.height) return null
  const sources: FloatingSource[] = []
  checkMemory(doc, frameIds.length * layerIds.length * rect.width * rect.height * 4)
  for (const fid of frameIds) for (const lid of layerIds) {
    const cid = doc.cels[fid]?.[lid]
    if (!cid) continue
    const original = cropPixels(doc.contents[cid], doc.width, rect)
    sources.push({ frameId: fid, layerId: lid, original, basis: original, pixels: original })
  }
  if (!sources.length) return null
  const previewIndex = Math.max(0, sources.findIndex(source => source.frameId === frameId && source.layerId === layerId))
  return { ...rect, pixels: sources[previewIndex].pixels, sources, previewIndex, cut: true, sourceRect: rect,
    basisWidth: rect.width, basisHeight: rect.height, basisMask: rect.mask }
}
function resizeMask(mask: Uint8Array | undefined, width: number, height: number, rect: Rect): Uint8Array | undefined {
  if (!mask) return undefined
  const result = new Uint8Array(rect.width * rect.height)
  for (let y = 0; y < rect.height; y++) for (let x = 0; x < rect.width; x++)
    result[y * rect.width + x] = mask[Math.floor(y * height / rect.height) * width + Math.floor(x * width / rect.width)]
  return result
}
export function resizeFloating(float: FloatingSelection, rect: Rect): FloatingSelection {
  if (![rect.x, rect.y].every(Number.isInteger)) throw new Error('选区坐标无效。')
  validateSize(rect.width, rect.height)
  const width = float.basisWidth ?? float.width, height = float.basisHeight ?? float.height
  const basisPixels = float.basisPixels ?? float.pixels, basisMask = float.basisMask ?? float.mask
  const sources = float.sources?.map(source => ({ ...source, pixels: resizePixels(source.basis, width, height, rect.width, rect.height, true) }))
  return { ...float, ...rect, sources, basisPixels, basisMask, basisWidth: width, basisHeight: height,
    pixels: sources?.[float.previewIndex ?? 0]?.pixels ?? resizePixels(basisPixels, width, height, rect.width, rect.height, true),
    mask: resizeMask(basisMask, width, height, rect) }
}
export function flipFloating(float: FloatingSelection, axis: 'x' | 'y'): FloatingSelection {
  const sources = float.sources?.map(source => {
    const pixels = flipPixels(source.pixels, float.width, float.height, axis)
    return { ...source, pixels, basis: pixels }
  })
  const pixels = sources?.[float.previewIndex ?? 0]?.pixels ?? flipPixels(float.pixels, float.width, float.height, axis)
  const mask = flipSelection({ x: 0, y: 0, width: float.width, height: float.height, mask: float.mask }, axis).mask
  return { ...float, sources, pixels, mask, basisPixels: pixels, basisMask: mask, basisWidth: float.width, basisHeight: float.height }
}
const equalPixels = (a: Uint8ClampedArray, b: Uint8ClampedArray) => a.length === b.length && a.every((value, i) => value === b[i])
export function floatingUnchanged(float: FloatingSelection): boolean {
  const r = float.sourceRect
  return !!float.cut && !!r && r.x === float.x && r.y === float.y && r.width === float.width && r.height === float.height &&
    !!float.sources && float.sources.every(source => equalPixels(source.original, source.pixels))
}
function patch(source: Uint8ClampedArray, width: number, height: number, float: FloatingSelection, pixels: Uint8ClampedArray): Uint8ClampedArray {
  if (floatingUnchanged(float)) return source
  const result = source.slice(), r = float.sourceRect
  if (float.cut && r) for (let y = Math.max(0, r.y); y < Math.min(height, r.y + r.height); y++)
    for (let x = Math.max(0, r.x); x < Math.min(width, r.x + r.width); x++) if (selected(r, x, y)) result.fill(0, (y * width + x) * 4, (y * width + x) * 4 + 4)
  for (let y = Math.max(0, -float.y); y < Math.min(float.height, height - float.y); y++)
    for (let x = Math.max(0, -float.x); x < Math.min(float.width, width - float.x); x++)
      if (!float.mask || float.mask[y * float.width + x]) blend(result, ((float.y + y) * width + float.x + x) * 4, pixels, (y * float.width + x) * 4)
  return result
}
function targets(float: FloatingSelection, frameId: string, layerId: string) {
  return float.sources ?? [{ frameId, layerId, pixels: float.pixels }]
}
export function floatingPreview(doc: PixelDocument, float: FloatingSelection, frameId: string, layerId: string): Uint8ClampedArray {
  const row = { ...doc.cels[frameId] }, contents = { ...doc.contents }
  for (const source of targets(float, frameId, layerId).filter(source => source.frameId === frameId)) {
    const cid = row[source.layerId], key = `floating-${source.layerId}`
    contents[key] = patch(cid ? contents[cid] : new Uint8ClampedArray(doc.width * doc.height * 4), doc.width, doc.height, float, source.pixels)
    row[source.layerId] = key
  }
  return compositeFrame({ ...doc, contents, cels: { ...doc.cels, [frameId]: row } }, frameId)
}
export function applyFloating(doc: PixelDocument, float: FloatingSelection, frameId: string, layerId: string): void {
  const sources = targets(float, frameId, layerId)
  if (doc.layers.some(layer => layer.locked && sources.some(source => source.layerId === layer.id))) throw new Error('变换范围包含锁定图层，请先解锁。')
  const patches = sources.map(source => {
    const cid = doc.cels[source.frameId]?.[source.layerId], original = cid ? doc.contents[cid] : new Uint8ClampedArray(doc.width * doc.height * 4)
    return { ...source, original, result: patch(original, doc.width, doc.height, float, source.pixels) }
  }).filter(source => !equalPixels(source.original, source.result))
  if (!patches.length) return
  detachPartialLinks(doc, [...new Set(patches.map(source => source.frameId))], [...new Set(patches.map(source => source.layerId))])
  for (const source of patches) editablePixels(doc, source.frameId, source.layerId).set(source.result)
}
