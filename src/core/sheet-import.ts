import { addFrame, createDocument, editablePixels, id, validateSize } from './document'
import { cropPixels } from './pixels'
import { validatePivot } from './pivot'
import type { ImageSource, PixelDocument } from '../shared/types'

export interface SheetGrid {
  width: number; height: number; padding: number; offsetX: number; offsetY: number; count: number; durationMs: number
  selectedIndices?: number[]
  skipEmpty?: boolean
  rowsAsClips?: boolean
  rowNames?: Record<number, string>
}
export function sheetLayout(source: Pick<ImageSource, 'width' | 'height'>, grid: SheetGrid): { columns: number; rows: number; count: number } {
  validateSize(grid.width, grid.height)
  if (![source.width, source.height].every(n => Number.isInteger(n) && n > 0) ||
    ![grid.padding, grid.offsetX, grid.offsetY, grid.count].every(n => Number.isInteger(n) && n >= 0) ||
    grid.padding > 32 || !Number.isFinite(grid.durationMs) || grid.durationMs < 1 || grid.durationMs > 60000)
    throw new Error('图集切分尺寸、间距或帧数无效。')
  const columns = Math.floor((source.width - grid.offsetX + grid.padding) / (grid.width + grid.padding))
  const rows = Math.floor((source.height - grid.offsetY + grid.padding) / (grid.height + grid.padding))
  const count = grid.count || columns * rows
  if (columns < 1 || rows < 1 || count < 1 || count > columns * rows || count > 4096)
    throw new Error('图集切分尺寸、间距或帧数无效。')
  return { columns, rows, count }
}
export function sheetFrameIndices(source: ImageSource, grid: SheetGrid): number[] {
  const { columns, count } = sheetLayout(source, grid)
  if (source.pixels.length !== source.width * source.height * 4) throw new Error('图片像素数据与尺寸不匹配，请重新选择图片。')
  const indices = grid.selectedIndices ?? Array.from({ length: count }, (_, i) => i)
  if (!Array.isArray(indices) || new Set(indices).size !== indices.length ||
    indices.some(i => !Number.isInteger(i) || i < 0 || i >= count)) throw new Error('图集选中的帧无效。')
  return [...indices].sort((a, b) => a - b).filter(index => {
    if (!grid.skipEmpty) return true
    const x = grid.offsetX + index % columns * (grid.width + grid.padding)
    const y = grid.offsetY + Math.floor(index / columns) * (grid.height + grid.padding)
    for (let row = 0; row < grid.height; row++) for (let col = 0; col < grid.width; col++)
      if (source.pixels[((y + row) * source.width + x + col) * 4 + 3]) return true
    return false
  })
}
export function importGrid(source: ImageSource, grid: SheetGrid): PixelDocument {
  const { columns } = sheetLayout(source, grid), indices = sheetFrameIndices(source, grid)
  if (!indices.length) throw new Error('请至少选择一个非空帧，或关闭「跳过透明空帧」。')
  if (indices.length * grid.width * grid.height * 4 > 256 * 1024 * 1024) throw new Error('图集导入超过像素内存预算。')
  const doc = createDocument(grid.width, grid.height, source.name.replace(/\.[^.]+$/, ''))
  const rowFrames = new Map<number, string[]>()
  for (const [i, index] of indices.entries()) {
    const frameId = i ? addFrame(doc, doc.frames[i - 1].id, 'blank') : doc.frames[0].id
    doc.frames[i].durationMs = grid.durationMs
    editablePixels(doc, frameId, doc.layers[0].id).set(cropPixels(source.pixels, source.width, {
      x: grid.offsetX + index % columns * (grid.width + grid.padding), y: grid.offsetY + Math.floor(index / columns) * (grid.height + grid.padding),
      width: grid.width, height: grid.height
    }))
    const row = Math.floor(index / columns), members = rowFrames.get(row) ?? []
    members.push(frameId); rowFrames.set(row, members)
  }
  if (grid.rowsAsClips) {
    const names = new Set<string>()
    for (const [row, frameIds] of rowFrames) {
      const name = (grid.rowNames?.[row] ?? `row_${row + 1}`).trim()
      if (!name || name.length > 80 || names.has(name)) throw new Error('动作名称为空或重复，请修改后再导出。')
      names.add(name)
      doc.clips.push({ id: id(), name, frameIds, direction: 'forward', loop: true, speedMultiplier: 1 })
    }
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
  if (raw.meta?.pixelWorkshopPivot !== undefined) {
    validatePivot(raw.meta.pixelWorkshopPivot)
    doc.pivot = { ...raw.meta.pixelWorkshopPivot }
  }
  doc.exportSettings.mode = 'godot'
  return doc
}
