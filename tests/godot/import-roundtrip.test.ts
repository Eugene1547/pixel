import { test, expect } from 'vitest'
import { mkdtemp, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { encodePNG } from '../../src/core/png'
import { importGodot } from '../../src/core/godot-import'
import { readGodotFiles } from '../../src/main/godot-files'
import { compositeFrame } from '../../src/core/pixels'

const godot = process.env.GODOT_BINARY ?? resolve('.tools/godot43/Godot.app/Contents/MacOS/Godot')
test('resources saved by the real Godot engine import from .tres and external/embedded scenes', async () => {
  const project = await mkdtemp(join(tmpdir(), 'pixel-godot-saved-'))
  await writeFile(join(project, 'project.godot'), '[application]\nconfig/name="Godot import"\n[rendering]\nrenderer/rendering_method="gl_compatibility"\n')
  await writeFile(join(project, 'pixels.png'), encodePNG(new Uint8ClampedArray([255, 0, 0, 128, 0, 255, 0, 255]), 2, 1))
  await writeFile(join(project, 'generate.gd'), `extends SceneTree
func _initialize():
 var texture = load("res://pixels.png") as Texture2D
 var atlas = AtlasTexture.new()
 atlas.atlas = texture
 atlas.region = Rect2(0, 0, 1, 1)
 atlas.margin = Rect2(1, 1, 2, 2)
 var frames = SpriteFrames.new()
 frames.add_animation("walk 正向")
 frames.set_animation_speed("walk 正向", 8.0)
 frames.set_animation_loop("walk 正向", false)
 frames.add_frame("walk 正向", atlas, 1.5)
 frames.add_frame("walk 正向", texture, 1.0)
 frames.add_animation("blank")
 frames.add_frame("blank", null, 1.0)
 if ResourceSaver.save(frames, "res://frames.tres") != OK:
  quit(1)
  return
 for embedded in [false, true]:
  var root = Node2D.new()
  root.name = "Player"
  var sprite = AnimatedSprite2D.new()
  sprite.name = "Sprite"
  sprite.sprite_frames = frames.duplicate(true) if embedded else frames
  root.add_child(sprite)
  sprite.owner = root
  var scene = PackedScene.new()
  if scene.pack(root) != OK or ResourceSaver.save(scene, "res://inline.tscn" if embedded else "res://external.tscn") != OK:
   quit(1)
   return
  root.free()
 print("GODOT_SAVED_RESOURCES_PASS")
 quit(0)
`)
  const run = async (name: string, args: string[]) => {
    const result = spawnSync(godot, ['--headless', '--text-driver', 'Dummy', '--path', project, '--log-file', join(project, 'runtime.log'), ...args], { encoding: 'utf8', timeout: 30000 })
    const log = result.stdout + result.stderr; await writeFile(join(project, `${name}.log`), log)
    expect(result.status, log).toBe(0)
    return log
  }
  await run('import', ['--editor', '--import', '--quit'])
  expect(await run('generate', ['--script', 'res://generate.gd'])).toContain('GODOT_SAVED_RESOURCES_PASS')
  for (const name of ['frames.tres', 'external.tscn', 'inline.tscn']) {
    const doc = importGodot(await readGodotFiles(join(project, name))), walk = doc.clips.find(c => c.name === 'walk 正向')!
    expect(walk.loop).toBe(false)
    expect(walk.frameIds.map(id => doc.frames.find(f => f.id === id)!.durationMs)).toEqual([187.5, 125])
    expect([doc.width, doc.height]).toEqual([3, 3])
    expect([...compositeFrame(doc, walk.frameIds[0]).slice(16, 20)]).toEqual([255, 0, 0, 128])
    expect([...compositeFrame(doc, walk.frameIds[1]).slice(16, 20)]).toEqual([0, 255, 0, 255])
    const blank = doc.clips.find(c => c.name === 'blank')!
    expect(compositeFrame(doc, blank.frameIds[0]).some(Boolean)).toBe(false)
  }
})
