import { describe, expect, it } from 'vitest'
import { addFrame, createDocument, draftDocument, editablePixels } from '../../src/core/document'
import { addImageLayer, createImageDocument } from '../../src/core/image-import'

const source = { name: 'sprite.png', width: 2, height: 1, pixels: new Uint8ClampedArray([201, 22, 30, 255, 10, 100, 223, 127]) }

describe('original image import', () => {
  it('preserves exact dimensions, RGBA and independent pixel storage', () => {
    const doc = createImageDocument(source)
    expect([doc.name, doc.width, doc.height, doc.paletteConstraint]).toEqual(['sprite', 2, 1, false])
    const pixels = Object.values(doc.contents)[0]
    expect(pixels).toEqual(source.pixels)
    expect(pixels).not.toBe(source.pixels)
  })
  it('centers a new layer at 1:1 while keeping existing frames, pixels and palette intact', () => {
    const before = createDocument(4, 3), frame = before.frames[0].id, layer = before.layers[0].id
    editablePixels(before, frame, layer).set([3, 4, 5, 255])
    const next = addFrame(before, frame, 'link'), doc = draftDocument(before)
    const imported = addImageLayer(doc, frame, source)
    expect(doc.contents[doc.cels[frame][imported]!].slice(20, 28)).toEqual(source.pixels)
    expect(doc.cels[next][imported]).toBeNull()
    expect(doc.contents[doc.cels[frame][layer]!]).toBe(before.contents[before.cels[frame][layer]!])
    expect(doc.palette).toEqual(before.palette)
    expect(doc.frames).toEqual(before.frames)
    expect(before.layers).toHaveLength(1)
  })
  it('clips without resampling and rejects oversized or malformed source data', () => {
    const doc = createDocument(1, 1), imported = addImageLayer(doc, doc.frames[0].id, source)
    expect(doc.contents[doc.cels[doc.frames[0].id][imported]!]).toEqual(source.pixels.slice(0, 4))
    expect(() => createImageDocument({ ...source, width: 1025 })).toThrow('1–1024')
    expect(() => createImageDocument({ ...source, pixels: source.pixels.slice(0, 4) })).toThrow('尺寸不匹配')
  })
})
