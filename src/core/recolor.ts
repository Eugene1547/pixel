import type { PixelDocument } from '../shared/types'
import { detachPartialLinks } from './document'
import { paletteMapper } from './color'

export type RecolorScope = 'current' | 'selected' | 'all'
export function remapDocument(doc: PixelDocument, frames: string[]): void {
  if (doc.layers.some(layer => layer.locked)) throw new Error('重映射前请先解锁参与处理的图层。')
  detachPartialLinks(doc, frames, doc.layers.map(layer => layer.id))
  const map = paletteMapper(doc.palette), seen = new Set<string>()
  for (const frameId of frames) for (const contentId of Object.values(doc.cels[frameId] ?? {})) {
    if (!contentId || seen.has(contentId)) continue
    const pixels = doc.contents[contentId].slice()
    for (let i = 0; i < pixels.length; i += 4) pixels.set(map([pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]]), i)
    doc.contents[contentId] = pixels; seen.add(contentId)
  }
}
