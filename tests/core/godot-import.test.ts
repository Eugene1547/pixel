import { test, expect, afterEach } from 'vitest'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createDocument, addFrame, editablePixels, id } from '../../src/core/document'
import { compositeFrame } from '../../src/core/pixels'
import { buildExport } from '../../src/core/export'
import { importGodot, parseGodotText } from '../../src/core/godot-import'
import { readGodotFiles } from '../../src/main/godot-files'
import { encodePNG } from '../../src/core/png'
import type { GodotBundle } from '../../src/shared/types'

const directories: string[] = []
afterEach(async () => { await Promise.all(directories.splice(0).map(path => rm(path, { recursive: true, force: true }))) })
async function directory() { const path = await mkdtemp(join(tmpdir(), 'pixel-godot-import-')); directories.push(path); return path }
function fixture(): GodotBundle {
  return {
    entry: 'sprite.tres', name: '角色 动画',
    sources: { 'sprite.tres': `[gd_resource type="SpriteFrames" format=3]
[ext_resource type="Texture2D" path="sprite.png" id="tex"]
[sub_resource type="AtlasTexture" id="atlas"]
atlas = ExtResource("tex")
region = Rect2(1, 0, 1, 1)
margin = Rect2(1, 1, 2, 2)
[resource]
animations = Array[Dictionary]([{"name": &"walk \\"好\\"", "speed": 8.0, "loop": false, "frames": [{"duration": 1.5, "texture": SubResource("atlas")}, {"duration": 1.0, "texture": null}]}])
` },
    textures: { 'sprite.png': encodePNG(new Uint8ClampedArray([0, 0, 255, 255, 255, 0, 0, 128]), 2, 1) },
    references: { 'sprite.tres': { tex: 'sprite.png' } }
  }
}
test('Godot typed arrays, escaped names, margins, empty frames and exact timing become editable pixels', () => {
  const doc = importGodot(fixture())
  expect([doc.width, doc.height]).toEqual([3, 3])
  expect(doc.clips[0].name).toBe('walk "好"')
  expect(doc.clips[0].loop).toBe(false)
  expect(doc.frames.map(f => f.durationMs)).toEqual([187.5, 125])
  expect([...compositeFrame(doc, doc.frames[0].id).slice(16, 20)]).toEqual([255, 0, 0, 128])
  expect(compositeFrame(doc, doc.frames[1].id).some(Boolean)).toBe(false)
})
for (const portable of [false, true]) test(`Godot exported ${portable ? 'relative' : 'res:// Chinese'} resources and scene round-trip clips and pixels`, async () => {
  const base = await directory(), assets = join(base, '素材 空格')
  await mkdir(assets); if (!portable) await writeFile(join(base, 'project.godot'), '[application]\nconfig/name="Test"\n')
  const doc = createDocument(3, 2, '角色 动画'), first = doc.frames[0].id, layer = doc.layers[0].id
  editablePixels(doc, first, layer).set([255, 0, 0, 128])
  const second = addFrame(doc, first, 'copy'); editablePixels(doc, second, layer).set([0, 255, 0, 255])
  doc.frames[1].durationMs = 150
  doc.clips = [
    { id: id(), name: 'walk 正向', frameIds: [first, second], direction: 'forward', loop: true, speedMultiplier: 1 },
    { id: id(), name: 'reverse', frameIds: [first, second], direction: 'reverse', loop: false, speedMultiplier: 2 }
  ]
  const files = buildExport(doc, { ...doc.exportSettings, name: doc.name, mode: 'godot' }, { frameId: first, selectedFrames: [], clipId: null, resourcePrefix: portable ? '' : 'res://素材 空格/' })
  for (const file of files) await writeFile(join(assets, file.name), file.bytes)
  for (const extension of ['tres', 'tscn']) {
    const imported = importGodot(await readGodotFiles(join(assets, `${doc.name}.${extension}`)))
    expect(imported.clips.map(c => [c.name, c.loop])).toEqual([['walk 正向', true], ['reverse', false]])
    expect(imported.frames.map(f => f.durationMs)).toEqual([100, 150, 75, 50])
    expect([...compositeFrame(imported, imported.frames[0].id)]).toEqual([...compositeFrame(doc, first)])
    expect([...compositeFrame(imported, imported.frames[2].id)]).toEqual([...compositeFrame(doc, second)])
    editablePixels(imported, imported.frames[0].id, imported.layers[0].id).fill(0)
    expect(compositeFrame(imported, imported.frames[3].id).some(Boolean)).toBe(true)
  }
})
test('embedded scene SpriteFrames and separate AtlasTexture resources are supported', () => {
  const bundle = fixture()
  bundle.entry = 'sprite.tscn'
  bundle.sources['sprite.tscn'] = bundle.sources['sprite.tres'].replace('[gd_resource type="SpriteFrames" format=3]', '[gd_scene format=3]').replace('[resource]', '[sub_resource type="SpriteFrames" id="frames"]') + '\n[node name="Sprite" type="AnimatedSprite2D"]\nsprite_frames = SubResource("frames")\n'
  bundle.references['sprite.tscn'] = bundle.references['sprite.tres']
  expect(importGodot(bundle).frames).toHaveLength(2)
  const external = fixture()
  external.sources['atlas.tres'] = `[gd_resource type="AtlasTexture" format=3]
[ext_resource type="Texture2D" path="sprite.png" id="tex"]
[resource]
atlas = ExtResource("tex")
region = Rect2(1, 0, 1, 1)
margin = Rect2(1, 1, 2, 2)
`
  external.references['atlas.tres'] = { tex: 'sprite.png' }
  external.references['sprite.tres'].separate = 'atlas.tres'
  external.sources['sprite.tres'] = external.sources['sprite.tres'].replace('SubResource("atlas")', 'ExtResource("separate")')
  const doc = importGodot(external)
  expect([...compositeFrame(doc, doc.frames[0].id).slice(16, 20)]).toEqual([255, 0, 0, 128])
})
test('invalid syntax, unsupported formats, cyclic textures and oversized durations fail explicitly', () => {
  expect(() => parseGodotText('[gd_resource type="SpriteFrames" format=2]')).toThrow(/Godot 4/)
  expect(() => parseGodotText('[gd_resource format=3]\n[resource]\nanimations = [{ "frames": [')).toThrow(/格式无效/)
  const bundle = fixture()
  bundle.sources['sprite.tres'] = bundle.sources['sprite.tres'].replace('atlas = ExtResource("tex")', 'atlas = SubResource("atlas")')
  expect(() => importGodot(bundle)).toThrow(/循环/)
  bundle.sources['sprite.tres'] = fixture().sources['sprite.tres'].replace('"speed": 8.0', '"speed": 0')
  expect(() => importGodot(bundle)).toThrow(/速度/)
  bundle.sources['sprite.tres'] = fixture().sources['sprite.tres'].replace('"duration": 1.5', '"duration": 100000')
  expect(() => importGodot(bundle)).toThrow(/帧时长/)
})
test('native resource reader identifies missing project or texture and rejects files outside the selected tree', async () => {
  const base = await directory(), bundle = fixture(), path = join(base, 'sprite.tres')
  await writeFile(path, bundle.sources['sprite.tres'])
  await expect(readGodotFiles(path)).rejects.toThrow(/sprite.png/)
  await writeFile(path, bundle.sources['sprite.tres'].replace('path="sprite.png"', 'path="res://sprite.png"'))
  await expect(readGodotFiles(path)).rejects.toThrow(/project.godot/)
  const outside = await directory(); await writeFile(join(outside, 'sprite.png'), bundle.textures['sprite.png'])
  await writeFile(path, bundle.sources['sprite.tres'].replace('path="sprite.png"', `path="../${outside.split('/').pop()}/sprite.png"`))
  await expect(readGodotFiles(path)).rejects.toThrow(/超出项目目录/)
})
