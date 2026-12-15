import { createDocument, editablePixels, id, MAX_CANVAS_PIXELS, MAX_PIXELS_BYTES, validateSize } from './document'
import { resizePixels } from './pixels'
import { decodePNG } from './png'
import type { DialogFile, ImageSource, PixelDocument } from '../shared/types'

export interface SequenceSettings { name: string; clipName: string; durationMs: number; align: 'center' | 'bottom' }
const fileOrder = new Intl.Collator('en', { numeric: true, sensitivity: 'base' })
export function sortSequence<T extends { name: string }>(files: T[]): T[] {
  return [...files].sort((a, b) => fileOrder.compare(a.name, b.name))
}
export function decodeSequence(files: DialogFile[], progress: (stage: string, value: number) => void = () => {}): ImageSource[] {
  if (!files.length || files.length > 4096) throw new Error('PNG 序列需要 1–4096 张图片。')
  let bytes = 0, pixels = 0
  const sources: ImageSource[] = []
  for (const [i, file] of sortSequence(files).entries()) {
    bytes += file.bytes.byteLength
    if (bytes > 300 * 1024 * 1024) throw new Error('PNG 序列文件总大小超过 300 MiB。')
    progress('正在读取 PNG 序列…', i / files.length)
    try {
      const source = decodePNG(file.bytes, file.name, Math.min(MAX_CANVAS_PIXELS, (MAX_PIXELS_BYTES - pixels) / 4))
      validateSize(source.width, source.height)
      pixels += source.pixels.byteLength
      if (pixels > MAX_PIXELS_BYTES) throw new Error('图集导入超过像素内存预算。')
      sources.push(source)
    } catch (error) {
      throw new Error(`${file.name}：${error instanceof Error ? error.message : String(error)}`)
    }
  }
  progress('正在读取 PNG 序列…', 1)
  return sources
}
export function sequenceSize(sources: ImageSource[]): { width: number; height: number } {
  if (!sources.length || sources.length > 4096) throw new Error('PNG 序列需要 1–4096 张图片。')
  let width = 1, height = 1
  for (const source of sources) {
    validateSize(source.width, source.height)
    if (source.pixels.length !== source.width * source.height * 4) throw new Error('图片像素数据与尺寸不匹配，请重新选择图片。')
    width = Math.max(width, source.width); height = Math.max(height, source.height)
  }
  validateSize(width, height)
  if (sources.length * width * height * 4 > MAX_PIXELS_BYTES) throw new Error('图集导入超过像素内存预算。')
  return { width, height }
}
export function sequencePixels(source: ImageSource, width: number, height: number, align: SequenceSettings['align']): Uint8ClampedArray {
  return resizePixels(source.pixels, source.width, source.height, width, height, false, 0.5, align === 'bottom' ? 1 : 0.5)
}
export function importSequence(sources: ImageSource[], settings: SequenceSettings): PixelDocument {
  const { width, height } = sequenceSize(sources)
  if (!Number.isFinite(settings.durationMs) || settings.durationMs < 1 || settings.durationMs > 60000 ||
    !['center', 'bottom'].includes(settings.align)) throw new Error('PNG 序列时长或对齐方式无效。')
  const clipName = settings.clipName.trim(), name = settings.name.trim()
  if (!name || name.length > 80 || !clipName || clipName.length > 80) throw new Error('素材与动作名称需要 1–80 字。')
  const doc = createDocument(width, height, name), layer = doc.layers[0].id
  doc.frames = []; doc.cels = {}
  for (const source of sources) {
    const frameId = id()
    doc.frames.push({ id: frameId, durationMs: settings.durationMs }); doc.cels[frameId] = { [layer]: null }
    editablePixels(doc, frameId, layer).set(sequencePixels(source, width, height, settings.align))
  }
  doc.clips = [{ id: id(), name: clipName, frameIds: doc.frames.map(frame => frame.id), direction: 'forward', loop: true, speedMultiplier: 1 }]
  doc.exportSettings.mode = 'godot'; doc.exportSettings.name = name
  return doc
}
