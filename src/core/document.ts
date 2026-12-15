import { t } from '../shared/i18n'
import type { Clip, PixelDocument } from '../shared/types'
import { validateReferences } from './reference'

export const DEFAULT_PALETTE = [
  '#172038', '#253a5e', '#3c5e8b', '#4f8fba', '#73bed3', '#a4dddb', '#f2f3e8', '#c5c9bd',
  '#8f9ba4', '#566c86', '#694f62', '#9e6a7e', '#d49c87', '#f0c6a0', '#f5e2b6', '#e6b85c',
  '#c88b40', '#a45b38', '#7d343e', '#b55059', '#df7e72', '#efac8b', '#58754a', '#7da354',
  '#a9c777', '#d2df9c', '#344e41', '#486855', '#75624c', '#9b8563', '#c1ae88', '#ffffff'
]
export const id = (): string => crypto.randomUUID()
export const MAX_PIXELS_BYTES = 256 * 1024 * 1024
export const MAX_CANVAS_DIMENSION = 16384
export const MAX_CANVAS_PIXELS = 32 * 1024 * 1024

export function createDocument(width = 32, height = 32, name = t('未命名素材')): PixelDocument {
  validateSize(width, height)
  const frameId = id(), layerId = id()
  return {
    version: 1, id: id(), name, width, height, palette: [...DEFAULT_PALETTE], paletteConstraint: false,
    layers: [{ id: layerId, name: t('图层 1'), visible: true, locked: false, alphaLock: false }],
    frames: [{ id: frameId, durationMs: 100 }], cels: { [frameId]: { [layerId]: null } }, contents: {}, clips: [],
    exportSettings: { mode: 'png', name: 'sprite', scale: 1, columns: 0, padding: 0, trim: false, scene: true, scope: 'all' }
  }
}

export function validateSize(width: number, height: number): void {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width > MAX_CANVAS_DIMENSION || height > MAX_CANVAS_DIMENSION)
    throw new Error(t('画布宽高需为 1–{0} 像素的整数。', [MAX_CANVAS_DIMENSION]))
  if (width * height > MAX_CANVAS_PIXELS) throw new Error(t('画布总像素超过 {0}，请缩小尺寸。', [MAX_CANVAS_PIXELS]))
}
export function memoryBytes(doc: PixelDocument): number {
  return Object.values(doc.contents).reduce((sum, pixels) => sum + pixels.byteLength, 0)
}
export function checkMemory(doc: PixelDocument, increment = 0): void {
  validateReferences(doc.references)
  if (memoryBytes(doc) + increment > MAX_PIXELS_BYTES) throw new Error('像素内存超过 256 MiB，请缩小画布或减少独立帧格。')
}
export function cloneDocument(doc: PixelDocument): PixelDocument { return structuredClone(doc) }
export function draftDocument(doc: PixelDocument): PixelDocument {
  const { contents, references, ...metadata } = doc
  return { ...structuredClone(metadata), contents: { ...contents }, ...(references ? { references: references.map(ref => ({ ...ref })) } : {}) }
}
export function collectUnused(doc: PixelDocument): void {
  const used = new Set(Object.values(doc.cels).flatMap(row => Object.values(row)).filter(Boolean))
  for (const layer of doc.layers) if (layer.adjustment?.maskId) used.add(layer.adjustment.maskId)
  for (const contentId of Object.keys(doc.contents)) if (!used.has(contentId)) delete doc.contents[contentId]
}
export function contentReferences(doc: PixelDocument, contentId: string): { frameId: string; layerId: string }[] {
  return Object.entries(doc.cels).flatMap(([frameId, row]) =>
    Object.entries(row).filter(([, value]) => value === contentId).map(([layerId]) => ({ frameId, layerId })))
}
export function editablePixels(doc: PixelDocument, frameId: string, layerId: string): Uint8ClampedArray {
  const layer = doc.layers.find(l => l.id === layerId)
  if (!layer || layer.locked) throw new Error('当前图层已锁定，请先解锁。')
  if (layer.adjustment) throw new Error('请选择像素图层。')
  const row = doc.cels[frameId]
  if (!row) throw new Error('当前帧不存在。')
  if (!row[layerId]) {
    checkMemory(doc, doc.width * doc.height * 4)
    const contentId = id()
    row[layerId] = contentId
    doc.contents[contentId] = new Uint8ClampedArray(doc.width * doc.height * 4)
  } else doc.contents[row[layerId]!] = doc.contents[row[layerId]!].slice()
  return doc.contents[row[layerId]!]
}
export function detachPartialLinks(doc: PixelDocument, frameIds: string[], layerIds: string[]): void {
  const targets = new Set(frameIds.flatMap(f => layerIds.map(l => `${f}:${l}`)))
  const shared = new Set(frameIds.flatMap(f => layerIds.map(l => doc.cels[f]?.[l])).filter((v): v is string => !!v))
  for (const contentId of shared) {
    const refs = contentReferences(doc, contentId)
    const included = refs.filter(r => targets.has(`${r.frameId}:${r.layerId}`))
    if (included.length && included.length < refs.length) {
      checkMemory(doc, doc.contents[contentId].byteLength)
      const newId = id()
      doc.contents[newId] = doc.contents[contentId].slice()
      for (const ref of included) doc.cels[ref.frameId][ref.layerId] = newId
    }
  }
}
export function addFrame(doc: PixelDocument, afterId: string, mode: 'blank' | 'copy' | 'link'): string {
  if (doc.frames.length >= 4096) throw new Error('文档最多支持 4096 帧。')
  const index = doc.frames.findIndex(f => f.id === afterId)
  const frameId = id(), row: Record<string, string | null> = {}
  const cloned = new Map<string, string>()
  for (const layer of doc.layers) {
    const original = doc.cels[afterId]?.[layer.id]
    if (!original || mode === 'blank') row[layer.id] = null
    else if (mode === 'link') row[layer.id] = original
    else {
      if (!cloned.has(original)) {
        checkMemory(doc, doc.contents[original].byteLength)
        const contentId = id()
        doc.contents[contentId] = doc.contents[original].slice()
        cloned.set(original, contentId)
      }
      row[layer.id] = cloned.get(original)!
    }
  }
  const next = doc.frames[index + 1]?.id
  doc.frames.splice(index + 1, 0, { id: frameId, durationMs: doc.frames[index]?.durationMs ?? 100 })
  doc.cels[frameId] = row
  for (const clip of doc.clips) if (clip.frameIds.includes(afterId) && next && clip.frameIds.includes(next))
    clip.frameIds.push(frameId)
  normalizeClips(doc)
  return frameId
}
export function deleteFrames(doc: PixelDocument, frameIds: string[]): string {
  if (frameIds.length >= doc.frames.length) throw new Error('至少保留一帧。')
  const firstIndex = doc.frames.findIndex(f => frameIds.includes(f.id))
  doc.frames = doc.frames.filter(f => !frameIds.includes(f.id))
  for (const frameId of frameIds) delete doc.cels[frameId]
  for (const clip of doc.clips) clip.frameIds = clip.frameIds.filter(f => !frameIds.includes(f))
  doc.clips = doc.clips.filter(c => c.frameIds.length > 0)
  for (const { adjustment } of doc.layers) {
    if (adjustment?.frameIds) adjustment.frameIds = adjustment.frameIds.filter(id => !frameIds.includes(id))
  }
  collectUnused(doc)
  return doc.frames[Math.min(Math.max(0, firstIndex), doc.frames.length - 1)].id
}
export function normalizeClips(doc: PixelDocument): void {
  for (const clip of doc.clips) {
    const members = new Set(clip.frameIds)
    clip.frameIds = doc.frames.filter(f => members.has(f.id)).map(f => f.id)
  }
}
export function addLayer(doc: PixelDocument, name?: string): string {
  if (doc.layers.length >= 128) throw new Error('文档最多支持 128 个图层。')
  const layerId = id()
  doc.layers.push({ id: layerId, name: name || t('图层 {0}', [doc.layers.length + 1]), visible: true, locked: false, alphaLock: false })
  for (const row of Object.values(doc.cels)) row[layerId] = null
  return layerId
}
export function newClip(doc: PixelDocument, frameIds: string[]): Clip {
  let index = 1
  while (doc.clips.some(c => c.name === `animation_${index}`)) index++
  const clip = { id: id(), name: `animation_${index}`, frameIds: [...frameIds], direction: 'forward' as const, loop: true, speedMultiplier: 1 }
  doc.clips.push(clip)
  normalizeClips(doc)
  return clip
}
