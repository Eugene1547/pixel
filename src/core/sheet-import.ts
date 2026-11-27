import { addFrame, createDocument, editablePixels, id } from './document'
import { cropPixels } from './pixels'
import type { ImageSource, PixelDocument } from '../shared/types'

export interface SheetGrid { width: number; height: number; padding: number; offsetX: number; offsetY: number; count: number; durationMs: number }
export function importGrid(source: ImageSource, grid: SheetGrid): PixelDocument {
  const doc = createDocument(grid.width, grid.height, source.name.replace(/\.[^.]+$/, ''))
  const columns = Math.floor((source.width - grid.offsetX + grid.padding) / (grid.width + grid.padding))
  const rows = Math.floor((source.height - grid.offsetY + grid.padding) / (grid.height + grid.padding))
  const count = grid.count || columns * rows
  if (columns < 1 || rows < 1 || count < 1 || count > columns * rows || count > 4096) throw new Error('图集切分尺寸、间距或帧数无效。')
  if (count * grid.width * grid.height * 4 > 256 * 1024 * 1024) throw new Error('图集导入超过像素内存预算。')
  for (let i = 0; i < count; i++) {
    const frameId = i ? addFrame(doc, doc.frames[i - 1].id, 'blank') : doc.frames[0].id
    doc.frames[i].durationMs = grid.durationMs
    editablePixels(doc, frameId, doc.layers[0].id).set(cropPixels(source.pixels, source.width, {
      x: grid.offsetX + i % columns * (grid.width + grid.padding), y: grid.offsetY + Math.floor(i / columns) * (grid.height + grid.padding),
      width: grid.width, height: grid.height
    }))
  }
  doc.exportSettings.mode = 'godot'
  return doc
}
export function importAsepriteSheet(source: ImageSource, json: unknown): PixelDocument {
  if (!json || typeof json !== 'object') throw new Error('图集 JSON 格式无效。')
  const raw = json as Record<string, any>
  const entries = Array.isArray(raw.frames) ? raw.frames : raw.frames && typeof raw.frames === 'object' ? Object.values(raw.frames) : null
  if (!entries?.length || entries.length > 4096) throw new Error('图集 JSON 缺少有效 frames。')
  const size = entries[0].sourceSize ?? { w: entries[0].frame?.w, h: entries[0].frame?.h }
  const doc = createDocument(size.w, size.h, source.name.replace(/\.[^.]+$/, ''))
  if (entries.length * doc.width * doc.height * 4 > 256 * 1024 * 1024) throw new Error('图集导入超过像素内存预算。')
  for (const [i, entry] of entries.entries()) {
    if (entry.rotated) throw new Error('不支持旋转打包的图集，请从源软件导出不旋转版本。')
    const frame = entry.frame, offset = entry.spriteSourceSize ?? { x: 0, y: 0 }
    if (!frame || ![frame.x, frame.y, frame.w, frame.h, offset.x, offset.y].every(Number.isInteger) ||
      frame.x < 0 || frame.y < 0 || frame.w < 1 || frame.h < 1 || frame.x + frame.w > source.width || frame.y + frame.h > source.height ||
      offset.x < 0 || offset.y < 0 || offset.x + frame.w > doc.width || offset.y + frame.h > doc.height ||
      (entry.sourceSize && (entry.sourceSize.w !== doc.width || entry.sourceSize.h !== doc.height))) throw new Error('图集帧区域或原始尺寸无效。')
    const duration = entry.duration ?? 100
    if (!Number.isFinite(duration) || duration <= 0) throw new Error('图集帧时长无效。')
    const frameId = i ? addFrame(doc, doc.frames[i - 1].id, 'blank') : doc.frames[0].id
    doc.frames[i].durationMs = duration
    const pixels = editablePixels(doc, frameId, doc.layers[0].id)
    for (let y = 0; y < frame.h; y++) {
      const start = ((frame.y + y) * source.width + frame.x) * 4
      pixels.set(source.pixels.subarray(start, start + frame.w * 4), ((offset.y + y) * doc.width + offset.x) * 4)
    }
  }
  for (const tag of raw.meta?.frameTags ?? []) {
    if (tag.repeat && tag.repeat !== 0) throw new Error('不支持有限重复次数，请导出循环或一次播放动作。')
    if (!['forward', 'reverse', 'pingpong'].includes(tag.direction ?? 'forward')) throw new Error('图集动作方向不受支持。')
    const indices = tag.frameIndices ?? Array.from({ length: tag.to - tag.from + 1 }, (_, i) => tag.from + i)
    if (typeof tag.name !== 'string' || !tag.name.trim() || doc.clips.some(c => c.name === tag.name) || !Array.isArray(indices) ||
      !indices.length || indices.some(i => !Number.isInteger(i) || i < 0 || i >= doc.frames.length)) throw new Error('图集动作名称或帧范围无效。')
    const speed = tag.speedMultiplier ?? 1
    if (!Number.isFinite(speed) || speed <= 0) throw new Error('图集动作速度无效。')
    doc.clips.push({ id: id(), name: tag.name, frameIds: indices.map(i => doc.frames[i].id), direction: tag.direction ?? 'forward',
      loop: tag.loop ?? true, speedMultiplier: speed })
  }
  doc.exportSettings.mode = 'godot'
  return doc
}
