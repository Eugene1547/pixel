import { beforeEach, describe, expect, it } from 'vitest'
import { colorSelection, flipSelection, moveSelection, selected, selectionCount } from '../../src/core/selection'
import { cropPixels, flipPixels, floodFill, paintPath, translatePixels } from '../../src/core/pixels'
import { createDocument, editablePixels } from '../../src/core/document'
import { useEditor } from '../../src/renderer/src/store'

const red = [200, 20, 30, 255], blue = [20, 30, 200, 255]
function fixture() {
  // Red ring with a blue hole, one disconnected red pixel and one near-red pixel.
  const pixels = new Uint8ClampedArray(7 * 5 * 4)
  for (const [x, y] of [[1, 1], [2, 1], [3, 1], [1, 2], [3, 2], [1, 3], [2, 3], [3, 3], [5, 1]]) pixels.set(red, (y * 7 + x) * 4)
  pixels.set(blue, (2 * 7 + 2) * 4)
  pixels.set([205, 20, 30, 255], (1 * 7 + 4) * 4)
  return pixels
}
const pixel = (p: Uint8ClampedArray, x: number, y: number, width = 7) => Array.from(p.slice((y * width + x) * 4, (y * width + x + 1) * 4))

describe('magic selection geometry and editing', () => {
  it('uses four-connected colors and preserves holes and disconnected islands', () => {
    const p = fixture(), region = colorSelection(p, 7, 5, { x: 1, y: 1 })
    expect(selectionCount(region)).toBe(8)
    expect(region).toMatchObject({ x: 1, y: 1, width: 3, height: 3 })
    expect(selected(region, 2, 2)).toBe(false)
    expect(selected(region, 5, 1)).toBe(false)
    const diagonal = new Uint8ClampedArray([...red, ...blue, ...blue, ...red])
    expect(selectionCount(colorSelection(diagonal, 2, 2, { x: 0, y: 0 }))).toBe(1)
    expect(selectionCount(colorSelection(p, 7, 5, { x: 1, y: 1 }, 0, false))).toBe(9)
  })
  it('tolerance compares to the clicked color rather than growing across a color ramp', () => {
    const p = new Uint8ClampedArray([200, 0, 0, 255, 205, 0, 0, 255, 210, 0, 0, 255])
    expect(selectionCount(colorSelection(p, 3, 1, { x: 0, y: 0 }, 5))).toBe(2)
    expect(selectionCount(colorSelection(fixture(), 7, 5, { x: 1, y: 1 }, 5))).toBe(10)
  })
  it('ignores invisible RGB while retaining alpha differences and invalid clicks select nothing', () => {
    const p = new Uint8ClampedArray([255, 30, 40, 0, 20, 200, 10, 0, 0, 0, 0, 1])
    expect(selectionCount(colorSelection(p, 3, 1, { x: 0, y: 0 }))).toBe(2)
    expect(selectionCount(colorSelection(p, 3, 1, { x: 0, y: 0 }, 1))).toBe(3)
    const invalid = colorSelection(p, 3, 1, { x: -1, y: 0 })
    expect(selected(invalid, 0, 0)).toBe(false)
  })
  it('brush, fill and copy preserve unselected holes', () => {
    const p = fixture(), selection = colorSelection(p, 7, 5, { x: 1, y: 1 })
    const painted = paintPath(p, 7, 5, [{ x: 2, y: 2 }], { color: [0, 255, 0, 255], size: 5, selection })
    expect(pixel(painted, 2, 2)).toEqual(blue)
    expect(pixel(painted, 5, 1)).toEqual(red)
    const filled = floodFill(p, 7, 5, { x: 1, y: 1 }, { color: [0, 255, 0, 255], size: 1, selection })
    expect(pixel(filled, 2, 2)).toEqual(blue)
    expect(pixel(filled, 1, 1)).toEqual([0, 255, 0, 255])
    expect(pixel(cropPixels(p, 7, selection), 1, 1, 3)).toEqual([0, 0, 0, 0])
  })
  it('moves and wraps selected pixels and their mask together', () => {
    const p = fixture(), selection = colorSelection(p, 7, 5, { x: 1, y: 1 })
    const moved = translatePixels(p, 7, 5, 1, 0, false, selection)
    expect(pixel(moved, 2, 2)).toEqual(red)
    expect(pixel(moved, 1, 2)).toEqual([0, 0, 0, 0])
    expect(pixel(moved, 3, 2)).toEqual([0, 0, 0, 0])
    const clipped = moveSelection(selection, 7, 5, -3, 0)
    expect(selectionCount(clipped)).toBe(3)
    const wrapped = moveSelection(selection, 7, 5, 5, 0, true)
    expect(selectionCount(wrapped)).toBe(8)
    expect(selected(wrapped, 6, 1)).toBe(true)
    expect(selected(wrapped, 0, 2)).toBe(false)
  })
  it('flips asymmetric masks without flipping unselected pixels', () => {
    const p = new Uint8ClampedArray([...red, ...blue, ...red, ...blue])
    const selection = { x: 0, y: 0, width: 4, height: 1, mask: new Uint8Array([1, 0, 1, 0]) }
    expect(Array.from(flipPixels(p, 4, 1, 'x', selection))).toEqual([0, 0, 0, 0, ...red, 0, 0, 0, 0, ...red])
    expect(Array.from(flipSelection(selection, 'x').mask!)).toEqual([0, 1, 0, 1])
    const hole = { x: 0, y: 0, width: 5, height: 1, mask: new Uint8Array([1, 0, 1, 0, 1]) }
    const five = new Uint8ClampedArray([...red, ...blue, ...red, ...blue, ...red])
    expect(pixel(flipPixels(five, 5, 1, 'x', hole), 1, 0, 5)).toEqual(blue)
  })
})
describe('magic selection store actions', () => {
  beforeEach(() => {
    const doc = createDocument(7, 5); doc.paletteConstraint = false
    editablePixels(doc, doc.frames[0].id, doc.layers[0].id).set(fixture())
    useEditor.getState().load(doc)
    useEditor.getState().set({ wandTolerance: 0, wandContiguous: true, wandSampleLayer: true, moveScope: 'cel', frameScope: 'current', wrap: false })
  })
  it('updates modes immediately, copies only the mask, and cuts with reversible pixel history', () => {
    const s = useEditor.getState()
    s.selectColor({ x: 1, y: 1 })
    expect(selectionCount(useEditor.getState().selection!)).toBe(8)
    s.set({ wandContiguous: false })
    expect(selectionCount(useEditor.getState().selection!)).toBe(9)
    s.set({ wandTolerance: 5 })
    expect(selectionCount(useEditor.getState().selection!)).toBe(10)
    s.set({ wandTolerance: 0, wandContiguous: true })
    expect(pixel(s.copyPixels()!.pixels, 1, 1, 3)).toEqual([0, 0, 0, 0])
    const original = useEditor.getState().doc
    s.copyPixels(true)
    const getPixels = () => { const state = useEditor.getState(); return state.doc.contents[state.doc.cels[state.frameId][state.layerId]!] }
    expect(pixel(getPixels(), 2, 2)).toEqual(blue)
    expect(pixel(getPixels(), 5, 1)).toEqual(red)
    expect(pixel(getPixels(), 1, 1)).toEqual([0, 0, 0, 0])
    s.undo(); expect(useEditor.getState().doc).toBe(original)
    s.redo(); expect(pixel(getPixels(), 2, 2)).toEqual(blue)
  })
  it('moving floating contents keeps the source hole intact and returns a masked selection', () => {
    const s = useEditor.getState(); s.selectColor({ x: 1, y: 1 })
    const selection = useEditor.getState().selection!, copy = s.copyPixels()!
    s.set({ floating: { ...copy, x: 1, y: 1, mask: selection.mask, cut: true, sourceRect: selection } })
    s.nudge(2, 0); s.confirmFloating()
    const state = useEditor.getState(), p = state.doc.contents[state.doc.cels[state.frameId][state.layerId]!]
    expect(pixel(p, 2, 2)).toEqual(blue)
    expect(pixel(p, 1, 1)).toEqual([0, 0, 0, 0])
    expect(pixel(p, 5, 3)).toEqual(red)
    expect(selected(state.selection, 4, 2)).toBe(false)
  })
})
