import { t } from '../../../shared/i18n'
import { useEffect, useRef, useState } from 'react'
import type { Point } from '../../../shared/types'
import { clipRect, compositeFrame, floodFill, linePoints, paintPath, perfectPath, rectFromPoints, shapePoints, translatePixels } from '../../../core/pixels'
import { selected } from '../../../core/selection'
import { useEditor, currentColor, pickColor, type Tool } from '../store'
import { Maximize, Minus, Plus, Grid2X2, Repeat2 } from 'lucide-react'
import { IconButton } from './common'
import { usePreferences } from '../preferences'
import { eyedropperCursor, fillCursor } from '../tool-cursors'

interface Stroke { tool: Tool; start: Point; last: Point; points: Point[]; original: Uint8ClampedArray; preview?: Uint8ClampedArray; screen: Point; pan: Point }
export function CanvasView({ onDropImage }: { onDropImage: (file: File) => void }) {
  const theme = usePreferences(s => s.theme)
  const state = useEditor(), { doc, frameId, zoom, pan } = state
  const host = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stroke = useRef<Stroke | null>(null)
  const [size, setSize] = useState({ width: 640, height: 480 }), [cursor, setCursor] = useState<Point | null>(null), [revision, setRevision] = useState(0)
  const [altPressed, setAltPressed] = useState(false)
  useEffect(() => {
    const modifier = (event: KeyboardEvent) => setAltPressed(event.altKey)
    const reset = () => setAltPressed(false)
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
  const fit = () => state.set({ zoom: Math.max(0.25, Math.min(64, Math.floor(Math.min((size.width - 96) / doc.width, (size.height - 96) / doc.height) * 4) / 4)), pan: { x: 0, y: 0 } })
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    observer.observe(host.current!); return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const node = host.current!
    state.set({ zoom: Math.max(0.25, Math.min(12, Math.floor(Math.min((node.clientWidth - 100) / doc.width, (node.clientHeight - 110) / doc.height) * 4) / 4)), pan: { x: 0, y: 0 } })
  }, [doc.id])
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
    const main = compositeFrame(doc, frameId)
    if (stroke.current?.preview) {
      const cid = doc.cels[frameId]?.[state.layerId] ?? 'preview'
      const previewDoc = { ...doc, cels: { ...doc.cels, [frameId]: { ...doc.cels[frameId], [state.layerId]: cid } }, contents: { ...doc.contents, [cid]: stroke.current.preview } }
      main.set(compositeFrame(previewDoc, frameId))
    }
    if (state.tiled) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) if (x || y) draw(main, x * doc.width, y * doc.height, doc.width, doc.height, 0.32)
    ctx.fillStyle = ctx.createPattern(tile, 'repeat')!; ctx.fillRect(origin.x, origin.y, doc.width * zoom, doc.height * zoom)
    if (state.onion && !state.playing) {
      const index = doc.frames.findIndex(f => f.id === frameId)
      for (let side = -1; side <= 1; side += 2) for (let distance = 1; distance <= (side < 0 ? state.onionBefore : state.onionAfter); distance++) {
        const frame = doc.frames[index + side * distance]
        if (frame) draw(compositeFrame(doc, frame.id), 0, 0, doc.width, doc.height, state.onionOpacity / distance, state.onionTint ? side < 0 ? [231, 126, 115] : [117, 199, 219] : undefined)
      }
    }
    draw(main)
    if (state.floating) {
      // Remove cut source from the preview without mutating the project.
      const float = state.floating
      if (float.cut && float.sourceRect) {
        const cid = doc.cels[frameId]?.[state.layerId]
        if (cid) {
          const p = doc.contents[cid].slice(), r = float.sourceRect
          for (let y = Math.max(0, r.y); y < Math.min(doc.height, r.y + r.height); y++) for (let x = Math.max(0, r.x); x < Math.min(doc.width, r.x + r.width); x++) if (selected(r, x, y)) p.fill(0, (y * doc.width + x) * 4, (y * doc.width + x) * 4 + 4)
          ctx.fillStyle = ctx.createPattern(tile, 'repeat')!; ctx.fillRect(origin.x, origin.y, doc.width * zoom, doc.height * zoom)
          draw(compositeFrame({ ...doc, contents: { ...doc.contents, [cid]: p } }, frameId))
        }
      }
      ctx.save(); ctx.beginPath(); ctx.rect(origin.x, origin.y, doc.width * zoom, doc.height * zoom); ctx.clip()
      draw(float.pixels, float.x, float.y, float.width, float.height); ctx.restore()
    }
    if (state.grid && zoom >= 6) {
      ctx.strokeStyle = token('--canvas-grid'); ctx.lineWidth = 1 / dpr; ctx.beginPath()
      for (let x = 1; x < doc.width; x++) { ctx.moveTo(origin.x + x * zoom, origin.y); ctx.lineTo(origin.x + x * zoom, origin.y + doc.height * zoom) }
      for (let y = 1; y < doc.height; y++) { ctx.moveTo(origin.x, origin.y + y * zoom); ctx.lineTo(origin.x + doc.width * zoom, origin.y + y * zoom) }
      ctx.stroke()
    }
    ctx.strokeStyle = token('--canvas-edge'); ctx.lineWidth = 1; ctx.strokeRect(origin.x - 0.5, origin.y - 0.5, doc.width * zoom + 1, doc.height * zoom + 1)
    const r = state.floating ?? state.selection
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
    }
    if (cursor && !altPressed && ['brush', 'eraser', 'line', 'rectangle', 'ellipse'].includes(state.tool) && !state.playing) {
      const start = Math.floor((state.brushSize - 1) / 2); ctx.strokeStyle = token('--canvas-mark'); ctx.lineWidth = 1
      ctx.strokeRect(origin.x + (cursor.x - start) * zoom, origin.y + (cursor.y - start) * zoom, zoom * state.brushSize, zoom * state.brushSize)
    }
  }, [doc, frameId, zoom, pan, size, state.grid, state.tiled, state.onion, state.onionBefore, state.onionAfter, state.onionOpacity, state.onionTint, state.playing, state.floating, state.selection, state.layerId, state.tool, state.brushSize, cursor, revision, theme, altPressed])
  const location = (event: React.PointerEvent) => {
    const rect = canvas.current!.getBoundingClientRect()
    return { x: Math.floor((event.clientX - rect.left - origin.x) / zoom), y: Math.floor((event.clientY - rect.top - origin.y) / zoom) }
  }
  const drawStroke = (s: Stroke, point: Point) => {
    const current = useEditor.getState()
    if (s.tool === 'brush' || s.tool === 'eraser') s.points.push(...linePoints(s.last, point).slice(1))
    const points = ['line', 'rectangle', 'ellipse'].includes(s.tool) ? shapePoints(s.tool as 'line', s.start, point, current.filled) :
      current.perfect && current.brushSize === 1 && s.tool === 'brush' ? perfectPath(s.points) : s.points
    s.preview = paintPath(s.original, doc.width, doc.height, points, { color: currentColor(), size: current.brushSize, erase: s.tool === 'eraser', selection: current.selection, alphaLock: doc.layers.find(l => l.id === current.layerId)?.alphaLock })
    s.last = point; setRevision(r => r + 1)
  }
  const down = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button === 2) return
    event.currentTarget.focus({ preventScroll: true })
    event.currentTarget.setPointerCapture(event.pointerId)
    const point = location(event), current = useEditor.getState()
    const tool = event.button === 1 ? 'pan' : event.altKey ? 'eyedropper' : current.tool
    if (tool === 'pan') { stroke.current = { tool, start: point, last: point, points: [], original: new Uint8ClampedArray(), screen: { x: event.clientX, y: event.clientY }, pan: current.pan }; return }
    if (point.x < 0 || point.y < 0 || point.x >= doc.width || point.y >= doc.height) return
    if (tool === 'eyedropper') { pickColor(point.x, point.y); return }
    if (current.playing) current.set({ playing: false })
    if (tool === 'wand') { current.selectColor(point); return }
    const layer = doc.layers.find(l => l.id === current.layerId)!
    if (!['selection', 'move'].includes(tool) && (layer.locked || !layer.visible)) { current.notify(layer.locked ? t("当前图层已锁定，请先解锁。") : t("当前图层不可见，请先显示图层。")); return }
    if (current.floating && tool !== 'move') { current.notify(t("按 Enter 确认浮动内容，或按 Esc 取消。")); return }
    const cid = doc.cels[frameId]?.[current.layerId], original = cid ? doc.contents[cid] : new Uint8ClampedArray(doc.width * doc.height * 4)
    const s: Stroke = { tool, start: point, last: point, points: [point], original, screen: { x: event.clientX, y: event.clientY }, pan: current.pan }
    stroke.current = s
    if (tool === 'fill') { current.paintCommit(floodFill(original, doc.width, doc.height, point, { color: currentColor(), size: 1, selection: current.selection, alphaLock: layer.alphaLock })); stroke.current = null }
    else if (tool === 'selection') current.set({ selection: { ...point, width: 1, height: 1 } })
    else if (tool === 'move' && !current.floating && current.selection) {
      if (layer.locked) { current.notify(t("请先解锁当前图层。")); stroke.current = null; return }
      const copy = current.copyPixels()
      if (copy) current.set({ floating: { ...copy, mask: current.selection.mask, x: current.selection.x, y: current.selection.y, cut: true, sourceRect: current.selection } })
    } else if (['brush', 'eraser', 'line', 'rectangle', 'ellipse'].includes(tool)) drawStroke(s, point)
  }
  const move = (event: React.PointerEvent<HTMLCanvasElement>) => {
    setAltPressed(event.altKey)
    const point = location(event); setCursor(point.x >= 0 && point.y >= 0 && point.x < doc.width && point.y < doc.height ? point : null)
    const s = stroke.current; if (!s) return
    const current = useEditor.getState()
    if (s.tool === 'pan') current.set({ pan: { x: s.pan.x + event.clientX - s.screen.x, y: s.pan.y + event.clientY - s.screen.y } })
    else if (s.tool === 'selection') current.set({ selection: clipRect(rectFromPoints(s.start, point), doc.width, doc.height) })
    else if (s.tool === 'move') {
      if (current.floating) { current.nudge(point.x - s.last.x, point.y - s.last.y); s.last = point }
      else { s.last = point; s.preview = translatePixels(s.original, doc.width, doc.height, point.x - s.start.x, point.y - s.start.y, current.wrap); setRevision(r => r + 1) }
    } else drawStroke(s, point)
  }
  const up = () => {
    const s = stroke.current; stroke.current = null
    if (s?.preview && s.tool !== 'move') useEditor.getState().paintCommit(s.preview)
    if (s?.tool === 'move' && !useEditor.getState().floating) useEditor.getState().nudge(s.last.x - s.start.x, s.last.y - s.start.y)
    setRevision(r => r + 1)
  }
  return <div className="canvas-workspace" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); const file = e.dataTransfer.files[0]; if (file) onDropImage(file) }}>
    <div className="canvas-stage" ref={host}>
    <div className="canvas-caption"><span>{doc.width} × {doc.height} px</span><span>{t("透明画布")}</span></div>
    <canvas ref={canvas} tabIndex={0} aria-label={t("像素画布")} data-testid="editor-canvas" style={{ width: size.width, height: size.height, cursor: altPressed || state.tool === 'eyedropper' ? eyedropperCursor : state.tool === 'fill' ? fillCursor : state.tool === 'pan' ? 'grab' : 'crosshair' }} onPointerEnter={e => setAltPressed(e.altKey)} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => { stroke.current = null; setRevision(r => r + 1) }} onPointerLeave={() => setCursor(null)} onContextMenu={e => e.preventDefault()} onWheel={e => {
      if (e.ctrlKey || e.metaKey) {
        const next = Math.max(0.25, Math.min(64, zoom * (e.deltaY < 0 ? 1.2 : 1 / 1.2)))
        state.set({ zoom: next })
      } else state.set({ pan: { x: pan.x - e.deltaX, y: pan.y - e.deltaY } })
    }} />
    {state.floating && <div className="floating-actions"><span>{t("浮动选区")}</span><button onClick={state.cancelFloating}>{t("取消 Esc")}</button><button className="primary" onClick={state.confirmFloating}>{t("确认 Enter")}</button></div>}
    {doc.frames.length === 1 && Object.keys(doc.contents).length === 0 && size.height > doc.height * zoom + 100 && <div className="canvas-hint">{t("绘制像素，或拖入图片")}</div>}
    </div>
    <div className="canvas-view-controls">
      <span className="coordinate">{cursor ? `${cursor.x}, ${cursor.y}` : '—'} px</span><span className="spacer" />
      <IconButton icon={Grid2X2} label={t("像素网格 · G")} active={state.grid} onClick={() => state.set({ grid: !state.grid })} />
      <IconButton icon={Repeat2} label={t("平铺预览")} active={state.tiled} onClick={() => state.set({ tiled: !state.tiled })} />
      <span className="divider" /><IconButton icon={Minus} label={t("缩小")} onClick={() => state.set({ zoom: Math.max(0.25, zoom / 1.5) })} />
      <button className="zoom-value" onClick={() => state.set({ zoom: 1, pan: { x: 0, y: 0 } })} data-tooltip={t("恢复 100% 查看")}>{Math.round(zoom * 100)}%</button>
      <IconButton icon={Plus} label={t("放大")} onClick={() => state.set({ zoom: Math.min(64, zoom * 1.5) })} />
      <IconButton icon={Maximize} label={t("适应画布 · 0")} onClick={fit} />
    </div>
  </div>
}
