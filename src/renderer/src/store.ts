import { canMergeLayers } from '../../core/adjustment-layer'
import { create } from 'zustand'
import { t, errorText, DEFAULT_PREFERENCES, type Preferences } from '../../shared/i18n'
import type { Color, ImageSource, PixelDocument, Point, Selection, ReferenceImage } from '../../shared/types'
import { addImageLayer } from '../../core/image-import'
import { addFrame, addLayer, checkMemory, collectUnused, contentReferences, createDocument, deleteFrames, detachPartialLinks, draftDocument, editablePixels, id, newClip, normalizeClips, validateSize } from '../../core/document'
import { colorToHex, hexToColor, paletteMapper } from '../../core/color'
import { remapDocument, type RecolorScope } from '../../core/recolor'
import { blend, compositeFrame, contains, cropPixels, fillRegion, flipPixels, paintPath, resizePixels, translatePixels } from '../../core/pixels'
import { DEFAULT_TEXTURE_BRUSH, newTextureSeed, type TextureBrushSettings } from '../../core/texture-brush'
import { colorSelection, combineSelection, flipSelection, moveSelection, type SelectionMode } from '../../core/selection'
import { MAX_PEN_ANCHORS, penAnchor, penSelection, penStrokePoints, type PenAnchor } from '../../core/pen-selection'
import { documentsEqual } from '../../core/document-equality'
import { applyFloating, createSelectionFloat, flipFloating, resizeFloating, type FloatingSelection } from '../../core/selection-transform'

export type Tool = 'brush' | 'pen-draw' | 'texture' | 'eraser' | 'fill' | 'eyedropper' | 'selection' | 'pen' | 'wand' | 'move' | 'line' | 'rectangle' | 'ellipse' | 'pan'

export function canUseTool(tool: Tool, state: Pick<EditorState, 'floating'>): boolean {
  return !state.floating || tool === 'move'
}
export const editorPreferenceKeys = ['perfect', 'sampleLayer', 'onionBefore', 'onionAfter', 'onionOpacity', 'onionTint'] as const
export type EditorPreferences = Pick<Preferences, typeof editorPreferenceKeys[number]>
const defaultEditorPreferences = Object.fromEntries(editorPreferenceKeys.map(key => [key, DEFAULT_PREFERENCES[key]])) as EditorPreferences
type HistoryEntry = { group?: symbol; before: PixelDocument; after: PixelDocument; label: string }
type WandSelection = { point: Point; base: Selection | null; mode: SelectionMode }
interface EditorState {
  preferenceDefaults: EditorPreferences
  applyPreferenceDefaults: (value: Partial<EditorPreferences>) => void
  activeSessionId: string
  sessions: DocumentSession[]
  viewReady: boolean
  auxiliary: 'reference' | 'preview' | null
  previewScale: number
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
  maskTarget: string | null
  maskTone: number
  brushSize: number
  textureBrush: TextureBrushSettings
  textureSeed: number
  paintOpacity: number
  eraserOpacity: number
  spacePan: boolean
  pointerArea: 'canvas' | 'timeline' | null
  perfect: boolean
  filled: boolean
  selection: Selection | null
  selectionMode: SelectionMode
  penPath: PenAnchor[]
  wandTolerance: number
  wandContiguous: boolean
  wandSampleLayer: boolean
  wandSeed: WandSelection | null
  floating: FloatingSelection | null
  transformAspect: boolean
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
  transact: (label: string, change: (doc: PixelDocument) => void, group?: symbol) => boolean
  load: (doc: PixelDocument, path?: string | null, saved?: boolean) => void
  initialize: (doc: PixelDocument) => void
  activateSession: (sessionId: string) => void
  closeSession: (sessionId: string) => void
  markSaved: (sessionId: string, snapshot: PixelDocument, path: string | null) => void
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
  mergeLayer: (direction?: 'up' | 'down') => void
  reorderLayer: (sourceId: string, targetId: string, edge?: 'above' | 'below') => void
  moveLayer: (direction: 'up' | 'down') => void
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
  beginTransform: () => boolean
  resizeFloating: (rect: { x: number; y: number; width: number; height: number }) => boolean
  paintCommit: (pixels: Uint8ClampedArray, label?: string) => void
  fillForeground: () => void
  recolor: (scope: RecolorScope) => void
  selectColor: (point: Point, previous?: WandSelection) => void
  appendPenAnchor: (point: Point) => boolean
  finishPenSelection: () => boolean
  finishPenStroke: (closed?: boolean) => boolean
  cancelPenPath: () => void
  removePenAnchor: () => void
}
const sessionKeys = [
  'doc', 'path', 'savedDoc', 'frameId', 'layerId', 'selectedFrames', 'clipId', 'selection', 'penPath', 'wandSeed',
  'floating', 'history', 'future', 'zoom', 'pan', 'timeline', 'grid', 'tiled', 'onion', 'onionBefore', 'onionAfter',
  'onionOpacity', 'onionTint', 'referenceId', 'referenceEditing', 'referencePreview', 'viewReady', 'auxiliary', 'previewScale'
] as const
export type DocumentSession = Pick<EditorState, typeof sessionKeys[number]> & { sessionId: string }
function captureSession(state: EditorState): DocumentSession {
  return Object.assign({ sessionId: state.activeSessionId }, Object.fromEntries(sessionKeys.map(key => [key, state[key]]))) as DocumentSession
}
export function editorSessions(state: EditorState): DocumentSession[] {
  return state.sessions.map(session => session.sessionId === state.activeSessionId ? captureSession(state) : session)
}
export function sessionDirty(session: Pick<DocumentSession, 'doc' | 'savedDoc' | 'floating'>): boolean {
  return !!session.floating || !session.savedDoc || !documentsEqual(session.doc, session.savedDoc)
}
function newSession(doc: PixelDocument, path: string | null = null, saved = true, defaults = defaultEditorPreferences): DocumentSession {
  return {
    sessionId: id(), doc, path, savedDoc: saved ? doc : null, frameId: doc.frames[0].id, layerId: doc.layers[doc.layers.length - 1].id,
    selectedFrames: [doc.frames[0].id], clipId: doc.clips[0]?.id ?? null, selection: null, penPath: [], wandSeed: null, floating: null, history: [], future: [],
    pan: { x: 0, y: 0 }, zoom: Math.max(1, Math.min(16, Math.floor(400 / Math.max(doc.width, doc.height)))), timeline: doc.frames.length > 1,
    grid: true, tiled: false, onion: false, onionBefore: defaults.onionBefore, onionAfter: defaults.onionAfter, onionOpacity: defaults.onionOpacity, onionTint: defaults.onionTint,
    referenceId: doc.references?.[0]?.id ?? null, referenceEditing: false, referencePreview: null, viewReady: false, auxiliary: null, previewScale: 1
  }
}
function activate(session: DocumentSession) {
  const { sessionId, ...values } = session
  return { ...values, activeSessionId: sessionId, maskTarget: null, playing: false, spacePan: false, pointerArea: null }
}
const initial = createDocument()
const initialSession = newSession(initial)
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
  const frameIds = targetFrames(state), layerIds = state.moveScope === 'frame' ? state.doc.layers.filter(l => !l.adjustment).map(l => l.id) : [state.layerId]
  return state.transact(label, doc => {
    if (doc.layers.some(l => !l.adjustment && layerIds.includes(l.id) && l.locked)) throw new Error('移动范围包含锁定图层，请先解锁。')
    detachPartialLinks(doc, frameIds, layerIds)
    const changed = new Set<string>()
    for (const frameId of frameIds) for (const layerId of layerIds) {
      const contentId = doc.cels[frameId]?.[layerId]
      if (contentId && !changed.has(contentId)) { doc.contents[contentId] = fn(doc.contents[contentId]); changed.add(contentId) }
    }
  })
}
export const useEditor = create<EditorState>((set, get) => ({
  maskTarget: null, maskTone: 255,
  preferenceDefaults: { ...defaultEditorPreferences },
  applyPreferenceDefaults: value => set({ preferenceDefaults: { ...get().preferenceDefaults, ...value }, ...value }),
  sessions: [initialSession], activeSessionId: initialSession.sessionId, viewReady: false, auxiliary: null, previewScale: 1,
  doc: initial, path: null, savedDoc: initial, frameId: initial.frames[0].id, layerId: initial.layers[0].id,
  selectedFrames: [initial.frames[0].id], clipId: null, tool: 'brush', color: '#73bed3', brushSize: 1, perfect: true, filled: false,
  textureBrush: { ...DEFAULT_TEXTURE_BRUSH }, textureSeed: newTextureSeed(),
  paintOpacity: 1, eraserOpacity: 1, spacePan: false, pointerArea: null,
  referenceId: null, referenceEditing: false, referencePreview: null,
  selection: null, selectionMode: 'replace', penPath: [], wandTolerance: 0, wandContiguous: true, wandSampleLayer: true, wandSeed: null,
  floating: null, transformAspect: true, zoom: 12, pan: { x: 0, y: 0 }, grid: true, tiled: false, timeline: false,
  onion: false, onionBefore: 1, onionAfter: 1, onionOpacity: 0.25, onionTint: true, sampleLayer: false,
  moveScope: 'cel', frameScope: 'current', step: 1, wrap: false, playing: false, history: [], future: [], notice: null,
  set: value => {
    const state = get()
    if (value.tool && !canUseTool(value.tool, { floating: value.floating === undefined ? state.floating : value.floating })) return
    const resetSeed = (value.frameId && value.frameId !== state.frameId) || (value.layerId && value.layerId !== state.layerId) || 'selection' in value || 'selectionMode' in value
    set({ ...('layerId' in value ? { maskTarget: null } : {}), ...(resetSeed ? { wandSeed: null } : {}), ...('tool' in value ? { referenceEditing: false, referencePreview: null, ...(['pen', 'pen-draw'].includes(state.tool) && value.tool !== state.tool ? { penPath: [] } : {}) } : {}), ...(value.referenceEditing === false ? { referencePreview: null } : {}), ...(value.playing === false && state.playing && !value.selectedFrames ? { selectedFrames: [value.frameId ?? state.frameId] } : {}), ...value })
    if (!resetSeed && state.wandSeed && ('wandTolerance' in value || 'wandContiguous' in value || 'wandSampleLayer' in value)) get().selectColor(state.wandSeed.point, state.wandSeed)
  },
  notify: (message, kind = 'info') => set({ notice: { message, kind, time: Date.now() } }),
  transact: (label, change, group) => {
    try {
      if (get().floating && label !== '确认浮动内容') throw new Error('请先确认或取消浮动选区。')
      const before = get().doc, after = draftDocument(before)
      change(after)
      // A blank edit must not create a persistent empty cel or an undo step.
      for (const frame of after.frames) for (const layer of after.layers) {
        const contentId = after.cels[frame.id]?.[layer.id]
        if (contentId && before.cels[frame.id]?.[layer.id] === null && after.contents[contentId]?.every(value => value === 0))
          after.cels[frame.id][layer.id] = null
      }
      collectUnused(after); checkMemory(after)
      if (documentsEqual(before, after)) return true
      const history = [...get().history]
      const last = history.at(-1)
      const start = group && last?.group === group && last.after === before ? history.pop()!.before : before
      if (!documentsEqual(start, after)) history.push({ before: start, after, label, group })
      while (history.length > 100 || (history.length > 1 && historyMemory(history) > 128 * 1024 * 1024)) history.shift()
      set({ doc: after, history, future: [], wandSeed: null })
      return true
    } catch (error) { get().notify(error instanceof Error ? error.message : String(error), 'error'); return false }
  },
  initialize: doc => { const session = newSession(doc, null, true, get().preferenceDefaults); set({ ...get().preferenceDefaults, sessions: [session], ...activate(session) }) },
  load: (doc, path = null, saved = true) => {
    const sessions = editorSessions(get()), existing = path && sessions.find(session => session.path === path)
    if (existing) { set({ sessions, ...activate(existing) }); return }
    const session = newSession(doc, path, saved, get().preferenceDefaults)
    set({ ...get().preferenceDefaults, sessions: [...sessions, session], ...activate(session) })
  },
  activateSession: sessionId => {
    const state = get()
    if (sessionId === state.activeSessionId) return
    const sessions = editorSessions(state), session = sessions.find(session => session.sessionId === sessionId)
    if (session) set({ sessions, ...activate(session) })
  },
  closeSession: sessionId => {
    const state = get(), sessions = editorSessions(state), index = sessions.findIndex(session => session.sessionId === sessionId)
    if (index < 0) return
    sessions.splice(index, 1)
    if (!sessions.length) { const session = newSession(createDocument(), null, true, get().preferenceDefaults); set({ ...get().preferenceDefaults, sessions: [session], ...activate(session) }); return }
    set({ sessions, ...(state.activeSessionId === sessionId ? activate(sessions[Math.min(index, sessions.length - 1)]) : {}) })
  },
  markSaved: (sessionId, snapshot, path) => {
    const state = get(), sessions = editorSessions(state).map(session => session.sessionId === sessionId ? { ...session, savedDoc: snapshot, path } : session)
    set({ sessions, ...(state.activeSessionId === sessionId ? { savedDoc: snapshot, path } : {}) })
  },
  undo: () => {
    if (get().penPath.length) { get().removePenAnchor(); return }
    const state = get(), entry = state.history[state.history.length - 1]
    if (!entry) return
    set({ maskTarget: null, doc: entry.before, history: state.history.slice(0, -1), future: [entry, ...state.future], playing: false, floating: null, selection: null, penPath: [], wandSeed: null, referencePreview: null,
      referenceEditing: state.referenceEditing && !!entry.before.references?.some(ref => ref.visible),
      referenceId: entry.before.references?.some(ref => ref.id === state.referenceId) ? state.referenceId : entry.before.references?.[0]?.id ?? null,
      frameId: entry.before.frames.some(f => f.id === state.frameId) ? state.frameId : entry.before.frames[0].id,
      layerId: entry.before.layers.some(l => l.id === state.layerId) ? state.layerId : entry.before.layers[0].id,
      selectedFrames: entry.before.frames.filter(f => state.selectedFrames.includes(f.id)).map(f => f.id) })
  },
  redo: () => {
    const state = get(), entry = state.future[0]
    if (!entry) return
    set({ maskTarget: null, doc: entry.after, future: state.future.slice(1), history: [...state.history, entry], playing: false, floating: null, selection: null, penPath: [], wandSeed: null, referencePreview: null,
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
      if (doc.layers.find(layer => layer.id === state.layerId)?.locked) throw new Error('当前图层已锁定，请先解锁。')
      if (!doc.layers.some(layer => layer.id !== state.layerId && !layer.adjustment)) throw new Error('至少保留一个像素图层。')
      doc.layers = doc.layers.filter(l => l.id !== state.layerId)
      for (const row of Object.values(doc.cels)) delete row[state.layerId]
    })) set({ layerId: get().doc.layers[get().doc.layers.length - 1].id })
  },
  duplicateLayer: () => {
    const state = get(); let layerId = ''
    if (state.transact('复制图层', doc => {
      const source = doc.layers.find(l => l.id === state.layerId)!
      layerId = addLayer(doc, t('{0} 副本', [source.name]))
      if (source.adjustment) {
        const copy = doc.layers.pop()!
        copy.adjustment = structuredClone(source.adjustment)
        const mask = source.adjustment.maskId
        if (mask) {
          copy.adjustment.maskId = id()
          doc.contents[copy.adjustment.maskId] = doc.contents[mask].slice()
        }
        doc.layers.splice(doc.layers.indexOf(source) + 1, 0, copy)
        return
      }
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
  mergeLayer: (direction = 'down') => {
    const state = get(); let destinationId = ''
    if (state.transact(direction === 'up' ? '向上合并图层' : '向下合并图层', doc => {
      const index = doc.layers.findIndex(l => l.id === state.layerId)
      const other = index + (direction === 'up' ? 1 : -1)
      if (index < 0 || other < 0 || other >= doc.layers.length) throw new Error(direction === 'up' ? '当前图层上方没有图层。' : '当前图层下方没有图层。')
      const upper = doc.layers[Math.max(index, other)], lower = doc.layers[Math.min(index, other)]
      const destination = doc.layers[other], removed = doc.layers[index]; destinationId = destination.id
      if (upper.locked || lower.locked) throw new Error('请先解锁参与合并的图层。')
      if (!canMergeLayers(lower, upper)) throw new Error('请先栅格化调整图层。')
      const merged = new Map<string, string>()
      for (const frame of doc.frames) {
        const lowerContent = lower.visible ? doc.cels[frame.id][lower.id] : null, upperContent = upper.visible ? doc.cels[frame.id][upper.id] : null
        if (lowerContent || upperContent) {
          const key = `${lowerContent ?? ''}:${upperContent ?? ''}`
          if (!merged.has(key)) {
            checkMemory(doc, doc.width * doc.height * 4)
            const output = lowerContent ? doc.contents[lowerContent].slice() : new Uint8ClampedArray(doc.width * doc.height * 4)
            const source = upperContent && doc.contents[upperContent]
            if (source) for (let i = 0; i < source.length; i += 4) blend(output, i, source, i)
            const contentId = id(); doc.contents[contentId] = output; merged.set(key, contentId)
          }
          doc.cels[frame.id][destination.id] = merged.get(key)!
        } else {
          doc.cels[frame.id][destination.id] = null
        }
        delete doc.cels[frame.id][removed.id]
      }
      destination.visible = upper.visible || lower.visible
      doc.layers.splice(index, 1)
    })) set({ layerId: destinationId })
  },
  moveLayer: direction => get().transact(direction === 'up' ? '上移图层' : '下移图层', doc => {
    const index = doc.layers.findIndex(layer => layer.id === get().layerId), target = index + (direction === 'up' ? 1 : -1)
    if (index >= 0 && target >= 0 && target < doc.layers.length) [doc.layers[index], doc.layers[target]] = [doc.layers[target], doc.layers[index]]
  }),
  reorderLayer: (sourceId, targetId, edge = 'above') => get().transact('图层排序', doc => {
    if (sourceId === targetId || !doc.layers.some(layer => layer.id === targetId)) return
    const source = doc.layers.find(layer => layer.id === sourceId)
    if (!source) return
    doc.layers = doc.layers.filter(layer => layer.id !== sourceId)
    const index = doc.layers.findIndex(layer => layer.id === targetId)
    doc.layers.splice(index + (edge === 'above' ? 1 : 0), 0, source)
  }),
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
    if (state.floating) { set({ floating: flipFloating(state.floating, axis) }); return }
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
    set({ selection: null, penPath: [] })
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
    if (applied) set({ selection: null, penPath: [], pan: { x: 0, y: 0 }, referencePreview: null })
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
    if (state.doc.layers.find(layer => layer.id === state.layerId)?.adjustment) { state.notify(t('请选择像素图层。')); return }
    set({ floating: { pixels, width, height, x: Math.floor((state.doc.width - width) / 2), y: Math.floor((state.doc.height - height) / 2), cut: false, sourceRect: null }, tool: 'move' })
  },
  confirmFloating: () => {
    const state = get(), float = state.floating
    if (!float) return
    if (state.transact('确认浮动内容', doc => applyFloating(doc, float, state.frameId, state.layerId)))
      set({ floating: null, selection: moveSelection({ x: 0, y: 0, width: float.width, height: float.height, mask: float.mask }, state.doc.width, state.doc.height, float.x, float.y) })
  },
  cancelFloating: () => set({ floating: null }),
  appendPenAnchor: point => {
    const state = get()
    if (state.floating) { state.notify(t('请先确认或取消浮动选区。')); return false }
    if (state.penPath.length >= MAX_PEN_ANCHORS) { state.notify(t('钢笔路径最多 512 个锚点。'), 'error'); return false }
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y) || point.x < 0 || point.y < 0 || point.x > state.doc.width || point.y > state.doc.height) return false
    set({ penPath: [...state.penPath, penAnchor(point)], playing: false })
    return true
  },
  finishPenSelection: () => {
    const state = get()
    if (state.floating) { state.notify(t('请先确认或取消浮动选区。')); return false }
    try {
      const selection = penSelection(state.penPath, state.doc.width, state.doc.height)
      if (!selection.width || !selection.height) throw new Error('路径未覆盖任何像素，请调整锚点。')
      set({ selection: combineSelection(state.selection, selection, state.selectionMode, state.doc.width, state.doc.height), penPath: [], wandSeed: null, playing: false }); return true
    } catch (error) { state.notify(errorText(error), 'error'); return false }
  },
  finishPenStroke: (closed = false) => {
    const state = get(), layer = state.doc.layers.find(layer => layer.id === state.layerId)!
    if (state.floating) { state.notify(t('请先确认或取消浮动选区。')); return false }
    if (layer.locked || !layer.visible) { state.notify(t(layer.locked ? '当前图层已锁定，请先解锁。' : '当前图层不可见，请先显示图层。')); return false }
    try {
      const points = penStrokePoints(state.penPath, state.doc.width, state.doc.height, state.brushSize, closed)
      const cid = state.doc.cels[state.frameId]?.[state.layerId], original = cid ? state.doc.contents[cid] : new Uint8ClampedArray(state.doc.width * state.doc.height * 4)
      const pixels = paintPath(original, state.doc.width, state.doc.height, points, { color: currentColor(), size: state.brushSize, opacity: state.paintOpacity, selection: state.selection, alphaLock: layer.alphaLock })
      if (!state.transact(t('钢笔描边'), doc => editablePixels(doc, state.frameId, state.layerId).set(pixels))) return false
      set({ penPath: [], playing: false }); return true
    } catch (error) { state.notify(errorText(error), 'error'); return false }
  },
  cancelPenPath: () => set({ penPath: [] }),
  removePenAnchor: () => set({ penPath: get().penPath.slice(0, -1) }),
  beginTransform: () => {
    const state = get()
    if (state.floating) return true
    if (!state.selection) return false
    try {
      const floating = createSelectionFloat(state.doc, targetFrames(state), state.moveScope === 'frame' ? state.doc.layers.filter(layer => !layer.adjustment).map(layer => layer.id) : [state.layerId], state.selection, state.frameId, state.layerId)
      if (floating) set({ floating, playing: false })
      return !!floating
    } catch (error) { state.notify(String(error instanceof Error ? error.message : error), 'error'); return false }
  },
  resizeFloating: rect => {
    const state = get()
    try {
      if (!state.floating && !state.beginTransform()) return false
      const float = get().floating!
      checkMemory(state.doc, (float.sources?.length ?? 1) * rect.width * rect.height * 4)
      set({ floating: resizeFloating(float, rect) }); return true
    } catch (error) { state.notify(String(error instanceof Error ? error.message : error), 'error'); return false }
  },
  paintCommit: (pixels, label = '像素绘制') => {
    const state = get()
    const layer = state.doc.layers.find(item => item.id === state.layerId)
    if (layer?.adjustment) {
      const maskId = layer.adjustment.maskId
      if (maskId && !layer.locked && state.maskTarget === layer.id) state.transact(t('绘制蒙版'), doc => { doc.contents[maskId] = pixels })
      return
    }
    const cid = state.doc.cels[state.frameId]?.[state.layerId], original = cid && state.doc.contents[cid]
    if (pixels.every((value, i) => value === (original ? original[i] : 0))) return
    state.transact(label, doc => { editablePixels(doc, state.frameId, state.layerId).set(pixels) })
  },
  fillForeground: () => {
    const state = get(), { doc, layerId, frameId, selection } = state
    if (state.floating) { state.notify(t('请先确认或取消浮动选区。')); return }
    if (state.referenceEditing || state.penPath.length) return
    const layer = doc.layers.find(item => item.id === layerId)
    if (!layer || layer.adjustment) { state.notify(t('请选择像素图层。')); return }
    if (layer.locked || !layer.visible) { state.notify(t(layer.locked ? '当前图层已锁定，请先解锁。' : '当前图层不可见，请先显示图层。')); return }
    const color = currentColor()
    if (!color[3] || (selection && (!selection.width || !selection.height)) || (layer.alphaLock && !doc.cels[frameId]?.[layerId])) return
    if (state.playing) state.set({ playing: false })
    state.transact(t('前景色填充'), draft => fillRegion(editablePixels(draft, frameId, layerId), doc.width, doc.height, color, selection, layer.alphaLock))
  },
  recolor: scope => {
    const state = get()
    state.transact('重映射到调色板', doc => remapDocument(doc, scope === 'all' ? doc.frames.map(f => f.id) : scope === 'selected' ? state.selectedFrames : [state.frameId], state.selection))
  },
  selectColor: (point, previous) => {
    const state = get()
    if (state.floating) { state.notify(t('请先确认或取消浮动选区。')); return }
    const layer = state.doc.layers.find(l => l.id === state.layerId)!
    if (state.wandSampleLayer && !layer.visible) { state.notify(t('当前图层不可见，请先显示图层。')); return }
    const cid = state.doc.cels[state.frameId]?.[state.layerId]
    const pixels = state.wandSampleLayer && !layer.adjustment ? cid ? state.doc.contents[cid] : new Uint8ClampedArray(state.doc.width * state.doc.height * 4) : compositeFrame(state.doc, state.frameId)
    const wandSeed = previous ?? { point, base: state.selection, mode: state.selectionMode }
    const next = colorSelection(pixels, state.doc.width, state.doc.height, point, state.wandTolerance, state.wandContiguous)
    set({ selection: combineSelection(wandSeed.base, next, wandSeed.mode, state.doc.width, state.doc.height), wandSeed })
  }
}))
export function foregroundHex(doc: PixelDocument, color: string): string {
  return colorToHex(doc.paletteConstraint ? paletteMapper(doc.palette)(hexToColor(color)) : hexToColor(color))
}
export function currentColor(): Color {
  const state = useEditor.getState(), color = hexToColor(state.color)
  if (state.maskTarget === state.layerId && state.doc.layers.find(layer => layer.id === state.layerId)?.adjustment?.maskId)
    return [state.maskTone, state.maskTone, state.maskTone, 255]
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
