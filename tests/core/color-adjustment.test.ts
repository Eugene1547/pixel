import { describe, expect, it } from 'vitest'
import { addFrame, addLayer, createDocument, editablePixels } from '../../src/core/document'
import { adjustColors, adjustmentDefaults, type ColorAdjustment } from '../../src/core/color-adjustment'
import { useEditor } from '../../src/renderer/src/store'

function sample(pixels = [255, 0, 0, 128]) {
  const doc = createDocument(pixels.length / 4, 1), frame = doc.frames[0].id, layer = doc.layers[0].id
  editablePixels(doc, frame, layer).set(pixels)
  return { doc, frame, layer, content: doc.cels[frame][layer]! }
}
function adjusted(settings: ColorAdjustment) {
  const { doc, frame, layer, content } = sample()
  return Array.from(adjustColors(doc, [frame], [layer], null, settings).doc.contents[content])
}
describe('color adjustment', () => {
  it('adjusts each parameter family and preserves alpha', () => {
    expect(adjusted({ mode: 'hsl', values: [120, 0, 0] })).toEqual([0, 255, 0, 128])
    expect(adjusted({ mode: 'hsl', values: [0, -100, 0] })).toEqual([128, 128, 128, 128])
    expect(adjusted({ mode: 'brightness', values: [100, 0] })).toEqual([255, 255, 255, 128])
    expect(adjusted({ mode: 'balance', values: [-100, 100, 0] })).toEqual([0, 255, 0, 128])
    expect(adjusted(adjustmentDefaults('invert'))).toEqual([0, 255, 255, 128])
    expect(adjusted(adjustmentDefaults('grayscale'))).toEqual([54, 54, 54, 128])
  })
  it('preserves mask holes, pixels outside the selection and hidden transparent RGB', () => {
    const { doc, frame, layer, content } = sample([20, 40, 60, 128, 70, 80, 90, 255, 3, 4, 5, 0, 100, 110, 120, 255])
    const result = adjustColors(doc, [frame], [layer], { x: 0, y: 0, width: 3, height: 1, mask: new Uint8Array([1, 0, 1]) }, adjustmentDefaults('invert'))
    expect(result.changedPixels).toBe(1)
    expect(Array.from(result.doc.contents[content])).toEqual([235, 215, 195, 128, 70, 80, 90, 255, 3, 4, 5, 0, 100, 110, 120, 255])
    expect(Array.from(doc.contents[content].slice(0, 4))).toEqual([20, 40, 60, 128])
  })
  it('detaches only changed references in scope, including hidden layers', () => {
    const { doc, frame, layer, content } = sample()
    const second = addFrame(doc, frame, 'link'), outside = addFrame(doc, second, 'link'), upper = addLayer(doc)
    doc.layers.find(l => l.id === upper)!.visible = false
    editablePixels(doc, second, upper).set([20, 40, 60, 255])
    const result = adjustColors(doc, [frame, second], [layer, upper], null, adjustmentDefaults('invert'))
    expect(result.doc.cels[frame][layer]).toBe(result.doc.cels[second][layer])
    expect(result.doc.cels[frame][layer]).not.toBe(content)
    expect(result.doc.cels[outside][layer]).toBe(content)
    expect(Array.from(result.doc.contents[content])).toEqual([255, 0, 0, 128])
    expect(Array.from(result.doc.contents[result.doc.cels[second][upper]!])).toEqual([235, 215, 195, 255])
  })
  it('keeps no-op content identity and makes applying the preview one undo step', () => {
    const { doc, frame, layer, content } = sample()
    addFrame(doc, frame, 'link')
    const noop = adjustColors(doc, [frame], [layer], null, adjustmentDefaults('hsl'))
    expect(noop.changedPixels).toBe(0); expect(noop.doc.cels[frame][layer]).toBe(content)
    expect(noop.doc.contents[content]).toBe(doc.contents[content])
    useEditor.getState().load(doc)
    const result = adjustColors(doc, [frame], [layer], null, adjustmentDefaults('invert'))
    useEditor.getState().transact('invert', draft => Object.assign(draft, result.doc))
    expect(useEditor.getState().history).toHaveLength(1)
    useEditor.getState().undo(); expect(useEditor.getState().doc).toBe(doc)
  })
  it('rejects invalid ranges and target locks without changing the source', () => {
    const { doc, frame, layer, content } = sample()
    expect(() => adjustColors(doc, [frame], [layer], null, { mode: 'hsl', values: [181, 0, 0] })).toThrow()
    expect(() => adjustColors(doc, [], [layer], null, adjustmentDefaults('invert'))).toThrow()
    doc.layers[0].locked = true
    expect(() => adjustColors(doc, [frame], [layer], null, adjustmentDefaults('invert'))).toThrow(/锁定/)
    expect(Array.from(doc.contents[content])).toEqual([255, 0, 0, 128])
  })
})
