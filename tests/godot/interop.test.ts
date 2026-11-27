import { test, expect } from 'vitest'
import { mkdir, mkdtemp, writeFile, copyFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { createDocument, addFrame, editablePixels, id } from '../../src/core/document'
import { clipSequence } from '../../src/core/animation'
import { buildExport } from '../../src/core/export'
import { decodePNG } from '../../src/core/png'

const godot = process.env.GODOT_BINARY ?? resolve('.tools/godot43/Godot.app/Contents/MacOS/Godot')
const verifier = `extends SceneTree
var failed = false
func _initialize():
 var expected = JSON.parse_string(FileAccess.get_file_as_string("res://expected.json"))
 var resource = load(expected.resource_path) as SpriteFrames
 check(resource != null, "resource loads")
 if resource == null:
  quit(1)
  return
 for animation in expected.animations:
  check(resource.has_animation(animation.name), "name " + animation.name)
  check(resource.get_animation_loop(animation.name) == animation.loop, "loop " + animation.name)
  check(resource.get_frame_count(animation.name) == animation.frames.size(), "frame count " + animation.name)
  for i in range(animation.frames.size()):
   var frame = animation.frames[i]
   check(is_equal_approx(resource.get_frame_duration(animation.name, i) / resource.get_animation_speed(animation.name), frame.duration / 1000.0), "duration " + animation.name + str(i))
   var texture = resource.get_frame_texture(animation.name, i) as AtlasTexture
   check(texture != null, "AtlasTexture " + str(i))
 var scene = load(expected.scene_path) as PackedScene
 check(scene != null, "scene loads")
 var node = scene.instantiate() as AnimatedSprite2D
 check(node.texture_filter == CanvasItem.TEXTURE_FILTER_NEAREST, "nearest")
 node.free()
 var image = (load(expected.texture_path) as Texture2D).get_image()
 check(image.get_width() == expected.width and image.get_height() == expected.height, "sheet dimensions")
 var color = image.get_pixel(expected.sample_x, expected.sample_y)
 check(abs(color.r8 - expected.color[0]) <= 1 and abs(color.g8 - expected.color[1]) <= 1 and abs(color.b8 - expected.color[2]) <= 1 and abs(color.a8 - expected.color[3]) <= 1, "decoded PNG pixel")
 if not failed:
  print("GODOT_INTEROP_PASS")
 quit(1 if failed else 0)
func check(ok, label):
 if not ok:
  failed = true
  printerr("CHECK_FAILED ", label)
`
for (const portable of [false, true]) test(`Godot actual ${portable ? 'moved relative file group' : 'res:// Chinese path'} and reimport update`, async () => {
  const base = resolve('.test-data'); await mkdir(base, { recursive: true })
  const project = await mkdtemp(join(base, 'godot-matrix-')), assets = join(project, '素材 空格')
  await mkdir(assets, { recursive: true })
  await writeFile(join(project, 'project.godot'), '[application]\nconfig/name="Interop"\n[rendering]\nrenderer/rendering_method="gl_compatibility"\n')
  await writeFile(join(project, 'verify.gd'), verifier)
  const doc = createDocument(3, 2), layer = doc.layers[0].id
  editablePixels(doc, doc.frames[0].id, layer).set([255, 0, 0, 128])
  for (let i = 1; i < 4; i++) addFrame(doc, doc.frames[i - 1].id, i === 1 ? 'copy' : 'blank')
  doc.frames.forEach((f, i) => { f.durationMs = [100, 100, 150, 100][i] })
  const members = doc.frames.map(f => f.id)
  doc.clips = [
    { id: id(), name: 'walk 正向', frameIds: members, direction: 'forward', loop: true, speedMultiplier: 1 },
    { id: id(), name: 'reverse', frameIds: members, direction: 'reverse', loop: false, speedMultiplier: 2 },
    { id: id(), name: 'pingpong', frameIds: members, direction: 'pingpong', loop: true, speedMultiplier: 1 },
    { id: id(), name: 'one shot', frameIds: members, direction: 'pingpong', loop: false, speedMultiplier: 1 },
    { id: id(), name: 'empty', frameIds: [members[2]], direction: 'forward', loop: false, speedMultiplier: 1 }
  ]
  const name = '角色 动画', prefix = portable ? '' : 'res://素材 空格/'
  const settings = { ...doc.exportSettings, mode: 'godot' as const, name, scale: 2, padding: 1, columns: 2 }
  const sourceDirectory = portable ? join(project, 'external-export') : assets
  await mkdir(sourceDirectory, { recursive: true })
  const context = { frameId: members[0], selectedFrames: members, clipId: null, resourcePrefix: prefix }
  const check = async (updated: boolean) => {
    const files = buildExport(doc, settings, context)
    for (const file of files) {
      await writeFile(join(sourceDirectory, file.name), file.bytes)
      if (portable) await copyFile(join(sourceDirectory, file.name), join(assets, file.name))
    }
    const png = decodePNG(files[0].bytes)
    await writeFile(join(project, 'expected.json'), JSON.stringify({
      resource_path: `res://素材 空格/${name}.tres`, scene_path: `res://素材 空格/${name}.tscn`, texture_path: `res://素材 空格/${name}.png`,
      width: png.width, height: png.height, sample_x: 2, sample_y: 2, color: updated ? [0, 255, 0, 255] : [255, 0, 0, 128],
      animations: doc.clips.map(c => ({ name: c.name, loop: c.loop, frames: clipSequence(doc, c).map(f => ({ duration: f.durationMs })) }))
    }))
    const run = (args: string[]) => {
      const output = spawnSync(godot, ['--headless', '--text-driver', 'Dummy', '--path', project, '--log-file', join(project, 'runtime.log'), ...args], { encoding: 'utf8', timeout: 30000 })
      return { status: output.status, text: output.stdout + output.stderr }
    }
    const imported = run(['--editor', '--import', '--quit']); await writeFile(join(project, `import-${updated}.log`), imported.text)
    expect(imported.status, imported.text.slice(0, 4000)).toBe(0)
    const verified = run(['--script', 'res://verify.gd']); await writeFile(join(project, `verify-${updated}.log`), verified.text)
    expect(verified.status, verified.text.slice(0, 4000)).toBe(0)
    expect(verified.text).toContain('GODOT_INTEROP_PASS')
    expect(verified.text).not.toContain('CHECK_FAILED')
  }
  await check(false)
  editablePixels(doc, members[0], layer).set([0, 255, 0, 255])
  await check(true)
})
