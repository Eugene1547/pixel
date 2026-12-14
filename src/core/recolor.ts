import type { PixelDocument, Selection } from '../shared/types'
import { detachPartialLinks } from './document'
import { paletteMapper } from './color'
import { selected } from './selection'

export type RecolorScope = 'current' | 'selected' | 'all'
export function remapDocument(doc: PixelDocument, frames: string[], selection: Selection | null = null): void {
  if (doc.layers.some(layer => !layer.adjustment && layer.locked)) throw new Error('重映射前请先解锁参与处理的图层。')
  detachPartialLinks(doc, frames, doc.layers.map(layer => layer.id))
  const map = paletteMapper(doc.palette), seen = new Set<string>()
  for (const frameId of frames) for (const contentId of Object.values(doc.cels[frameId] ?? {})) {
    if (!contentId || seen.has(contentId)) continue
    const pixels = doc.contents[contentId].slice()
    for (let i = 0; i < pixels.length; i += 4) {
      if (selection && !selected(selection, (i / 4) % doc.width, Math.floor(i / 4 / doc.width))) continue
      pixels.set(map([pixels[i], pixels[i + 1], pixels[i + 2], pixels[i + 3]]), i)
    }
    doc.contents[contentId] = pixels; seen.add(contentId)
  }
}
