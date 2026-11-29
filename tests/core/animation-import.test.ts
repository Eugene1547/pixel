import { describe, expect, it } from 'vitest'
import { createDocument, editablePixels } from '../../src/core/document'
import { importGrid, importAsepriteSheet, sheetFrameIndices, type SheetGrid } from '../../src/core/sheet-import'
import { decodeSequence, importSequence, sortSequence } from '../../src/core/sequence-import'
import { buildExport } from '../../src/core/export'
import { decodePNG, encodePNG } from '../../src/core/png'
import { deserializeProject, serializeProject } from '../../src/core/project'
import { importGodot } from '../../src/core/godot-import'
import type { ImageSource } from '../../src/shared/types'

const grid: SheetGrid = { width: 1, height: 1, offsetX: 0, offsetY: 0, padding: 0, count: 0, durationMs: 125 }
const source: ImageSource = { name: 'hero.png', width: 3, height: 2,
  pixels: new Uint8ClampedArray([1, 2, 3, 255, 4, 5, 6, 128, 7, 8, 9, 0, 10, 11, 12, 255, 13, 14, 15, 255, 16, 17, 18, 255]) }
const pixels = (doc: ReturnType<typeof createDocument>, index: number) => doc.contents[doc.cels[doc.frames[index].id][doc.layers[0].id]!]
const sequenceSettings = { name: 'hero', clipName: 'walk', durationMs: 100, align: 'center' as const }

describe('animation asset imports', () => {
  it('imports selected cells in sheet order and groups only selected members by source row', () => {
    const doc = importGrid(source, { ...grid, selectedIndices: [5, 1, 3], rowsAsClips: true, rowNames: { 0: 'idle', 1: 'walk' } })
    expect(doc.frames.map(frame => frame.durationMs)).toEqual([125, 125, 125])
    expect([pixels(doc, 0), pixels(doc, 1), pixels(doc, 2)]).toEqual([
      source.pixels.slice(4, 8), source.pixels.slice(12, 16), source.pixels.slice(20, 24)])
    expect(doc.clips.map(clip => [clip.name, clip.frameIds.length])).toEqual([['idle', 1], ['walk', 2]])
    expect(doc.clips[1].frameIds).toEqual(doc.frames.slice(1).map(frame => frame.id))
  })
  it('preserves transparent cells by default and skips them only when explicitly selected', () => {
    expect(importGrid(source, grid).frames).toHaveLength(6)
    expect(sheetFrameIndices(source, { ...grid, skipEmpty: true })).toEqual([0, 1, 3, 4, 5])
    const spaced = { name: 'spaced.png', width: 5, height: 3, pixels: new Uint8ClampedArray(5 * 3 * 4) }
    spaced.pixels.set([20, 30, 40, 127], (5 + 1) * 4); spaced.pixels.set([50, 60, 70, 255], (5 + 3) * 4)
    const doc = importGrid(spaced, { ...grid, padding: 1, offsetX: 1, offsetY: 1, count: 2 })
    expect(pixels(doc, 0)).toEqual(new Uint8ClampedArray([20, 30, 40, 127]))
    expect(pixels(doc, 1)).toEqual(new Uint8ClampedArray([50, 60, 70, 255]))
  })
  it('rejects empty or invalid selections, invalid dimensions, and duplicate row names', () => {
    for (const selectedIndices of [[], [1, 1], [6], [-1]]) expect(() => importGrid(source, { ...grid, selectedIndices })).toThrow()
    expect(() => importGrid(source, { ...grid, width: 0 })).toThrow()
    expect(() => importGrid(source, { ...grid, durationMs: NaN })).toThrow()
    expect(() => importGrid(source, { ...grid, rowsAsClips: true, rowNames: { 0: 'walk', 1: 'walk' } })).toThrow('重复')
  })
  it('sorts PNG filenames numerically and decodes exact RGBA without changing the input list', () => {
    const files = [10, 2, 1].map(n => ({ name: `walk_${n}.png`, path: '', bytes: encodePNG(source.pixels.slice(0, 4), 1, 1) }))
    expect(sortSequence(files).map(file => file.name)).toEqual(['walk_1.png', 'walk_2.png', 'walk_10.png'])
    expect(files[0].name).toBe('walk_10.png')
    expect(decodeSequence(files)[0].pixels).toEqual(source.pixels.slice(0, 4))
  })
  it('pads different source sizes at 1:1, supports bottom alignment, and creates editable independent frames', () => {
    const small = { name: 'walk_1.png', width: 1, height: 1, pixels: source.pixels.slice(4, 8) }
    const large = { name: 'walk_2.png', width: 3, height: 3, pixels: new Uint8ClampedArray(36) }
    const doc = importSequence([small, large], { ...sequenceSettings, align: 'bottom' })
    expect([doc.width, doc.height, doc.paletteConstraint]).toEqual([3, 3, false])
    expect(pixels(doc, 0).slice(28, 32)).toEqual(small.pixels)
    expect(pixels(doc, 0).filter((_, i) => i < 28 || i >= 32).every(value => value === 0)).toBe(true)
    expect(doc.clips[0].name).toBe('walk')
    editablePixels(doc, doc.frames[0].id, doc.layers[0].id).fill(42)
    expect(pixels(doc, 1).every(value => value === 0)).toBe(true)
    expect(small.pixels).toEqual(source.pixels.slice(4, 8))
  })
  it('rejects bad files, malformed sources, and an oversized padded sequence before creating its pixels', () => {
    expect(() => decodeSequence([{ name: 'broken.png', path: '', bytes: new Uint8Array([1, 2]) }])).toThrow('broken.png')
    expect(() => importSequence([], sequenceSettings)).toThrow()
    expect(() => importSequence([{ ...source, width: 1025 }], sequenceSettings)).toThrow()
    expect(() => importSequence([source], { ...sequenceSettings, durationMs: 0 })).toThrow()
    const huge = { name: 'big.png', width: 1024, height: 1024, pixels: new Uint8ClampedArray(1024 * 1024 * 4) }
    expect(() => importSequence(Array(65).fill(huge), sequenceSettings)).toThrow('预算')
  })
})

describe('asset origin persistence and export', () => {
  it('opens old projects and preserves fractional or off-canvas pivots in new projects', () => {
    const doc = createDocument(4, 4)
    expect(deserializeProject(serializeProject(doc)).pivot).toBeUndefined()
    doc.pivot = { x: 2.5, y: 5 }
    expect(deserializeProject(serializeProject(doc)).pivot).toEqual(doc.pivot)
    expect(() => serializeProject({ ...doc, pivot: { x: NaN, y: 1 } })).toThrow('基准点')
  })
  it('keeps Godot draw position through trim, scale, scene import, resource import, and JSON import', () => {
    const doc = createDocument(4, 4, 'hero'); doc.pivot = { x: 2, y: 4 }
    editablePixels(doc, doc.frames[0].id, doc.layers[0].id).set([200, 100, 30, 127], (1 * 4 + 1) * 4)
    const context = { frameId: doc.frames[0].id, selectedFrames: [doc.frames[0].id], clipId: null }
    const settings = { ...doc.exportSettings, mode: 'godot' as const, name: 'hero', trim: true, scale: 2 }
    const files = buildExport(doc, settings, context), file = (name: string) => files.find(f => f.name === name)!
    const resource = new TextDecoder().decode(file('hero.tres').bytes), scene = new TextDecoder().decode(file('hero.tscn').bytes)
    expect(scene).toContain('centered = false\noffset = Vector2(-2, -6)')
    expect(resource).toContain('metadata/pixel_workshop_pivot = Vector2(2, 6)')
    const bundle = { entry: 'hero.tscn', name: 'hero', sources: { 'hero.tres': resource, 'hero.tscn': scene },
      textures: { 'hero.png': file('hero.png').bytes },
      references: { 'hero.tres': { '1_texture': 'hero.png' }, 'hero.tscn': { '1_frames': 'hero.tres' } } }
    expect(importGodot(bundle).pivot).toEqual({ x: 2, y: 6 })
    expect(importGodot({ ...bundle, entry: 'hero.tres' }).pivot).toEqual({ x: 2, y: 6 })
    const jsonFiles = buildExport(doc, { ...settings, mode: 'sheet' }, context)
    const sheet = decodePNG(jsonFiles[0].bytes, 'hero.png'), json = JSON.parse(new TextDecoder().decode(jsonFiles[1].bytes))
    expect(importAsepriteSheet(sheet, json).pivot).toEqual({ x: 4, y: 8 })
  })
})
