import { expect, it } from 'vitest'
import { addFrame, addLayer, createDocument, editablePixels, newClip } from '../../src/core/document'
import { addAdjustment, setMask } from '../../src/core/adjustment-layer'
import { compositeFrame, rasterizeAdjustment } from '../../src/core/pixels'
import { serializeProject, deserializeProject } from '../../src/core/project'
import { useEditor } from '../../src/renderer/src/store'
import { buildExport } from '../../src/core/export'
import { decodePNG } from '../../src/core/png'

it('round-trips stacked masks and restricts a clip to the foreground without touching linked pixels', () => {
  const doc = createDocument(3, 1), frame = doc.frames[0].id
  editablePixels(doc, frame, doc.layers[0].id).set([1,2,3,255, 1,2,3,255, 1,2,3,255])
  const top = addLayer(doc), source = editablePixels(doc, frame, top)
  source.set([20,40,60,255, 0,0,0,0, 20,40,60,255])
  const other = addFrame(doc, frame, 'link')
  const first = addAdjustment(doc, top, 'Invert', 'invert', { x: 0, y: 0, width: 3, height: 1, mask: new Uint8Array([1,1,0]) })
  const invert = doc.layers[2].adjustment!
  invert.clipped = true
  invert.clipId = newClip(doc, [frame]).id
  addAdjustment(doc, first, 'Temperature', 'temperature', null)
  const warm = doc.layers[3].adjustment!
  warm.settings.values = [20]; warm.clipped = true; warm.opacity = .5; warm.frameIds = [frame]
  const reopened = deserializeProject(serializeProject(doc))
  const expected = [241,216,188,255, 1,2,3,255, 26,41,52,255]
  expect(Array.from(compositeFrame(reopened, frame))).toEqual(expected)
  expect(Array.from(compositeFrame(reopened, other))).toEqual([20,40,60,255, 1,2,3,255, 20,40,60,255])
  expect(Array.from(source.slice(0,4))).toEqual([20,40,60,255])
  const baked = structuredClone(reopened)
  rasterizeAdjustment(baked, baked.layers[3].id)
  expect(baked.layers).toHaveLength(2)
  expect(Array.from(compositeFrame(baked, frame))).toEqual(expected)
  expect(compositeFrame(baked, other)).toEqual(compositeFrame(reopened, other))
  reopened.layers[2].visible = false
  expect(Array.from(compositeFrame(reopened, frame).slice(0,4))).toEqual([26,41,52,255])
})

it('edits a mask independently and exports the rendered result', () => {
  const doc = createDocument(2, 1), frame = doc.frames[0].id
  editablePixels(doc, frame, doc.layers[0].id).set([20,40,60,255, 20,40,60,255])
  const layerId = addAdjustment(doc, doc.layers[0].id, 'Invert', 'invert', null)
  setMask(doc, doc.layers[1].adjustment!, null)
  const editor = useEditor.getState()
  editor.load(doc); editor.set({ layerId, maskTarget: layerId })
  editor.paintCommit(new Uint8ClampedArray([0,0,0,255, 255,255,255,255]))
  const after = useEditor.getState().doc
  expect(Array.from(compositeFrame(after, frame))).toEqual([20,40,60,255, 235,215,195,255])
  editor.duplicateLayer()
  const duplicate = useEditor.getState().doc
  expect(duplicate.layers[1].adjustment!.maskId).not.toBe(duplicate.layers[2].adjustment!.maskId)
  editor.undo(); editor.undo()
  expect(Array.from(compositeFrame(useEditor.getState().doc, frame).slice(0,4))).toEqual([235,215,195,255])
  const png = buildExport(after, after.exportSettings, { frameId: frame, selectedFrames: [frame], clipId: null })[0]
  expect(Array.from(decodePNG(png.bytes, png.name).pixels)).toEqual(Array.from(compositeFrame(after, frame)))
})
