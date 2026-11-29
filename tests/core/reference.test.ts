import { describe, expect, it } from 'vitest'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { createDocument, draftDocument, editablePixels } from '../../src/core/document'
import { serializeProject, deserializeProject } from '../../src/core/project'
import { buildExport } from '../../src/core/export'
import { compositeFrame } from '../../src/core/pixels'
import { encodePNG } from '../../src/core/png'
import { referencePreset, resizeReference, validateReferences } from '../../src/core/reference'
import type { ReferenceImage } from '../../src/shared/types'

const image = (): ReferenceImage => ({ id: 'ref-1', name: 'photo.png', bytes: encodePNG(new Uint8ClampedArray([123, 45, 67, 128, 2, 3, 4, 255]), 2, 1),
  mime: 'image/png', sourceWidth: 2, sourceHeight: 1, x: -3.5, y: 2.25, width: 15, height: 7.5, opacity: 0.5, visible: true, keepAspect: true })

describe('reference image project data', () => {
  it('embeds original bytes and display settings and remains compatible with older projects', () => {
    const doc = createDocument(4, 4)
    expect(deserializeProject(serializeProject(doc)).references).toBeUndefined()
    doc.references = [image(), { ...image(), id: 'ref-2', visible: false, keepAspect: false, opacity: 0 }]
    const bytes = serializeProject(doc), files = unzipSync(bytes)
    expect(files['references/ref-1.image']).toEqual(doc.references[0].bytes)
    expect(deserializeProject(bytes).references).toEqual(doc.references)
    const manifest = JSON.parse(new TextDecoder().decode(files['manifest.json']))
    expect(manifest.references[0]).not.toHaveProperty('bytes')
  })
  it('copies transforms independently while sharing immutable image bytes across edits', () => {
    const doc = createDocument(); doc.references = [image()]
    const draft = draftDocument(doc)
    draft.references![0].x = 99
    expect(doc.references[0].x).toBe(-3.5)
    expect(draft.references![0].bytes).toBe(doc.references[0].bytes)
  })
  it('excludes references from compositing and every export mode, across animation frames', () => {
    const doc = createDocument(4, 4, 'hero')
    editablePixels(doc, doc.frames[0].id, doc.layers[0].id).set([30, 60, 90, 255], 4)
    const context = { frameId: doc.frames[0].id, selectedFrames: [doc.frames[0].id], clipId: null }
    const before = compositeFrame(doc, context.frameId)
    const exports = (['png', 'sheet', 'sequence', 'godot'] as const).map(mode => buildExport(doc, { ...doc.exportSettings, mode }, context))
    doc.references = [{ ...image(), x: 0, y: 0, width: 4, height: 4, opacity: 1 }]
    expect(compositeFrame(doc, context.frameId)).toEqual(before)
    for (const [i, mode] of (['png', 'sheet', 'sequence', 'godot'] as const).entries()) expect(buildExport(doc, { ...doc.exportSettings, mode }, context)).toEqual(exports[i])
  })
  it('rejects missing image data, unsafe identifiers, invalid values and decode budgets', () => {
    for (const patch of [{ id: '../bad' }, { opacity: NaN }, { width: 0 }, { x: Infinity }, { sourceWidth: 8193 }, { bytes: new Uint8Array([1]) }])
      expect(() => validateReferences([{ ...image(), ...patch }])).toThrow()
    expect(() => validateReferences([image(), image()])).toThrow()
    expect(() => validateReferences([{ ...image(), sourceWidth: 8192, sourceHeight: 4096 }, { ...image(), id: 'other', sourceWidth: 8192, sourceHeight: 4096 }])).toThrow('预算')
    const doc = createDocument(); doc.references = [image()]
    const files = unzipSync(serializeProject(doc)); delete files['references/ref-1.image']
    expect(() => deserializeProject(zipSync(files))).toThrow('参考图')
    const raw = JSON.parse(new TextDecoder().decode(files['manifest.json'])); raw.references = {}
    files['manifest.json'] = strToU8(JSON.stringify(raw))
    expect(() => deserializeProject(zipSync(files))).toThrow('参考图结构')
  })
})

describe('reference display transforms', () => {
  it('centers, fits and restores source dimensions without changing original data', () => {
    const ref = image(), doc = createDocument(20, 20)
    expect(referencePreset(ref, doc, 'fit')).toEqual({ x: 0, y: 5, width: 20, height: 10 })
    expect(referencePreset(ref, doc, 'original')).toEqual({ x: 9, y: 9.5, width: 2, height: 1 })
    expect(referencePreset(ref, doc, 'center')).toEqual({ x: 2.5, y: 6.25, width: 15, height: 7.5 })
  })
  it('resizes from every corner with a fixed opposite corner, supports shrink and stretch', () => {
    const rect = { x: 10, y: 20, width: 20, height: 10 }
    expect(resizeReference(rect, 'se', { x: -10, y: 0 }, true)).toEqual({ x: 10, y: 20, width: 10, height: 5 })
    expect(resizeReference(rect, 'nw', { x: -10, y: -10 }, false)).toEqual({ x: 0, y: 10, width: 30, height: 20 })
    expect(resizeReference(rect, 'ne', { x: 10, y: -5 }, true)).toEqual({ x: 10, y: 15, width: 30, height: 15 })
    expect(resizeReference(rect, 'sw', { x: -10, y: 5 }, true)).toEqual({ x: 0, y: 20, width: 30, height: 15 })
    expect(resizeReference(rect, 'se', { x: -100, y: -100 }, true).height).toBeGreaterThanOrEqual(0.125)
  })
})
