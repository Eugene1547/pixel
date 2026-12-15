import { validateAdjustments } from './adjustment-layer'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { checkMemory, MAX_CANVAS_PIXELS, MAX_PIXELS_BYTES, validateSize } from './document'
import { decodePNG, encodePNG } from './png'
import type { PixelDocument, ReferenceImage } from '../shared/types'
import { validatePivot } from './pivot'
import { MAX_REFERENCE_FILE_BYTES, validateReferences } from './reference'
import { documentPalette, normalizePalette } from '../shared/palette-library'

export function serializeProject(doc: PixelDocument): Uint8Array {
  validateAdjustments(doc)
  normalizePalette(documentPalette(doc))
  validateReferences(doc.references)
  if (doc.pivot !== undefined) validatePivot(doc.pivot)
  const names = new Set<string>()
  for (const clip of doc.clips) {
    if (!clip.name.trim() || names.has(clip.name)) throw new Error('动作名称为空或重复，请在动作设置中修正后保存。')
    names.add(clip.name)
  }
  const { contents, references, ...manifest } = doc
  const files: Record<string, Uint8Array> = {
    'manifest.json': strToU8(JSON.stringify({ ...manifest, version: doc.layers.some(layer => layer.adjustment) ? 2 : 1, ...(references ? { references: references.map(({ bytes: _bytes, ...ref }) => ref) } : {}), contentIds: Object.keys(contents) }))
  }
  for (const [contentId, pixels] of Object.entries(contents)) files[`contents/${contentId}.png`] = encodePNG(pixels, doc.width, doc.height)
  for (const ref of references ?? []) files[`references/${ref.id}.image`] = ref.bytes
  return zipSync(files, { level: 1 })
}
export function deserializeProject(bytes: Uint8Array): PixelDocument {
  if (bytes.length > 300 * 1024 * 1024) throw new Error('项目文件过大。')
  let budget = 0
  const files = unzipSync(bytes, { filter: file => {
    if (file.name !== 'manifest.json' && !/^contents\/[a-zA-Z0-9_-]+\.png$/.test(file.name) && !/^references\/[a-zA-Z0-9_-]+\.image$/.test(file.name)) throw new Error('项目容器包含无效路径。')
    budget += file.originalSize
    const entryLimit = file.name.startsWith('references/') ? MAX_REFERENCE_FILE_BYTES :
      file.name === 'manifest.json' ? 16 * 1024 * 1024 : MAX_CANVAS_PIXELS * 4 + 2 * 1024 * 1024
    if (file.originalSize > entryLimit || budget > 300 * 1024 * 1024) throw new Error('项目解压尺寸超过安全预算。')
    return true
  } })
  if (!files['manifest.json']) throw new Error('项目缺少 manifest.json。')
  const raw = JSON.parse(strFromU8(files['manifest.json']))
  if (raw.version !== 1 && raw.version !== 2) throw new Error('项目格式版本不受支持。')
  validateSize(raw.width, raw.height)
  if (raw.pivot !== undefined) validatePivot(raw.pivot)
  if (typeof raw.name !== 'string' || typeof raw.id !== 'string')
    throw new Error('项目名称或调色板无效。')
  normalizePalette({ colors: raw.palette, slots: raw.paletteSlots })
  if (!raw.palette.length && raw.paletteConstraint) throw new Error('空白色板不能限制绘制颜色。')
  if (!Array.isArray(raw.layers) || raw.layers.length < 1 || raw.layers.length > 128 || !Array.isArray(raw.frames) ||
    raw.frames.length < 1 || raw.frames.length > 4096 || !Array.isArray(raw.clips) || !Array.isArray(raw.contentIds)) throw new Error('项目帧、图层或动作结构无效。')
  const layerIds = new Set<string>(), frameIds = new Set<string>(), contentIds = new Set<string>()
  for (const layer of raw.layers) {
    if (typeof layer.id !== 'string' || layerIds.has(layer.id) || typeof layer.name !== 'string' ||
      ['visible', 'locked', 'alphaLock'].some(key => typeof layer[key] !== 'boolean')) throw new Error('项目图层属性无效。')
    layerIds.add(layer.id)
  }
  for (const frame of raw.frames) {
    if (typeof frame.id !== 'string' || frameIds.has(frame.id) || !Number.isFinite(frame.durationMs) || frame.durationMs <= 0)
      throw new Error('项目帧时长或标识无效。')
    frameIds.add(frame.id)
  }
  if (raw.contentIds.length * raw.width * raw.height * 4 > MAX_PIXELS_BYTES) throw new Error('项目像素内存超过 256 MiB。')
  const contents: Record<string, Uint8ClampedArray> = {}
  for (const contentId of raw.contentIds) {
    if (typeof contentId !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(contentId) || contentIds.has(contentId)) throw new Error('项目像素内容标识无效。')
    contentIds.add(contentId)
    const image = files[`contents/${contentId}.png`]
    if (!image) throw new Error(`项目缺少像素内容 ${contentId}。`)
    const decoded = decodePNG(image, contentId, raw.width * raw.height)
    if (decoded.width !== raw.width || decoded.height !== raw.height) throw new Error('项目帧格尺寸不一致。')
    contents[contentId] = decoded.pixels
  }
  if (!raw.cels || typeof raw.cels !== 'object') throw new Error('项目帧格结构无效。')
  for (const frameId of frameIds) {
    const row = raw.cels[frameId]
    if (!row || typeof row !== 'object') throw new Error('项目缺少帧格行。')
    for (const layerId of layerIds) if (row[layerId] !== null && !contentIds.has(row[layerId])) throw new Error('项目帧格引用无效。')
  }
  const names = new Set<string>()
  for (const clip of raw.clips) {
    if (typeof clip.id !== 'string' || typeof clip.name !== 'string' || !clip.name.trim() || names.has(clip.name) ||
      !Array.isArray(clip.frameIds) || !clip.frameIds.length || !clip.frameIds.every((v: string) => frameIds.has(v)) ||
      !['forward', 'reverse', 'pingpong'].includes(clip.direction) || typeof clip.loop !== 'boolean' ||
      !Number.isFinite(clip.speedMultiplier) || clip.speedMultiplier <= 0) throw new Error('项目动作名称、成员或时序无效。')
    names.add(clip.name)
  }
  const settings = raw.exportSettings
  if (!settings || !['png', 'sheet', 'sequence', 'godot'].includes(settings.mode) || ![1, 2, 4, 8].includes(settings.scale) ||
    !Number.isInteger(settings.columns) || settings.columns < 0 || !Number.isInteger(settings.padding) || settings.padding < 0 ||
    !['all', 'clip', 'selected', 'frames'].includes(settings.scope) || typeof settings.name !== 'string') throw new Error('项目导出设置无效。')
  const { contentIds: _contentIds, ...metadata } = raw
  if (raw.references !== undefined && (!Array.isArray(raw.references) || raw.references.length > 32)) throw new Error('项目参考图结构无效。')
  const references: ReferenceImage[] | undefined = raw.references?.map((ref: ReferenceImage) => {
    if (!ref || typeof ref.id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(ref.id)) throw new Error('项目参考图标识无效。')
    return { ...ref, bytes: files[`references/${ref.id}.image`] }
  })
  validateReferences(references)
  const doc: PixelDocument = { ...metadata, version: 1, contents, ...(references ? { references } : {}) }
  validateAdjustments(doc)
  checkMemory(doc)
  return doc
}
