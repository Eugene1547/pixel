import { create } from 'zustand'
import { t } from '../../shared/i18n'
import type { Color, ImageSource, PixelDocument, Point, Selection, ReferenceImage } from '../../shared/types'
import { addImageLayer } from '../../core/image-import'
import { addFrame, addLayer, checkMemory, collectUnused, contentReferences, createDocument, deleteFrames, detachPartialLinks, draftDocument, editablePixels, id, newClip, normalizeClips, validateSize } from '../../core/document'
import { colorToHex, hexToColor, paletteMapper } from '../../core/color'
import { remapDocument, type RecolorScope } from '../../core/recolor'
import { blend, compositeFrame, contains, cropPixels, flipPixels, resizePixels, translatePixels } from '../../core/pixels'
import { colorSelection, flipSelection, moveSelection } from '../../core/selection'

export type Tool = 'brush' | 'eraser' | 'fill' | 'eyedropper' | 'selection' | 'wand' | 'move' | 'line' | 'rectangle' | 'ellipse' | 'pan'
type HistoryEntry = { before: PixelDocument; after: PixelDocument; label: string }
interface Floating { pixels: Uint8ClampedArray; width: number; height: number; x: number; y: number; mask?: Uint8Array; cut: boolean; sourceRect: Selection | null }
interface EditorState {
  doc: PixelDocument
  path: string | null
  savedDoc: PixelDocument | null
  frameId: string
  layerId: string
  selectedFrames: string[]
  clipId: string | null
  tool: Tool
  referenceId: string | null
  referenceEditing: boolean
  referencePreview: { id: string; patch: Partial<Pick<ReferenceImage, 'x' | 'y' | 'width' | 'height' | 'opacity'>> } | null
  color: string
  brushSize: number
  paintOpacity: number
  eraserOpacity: number
  spacePan: boolean
  pointerArea: 'canvas' | 'timeline' | null
  perfect: boolean
  filled: boolean
  selection: Selection | null
  wandTolerance: number
  wandContiguous: boolean
  wandSampleLayer: boolean
  wandSeed: Point | null
  floating: Floating | null
  zoom: number
  pan: { x: number; y: number }
  grid: boolean
  tiled: boolean
  timeline: boolean
  onion: boolean
  onionBefore: number
  onionAfter: number
  onionOpacity: number
  onionTint: boolean
  sampleLayer: boolean
  moveScope: 'cel' | 'frame'
  frameScope: 'current' | 'selected' | 'clip'
  step: number
  wrap: boolean
  playing: boolean
  history: HistoryEntry[]
  future: HistoryEntry[]
  notice: { message: string; kind: 'success' | 'error' | 'info'; time: number } | null
  set: (value: Partial<EditorState>) => void
  transact: (label: string, change: (doc: PixelDocument) => void) => boolean
  load: (doc: PixelDocument, path?: string | null, saved?: boolean) => void
  undo: () => void
  redo: () => void
  notify: (message: string, kind?: 'success' | 'error' | 'info') => void
  chooseFrame: (frameId: string, multi?: boolean, range?: boolean) => void
  appendFrame: (mode: 'blank' | 'copy' | 'link') => void
  removeFrames: () => void
  makeLayer: () => void
  importLayer: (source: ImageSource, palette?: string[]) => boolean
  removeLayer: () => void
  duplicateLayer: () => void
  mergeLayer: () => void
  reorderFrame: (sourceId: string, targetId: string) => void
  makeClip: () => void
  unlink: () => void
  nudge: (dx: number, dy: number) => void
  flip: (axis: 'x' | 'y') => void
  rotate: () => void
  resize: (width: number, height: number, resample: boolean, anchorX: number, anchorY: number) => boolean
  deletePixels: () => void
  copyPixels: (cut?: boolean) => { pixels: Uint8ClampedArray; width: number; height: number } | null
  pastePixels: (pixels: Uint8ClampedArray, width: number, height: number) => void
  confirmFloating: () => void
  cancelFloating: () => void
  paintCommit: (pixels: Uint8ClampedArray) => void
  recolor: (scope: RecolorScope) => void
  selectColor: (point: Point) => void
}
const initial = createDocument()
function historyMemory(entries: HistoryEntry[]): number {
  const arrays = new Set<Uint8Array | Uint8ClampedArray>()
  for (const entry of entries) for (const doc of [entry.before, entry.after]) {
    for (const p of Object.values(doc.contents)) arrays.add(p)
    for (const ref of doc.references ?? []) arrays.add(ref.bytes)
  }
  return [...arrays].reduce((sum, p) => sum + p.byteLength, 0)
}
function targetFrames(state: EditorState): string[] {
  return state.frameScope === 'selected' ? state.selectedFrames : state.frameScope === 'clip' ?
    state.doc.clips.find(c => c.id === state.clipId)?.frameIds ?? [state.frameId] : [state.frameId]
}
function transform(state: EditorState, label: string, fn: (pixels: Uint8ClampedArray) => Uint8ClampedArray): boolean {
  const frameIds = targetFrames(state), layerIds = state.moveScope === 'frame' ? state.doc.layers.map(l => l.id) : [state.layerId]
  return state.transact(label, doc => {
    if (doc.layers.some(l => layerIds.includes(l.id) && l.locked)) throw new Error('移动范围包含锁定图层，请先解锁。')
    detachPartialLinks(doc, frameIds, layerIds)
    const changed = new Set<string>()
    for (const frameId of frameIds) for (const layerId of layerIds) {
      const contentId = doc.cels[frameId]?.[layerId]
      if (contentId && !changed.has(contentId)) { doc.contents[contentId] = fn(doc.contents[contentId]); changed.add(contentId) }
    }
  })
}
export const useEditor = create<EditorState>((set, get) => ({
  doc: initial, path: null, savedDoc: initial, frameId: initial.frames[0].id, layerId: initial.layers[0].id,
  selectedFrames: [initial.frames[0].id], clipId: null, tool: 'brush', color: '#73bed3', brushSize: 1, perfect: true, filled: false,
  paintOpacity: 1, eraserOpacity: 1, spacePan: false, pointerArea: null,
  referenceId: null, referenceEditing: false, referencePreview: null,
  selection: null, wandTolerance: 0, wandContiguous: true, wandSampleLayer: true, wandSeed: null,
  floating: null, zoom: 12, pan: { x: 0, y: 0 }, grid: true, tiled: false, timeline: false,
  onion: false, onionBefore: 1, onionAfter: 1, onionOpacity: 0.25, onionTint: true, sampleLayer: false,
  moveScope: 'cel', frameScope: 'current', step: 1, wrap: false, playing: false, history: [], future: [], notice: null,
  set: value => {
    const state = get()
    const resetSeed = (value.frameId && value.frameId !== state.frameId) || (value.layerId && value.layerId !== state.layerId) || 'selection' in value
    set({ ...(resetSeed ? { wandSeed: null } : {}), ...('tool' in value ? { referenceEditing: false, referencePreview: null } : {}), ...(value.referenceEditing === false ? { referencePreview: null } : {}), ...(value.playing === false && state.playing && !value.selectedFrames ? { selectedFrames: [value.frameId ?? state.frameId] } : {}), ...value })
    if (!resetSeed && state.wandSeed && ('wandTolerance' in value || 'wandContiguous' in value || 'wandSampleLayer' in value)) get().selectColor(state.wandSeed)
  },
  notify: (message, kind = 'info') => set({ notice: { message, kind, time: Date.now() } }),
  transact: (label, change) => {
    try {
      if (get().floating && label !== '确认浮动内容') throw new Error('请先确认或取消浮动选区。')
      const before = get().doc, after = draftDocument(before)
      change(after); collectUnused(after); checkMemory(after)
      const history = [...get().history, { before, after, label }]
      while (history.length > 100 || (history.length > 1 && historyMemory(history) > 128 * 1024 * 1024)) history.shift()
      set({ doc: after, history, future: [], wandSeed: null })
      return true
    } catch (error) { get().notify(error instanceof Error ? error.message : String(error), 'error'); return false }
  },
  load: (doc, path = null, saved = true) => set({
    doc, path, savedDoc: saved ? doc : null, frameId: doc.frames[0].id, layerId: doc.layers[doc.layers.length - 1].id,
    selectedFrames: [doc.frames[0].id], clipId: doc.clips[0]?.id ?? null, selection: null, wandSeed: null, floating: null, history: [], future: [],
    playing: false, spacePan: false, pan: { x: 0, y: 0 }, zoom: Math.max(1, Math.min(16, Math.floor(400 / Math.max(doc.width, doc.height)))), timeline: doc.frames.length > 1,
    referenceId: doc.references?.[0]?.id ?? null, referenceEditing: false, referencePreview: null
  }),
  undo: () => {
    const state = get(), entry = state.history[state.history.length - 1]
    if (!entry) return
    set({ doc: entry.before, history: state.history.slice(0, -1), future: [entry, ...state.future], playing: false, floating: null, selection: null, wandSeed: null, referencePreview: null,
      referenceEditing: state.referenceEditing && !!entry.before.references?.some(ref => ref.visible),
      referenceId: entry.before.references?.some(ref => ref.id === state.referenceId) ? state.referenceId : entry.before.references?.[0]?.id ?? null,
      frameId: entry.before.frames.some(f => f.id === state.frameId) ? state.frameId : entry.before.frames[0].id,
      layerId: entry.before.layers.some(l => l.id === state.layerId) ? state.layerId : entry.before.layers[0].id,
      selectedFrames: entry.before.frames.filter(f => state.selectedFrames.includes(f.id)).map(f => f.id) })
  },
  redo: () => {
    const state = get(), entry = state.future[0]
    if (!entry) return
    set({ doc: entry.after, future: state.future.slice(1), history: [...state.history, entry], playing: false, floating: null, selection: null, wandSeed: null, referencePreview: null,
      referenceEditing: state.referenceEditing && !!entry.after.references?.some(ref => ref.visible),
      referenceId: entry.after.references?.some(ref => ref.id === state.referenceId) ? state.referenceId : entry.after.references?.[0]?.id ?? null,
      frameId: entry.after.frames.some(f => f.id === state.frameId) ? state.frameId : entry.after.frames[0].id,
      layerId: entry.after.layers.some(l => l.id === state.layerId) ? state.layerId : entry.after.layers[0].id,
      selectedFrames: entry.after.frames.filter(f => state.selectedFrames.includes(f.id)).map(f => f.id) })
  },
  chooseFrame: (frameId, multi = false, range = false) => {
    const state = get()
    if (state.floating) { state.notify('请先确认或取消浮动选区。'); return }
    let selected = [frameId]
    if (multi) selected = state.selectedFrames.includes(frameId) && state.selectedFrames.length > 1 ? state.selectedFrames.filter(f => f !== frameId) : [...new Set([...state.selectedFrames, frameId])]
    if (range) {
      const from = state.doc.frames.findIndex(f => f.id === state.frameId), to = state.doc.frames.findIndex(f => f.id === frameId)
      selected = state.doc.frames.slice(Math.min(from, to), Math.max(from, to) + 1).map(f => f.id)
    }
    set({ frameId, selectedFrames: selected, playing: false, wandSeed: null })
  },
  appendFrame: mode => {
    const state = get(); let frameId = ''
    if (state.transact(mode === 'blank' ? '添加空白帧' : mode === 'copy' ? '复制帧' : '链接复制帧', doc => { frameId = addFrame(doc, state.frameId, mode) }))
      set({ frameId, selectedFrames: [frameId], timeline: true, playing: false, wandSeed: null })
  },
  removeFrames: () => {
    const state = get(); let frameId = ''
    if (state.transact('删除帧', doc => { frameId = deleteFrames(doc, state.selectedFrames) })) set({ frameId, selectedFrames: [frameId], playing: false, wandSeed: null })
  },
  makeLayer: () => { let layerId = ''; if (get().transact('新建图层', doc => { layerId = addLayer(doc) })) set({ layerId }) },
  importLayer: (source, palette) => {
    const state = get(); let layerId = ''
    const applied = state.transact('导入图片图层', doc => { layerId = addImageLayer(doc, state.frameId, source, palette) })
    if (applied) set({ layerId, playing: false })
    return applied
  },
  removeLayer: () => {
    const state = get()
    if (state.transact('删除图层', doc => {
      if (doc.layers.length < 2) throw new Error('至少保留一个图层。')
      doc.layers = doc.layers.filter(l => l.id !== state.layerId)
      for (const row of Object.values(doc.cels)) delete row[state.layerId]
    })) set({ layerId: get().doc.layers[get().doc.layers.length - 1].id })
  },
  duplicateLayer: () => {
    const state = get(); let layerId = ''
    if (state.transact('复制图层', doc => {
      const source = doc.layers.find(l => l.id === state.layerId)!
      layerId = addLayer(doc, t('{0} 副本', [source.name]))
      const copies = new Map<string, string>()
      for (const frame of doc.frames) {
        const original = doc.cels[frame.id][source.id]
        if (!original) continue
        if (!copies.has(original)) {
          checkMemory(doc, doc.contents[original].byteLength)
          const newId = id(); doc.contents[newId] = doc.contents[original].slice(); copies.set(original, newId)
        }
        doc.cels[frame.id][layerId] = copies.get(original)!
      }
    })) set({ layerId })
  },
  mergeLayer: () => {
    const state = get(); let lowerId = ''
    if (state.transact('向下合并图层', doc => {
      const index = doc.layers.findIndex(l => l.id === state.layerId)
      if (index < 1) throw new Error('当前图层下方没有图层。')
      const upper = doc.layers[index], lower = doc.layers[index - 1]; lowerId = lower.id
      if (upper.locked || lower.locked) throw new Error('请先解锁参与合并的图层。')
      detachPartialLinks(doc, doc.frames.map(f => f.id), [lower.id])
      for (const frame of doc.frames) {
        const contentId = doc.cels[frame.id][upper.id], source = contentId && doc.contents[contentId]
        if (source) {
          const newId = id(), existing = doc.cels[frame.id][lower.id]
          const output = existing ? doc.contents[existing].slice() : new Uint8ClampedArray(doc.width * doc.height * 4)
          for (let i = 0; i < source.length; i += 4) blend(output, i, source, i)
          doc.contents[newId] = output; doc.cels[frame.id][lower.id] = newId
        }
        delete doc.cels[frame.id][upper.id]
      }
      doc.layers.splice(index, 1)
    })) set({ layerId: lowerId })
  },
  reorderFrame: (sourceId, targetId) => get().transact('帧排序', doc => {
    const frame = doc.frames.find(f => f.id === sourceId)
    if (!frame || sourceId === targetId) return
    doc.frames = doc.frames.filter(f => f.id !== sourceId)
    doc.frames.splice(doc.frames.findIndex(f => f.id === targetId), 0, frame)
    normalizeClips(doc)
  }),
  makeClip: () => { let clipId = ''; const state = get(); if (state.transact('新建动作', doc => { clipId = newClip(doc, state.selectedFrames).id })) set({ clipId, timeline: true }) },
  unlink: () => {
    const state = get()
    state.transact('解除帧格链接', doc => {
      for (const frameId of state.selectedFrames) {
        const contentId = doc.cels[frameId]?.[state.layerId]
        if (contentId && contentReferences(doc, contentId).length > 1) {
          checkMemory(doc, doc.contents[contentId].byteLength)
          const newId = id(); doc.contents[newId] = doc.contents[contentId].slice(); doc.cels[frameId][state.layerId] = newId
        }
      }
    })
  },
  nudge: (dx, dy) => {
    const state = get()
    if (state.floating) { set({ floating: { ...state.floating, x: state.floating.x + dx, y: state.floating.y + dy } }); return }
    if (transform(state, '像素位移', p => translatePixels(p, state.doc.width, state.doc.height, dx, dy, state.wrap, state.selection)) && state.selection)
      set({ selection: moveSelection(state.selection, state.doc.width, state.doc.height, dx, dy, state.wrap) })
  },
  flip: axis => {
    const state = get()
    if (state.floating) { set({ floating: { ...state.floating, mask: flipSelection(state.floating, axis).mask, pixels: flipPixels(state.floating.pixels, state.floating.width, state.floating.height, axis) } }); return }
    if (transform(state, '像素翻转', p => flipPixels(p, state.doc.width, state.doc.height, axis, state.selection)) && state.selection)
      set({ selection: flipSelection(state.selection, axis) })
  },
  rotate: () => {
    const state = get()
    state.transact('90° 旋转文档', doc => {
      if (doc.layers.some(l => l.locked)) throw new Error('旋转文档前请解锁所有图层。')
      for (const [contentId, pixels] of Object.entries(doc.contents)) {
        const output = new Uint8ClampedArray(pixels.length)
        for (let y = 0; y < doc.height; y++) for (let x = 0; x < doc.width; x++) {
          const src = (y * doc.width + x) * 4, dest = (x * doc.height + doc.height - 1 - y) * 4
          output.set(pixels.subarray(src, src + 4), dest)
        }
        doc.contents[contentId] = output
      }
      if (doc.pivot) doc.pivot = { x: doc.height - doc.pivot.y, y: doc.pivot.x }
      const width = doc.width; doc.width = doc.height; doc.height = width
    })
    set({ selection: null })
  },
  resize: (width, height, resample, anchorX, anchorY) => {
    const state = get()
    if (width === state.doc.width && height === state.doc.height) return true
    const applied = state.transact(resample ? '重采样素材' : '调整画布', doc => {
      validateSize(width, height)
      if (![anchorX, anchorY].every(n => Number.isFinite(n) && n >= 0 && n <= 1)) throw new Error('原内容定位无效。')
      if (doc.layers.some(l => l.locked)) throw new Error('调整文档尺寸前请解锁所有图层。')
      if (Object.keys(doc.contents).length * width * height * 4 > 256 * 1024 * 1024) throw new Error('调整后像素内存超过预算。')
      const dx = Math.round((width - doc.width) * anchorX), dy = Math.round((height - doc.height) * anchorY)
      const scaleX = width / doc.width, scaleY = height / doc.height
      for (const [contentId, pixels] of Object.entries(doc.contents)) doc.contents[contentId] = resizePixels(pixels, doc.width, doc.height, width, height, resample, anchorX, anchorY)
      if (doc.pivot) doc.pivot = resample ? { x: doc.pivot.x * scaleX, y: doc.pivot.y * scaleY } : { x: doc.pivot.x + dx, y: doc.pivot.y + dy }
      for (const ref of doc.references ?? []) {
        if (resample) { ref.x *= scaleX; ref.y *= scaleY; ref.width *= scaleX; ref.height *= scaleY }
        else { ref.x += dx; ref.y += dy }
      }
      doc.width = width; doc.height = height
    })
    if (applied) set({ selection: null, pan: { x: 0, y: 0 }, referencePreview: null })
    return applied
  },
  deletePixels: () => {
    const state = get()
    state.transact('删除像素', doc => {
      const pixels = editablePixels(doc, state.frameId, state.layerId)
      for (let y = 0; y < doc.height; y++) for (let x = 0; x < doc.width; x++)
        if (contains(state.selection, x, y)) pixels.fill(0, (y * doc.width + x) * 4, (y * doc.width + x) * 4 + 4)
    })
  },
  copyPixels: (cut = false) => {
    const state = get(), contentId = state.doc.cels[state.frameId]?.[state.layerId]
    if (!contentId) return null
    const rect = state.selection ?? { x: 0, y: 0, width: state.doc.width, height: state.doc.height }
    if (!rect.width || !rect.height) return null
    const pixels = cropPixels(state.doc.contents[contentId], state.doc.width, rect)
    if (cut) state.deletePixels()
    return { pixels, width: rect.width, height: rect.height }
  },
  pastePixels: (pixels, width, height) => {
    const state = get()
    set({ floating: { pixels, width, height, x: Math.floor((state.doc.width - width) / 2), y: Math.floor((state.doc.height - height) / 2), cut: false, sourceRect: null }, tool: 'move' })
  },
  confirmFloating: () => {
    const state = get(), float = state.floating
    if (!float) return
    if (state.transact('确认浮动内容', doc => {
      const target = editablePixels(doc, state.frameId, state.layerId)
      if (float.cut && float.sourceRect) for (let y = 0; y < doc.height; y++) for (let x = 0; x < doc.width; x++)
        if (contains(float.sourceRect, x, y)) target.fill(0, (y * doc.width + x) * 4, (y * doc.width + x) * 4 + 4)
      for (let y = 0; y < float.height; y++) for (let x = 0; x < float.width; x++) {
        const dx = float.x + x, dy = float.y + y
        if (dx < 0 || dy < 0 || dx >= doc.width || dy >= doc.height) continue
        blend(target, (dy * doc.width + dx) * 4, float.pixels, (y * float.width + x) * 4)
      }
    })) set({ floating: null, selection: moveSelection({ x: 0, y: 0, width: float.width, height: float.height, mask: float.mask }, state.doc.width, state.doc.height, float.x, float.y) })
  },
  cancelFloating: () => set({ floating: null }),
  paintCommit: pixels => {
    const state = get()
    const cid = state.doc.cels[state.frameId]?.[state.layerId], original = cid && state.doc.contents[cid]
    if (pixels.every((value, i) => value === (original ? original[i] : 0))) return
    state.transact('像素绘制', doc => { editablePixels(doc, state.frameId, state.layerId).set(pixels) })
  },
  recolor: scope => {
    const state = get()
    state.transact('重映射到调色板', doc => remapDocument(doc, scope === 'all' ? doc.frames.map(f => f.id) : scope === 'selected' ? state.selectedFrames : [state.frameId]))
  },
  selectColor: point => {
    const state = get()
    if (state.floating) { state.notify(t('请先确认或取消浮动选区。')); return }
    const layer = state.doc.layers.find(l => l.id === state.layerId)!
    if (state.wandSampleLayer && !layer.visible) { state.notify(t('当前图层不可见，请先显示图层。')); return }
    const cid = state.doc.cels[state.frameId]?.[state.layerId]
    const pixels = state.wandSampleLayer ? cid ? state.doc.contents[cid] : new Uint8ClampedArray(state.doc.width * state.doc.height * 4) : compositeFrame(state.doc, state.frameId)
    set({ selection: colorSelection(pixels, state.doc.width, state.doc.height, point, state.wandTolerance, state.wandContiguous), wandSeed: point })
  }
}))
export function foregroundHex(doc: PixelDocument, color: string): string {
  return colorToHex(doc.paletteConstraint ? paletteMapper(doc.palette)(hexToColor(color)) : hexToColor(color))
}
export function currentColor(): Color {
  const state = useEditor.getState(), color = hexToColor(state.color)
  return state.doc.paletteConstraint ? paletteMapper(state.doc.palette)(color) : color
}
export function pickColor(x: number, y: number): void {
  const state = useEditor.getState()
  if (x < 0 || y < 0 || x >= state.doc.width || y >= state.doc.height) return
  const contentId = state.doc.cels[state.frameId]?.[state.layerId]
  const pixels = state.sampleLayer ? contentId ? state.doc.contents[contentId] : null : compositeFrame(state.doc, state.frameId)
  if (!pixels) return
  const color = pixels.slice((y * state.doc.width + x) * 4, (y * state.doc.width + x) * 4 + 4)
  if (!color[3]) return
  const result = state.doc.paletteConstraint ? paletteMapper(state.doc.palette)(Array.from(color) as Color) : color
  state.set({ color: colorToHex(result) })
}
