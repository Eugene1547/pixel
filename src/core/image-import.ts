import type { ImageSource, PixelDocument } from '../shared/types'
import { addLayer, createDocument, editablePixels, validateSize } from './document'
import { resizePixels } from './pixels'

function validateSource(source: ImageSource): void {
  validateSize(source.width, source.height)
  if (source.pixels.length !== source.width * source.height * 4) throw new Error('图片像素数据与尺寸不匹配，请重新选择图片。')
}

export function createImageDocument(source: ImageSource, palette?: string[]): PixelDocument {
  validateSource(source)
  const doc = createDocument(source.width, source.height, source.name.replace(/\.[^.]+$/, ''))
  editablePixels(doc, doc.frames[0].id, doc.layers[0].id).set(source.pixels)
  if (palette) { doc.palette = [...palette]; delete doc.paletteSlots }
  return doc
}

export function addImageLayer(doc: PixelDocument, frameId: string, source: ImageSource, palette?: string[]): string {
  validateSource(source)
  if (!doc.cels[frameId]) throw new Error('当前帧不存在。')
  const layerId = addLayer(doc, source.name.replace(/\.[^.]+$/, ''))
  editablePixels(doc, frameId, layerId).set(
    resizePixels(source.pixels, source.width, source.height, doc.width, doc.height, false)
  )
  if (palette) { doc.palette = [...palette]; delete doc.paletteSlots }
  return layerId
}
