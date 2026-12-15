import { randomFillSync } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { addFrame, createDocument, draftDocument, editablePixels } from '../../src/core/document'
import { deserializeProject, serializeProject } from '../../src/core/project'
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
  it('round-trips a large original whose saved PNG exceeds the former per-entry size limit', () => {
    const width = 4200, height = 1025
    const pixels = randomFillSync(new Uint8ClampedArray(width * height * 4))
    const doc = createImageDocument({ width, height, pixels, name: 'large.png' })
    const bytes = serializeProject(doc)
    expect(bytes.length).toBeGreaterThan(16 * 1024 * 1024)
    const reopened = deserializeProject(bytes)
    expect([reopened.width, reopened.height]).toEqual([width, height])
    expect(Buffer.compare(Buffer.from(Object.values(reopened.contents)[0].buffer), Buffer.from(pixels.buffer))).toBe(0)
  }, 15000)
  it('clips without resampling and rejects oversized or malformed source data', () => {
    const doc = createDocument(1, 1), imported = addImageLayer(doc, doc.frames[0].id, source)
    expect(doc.contents[doc.cels[doc.frames[0].id][imported]!]).toEqual(source.pixels.slice(0, 4))
    expect(() => createImageDocument({ ...source, width: 16385 })).toThrow('1–16384')
    expect(() => createDocument(8192, 8192)).toThrow('总像素')
    expect(() => createImageDocument({ ...source, pixels: source.pixels.slice(0, 4) })).toThrow('尺寸不匹配')
  })
})
