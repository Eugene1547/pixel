import { describe, expect, it } from 'vitest'
import { applyPalette, documentPalette, normalizePalette, paletteFromSlots, parsePaletteImport, resizePaletteSlots, samePaletteData, validatePaletteLibrary } from '../../src/shared/palette-library'
import { createDocument } from '../../src/core/document'
import { deserializeProject, serializeProject } from '../../src/core/project'
import { documentsEqual } from '../../src/core/document-equality'
import { useEditor } from '../../src/renderer/src/store'

describe('palette slots and persistence', () => {
  it('roundtrips a completely blank palette without creating drawable placeholder colors', () => {
    const doc = createDocument()
    doc.paletteConstraint = true
    applyPalette(doc, paletteFromSlots(Array(16).fill(null)))
    const loaded = deserializeProject(serializeProject(doc))
    expect(loaded.palette).toEqual([]); expect(loaded.paletteSlots).toEqual(Array(16).fill(null))
    expect(loaded.paletteConstraint).toBe(false)
    const library = validatePaletteLibrary({ version: 1, palettes: [{ id: 'blank', name: 'Blank', ...documentPalette(doc) }] })
    expect(library.palettes[0].slots).toHaveLength(16); expect(library.palettes[0].colors).toEqual([])
  })
  it('keeps slot order, holes and alpha through JSON and project persistence', () => {
    const data = paletteFromSlots([null, '#ABCDEFff', '#ff000080', null, '#abcdef'])
    expect(data.colors).toEqual(['#abcdef', '#ff000080'])
    const parsed = parsePaletteImport(new TextEncoder().encode(JSON.stringify({ name: 'Slots', ...data })), 'fallback')[0]
    expect(parsed.slots).toEqual([null, '#abcdef', '#ff000080', null, '#abcdef'])
    const doc = createDocument(); applyPalette(doc, parsed)
    expect(deserializeProject(serializeProject(doc)).paletteSlots).toEqual(parsed.slots)
  })
  it('accepts existing HEX arrays and libraries while rejecting inconsistent slot metadata', () => {
    expect(parsePaletteImport(new TextEncoder().encode('["#ABCDEF", "#000000"]'), 'Old')[0].colors).toEqual(['#abcdef', '#000000'])
    expect(normalizePalette({ colors: ['#ffffff'] })).toEqual({ colors: ['#ffffff'] })
    expect(() => normalizePalette({ colors: ['#ffffff'], slots: [null] })).toThrow(/不一致/)
    expect(() => normalizePalette({ colors: [], slots: [] })).toThrow()
    expect(() => normalizePalette({ colors: [] })).toThrow()
  })
  it('adds empty slots and requires explicit occupied removal when shrinking', () => {
    const slots = ['#000000', null, '#ffffff', null]
    expect(resizePaletteSlots(slots, 6)).toEqual([...slots, null, null])
    expect(resizePaletteSlots(slots, 2)).toEqual(['#000000', '#ffffff'])
    expect(() => resizePaletteSlots(slots, 1)).toThrow(/勾选/)
    expect(resizePaletteSlots(slots, 1, [0])).toEqual(['#ffffff'])
    expect(() => resizePaletteSlots(slots, 0)).toThrow()
  })
  it('treats a capacity change as a single undoable project edit', () => {
    const doc = createDocument()
    useEditor.getState().load(doc)
    useEditor.getState().transact('slots', draft => applyPalette(draft, paletteFromSlots([...doc.palette, null])))
    expect(useEditor.getState().history).toHaveLength(1)
    expect(documentsEqual(useEditor.getState().doc, doc)).toBe(false)
    expect(samePaletteData(documentPalette(doc), documentPalette(useEditor.getState().doc))).toBe(false)
    useEditor.getState().undo(); expect(documentsEqual(useEditor.getState().doc, doc)).toBe(true)
  })
})
