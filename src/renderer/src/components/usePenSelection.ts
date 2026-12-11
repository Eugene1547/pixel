import { useRef, useState } from 'react'
import type { Point } from '../../../shared/types'
import type { PenAnchor } from '../../../core/pen-selection'
import { useEditor } from '../store'

type Kind = 'new' | 'anchor' | 'incoming' | 'outgoing'
interface Gesture { index: number; kind: Kind; start: Point; base: PenAnchor; before: PenAnchor[] }
const near = (a: Point, b: Point, tolerance: number) => Math.hypot(a.x - b.x, a.y - b.y) <= tolerance
export function usePenSelection(zoom: number) {
  const gesture = useRef<Gesture | null>(null)
  const [hover, setHover] = useState<Point | null>(null)
  const down = (point: Point, editing = false) => {
    const s = useEditor.getState(), path = s.penPath
    if (s.floating) { s.appendPenAnchor(point); return }
    if (!editing && path.length >= 3 && near(point, path[0], 7 / zoom)) {
      if (s.tool === 'pen-draw') s.finishPenStroke(true)
      else s.finishPenSelection()
      return
    }
    for (let i = path.length - 1; i >= 0; i--) {
      const anchor = path[i]
      for (const kind of ['anchor', 'incoming', 'outgoing'] as const) {
        const target = kind === 'anchor' ? anchor : anchor[kind]
        if (kind !== 'anchor' && near(target, anchor, .01)) continue
        if (near(point, target, 7 / zoom)) { gesture.current = { index: i, kind, start: point, base: anchor, before: path }; return }
      }
    }
    if (point.x < 0 || point.y < 0 || point.x > s.doc.width || point.y > s.doc.height) return
    const snapped = { x: Math.round(point.x), y: Math.round(point.y) }
    if (s.appendPenAnchor(snapped)) gesture.current = { index: path.length, kind: 'new', start: point, base: useEditor.getState().penPath[path.length], before: path }
  }
  const move = (point: Point, independent: boolean) => {
    setHover(point)
    const g = gesture.current, s = useEditor.getState()
    if (!g) return false
    if (!s.penPath[g.index]) { gesture.current = null; return false }
    const dx = point.x - g.start.x, dy = point.y - g.start.y
    if (g.kind === 'new' && Math.hypot(dx, dy) * zoom < 3) return true
    const a = g.base
    let next: PenAnchor
    if (g.kind === 'new') next = { ...a, outgoing: { x: a.x + dx, y: a.y + dy }, incoming: { x: a.x - dx, y: a.y - dy } }
    else if (g.kind === 'anchor') {
      const x = Math.round(a.x + dx), y = Math.round(a.y + dy)
      next = { x, y, incoming: { x: a.incoming.x + x - a.x, y: a.incoming.y + y - a.y }, outgoing: { x: a.outgoing.x + x - a.x, y: a.outgoing.y + y - a.y } }
    } else {
      const handle = { x: a[g.kind].x + dx, y: a[g.kind].y + dy }, opposite = g.kind === 'incoming' ? 'outgoing' : 'incoming'
      next = { ...a, [g.kind]: handle, [opposite]: independent ? a[opposite] : { x: 2 * a.x - handle.x, y: 2 * a.y - handle.y } }
    }
    s.set({ penPath: s.penPath.map((p, i) => i === g.index ? next : p) })
    return true
  }
  return {
    hover, down, move,
    up: () => { gesture.current = null },
    cancel: () => { if (gesture.current) useEditor.getState().set({ penPath: gesture.current.before }); gesture.current = null },
    leave: () => setHover(null)
  }
}

export function drawPenPath(ctx: CanvasRenderingContext2D, path: PenAnchor[], origin: Point, zoom: number, hover: Point | null, color: string, surface: string, accent: string) {
  if (!path.length) return
  const screen = (point: Point) => ({ x: origin.x + point.x * zoom, y: origin.y + point.y * zoom })
  const first = screen(path[0]), last = screen(path[path.length - 1]), closing = hover && path.length >= 3 && near(hover, path[0], 7 / zoom)
  ctx.save(); ctx.setLineDash([]); ctx.lineWidth = 1.5; ctx.strokeStyle = color
  ctx.beginPath(); ctx.moveTo(first.x, first.y)
  for (let i = 1; i < path.length; i++) {
    const outgoing = screen(path[i - 1].outgoing), incoming = screen(path[i].incoming), point = screen(path[i])
    ctx.bezierCurveTo(outgoing.x, outgoing.y, incoming.x, incoming.y, point.x, point.y)
  }
  ctx.stroke()
  if (hover) {
    const target = screen(closing ? path[0] : hover), outgoing = screen(path[path.length - 1].outgoing), incoming = closing ? screen(path[0].incoming) : target
    ctx.setLineDash([4, 4]); ctx.beginPath(); ctx.moveTo(last.x, last.y)
    ctx.bezierCurveTo(outgoing.x, outgoing.y, incoming.x, incoming.y, target.x, target.y); ctx.stroke(); ctx.setLineDash([])
  }
  for (const anchor of path) {
    const point = screen(anchor)
    ctx.strokeStyle = accent; ctx.lineWidth = 1
    for (const handle of [anchor.incoming, anchor.outgoing]) {
      if (near(handle, anchor, .01)) continue
      const h = screen(handle)
      ctx.beginPath(); ctx.moveTo(point.x, point.y); ctx.lineTo(h.x, h.y); ctx.stroke()
      ctx.fillStyle = surface; ctx.beginPath(); ctx.arc(h.x, h.y, 3, 0, Math.PI * 2); ctx.fill(); ctx.stroke()
    }
    ctx.fillStyle = surface; ctx.strokeStyle = color
    ctx.fillRect(point.x - 3, point.y - 3, 6, 6); ctx.strokeRect(point.x - 3, point.y - 3, 6, 6)
  }
  if (closing) { ctx.beginPath(); ctx.arc(first.x, first.y, 7, 0, Math.PI * 2); ctx.stroke() }
  ctx.restore()
}
