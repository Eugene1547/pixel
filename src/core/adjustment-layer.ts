import type { Layer, LayerAdjustment, PixelDocument, Selection } from '../shared/types'
import { adjustmentDefaults, adjustmentLookup, type AdjustmentMode } from './color-adjustment'
import { addLayer, checkMemory, id } from './document'
import { selected } from './selection'

export function inAdjustmentRange(doc: PixelDocument, frameId: string, adjustment: LayerAdjustment) {
  if (adjustment.clipId) return !!doc.clips.find(clip => clip.id === adjustment.clipId)?.frameIds.includes(frameId)
  return !adjustment.frameIds || adjustment.frameIds.includes(frameId)
}

export function setMask(doc: PixelDocument, adjustment: LayerAdjustment, selection: Selection | null) {
  if (!adjustment.maskId) checkMemory(doc, doc.width * doc.height * 4)
  const mask = new Uint8ClampedArray(doc.width * doc.height * 4).fill(255)
  if (selection) {
    for (let i = 0; i < mask.length; i += 4) {
      if (!selected(selection, i / 4 % doc.width, Math.floor(i / 4 / doc.width))) mask.fill(0, i, i + 3)
    }
  }
  adjustment.maskId ??= id()
  adjustment.maskDisabled = false
  doc.contents[adjustment.maskId] = mask
}

export function addAdjustment(doc: PixelDocument, above: string, name: string, mode: AdjustmentMode, selection: Selection | null) {
  const index = doc.layers.findIndex(layer => layer.id === above)
  const layerId = addLayer(doc, name)
  const layer = doc.layers.pop()!
  layer.adjustment = { settings: adjustmentDefaults(mode), opacity: 1, clipped: false }
  if (selection) setMask(doc, layer.adjustment, selection)
  doc.layers.splice(index + 1, 0, layer)
  return layerId
}

export function validateAdjustments(doc: PixelDocument) {
  const maskIds = new Set<string>()
  if (!doc.layers.some(layer => !layer.adjustment)) throw new Error('至少保留一个像素图层。')
  const frames = new Set(doc.frames.map(frame => frame.id))
  for (const { adjustment, id } of doc.layers) {
    if (adjustment === undefined) continue
    if (!adjustment || !Number.isFinite(adjustment.opacity) || adjustment.opacity < 0 || adjustment.opacity > 1 ||
        typeof adjustment.clipped !== 'boolean' || (adjustment.maskDisabled !== undefined && typeof adjustment.maskDisabled !== 'boolean') ||
        (adjustment.clipId !== undefined && (typeof adjustment.clipId !== 'string' || !adjustment.clipId || adjustment.frameIds !== undefined)) ||
        (adjustment.frameIds !== undefined && (!Array.isArray(adjustment.frameIds) || adjustment.frameIds.length > frames.size || adjustment.frameIds.some(frame => !frames.has(frame)))) ||
        doc.frames.some(frame => doc.cels[frame.id][id] !== null)) throw new Error('调整图层数据无效。')
    adjustmentLookup(adjustment.settings)
    const mask = adjustment.maskId
    if (mask === undefined) continue
    if (typeof mask !== 'string' || !Object.hasOwn(doc.contents, mask) || maskIds.has(mask)) throw new Error('调整图层蒙版无效。')
    maskIds.add(mask)
  }
  if (maskIds.size && Object.values(doc.cels).some(row => Object.values(row).some(cid => cid && maskIds.has(cid))))
    throw new Error('调整图层蒙版无效。')
}

export function canMergeLayers(lower: Layer | undefined, upper: Layer | undefined) {
  return !!lower && !!upper && !lower.locked && !upper.locked && !lower.adjustment && !upper.adjustment
}
