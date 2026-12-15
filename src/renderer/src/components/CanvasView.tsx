import { t } from '../../../shared/i18n'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { PixelDocument, Point, Rect, ReferenceImage, Selection } from '../../../shared/types'
import { resizeReference, MAX_REFERENCE_SIZE, type ReferenceCorner } from '../../../core/reference'
import { clipRect, compositeFrame, floodFill, linePoints, paintPath, perfectPath, rectFromPoints, shapePoints, translatePixels } from '../../../core/pixels'
import { combineSelection, selected, type SelectionMode } from '../../../core/selection'
import { floatingPreview, floatingUnchanged, stretchRect, transformHit, TRANSFORM_HANDLES, type FloatingSelection, type TransformHandle } from '../../../core/selection-transform'
import { useEditor, currentColor, pickColor, canUseTool, type Tool } from '../store'
import { Maximize, Minus, Plus, Grid2X2, Repeat2 } from 'lucide-react'
import { IconButton } from './common'
import { usePreferences } from '../preferences'
import { eyedropperCursor, fillCursor, penCursor, pathSelectionCursor } from '../tool-cursors'
import { drawPenPath, usePenSelection } from './usePenSelection'
import { beginTextureStroke, newTextureSeed, textureStamp } from '../../../core/texture-brush'

interface Stroke { tool: Tool; panSource?: 'space' | 'tool' | 'middle'; start: Point; last: Point; points: Point[]; original: Uint8ClampedArray; preview?: Uint8ClampedArray; screen: Point; pan: Point; selectionGesture?: { base: Selection | null; mode: SelectionMode }
  texture?: { draft: ReturnType<typeof beginTextureStroke>; doc: PixelDocument; frameId: string; layerId: string }
}
interface ReferenceGesture { id: string; start: Point; rect: Rect; corner?: ReferenceCorner; keepAspect: boolean }
const MIN_ZOOM = .01
const emptyPixels = new Uint8ClampedArray()
const sameTextureTarget = (texture: NonNullable<Stroke['texture']>, state: ReturnType<typeof useEditor.getState>) =>
  state.tool === 'texture' && texture.doc === state.doc && texture.frameId === state.frameId && texture.layerId === state.layerId && !state.floating

export function fittedZoom(scale: number, max: number) {
  return Math.max(MIN_ZOOM, Math.min(max, scale >= .25 ? Math.floor(scale * 4) / 4 : scale))
}

export function CanvasView({ onDropImage, onResize }: { onDropImage: (files: File[]) => void; onResize: () => void }) {
  const theme = usePreferences(s => s.theme)
  const state = useEditor(), { doc, frameId, zoom, pan } = state
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stroke = useRef<Stroke | null>(null)
  const [size, setSize] = useState({ width: 640, height: 480 }), [cursor, setCursor] = useState<Point | null>(null), [revision, setRevision] = useState(0)
  const [altPressed, setAltPressed] = useState(false), [panning, setPanning] = useState(false)
  const referenceGesture = useRef<ReferenceGesture | null>(null), referenceImages = useRef(new Map<Uint8Array, ImageBitmap>())
  const [referenceCursor, setReferenceCursor] = useState('default')
  const [transformCursor, setTransformCursor] = useState('move')
  const transformGesture = useRef<{ rect: Rect; start: Point; handle: TransformHandle | 'move'; before: FloatingSelection | null } | null>(null)
  const pen = usePenSelection(zoom)
  const textureTip = useMemo(() => state.tool === 'texture' ? textureStamp(state.textureBrush, state.textureSeed) : null,
    [state.tool, state.textureBrush, state.textureSeed])
  const textureColor = textureTip ? currentColor() : null
  useEffect(() => {
    let cancelled = false
    const refs = doc.references ?? [], bytes = new Set(refs.map(ref => ref.bytes))
    for (const [key, image] of referenceImages.current) if (!bytes.has(key)) { image.close(); referenceImages.current.delete(key) }
    for (const ref of refs) if (!referenceImages.current.has(ref.bytes)) {
      void createImageBitmap(new Blob([ref.bytes.slice().buffer], { type: ref.mime })).then(image => {
        if (cancelled) { image.close(); return }
        if (image.width !== ref.sourceWidth || image.height !== ref.sourceHeight) {
          image.close(); useEditor.getState().notify(t('参考图尺寸与保存的数据不一致，请替换参考图。'), 'error'); return
        }
        referenceImages.current.set(ref.bytes, image); setRevision(r => r + 1)
      }).catch(() => { if (!cancelled) useEditor.getState().notify(t('参考图无法显示，请替换为有效图片。'), 'error') })
    }
    return () => { cancelled = true }
  }, [doc.references])
  useEffect(() => () => { for (const image of referenceImages.current.values()) image.close(); referenceImages.current.clear() }, [])
  useEffect(() => { if (!state.referenceEditing || state.referencePreview === null) referenceGesture.current = null }, [state.referenceEditing, state.referencePreview])
  useEffect(() => {
    const modifier = (event: KeyboardEvent) => {
      setAltPressed(event.altKey)
      if (event.type === 'keyup' && event.code === 'Space' && stroke.current?.panSource === 'space') {
        stroke.current = null; setPanning(false); setRevision(r => r + 1)
      }
    }
    const reset = () => { setAltPressed(false); setPanning(false); if (stroke.current?.tool === 'pan') stroke.current = null }
    window.addEventListener('keydown', modifier)
    window.addEventListener('keyup', modifier)
    window.addEventListener('blur', reset)
    return () => {
      window.removeEventListener('keydown', modifier)
      window.removeEventListener('keyup', modifier)
      window.removeEventListener('blur', reset)
    }
  }, [])
  const origin = { x: Math.floor((size.width - doc.width * zoom) / 2 + pan.x), y: Math.floor((size.height - doc.height * zoom) / 2 + pan.y) }
  const fit = () => state.set({ zoom: fittedZoom(Math.min((size.width - 96) / doc.width, (size.height - 96) / doc.height), 64), pan: { x: 0, y: 0 } })
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(host.current!); return () => observer.disconnect()
  }, [])
  useEffect(() => {
    if (state.viewReady) return
    const node = host.current!
    state.set({ viewReady: true, zoom: fittedZoom(Math.min((node.clientWidth - 100) / doc.width, (node.clientHeight - 110) / doc.height), 12), pan: { x: 0, y: 0 } })
  }, [state.activeSessionId, state.viewReady])
  useEffect(() => {
    const el = canvas.current!, dpr = window.devicePixelRatio || 1
    el.width = Math.round(size.width * dpr); el.height = Math.round(size.height * dpr)
    const ctx = el.getContext('2d')!; ctx.scale(dpr, dpr); ctx.imageSmoothingEnabled = false
    const tile = document.createElement('canvas'); tile.width = 16; tile.height = 16
    const colors = getComputedStyle(document.documentElement), token = (name: string) => colors.getPropertyValue(name).trim()
    const tc = tile.getContext('2d')!; tc.fillStyle = token('--checker-base'); tc.fillRect(0, 0, 16, 16); tc.fillStyle = token('--checker-raised'); tc.fillRect(0, 0, 8, 8); tc.fillRect(8, 8, 8, 8)
    const draw = (pixels: Uint8ClampedArray, x = 0, y = 0, width = doc.width, height = doc.height, opacity = 1, tint?: [number, number, number]) => {
      const image = document.createElement('canvas'); image.width = width; image.height = height
      const p = pixels.slice()
      if (tint) for (let i = 0; i < p.length; i += 4) { p[i] = tint[0]; p[i + 1] = tint[1]; p[i + 2] = tint[2] }
      image.getContext('2d')!.putImageData(new ImageData(p, width, height), 0, 0)
      ctx.globalAlpha = opacity; ctx.drawImage(image, origin.x + x * zoom, origin.y + y * zoom, width * zoom, height * zoom); ctx.globalAlpha = 1
    }
    const drawReferences = (clip = false) => {
      ctx.save()
      if (clip) { ctx.beginPath(); ctx.rect(origin.x, origin.y, doc.width * zoom, doc.height * zoom); ctx.clip() }
      ctx.imageSmoothingEnabled = true
      for (const ref of doc.references ?? []) {
        const image = referenceImages.current.get(ref.bytes)
        if (!ref.visible || !image) continue
        const display = { ...ref, ...(state.referencePreview?.id === ref.id ? state.referencePreview.patch : {}) }
        ctx.globalAlpha = display.opacity
        ctx.drawImage(image, origin.x + display.x * zoom, origin.y + display.y * zoom, display.width * zoom, display.height * zoom)
      }
      ctx.restore()
    }
    let main: Uint8ClampedArray
    if (stroke.current?.preview && (!stroke.current.texture || sameTextureTarget(stroke.current.texture, state))) {
      const maskId = doc.layers.find(layer => layer.id === state.layerId)?.adjustment?.maskId
      const cid = maskId ?? doc.cels[frameId]?.[state.layerId] ?? 'preview'
      const previewDoc = { ...doc, cels: { ...doc.cels, [frameId]: { ...doc.cels[frameId], [state.layerId]: cid } }, contents: { ...doc.contents, [cid]: stroke.current.preview } }
      main = compositeFrame(previewDoc, frameId)
    } else main = compositeFrame(doc, frameId)
    if (state.tiled) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (x || y) draw(main, x * doc.width, y * doc.height, doc.width, doc.height, 0.32)
    ctx.fillStyle = ctx.createPattern(tile, 'repeat')!; ctx.fillRect(origin.x, origin.y, doc.width * zoom, doc.height * zoom)
    drawReferences()
    if (state.onion && !state.playing) {
      const index = doc.frames.findIndex(f => f.id === frameId)
      for (let side = -1; side <= 1; side += 2) for (let distance = 1; distance <= (side < 0 ? state.onionBefore : state.onionAfter); distance++) {
        const frame = doc.frames[index + side * distance]
        if (frame) draw(compositeFrame(doc, frame.id), 0, 0, doc.width, doc.height, state.onionOpacity / distance, state.onionTint ? side < 0 ? [231, 126, 115] : [117, 199, 219] : undefined)
      }
    }
    draw(state.floating ? floatingPreview(doc, state.floating, frameId, state.layerId) : main)
    if (textureTip && textureColor && cursor && !stroke.current && !state.referenceEditing && !altPressed && !state.spacePan && !state.playing && !state.floating) {
      const layer = doc.layers.find(item => item.id === state.layerId)
      if (layer?.visible && !layer.locked && !layer.adjustment) {
        const cid = doc.cels[frameId]?.[layer.id], pixels = cid ? doc.contents[cid] : null
        ctx.beginPath()
        for (const p of textureTip.points) {
          const x = cursor.x + p.x, y = cursor.y + p.y
          if (x < 0 || y < 0 || x >= doc.width || y >= doc.height || !selected(state.selection, x, y) || (layer.alphaLock && !pixels?.[(y * doc.width + x) * 4 + 3])) continue
          ctx.rect(origin.x + x * zoom, origin.y + y * zoom, zoom, zoom)
        }
        ctx.fillStyle = `rgba(${textureColor[0]},${textureColor[1]},${textureColor[2]},${.65 * textureColor[3] / 255})`; ctx.fill()
      }
    }
    if (state.grid && zoom >= 6) {
      ctx.strokeStyle = token('--canvas-grid'); ctx.lineWidth = 1 / dpr; ctx.beginPath()
      for (let x = 1; x < doc.width; x++) { ctx.moveTo(origin.x + x * zoom, origin.y); ctx.lineTo(origin.x + x * zoom, origin.y + doc.height * zoom) }
      for (let y = 1; y < doc.height; y++) { ctx.moveTo(origin.x, origin.y + y * zoom); ctx.lineTo(origin.x + doc.width * zoom, origin.y + y * zoom) }
      ctx.stroke()
    }
    ctx.strokeStyle = token('--canvas-edge'); ctx.lineWidth = 1; ctx.strokeRect(origin.x - 0.5, origin.y - 0.5, doc.width * zoom + 1, doc.height * zoom + 1)
    const r = state.floating ?? (state.tool === 'pen' && state.penPath.length && state.selectionMode === 'replace' ? null : state.selection)
    if (r) {
      ctx.save(); ctx.beginPath(); ctx.rect(origin.x, origin.y, doc.width * zoom, doc.height * zoom); ctx.clip()
      ctx.strokeStyle = token('--canvas-mark'); ctx.setLineDash([4, 4]); ctx.lineWidth = 1.5
      if (r.mask) {
        ctx.beginPath()
        const edge = (x: number, y: number, xx: number, yy: number) => { ctx.moveTo(origin.x + x * zoom, origin.y + y * zoom); ctx.lineTo(origin.x + xx * zoom, origin.y + yy * zoom) }
        for (let y = r.y; y < r.y + r.height; y++) for (let x = r.x; x < r.x + r.width; x++) if (selected(r, x, y)) {
          if (!selected(r, x, y - 1)) edge(x, y, x + 1, y)
          if (!selected(r, x, y + 1)) edge(x, y + 1, x + 1, y + 1)
          if (!selected(r, x - 1, y)) edge(x, y, x, y + 1)
          if (!selected(r, x + 1, y)) edge(x + 1, y, x + 1, y + 1)
        }
        ctx.stroke()
      } else ctx.strokeRect(origin.x + r.x * zoom, origin.y + r.y * zoom, r.width * zoom, r.height * zoom)
      ctx.restore()
      if (state.tool === 'move' && !state.playing) {
        ctx.setLineDash([]); ctx.strokeStyle = token('--canvas-mark'); ctx.fillStyle = token('--panel'); ctx.lineWidth = 1
        const x = origin.x + r.x * zoom, y = origin.y + r.y * zoom
        ctx.strokeRect(x, y, r.width * zoom, r.height * zoom)
        for (const [, xx, yy] of TRANSFORM_HANDLES) {
          ctx.fillRect(x + r.width * zoom * xx - 4, y + r.height * zoom * yy - 4, 8, 8)
          ctx.strokeRect(x + r.width * zoom * xx - 4, y + r.height * zoom * yy - 4, 8, 8)
        }
      }
    }
    if (['pen', 'pen-draw'].includes(state.tool)) drawPenPath(ctx, state.penPath, origin, zoom, pen.hover, token('--canvas-mark'), token('--panel'), token('--blue'))
    if (cursor && !state.referenceEditing && !altPressed && !state.spacePan && !panning && ['brush', 'eraser', 'line', 'rectangle', 'ellipse'].includes(state.tool) && !state.playing) {
      const start = Math.floor((state.brushSize - 1) / 2); ctx.strokeStyle = token('--canvas-mark'); ctx.lineWidth = 1
      ctx.strokeRect(origin.x + (cursor.x - start) * zoom, origin.y + (cursor.y - start) * zoom, zoom * state.brushSize, zoom * state.brushSize)
    }
    const selectedRef = doc.references?.find(ref => ref.id === state.referenceId && ref.visible)
    if (state.referenceEditing && selectedRef) {
      const display = { ...selectedRef, ...(state.referencePreview?.id === selectedRef.id ? state.referencePreview.patch : {}) }
      const x = origin.x + display.x * zoom, y = origin.y + display.y * zoom, width = display.width * zoom, height = display.height * zoom
      ctx.strokeStyle = token('--canvas-mark'); ctx.lineWidth = 1; ctx.strokeRect(x, y, width, height)
      ctx.fillStyle = token('--panel')
      for (const [xx, yy] of [[x, y], [x + width, y], [x, y + height], [x + width, y + height]]) { ctx.fillRect(xx - 4, yy - 4, 8, 8); ctx.strokeRect(xx - 4, yy - 4, 8, 8) }
    }
  }, [doc, frameId, zoom, pan, size, state.grid, state.tiled, state.onion, state.onionBefore, state.onionAfter, state.onionOpacity, state.onionTint, state.playing, state.floating, state.selection, state.selectionMode, state.penPath, pen.hover, state.layerId, state.tool, state.brushSize, state.referenceId, state.referenceEditing, state.referencePreview, state.spacePan, cursor, revision, theme, altPressed, panning, textureTip, state.color, state.maskTone])
  const referenceLocation = (event: React.PointerEvent) => {
    const rect = canvas.current!.getBoundingClientRect()
    return { x: (event.clientX - rect.left - origin.x) / zoom, y: (event.clientY - rect.top - origin.y) / zoom }
  }
  const referenceHit = (point: Point): { ref: ReferenceImage; corner?: ReferenceCorner } | null => {
    const current = useEditor.getState(), refs = current.doc.references ?? []
    const selectedRef = refs.find(ref => ref.id === current.referenceId && ref.visible)
    if (selectedRef) {
      const rect = { ...selectedRef, ...(current.referencePreview?.id === selectedRef.id ? current.referencePreview.patch : {}) }
      for (const corner of ['nw', 'ne', 'sw', 'se'] as ReferenceCorner[]) {
        const x = rect.x + (corner.includes('e') ? rect.width : 0), y = rect.y + (corner.includes('s') ? rect.height : 0)
        if (Math.abs(point.x - x) <= 7 / zoom && Math.abs(point.y - y) <= 7 / zoom) return { ref: selectedRef, corner }
      }
      if (point.x >= rect.x && point.y >= rect.y && point.x <= rect.x + rect.width && point.y <= rect.y + rect.height) return { ref: selectedRef }
    }
    const ref = [...refs].reverse().find(ref => ref.visible && point.x >= ref.x && point.y >= ref.y && point.x <= ref.x + ref.width && point.y <= ref.y + ref.height)
    return ref ? { ref } : null
  }
  const location = (event: React.PointerEvent) => {
    const rect = canvas.current!.getBoundingClientRect()
    return { x: Math.floor((event.clientX - rect.left - origin.x) / zoom), y: Math.floor((event.clientY - rect.top - origin.y) / zoom) }
  }
  const drawStroke = (s: Stroke, point: Point) => {
    const current = useEditor.getState()
    if (s.tool === 'brush' || s.tool === 'eraser') s.points.push(...linePoints(s.last, point).slice(1))
    const points = ['line', 'rectangle', 'ellipse'].includes(s.tool) ? shapePoints(s.tool as 'line', s.start, point, current.filled) :
      current.perfect && current.brushSize === 1 && s.tool === 'brush' ? perfectPath(s.points) : s.points
    const maskErase = s.tool === 'eraser' && current.maskTarget === current.layerId && !!doc.layers.find(layer => layer.id === current.layerId)?.adjustment?.maskId
    s.preview = paintPath(s.original, doc.width, doc.height, points, { color: maskErase ? [0, 0, 0, 255] : currentColor(), size: current.brushSize, opacity: s.tool === 'eraser' ? current.eraserOpacity : current.paintOpacity, erase: s.tool === 'eraser' && !maskErase, selection: current.selection, alphaLock: doc.layers.find(l => l.id === current.layerId)?.alphaLock })
    s.last = point; setRevision(r => r + 1)
  }
  const down = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button === 2) return
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = location(event), current = useEditor.getState()
    const tool = event.button === 1 || current.spacePan ? 'pan' : event.altKey && canUseTool('eyedropper', current) && !['pen', 'pen-draw'].includes(current.tool) ? 'eyedropper' : current.tool
    if (tool === 'pan') { setPanning(true); stroke.current = { tool, panSource: event.button === 1 ? 'middle' : current.spacePan ? 'space' : 'tool', start: point, last: point, points: [], original: new Uint8ClampedArray(), screen: { x: event.clientX, y: event.clientY }, pan: current.pan }; return }
    if (current.referenceEditing) {
      const start = referenceLocation(event), hit = referenceHit(start)
      if (hit) {
        current.set({ referenceId: hit.ref.id, referencePreview: { id: hit.ref.id, patch: {} } })
        referenceGesture.current = { id: hit.ref.id, start, rect: { x: hit.ref.x, y: hit.ref.y, width: hit.ref.width, height: hit.ref.height }, corner: hit.corner, keepAspect: hit.ref.keepAspect }
      }
      return
    }
    const layer = doc.layers.find(l => l.id === current.layerId)!
    const maskId = current.maskTarget === layer.id && layer.adjustment?.maskId
    if (layer.adjustment && !['selection', 'pen', 'wand', 'eyedropper'].includes(tool) &&
        (!maskId || tool === 'move' || tool === 'pen-draw' || tool === 'texture')) {
      current.notify(t(tool === 'texture' ? '请选择像素图层。' : '请选择像素图层或点击蒙版缩略图。')); return
    }
    if (tool === 'pen' || tool === 'pen-draw') { pen.down(referenceLocation(event), event.metaKey || event.ctrlKey); return }
    const transformRect = current.floating ?? current.selection
    if (tool === 'move' && transformRect) {
      const start = referenceLocation(event), handle = transformHit(transformRect, start, 7 / zoom)
      if (handle) {
        const before = current.floating
        if (current.beginTransform()) transformGesture.current = { rect: { x: transformRect.x, y: transformRect.y, width: transformRect.width, height: transformRect.height }, start, handle, before }
      }
      return
    }
    if (point.x < 0 || point.y < 0 || point.x >= doc.width || point.y >= doc.height) return
    if (tool === 'eyedropper') { pickColor(point.x, point.y); return }
    if (current.playing) current.set({ playing: false })
    if (tool === 'wand') { current.selectColor(point); return }
    if (!['selection', 'move'].includes(tool) && (layer.locked || !layer.visible)) { current.notify(layer.locked ? t("当前图层已锁定，请先解锁。") : t("当前图层不可见，请先显示图层。")); return }
    if (current.floating && tool !== 'move') { current.notify(t("按 Enter 确认浮动内容，或按 Esc 取消。")); return }
    const cid = maskId || doc.cels[frameId]?.[current.layerId]
    if (tool === 'texture') {
      const draft = beginTextureStroke(current.textureBrush, current.textureSeed, {
        width: doc.width, height: doc.height, color: currentColor(), selection: current.selection, alphaLock: layer.alphaLock
      }, referenceLocation(event), cid ? doc.contents[cid] : undefined)
      stroke.current = { tool, start: point, last: point, points: [], original: emptyPixels, preview: draft.pixels, screen: { x: event.clientX, y: event.clientY }, pan: current.pan, texture: { draft, doc, frameId, layerId: layer.id } }
      setRevision(r => r + 1)
      return
    }
    const original = cid ? doc.contents[cid] : new Uint8ClampedArray(doc.width * doc.height * 4)
    const s: Stroke = { tool, start: point, last: point, points: [point], original, screen: { x: event.clientX, y: event.clientY }, pan: current.pan }
    stroke.current = s
    if (tool === 'fill') { current.paintCommit(floodFill(original, doc.width, doc.height, point, { color: currentColor(), size: 1, opacity: current.paintOpacity, selection: current.selection, alphaLock: layer.alphaLock })); stroke.current = null }
    else if (tool === 'selection') {
      s.selectionGesture = { base: current.selection, mode: current.selectionMode }
      updateSelection(s.selectionGesture, s.start, point)
    }
    else if (['brush', 'eraser', 'line', 'rectangle', 'ellipse'].includes(tool)) drawStroke(s, point)
  }
  const updateSelection = ({ base, mode }: NonNullable<Stroke['selectionGesture']>, start: Point, end: Point) => {
    const next = clipRect(rectFromPoints(start, end), doc.width, doc.height)
    useEditor.getState().set({ selection: combineSelection(base, next, mode, doc.width, doc.height) })
  }
  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    setAltPressed(event.altKey)
    const point = location(event); setCursor(point.x >= 0 && point.y >= 0 && point.x < doc.width && point.y < doc.height ? point : null)
    const currentRef = useEditor.getState()
    if (['pen', 'pen-draw'].includes(currentRef.tool) && !currentRef.spacePan && stroke.current?.tool !== 'pan' && pen.move(referenceLocation(event), event.altKey)) return
    if (currentRef.tool === 'move' && !currentRef.spacePan && !currentRef.referenceEditing) {
      const position = referenceLocation(event), gesture = transformGesture.current, rect = currentRef.floating ?? currentRef.selection
      if (gesture && currentRef.floating) {
        const delta = { x: Math.round(position.x - gesture.start.x), y: Math.round(position.y - gesture.start.y) }
        if (gesture.handle === 'move') currentRef.set({ floating: { ...currentRef.floating, x: gesture.rect.x + delta.x, y: gesture.rect.y + delta.y } })
        else currentRef.resizeFloating(stretchRect(gesture.rect, gesture.handle, delta, event.shiftKey ? !currentRef.transformAspect : currentRef.transformAspect))
        return
      }
      const hit = rect && transformHit(rect, position, 7 / zoom)
      setTransformCursor(hit === 'n' || hit === 's' ? 'ns-resize' : hit === 'e' || hit === 'w' ? 'ew-resize' : hit === 'nw' || hit === 'se' ? 'nwse-resize' : hit === 'ne' || hit === 'sw' ? 'nesw-resize' : hit === 'move' ? 'move' : 'crosshair')
    }
    if (stroke.current?.tool === 'pan') {
      const s = stroke.current
      currentRef.set({ pan: { x: s.pan.x + event.clientX - s.screen.x, y: s.pan.y + event.clientY - s.screen.y } }); return
    }
    if (currentRef.referenceEditing) {
      const p = referenceLocation(event), gesture = referenceGesture.current
      if (gesture) {
        const delta = { x: p.x - gesture.start.x, y: p.y - gesture.start.y }
        const rect = gesture.corner ? resizeReference(gesture.rect, gesture.corner, delta, gesture.keepAspect) : { ...gesture.rect, x: gesture.rect.x + delta.x, y: gesture.rect.y + delta.y }
        rect.x = Math.max(-MAX_REFERENCE_SIZE, Math.min(MAX_REFERENCE_SIZE, rect.x)); rect.y = Math.max(-MAX_REFERENCE_SIZE, Math.min(MAX_REFERENCE_SIZE, rect.y))
        currentRef.set({ referencePreview: { id: gesture.id, patch: rect } }); return
      }
      const hit = referenceHit(p)
      setReferenceCursor(hit?.corner ? ['nw', 'se'].includes(hit.corner) ? 'nwse-resize' : 'nesw-resize' : hit ? 'move' : 'default')
    }
    const s = stroke.current; if (!s) return
    const current = useEditor.getState()
    if (s.texture) {
      if (sameTextureTarget(s.texture, current) && s.texture.draft.move(referenceLocation(event))) setRevision(r => r + 1)
    } else if (s.selectionGesture) {
      if (s.last.x !== point.x || s.last.y !== point.y) updateSelection(s.selectionGesture, s.start, point)
      s.last = point
    }
    else if (s.tool === 'move') {
      if (current.floating) { current.nudge(point.x - s.last.x, point.y - s.last.y); s.last = point }
      else { s.last = point; s.preview = translatePixels(s.original, doc.width, doc.height, point.x - s.start.x, point.y - s.start.y, current.wrap); setRevision(r => r + 1) }
    } else drawStroke(s, point)
  }
  const up = (event: React.PointerEvent<HTMLCanvasElement>) => {
    pen.up()
    setPanning(false)
    if (transformGesture.current) {
      transformGesture.current = null
      const current = useEditor.getState()
      if (current.floating && floatingUnchanged(current.floating)) current.cancelFloating()
      return
    }
    const gesture = referenceGesture.current, current = useEditor.getState(), preview = current.referencePreview
    referenceGesture.current = null
    if (gesture && preview?.id === gesture.id) {
      const changed = Object.entries(preview.patch).some(([key, value]) => gesture.rect[key as keyof Rect] !== value)
      if (changed) current.transact(t('调整参考图'), doc => { const ref = doc.references?.find(ref => ref.id === gesture.id); if (ref) Object.assign(ref, preview.patch) })
      current.set({ referencePreview: null })
    }
    const s = stroke.current; stroke.current = null
    if (s?.texture) {
      setCursor(null)
      if (sameTextureTarget(s.texture, current)) {
        const { draft } = s.texture
        draft.move(referenceLocation(event))
        if (draft.changed) { current.paintCommit(draft.pixels, t('纹理画笔')); current.set({ textureSeed: newTextureSeed() }) }
      }
    } else if (s?.preview && s.tool !== 'move') current.paintCommit(s.preview)
    if (s?.tool === 'move' && !useEditor.getState().floating) useEditor.getState().nudge(s.last.x - s.start.x, s.last.y - s.start.y)
    setRevision(r => r + 1)
  }
  return <div className="canvas-workspace" onPointerEnter={() => state.set({ pointerArea: 'canvas' })} onPointerLeave={() => state.set({ pointerArea: null })} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const files = Array.from(e.dataTransfer.files); if (files.length) onDropImage(files) }}>
    <div className="canvas-stage" ref={host}>
    <div className="canvas-caption"><button className="canvas-size-button" aria-label={t('画布尺寸')} data-tooltip={t('调整画布尺寸')} onClick={onResize}>{doc.width} × {doc.height} px</button><span>{t("透明画布")}</span>
      <span className="canvas-auxiliary-actions"><button aria-pressed={state.auxiliary === 'reference'} onClick={() => state.set({ auxiliary: state.auxiliary === 'reference' ? null : 'reference' })}>{t('参考')}</button><button aria-pressed={state.auxiliary === 'preview'} onClick={() => state.set({ auxiliary: state.auxiliary === 'preview' ? null : 'preview' })}>{t('预览')}</button></span>
    </div>
      <canvas ref={canvas} tabIndex={0} aria-label={t("像素画布")} data-testid="editor-canvas" style={{ width: size.width, height: size.height, cursor: panning ? 'grabbing' : state.spacePan ? 'grab' : state.referenceEditing ? referenceCursor : state.tool === 'pen' ? pathSelectionCursor : state.tool === 'pen-draw' ? penCursor : (altPressed && canUseTool('eyedropper', state)) || state.tool === 'eyedropper' ? eyedropperCursor : state.tool === 'fill' ? fillCursor : state.tool === 'pan' ? 'grab' : state.tool === 'move' ? transformCursor : 'crosshair' }} onPointerEnter={e => setAltPressed(e.altKey)} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { pen.cancel(); if (stroke.current?.selectionGesture) state.set({ selection: stroke.current.selectionGesture.base }); stroke.current = null; setPanning(false); referenceGesture.current = null; if (transformGesture.current) state.set({ floating: transformGesture.current.before }); transformGesture.current = null; state.set({ referencePreview: null }); setRevision(r => r + 1) }} onPointerLeave={() => { pen.leave(); setCursor(null) }} onContextMenu={e => e.preventDefault()} onWheel={e => {
      if (e.ctrlKey || e.metaKey) {
        const next = Math.max(MIN_ZOOM, Math.min(64, zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2)))
        state.set({ zoom: next })
      } else state.set({ pan: { x: pan.x - e.deltaX, y: pan.y - e.deltaY } })
    }} />
    {state.floating && <div className="floating-actions"><span>{t("浮动选区")}</span><button onClick={state.cancelFloating}>{t("取消 Esc")}</button><button className="primary" onClick={state.confirmFloating}>{t("确认 Enter")}</button></div>}
    {state.referenceEditing && <div className="floating-actions reference-adjust-actions"><span>{t('调整参考')} · {doc.references?.find(ref => ref.id === state.referenceId)?.name}</span><button onClick={() => state.set({ referenceEditing: false })}>{t('完成调整')}</button></div>}
    {!doc.references?.length && doc.frames.length === 1 && Object.keys(doc.contents).length === 0 && size.height > doc.height * zoom + 100 && <div className="canvas-hint">{t("绘制像素，或拖入图片")}</div>}
    </div>
    <div className="canvas-view-controls">
      <span className="coordinate">{cursor ? `${cursor.x}, ${cursor.y}` : '—'} px</span><span className="spacer" />
      <IconButton icon={Grid2X2} label={t("像素网格 · G")} active={state.grid} onClick={() => state.set({ grid: !state.grid })} />
      <IconButton icon={Repeat2} label={t("平铺预览")} active={state.tiled} onClick={() => state.set({ tiled: !state.tiled })} />
      <span className="divider" /><IconButton icon={Minus} label={t("缩小")} onClick={() => state.set({ zoom: Math.max(MIN_ZOOM, zoom / 1.5) })} />
      <button className="zoom-value" onClick={() => state.set({ zoom: 1, pan: { x: 0, y: 0 } })} data-tooltip={t("恢复 100% 查看")}>{Math.round(zoom * 100)}%</button>
      <IconButton icon={Plus} label={t("放大")} onClick={() => state.set({ zoom: Math.min(64, zoom * 1.5) })} />
      <IconButton icon={Maximize} label={t("适应画布 · 0")} onClick={fit} />
    </div>
  </div>
}
