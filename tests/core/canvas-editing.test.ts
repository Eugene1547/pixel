import { beforeEach, describe, expect, it } from 'vitest'
import { addFrame, addLayer, createDocument, editablePixels } from '../../src/core/document'
import { compositeFrame, floodFill, paintPath, shapePoints } from '../../src/core/pixels'
import { encodePNG } from '../../src/core/png'
import { deserializeProject, serializeProject } from '../../src/core/project'
import { useEditor } from '../../src/renderer/src/store'

describe('paint and eraser opacity', () => {
  const options = { color: [200, 80, 30, 255] as const, size: 1, opacity: .5 }
  const path = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 0 }]

  it('keeps overlapping pixels uniform within a stroke and builds up across strokes', () => {
    const source = new Uint8ClampedArray(8)
    const first = paintPath(source, 2, 1, path, { ...options, color: [...options.color], size: 2 })
    expect(Array.from(first)).toEqual([200, 80, 30, 128, 200, 80, 30, 128])
    const second = paintPath(first, 2, 1, path, { ...options, color: [...options.color] })
    expect(second[3]).toBe(192); expect(second[7]).toBe(192)
    expect(source).toEqual(new Uint8ClampedArray(8))
  })
  it('combines color alpha with opacity for strokes, shapes and fill', () => {
    const ink = { ...options, color: [10, 20, 30, 128] as [number, number, number, number] }
    const source = new Uint8ClampedArray(16)
    for (const result of [
      paintPath(source, 2, 2, shapePoints('rectangle', { x: 0, y: 0 }, { x: 1, y: 1 }, true), ink),
      floodFill(source, 2, 2, { x: 0, y: 0 }, ink)
    ]) expect(Array.from(result).filter((_, i) => i % 4 === 3)).toEqual([64, 64, 64, 64])
    const overOpaque = paintPath(new Uint8ClampedArray([0, 0, 255, 255]), 1, 1, [path[0]], { ...options, color: [255, 0, 0, 255] })
    expect(Array.from(overOpaque)).toEqual([128, 0, 128, 255])
  })
  it('partially erases alpha without changing RGB, and respects selection holes and alpha lock', () => {
    const source = new Uint8ClampedArray([10, 20, 30, 255, 50, 60, 70, 128])
    const eraser = { ...options, color: [...options.color] as [number, number, number, number], erase: true, selection: { x: 0, y: 0, width: 2, height: 1, mask: new Uint8Array([1, 0]) } }
    const first = paintPath(source, 2, 1, path, eraser)
    expect(Array.from(first)).toEqual([10, 20, 30, 128, 50, 60, 70, 128])
    expect(paintPath(first, 2, 1, path, eraser)[3]).toBe(64)
    expect(paintPath(source, 2, 1, path, { ...eraser, alphaLock: true })).toEqual(source)
    expect(Array.from(paintPath(source, 2, 1, path, { ...eraser, opacity: 1 }).slice(0, 4))).toEqual([0, 0, 0, 0])
    expect(paintPath(source, 2, 1, path, { ...eraser, opacity: 0 })).toEqual(source)
  })
  it('does not fill selection holes or transparent pixels under alpha lock', () => {
    const source = new Uint8ClampedArray(12)
    const ink = { ...options, color: [...options.color] as [number, number, number, number] }
    expect(Array.from(floodFill(source, 3, 1, path[0], { ...ink, selection: { x: 0, y: 0, width: 3, height: 1, mask: new Uint8Array([1, 1, 0]) } })))
      .toEqual([200, 80, 30, 128, 200, 80, 30, 128, 0, 0, 0, 0])
    expect(floodFill(source, 3, 1, path[0], { ...ink, alphaLock: true })).toEqual(source)
    const translucent = new Uint8ClampedArray([0, 0, 255, 64])
    expect(paintPath(translucent, 1, 1, [path[0]], { ...ink, alphaLock: true })[3]).toBe(64)
  })
})

describe('canvas size and editor history', () => {
  beforeEach(() => {
    useEditor.getState().load(createDocument(2, 2))
    useEditor.getState().set({ notice: null, paintOpacity: 1, eraserOpacity: 1 })
  })
  function populated() {
    const doc = createDocument(2, 2), frame = doc.frames[0].id, layer = doc.layers[0].id
    editablePixels(doc, frame, layer).set([200, 50, 30, 128])
    const linked = addFrame(doc, frame, 'link'), copied = addFrame(doc, linked, 'copy')
    const other = addLayer(doc)
    editablePixels(doc, copied, other).set([20, 30, 40, 255], 12)
    doc.pivot = { x: .5, y: 1.5 }
    doc.references = [{ id: 'reference', name: 'ref.png', bytes: encodePNG(new Uint8ClampedArray([10, 20, 30, 255]), 1, 1), mime: 'image/png',
      sourceWidth: 1, sourceHeight: 1, x: -.5, y: .25, width: 2, height: 1, opacity: .5, visible: true, keepAspect: true }]
    useEditor.getState().load(doc)
    return { doc, frame, layer, linked, copied, other }
  }
  it('pads all frames and layers at 1:1 and preserves links, reference alignment and undo', () => {
    const { doc, frame, layer, linked, copied, other } = populated()
    expect(useEditor.getState().resize(5, 4, false, .5, .5)).toBe(true)
    const resized = useEditor.getState().doc, at = (1 * 5 + 2) * 4
    expect(Array.from(compositeFrame(resized, frame).slice(at, at + 4))).toEqual([200, 50, 30, 128])
    expect(resized.cels[frame][layer]).toBe(resized.cels[linked][layer])
    expect(resized.cels[copied][layer]).not.toBe(resized.cels[frame][layer])
    expect(resized.contents[resized.cels[copied][other]!][(2 * 5 + 3) * 4 + 3]).toBe(255)
    expect(resized.pivot).toEqual({ x: 2.5, y: 2.5 })
    expect(resized.references![0]).toMatchObject({ x: 1.5, y: 1.25, width: 2, height: 1 })
    expect(resized.references![0].bytes).toBe(doc.references![0].bytes)
    expect(deserializeProject(serializeProject(resized))).toEqual(resized)
    useEditor.getState().undo(); expect(useEditor.getState().doc).toBe(doc)
    useEditor.getState().redo(); expect(useEditor.getState().doc).toBe(resized)
  })
  it('crops from the chosen anchor and rescales only when explicitly requested', () => {
    const { doc, copied } = populated()
    expect(useEditor.getState().resize(1, 1, false, 1, 1)).toBe(true)
    expect(Array.from(compositeFrame(useEditor.getState().doc, copied))).toEqual([20, 30, 40, 255])
    useEditor.getState().load(doc)
    expect(useEditor.getState().resize(4, 6, true, .5, .5)).toBe(true)
    const resized = useEditor.getState().doc
    expect(Array.from(compositeFrame(resized, doc.frames[0].id).slice(0, 8))).toEqual([200, 50, 30, 128, 200, 50, 30, 128])
    expect(resized.pivot).toEqual({ x: 1, y: 4.5 })
    expect(resized.references![0]).toMatchObject({ x: -1, y: .75, width: 4, height: 3 })
  })
  it('keeps the document and history intact when dimensions, locks or reference limits reject resizing', () => {
    const { doc } = populated()
    doc.layers[0].locked = true
    expect(useEditor.getState().resize(4, 4, false, .5, .5)).toBe(false)
    expect(useEditor.getState().doc).toBe(doc); expect(useEditor.getState().history).toHaveLength(0)
    doc.layers[0].locked = false
    for (const width of [0, 16385, 1.5]) expect(useEditor.getState().resize(width, 4, false, .5, .5)).toBe(false)
    doc.references![0].width = 32768
    expect(useEditor.getState().resize(4, 4, true, .5, .5)).toBe(false)
    expect(useEditor.getState().doc).toBe(doc)
    expect(useEditor.getState().history).toHaveLength(0)
  })
  it('avoids no-op undo entries and keeps paint and eraser opacity independent', () => {
    const s = useEditor.getState()
    s.paintCommit(new Uint8ClampedArray(16))
    expect(useEditor.getState().history).toHaveLength(0)
    expect(s.resize(2, 2, false, .5, .5)).toBe(true)
    expect(useEditor.getState().history).toHaveLength(0)
    s.set({ paintOpacity: .25, tool: 'eraser', eraserOpacity: .75 })
    s.set({ tool: 'brush' })
    expect(useEditor.getState()).toMatchObject({ paintOpacity: .25, eraserOpacity: .75 })
  })
})
