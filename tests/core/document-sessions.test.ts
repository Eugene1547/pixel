import { beforeEach, describe, expect, it } from 'vitest'
import { addFrame, addLayer, createDocument, draftDocument, editablePixels } from '../../src/core/document'
import { compositeFrame } from '../../src/core/pixels'
import { documentsEqual } from '../../src/core/document-equality'
import { editorSessions, sessionDirty, useEditor } from '../../src/renderer/src/store'

beforeEach(() => useEditor.getState().initialize(createDocument(2, 1, 'First')))
const current = () => useEditor.getState()
const paint = (r = 100) => current().transact('paint', doc => editablePixels(doc, current().frameId, current().layerId).set([r, 20, 30, 128]))

describe('persistent changes', () => {
  it('keeps selection, viewing and repeated metadata assignments clean with no undo entries', () => {
    current().set({ zoom: 7, pan: { x: 10, y: 20 }, grid: false, selectedFrames: [], timeline: true })
    current().transact('same name', doc => { doc.layers[0].name = doc.layers[0].name })
    current().nudge(1, 0)
    current().deletePixels()
    expect(sessionDirty(current())).toBe(false)
    expect(current().history).toHaveLength(0)
  })
  it('returns to clean on undo or an identical persistent snapshot', () => {
    paint()
    const saved = current().doc
    current().markSaved(current().activeSessionId, saved, '/saved.pxdoc')
    paint(200)
    expect(sessionDirty(current())).toBe(true)
    current().undo()
    expect(sessionDirty(current())).toBe(false)
    current().redo()
    expect(sessionDirty(current())).toBe(true)
    paint(100)
    expect(current().doc).not.toBe(saved)
    expect(sessionDirty(current())).toBe(false)
  })
  it('compares alpha, hidden RGB and persistent settings, preserving linked cel identities', () => {
    paint()
    const original = current().doc, copy = draftDocument(original)
    expect(documentsEqual(original, copy)).toBe(true)
    const changed = draftDocument(copy)
    editablePixels(changed, current().frameId, current().layerId)[3] = 0
    expect(documentsEqual(original, changed)).toBe(false)
    const hiddenRGB = draftDocument(changed)
    editablePixels(hiddenRGB, current().frameId, current().layerId)[0] = 45
    expect(documentsEqual(changed, hiddenRGB)).toBe(false)
    const settings = draftDocument(original); settings.exportSettings.scale = 2
    expect(documentsEqual(original, settings)).toBe(false)
  })
})
describe('independent sessions', () => {
  it('retains history, future, selection, frames and view when opening and switching', () => {
    const first = current().activeSessionId
    paint(); paint(200); current().undo()
    const history = current().history, future = current().future
    current().set({ zoom: 7, pan: { x: 4, y: 8 }, selection: { x: 1, y: 0, width: 1, height: 1 }, viewReady: true })
    current().load(createDocument(3, 2, 'Second'), '/second.pxdoc')
    const second = current().activeSessionId
    expect(current().history).toHaveLength(0)
    expect(sessionDirty(current())).toBe(false)
    current().activateSession(first)
    expect(current().history).toBe(history); expect(current().future).toBe(future)
    expect(current().zoom).toBe(7); expect(current().pan).toEqual({ x: 4, y: 8 }); expect(current().selection?.x).toBe(1)
    expect(current().viewReady).toBe(true)
    current().activateSession(second)
    expect(current().doc.width).toBe(3); expect(current().selection).toBeNull()
  })
  it('selects an open path without losing its edits or adding a duplicate', () => {
    current().load(createDocument(2, 1, 'Open'), '/same.pxdoc')
    paint(); const edited = current().doc, sessionId = current().activeSessionId
    current().activateSession(current().sessions[0].sessionId)
    current().load(createDocument(2, 1, 'Replacement'), '/same.pxdoc')
    expect(current().activeSessionId).toBe(sessionId); expect(current().doc).toBe(edited)
    expect(current().sessions).toHaveLength(2)
  })
  it('targets delayed save completion to its originating tab and preserves edits after the snapshot', () => {
    const first = current().activeSessionId
    paint(); const snapshot = current().doc
    paint(200); current().load(createDocument(2, 1, 'Second'))
    const second = current().activeSessionId, secondDoc = current().doc
    current().markSaved(first, snapshot, '/first.pxdoc')
    expect(current().doc).toBe(secondDoc); expect(current().path).toBeNull()
    const saved = editorSessions(current()).find(session => session.sessionId === first)!
    expect(saved.path).toBe('/first.pxdoc'); expect(sessionDirty(saved)).toBe(true)
    current().activateSession(first); current().undo()
    expect(sessionDirty(current())).toBe(false)
    current().closeSession(first)
    expect(current().activeSessionId).toBe(second)
    current().closeSession(second)
    expect(current().sessions).toHaveLength(1); expect(sessionDirty(current())).toBe(false)
  })
})
describe('layer ordering and bidirectional merging', () => {
  function layered() {
    const doc = createDocument(1, 1), lower = doc.layers[0].id, upper = addLayer(doc, 'Upper'), first = doc.frames[0].id
    editablePixels(doc, first, lower).set([120, 40, 60, 150])
    editablePixels(doc, first, upper).set([20, 100, 80, 100])
    addFrame(doc, first, 'link')
    return { doc, lower, upper }
  }
  for (const direction of ['up', 'down'] as const) {
    it(`merges ${direction} with the same stacking and alpha on every frame, and one undo`, () => {
      const { doc, lower, upper } = layered(), before = doc.frames.map(frame => compositeFrame(doc, frame.id))
      current().initialize(doc); current().set({ layerId: direction === 'up' ? lower : upper })
      current().mergeLayer(direction)
      expect(current().layerId).toBe(direction === 'up' ? upper : lower)
      expect(current().doc.layers).toHaveLength(1); expect(current().history).toHaveLength(1)
      current().doc.frames.forEach((frame, index) => expect(compositeFrame(current().doc, frame.id)).toEqual(before[index]))
      const rows = Object.values(current().doc.cels)
      expect(rows[0][current().layerId]).toBe(rows[1][current().layerId])
      current().undo(); expect(current().doc).toBe(doc); expect(sessionDirty(current())).toBe(false)
    })
  }
  it('rejects locked participants and keeps the visible composite of hidden layers', () => {
    const { doc, lower, upper } = layered()
    doc.layers[1].locked = true; current().initialize(doc); current().set({ layerId: lower }); current().mergeLayer('up')
    expect(current().doc).toBe(doc); expect(current().history).toHaveLength(0)
    const hidden = draftDocument(doc); hidden.layers[1].locked = false; hidden.layers[0].visible = false
    const composite = compositeFrame(hidden, hidden.frames[0].id)
    current().initialize(hidden); current().set({ layerId: upper }); current().mergeLayer('down')
    expect(compositeFrame(current().doc, current().frameId)).toEqual(composite)
    expect(current().doc.layers[0].visible).toBe(true)
  })
  it('reorders above and below with unchanged cel data, ignores boundary no-ops and undoes once', () => {
    const { doc, lower, upper } = layered(); const top = addLayer(doc, 'Top')
    current().initialize(doc); current().reorderLayer(lower, top, 'above')
    expect(current().doc.layers.map(layer => layer.id)).toEqual([upper, top, lower])
    expect(current().doc.cels).toEqual(doc.cels); expect(current().history).toHaveLength(1)
    current().undo(); expect(current().doc).toBe(doc)
    current().set({ layerId: top }); current().moveLayer('up')
    current().reorderLayer(top, top); expect(current().history).toHaveLength(0)
    current().reorderLayer(top, lower, 'below')
    expect(current().doc.layers.map(layer => layer.id)).toEqual([top, lower, upper])
  })
})
