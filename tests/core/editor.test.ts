import { describe, expect, it } from 'vitest'
import { encode } from 'fast-png'
import { strFromU8, strToU8, zipSync } from 'fflate'
import { addFrame, createDocument, detachPartialLinks, draftDocument, editablePixels, newClip } from '../../src/core/document'
import { frameAtTime, frameSequence } from '../../src/core/animation'
import { compositeFrame, linePoints, paintPath, perfectPath, translatePixels } from '../../src/core/pixels'
import { deserializeProject, serializeProject } from '../../src/core/project'
import { buildExport } from '../../src/core/export'
import { decodePNG } from '../../src/core/png'
import { convertImage } from '../../src/core/conversion'
import { importAsepriteSheet, importGrid } from '../../src/core/sheet-import'

describe('pixel drawing', () => {
  it('removes a redundant corner and restores the existing pixel under it', () => {
    const original = new Uint8ClampedArray(4 * 4 * 4)
    original.set([20, 40, 60, 255], (1 * 4 + 0) * 4)
    const path = perfectPath([{ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }])
    const result = paintPath(original, 4, 4, path, { color: [255, 0, 0, 255], size: 1 })
    expect(path).toEqual([{ x: 0, y: 0 }, { x: 1, y: 1 }])
    expect(Array.from(result.slice(16, 20))).toEqual([20, 40, 60, 255])
    expect(Array.from(original.slice(0, 4))).toEqual([0, 0, 0, 0])
  })
  it('interpolates fast strokes without skipping pixels and respects selection', () => {
    const points = linePoints({ x: 0, y: 0 }, { x: 15, y: 0 })
    const result = paintPath(new Uint8ClampedArray(16 * 4), 16, 1, points, {
      color: [255, 0, 0, 255], size: 1, selection: { x: 3, y: 0, width: 5, height: 1 }
    })
    expect(points.length).toBe(16)
    expect(Array.from(result).filter((v, i) => i % 4 === 3 && v === 255).length).toBe(5)
  })
  it('moves precisely with clipping or wraparound', () => {
    const source = new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255])
    expect(Array.from(translatePixels(source, 2, 1, 1, 0, false))).toEqual([0, 0, 0, 0, 255, 0, 0, 255])
    expect(Array.from(translatePixels(source, 2, 1, 1, 0, true))).toEqual([0, 255, 0, 255, 255, 0, 0, 255])
  })
})
describe('animation and shared contents', () => {
  it('copies independently, links explicitly, and detaches only the selected group', () => {
    const doc = createDocument(2, 2), first = doc.frames[0].id, layer = doc.layers[0].id
    editablePixels(doc, first, layer).set([255, 0, 0, 255])
    const copied = addFrame(doc, first, 'copy'), linked = addFrame(doc, copied, 'link')
    expect(doc.cels[first][layer]).not.toBe(doc.cels[copied][layer])
    expect(doc.cels[copied][layer]).toBe(doc.cels[linked][layer])
    detachPartialLinks(doc, [linked], [layer])
    editablePixels(doc, linked, layer).set([0, 255, 0, 255])
    expect(Array.from(compositeFrame(doc, copied).slice(0, 4))).toEqual([255, 0, 0, 255])
    expect(Array.from(compositeFrame(doc, linked).slice(0, 4))).toEqual([0, 255, 0, 255])
  })
  it('keeps earlier immutable document snapshots intact', () => {
    const doc = createDocument(1, 1), frame = doc.frames[0].id, layer = doc.layers[0].id
    editablePixels(doc, frame, layer).set([255, 0, 0, 255])
    const draft = draftDocument(doc)
    editablePixels(draft, frame, layer).set([0, 0, 255, 255])
    expect(Array.from(compositeFrame(doc, frame))).toEqual([255, 0, 0, 255])
  })
  it('does not double pingpong endpoints and handles one/two frames', () => {
    expect(frameSequence(['0', '1', '2', '3'], 'pingpong', true)).toEqual(['0', '1', '2', '3', '2', '1'])
    expect(frameSequence(['0', '1', '2', '3'], 'pingpong', false)).toEqual(['0', '1', '2', '3', '2', '1', '0'])
    expect(frameSequence(['0'], 'pingpong', true)).toEqual(['0'])
    expect(frameSequence(['0', '1'], 'pingpong', true)).toEqual(['0', '1'])
  })
  it('uses absolute elapsed time for nonuniform durations and finite playback', () => {
    const sequence = [{ frameId: 'a', durationMs: 100 }, { frameId: 'b', durationMs: 150 }]
    expect(frameAtTime(sequence, 120, true)?.frameId).toBe('b')
    expect(frameAtTime(sequence, 260, true)?.frameId).toBe('a')
    expect(frameAtTime(sequence, 300, false)).toEqual({ frameId: 'b', finished: true })
  })
})
describe('persistence and PNG import', () => {
  it('roundtrips layers, pixels, empty frames, shared cel identity and animation settings', () => {
    const doc = createDocument(3, 2), first = doc.frames[0].id, layer = doc.layers[0].id
    editablePixels(doc, first, layer).set([12, 34, 56, 128])
    const second = addFrame(doc, first, 'link'), blank = addFrame(doc, second, 'blank')
    doc.frames[1].durationMs = 150
    const clip = newClip(doc, [first, second, blank]); clip.name = 'walk'; clip.direction = 'pingpong'; clip.speedMultiplier = 2
    const restored = deserializeProject(serializeProject(doc))
    expect(restored).toEqual(doc)
    expect(restored.cels[first][layer]).toBe(restored.cels[second][layer])
    expect(restored.cels[blank][layer]).toBeNull()
  })
  it('rejects invalid container paths before extracting', () => {
    const bytes = zipSync({ '../escape.png': strToU8('invalid') })
    expect(() => deserializeProject(bytes)).toThrow('无效路径')
  })
  it('decodes indexed PNG colors rather than treating indices as grayscale', () => {
    const bytes = encode({ width: 2, height: 1, channels: 1, depth: 8, data: new Uint8Array([0, 1]), palette: [[255, 0, 0, 128], [0, 255, 0, 255]] })
    expect(Array.from(decodePNG(bytes).pixels)).toEqual([255, 0, 0, 128, 0, 255, 0, 255])
  })
})
describe('image conversion and sheet interoperability', () => {
  it('preserves sampled source colors or restricts RGB to the selected palette', () => {
    const source = { name: 'source', width: 2, height: 1, pixels: new Uint8ClampedArray([201, 22, 30, 255, 10, 100, 223, 127]) }
    const settings = { width: 2, height: 1, fit: 'contain' as const, zoom: 1, offsetX: 0, offsetY: 0, sampling: 'nearest' as const,
      colorMode: 'original' as const, colorCount: 2, palette: ['#ff0000', '#0000ff'], dither: false, hardAlpha: false, alphaThreshold: 128 }
    expect(convertImage(source, settings).pixels).toEqual(source.pixels)
    expect(Array.from(convertImage(source, { ...settings, colorMode: 'palette' }).pixels)).toEqual([255, 0, 0, 255, 0, 0, 255, 127])
  })
  it('splits a regular sheet and restores trimmed cels to consistent original bounds', () => {
    const source = { name: 'sheet.png', width: 2, height: 1, pixels: new Uint8ClampedArray([255, 0, 0, 255, 0, 255, 0, 255]) }
    const grid = importGrid(source, { width: 1, height: 1, padding: 0, offsetX: 0, offsetY: 0, count: 0, durationMs: 100 })
    expect(grid.frames).toHaveLength(2)
    const doc = importAsepriteSheet(source, { frames: [{ frame: { x: 1, y: 0, w: 1, h: 1 }, sourceSize: { w: 3, h: 2 },
      spriteSourceSize: { x: 1, y: 1 }, duration: 150 }], meta: { frameTags: [{ name: 'idle', from: 0, to: 0 }] } })
    expect(Array.from(compositeFrame(doc, doc.frames[0].id).slice(16, 20))).toEqual([0, 255, 0, 255])
    expect(doc.frames[0].durationMs).toBe(150)
  })
})
describe('Godot export', () => {
  it('writes native frame regions, durations and loops while retaining blank frames', () => {
    const doc = createDocument(2, 2), first = doc.frames[0].id, layer = doc.layers[0].id
    editablePixels(doc, first, layer).set([255, 0, 0, 255])
    const second = addFrame(doc, first, 'copy'), blank = addFrame(doc, second, 'blank')
    doc.frames[1].durationMs = 150
    const clip = newClip(doc, [first, second, blank]); clip.name = 'walk'; clip.direction = 'pingpong'
    const settings = { ...doc.exportSettings, mode: 'godot' as const, name: 'player', columns: 3, padding: 1 }
    const files = buildExport(doc, settings, { frameId: first, selectedFrames: [first], clipId: clip.id, resourcePrefix: 'res://assets/角色/' })
    expect(files.map(f => f.name)).toEqual(['player.png', 'player.tres', 'player.tscn'])
    const png = decodePNG(files[0].bytes), resource = strFromU8(files[1].bytes), scene = strFromU8(files[2].bytes)
    expect([png.width, png.height]).toEqual([10, 4])
    expect(resource).toContain('"duration": 1.5')
    expect(resource).toContain('"name": &"walk"')
    expect(resource).toContain('region = Rect2(7, 1, 2, 2)')
    expect(resource).toContain('"loop": true')
    expect(resource.match(/"duration"/g)).toHaveLength(4)
    expect(scene).toContain('texture_filter = 1')
    expect(scene).toContain('res://assets/角色/player.tres')
  })
})
