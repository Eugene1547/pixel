import type { PixelDocument, Point, Rect, ReferenceImage } from '../shared/types'

export const MAX_REFERENCES = 32
export const MAX_REFERENCE_FILE_BYTES = 32 * 1024 * 1024
export const MAX_REFERENCE_BYTES = 64 * 1024 * 1024
export const MAX_REFERENCE_PIXELS_BYTES = 128 * 1024 * 1024
export const MIN_REFERENCE_SIZE = 0.125
export const MAX_REFERENCE_SIZE = 32768
export function referenceMime(bytes: Uint8Array): ReferenceImage['mime'] {
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((b, i) => bytes[i] === b)) return 'image/png'
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg'
  if (bytes.length >= 12 && String.fromCharCode(...bytes.subarray(0, 4)) === 'RIFF' && String.fromCharCode(...bytes.subarray(8, 12)) === 'WEBP') return 'image/webp'
  throw new Error('参考图仅支持 PNG、JPG 或 WebP。')
}
export function validateReferenceSource(width: number, height: number): void {
  if (![width, height].every(n => Number.isInteger(n) && n >= 1 && n <= 8192) || width * height > 32 * 1024 * 1024)
    throw new Error('参考图需在 8192px / 边、32M 像素以内。')
}
export function validateReferenceRect(rect: Rect): void {
  if (![rect.x, rect.y].every(n => Number.isFinite(n) && Math.abs(n) <= MAX_REFERENCE_SIZE) ||
    ![rect.width, rect.height].every(n => Number.isFinite(n) && n >= MIN_REFERENCE_SIZE && n <= MAX_REFERENCE_SIZE))
    throw new Error('参考图位置或展示尺寸超出范围。')
}
export function validateReferences(references: ReferenceImage[] = []): void {
  if (!Array.isArray(references) || references.length > MAX_REFERENCES) throw new Error('一个项目最多添加 32 张参考图。')
  const ids = new Set<string>()
  let encoded = 0, decoded = 0
  for (const ref of references) {
    if (!ref || typeof ref.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(ref.id) || ids.has(ref.id) ||
      typeof ref.name !== 'string' || !ref.name.trim() || ref.name.length > 255 ||
      !(ref.bytes instanceof Uint8Array) || ref.bytes.length > MAX_REFERENCE_FILE_BYTES ||
      referenceMime(ref.bytes) !== ref.mime || typeof ref.visible !== 'boolean' || typeof ref.keepAspect !== 'boolean' ||
      !Number.isFinite(ref.opacity) || ref.opacity < 0 || ref.opacity > 1) throw new Error('参考图数据或属性无效。')
    ids.add(ref.id); validateReferenceSource(ref.sourceWidth, ref.sourceHeight); validateReferenceRect(ref)
    encoded += ref.bytes.byteLength; decoded += ref.sourceWidth * ref.sourceHeight * 4
  }
  if (encoded > MAX_REFERENCE_BYTES || decoded > MAX_REFERENCE_PIXELS_BYTES) throw new Error('参考图合计超过 64 MiB 文件或 128 MiB 展开预算，请减少或缩小参考图。')
}
export function referencePreset(ref: Pick<ReferenceImage, 'sourceWidth' | 'sourceHeight' | 'width' | 'height'>, doc: Pick<PixelDocument, 'width' | 'height'>, preset: 'center' | 'fit' | 'original'): Rect {
  const scale = preset === 'fit' ? Math.min(doc.width / ref.sourceWidth, doc.height / ref.sourceHeight) : 1
  const width = preset === 'center' ? ref.width : ref.sourceWidth * scale
  const height = preset === 'center' ? ref.height : ref.sourceHeight * scale
  return { x: (doc.width - width) / 2, y: (doc.height - height) / 2, width, height }
}
export type ReferenceCorner = 'nw' | 'ne' | 'sw' | 'se'
export function resizeReference(rect: Rect, corner: ReferenceCorner, delta: Point, keepAspect: boolean): Rect {
  const west = corner.includes('w'), north = corner.includes('n')
  let width = Math.max(MIN_REFERENCE_SIZE, Math.min(MAX_REFERENCE_SIZE, rect.width + delta.x * (west ? -1 : 1)))
  let height = Math.max(MIN_REFERENCE_SIZE, Math.min(MAX_REFERENCE_SIZE, rect.height + delta.y * (north ? -1 : 1)))
  if (keepAspect) {
    const horizontal = delta.x * (west ? -1 : 1) / rect.width, vertical = delta.y * (north ? -1 : 1) / rect.height
    const scale = 1 + (Math.abs(horizontal) >= Math.abs(vertical) ? horizontal : vertical)
    const bounded = Math.max(MIN_REFERENCE_SIZE / Math.min(rect.width, rect.height), Math.min(scale, MAX_REFERENCE_SIZE / Math.max(rect.width, rect.height)))
    width = rect.width * bounded; height = rect.height * bounded
  }
  return { x: west ? rect.x + rect.width - width : rect.x, y: north ? rect.y + rect.height - height : rect.y, width, height }
}
