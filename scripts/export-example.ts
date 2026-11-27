import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { exampleDocument } from '../src/core/example'
import { serializeProject } from '../src/core/project'
import { buildExport } from '../src/core/export'

async function main() {
  const root = resolve('examples/forest-spirit'), sprites = join(root, 'sprites')
  await mkdir(sprites, { recursive: true })
  const doc = exampleDocument()
  for (const file of buildExport(doc, doc.exportSettings, { frameId: doc.frames[0].id, selectedFrames: [], clipId: doc.clips[0].id, resourcePrefix: 'res://sprites/' })) await writeFile(join(sprites, file.name), file.bytes)
  await writeFile(join(root, '林间小精灵.pxdoc'), serializeProject(doc))
  await writeFile(join(root, 'project.godot'), `config_version=5
[application]
config/name="像素工坊 · 林间小精灵"
run/main_scene="res://main.tscn"
[display]
window/size/viewport_width=256
window/size/viewport_height=256
[rendering]
renderer/rendering_method="gl_compatibility"
textures/default_filters/use_nearest_mipmap_filter=false
environment/defaults/default_clear_color=Color(0.086, 0.133, 0.188, 1)
`)
  await writeFile(join(root, 'play.gd'), `extends Node2D\nfunc _ready():\n $Spirit.play("idle")\n`)
  await writeFile(join(root, 'main.tscn'), `[gd_scene load_steps=3 format=3]
[ext_resource type="PackedScene" path="res://sprites/forest_spirit.tscn" id="1"]
[ext_resource type="Script" path="res://play.gd" id="2"]
[node name="Example" type="Node2D"]
script = ExtResource("2")
[node name="Spirit" parent="." instance=ExtResource("1")]
position = Vector2(128, 128)
scale = Vector2(4, 4)
`)
  console.log(root)
}
void main()
