import { describe, expect, it } from 'vitest'
import { addFrame, addLayer, createDocument, editablePixels } from '../../src/core/document'
import { createSelectionFloat, floatingPreview, resizeFloating, stretchRect, transformHit } from '../../src/core/selection-transform'
import { useEditor } from '../../src/renderer/src/store'

describe('selection stretching', () => {
  it('scales RGBA and selection holes from the original snapshot on every resize', () => {
    const doc = createDocument(4, 2), frame = doc.frames[0].id, layer = doc.layers[0].id
    editablePixels(doc, frame, layer).set([200, 10, 30, 128, 10, 200, 30, 255])
    const float = createSelectionFloat(doc, [frame], [layer], { x: 0, y: 0, width: 2, height: 1, mask: new Uint8Array([1, 0]) }, frame, layer)!
    const reduced = resizeFloating(float, { x: 0, y: 1, width: 1, height: 1 })
    const restored = resizeFloating(reduced, { x: 0, y: 1, width: 4, height: 1 })
    expect(Array.from(restored.pixels.slice(0, 8))).toEqual([200, 10, 30, 128, 200, 10, 30, 128])
    expect(Array.from(restored.mask!)).toEqual([1, 1, 0, 0])
    expect(doc.contents[doc.cels[frame][layer]!][7]).toBe(255)
  })
  it('keeps a stationary floating selection unchanged, including partial alpha', () => {
    const doc = createDocument(2, 1), frame = doc.frames[0].id, layer = doc.layers[0].id
    editablePixels(doc, frame, layer).set([100, 90, 80, 128])
    useEditor.getState().load(doc)
    useEditor.getState().set({ selection: { x: 0, y: 0, width: 1, height: 1 }, moveScope: 'cel', frameScope: 'current' })
    expect(useEditor.getState().beginTransform()).toBe(true)
    expect(floatingPreview(doc, useEditor.getState().floating!, frame, layer)[3]).toBe(128)
    useEditor.getState().confirmFloating()
    expect(useEditor.getState().doc).toBe(doc)
    expect(useEditor.getState().history).toHaveLength(0)
  })
  it('applies one transform to selected frames and all layers while preserving outside linked frames', () => {
    const doc = createDocument(4, 2), frame = doc.frames[0].id, layer = doc.layers[0].id
    editablePixels(doc, frame, layer).set([200, 10, 30, 255])
    const outside = addFrame(doc, frame, 'link'), second = addFrame(doc, outside, 'copy'), upper = addLayer(doc)
    editablePixels(doc, frame, upper).set([20, 40, 200, 128])
    editablePixels(doc, second, upper).set([20, 40, 200, 128])
    useEditor.getState().load(doc)
    useEditor.getState().set({ selection: { x: 0, y: 0, width: 1, height: 1 }, selectedFrames: [frame, second], moveScope: 'frame', frameScope: 'selected' })
    expect(useEditor.getState().resizeFloating({ x: 1, y: 0, width: 2, height: 2 })).toBe(true)
    expect(useEditor.getState().doc).toBe(doc)
    useEditor.getState().confirmFloating()
    const result = useEditor.getState().doc
    for (const fid of [frame, second]) for (const lid of [layer, upper]) {
      const pixels = result.contents[result.cels[fid][lid]!]
      expect(pixels[3]).toBe(0); expect(pixels[7]).toBe(lid === layer ? 255 : 128); expect(pixels[27]).toBe(lid === layer ? 255 : 128)
    }
    expect(result.contents[result.cels[outside][layer]!][3]).toBe(255)
    expect(useEditor.getState().history).toHaveLength(1)
    useEditor.getState().undo(); expect(useEditor.getState().doc).toBe(doc)
  })
  it('rejects locks and invalid dimensions without changing the document', () => {
    const doc = createDocument(2, 1), frame = doc.frames[0].id, layer = doc.layers[0].id
    editablePixels(doc, frame, layer).set([200, 10, 30, 255])
    doc.layers[0].locked = true
    expect(() => createSelectionFloat(doc, [frame], [layer], { x: 0, y: 0, width: 1, height: 1 }, frame, layer)).toThrow(/锁定/)
    doc.layers[0].locked = false
    const float = createSelectionFloat(doc, [frame], [layer], { x: 0, y: 0, width: 1, height: 1 }, frame, layer)!
    expect(() => resizeFloating(float, { x: 0, y: 0, width: 0, height: 1 })).toThrow()
  })
  it('anchors the opposite edge and switches between proportional and independent stretching', () => {
    const rect = { x: 10, y: 10, width: 4, height: 2 }
    expect(stretchRect(rect, 'w', { x: -2, y: 0 }, false)).toEqual({ x: 8, y: 10, width: 6, height: 2 })
    expect(stretchRect(rect, 'se', { x: 4, y: 0 }, true)).toEqual({ x: 10, y: 10, width: 8, height: 4 })
    expect(transformHit(rect, { x: 14, y: 11 }, .1)).toBe('e')
  })
})
