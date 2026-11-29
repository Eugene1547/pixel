import { strToU8 } from 'fflate'
import type { Clip, ExportFile, ExportSettings, PixelDocument, Rect } from '../shared/types'
import { clipSequence } from './animation'
import { compositeFrame, cropPixels, resizePixels, visibleBounds } from './pixels'
import { encodePNG } from './png'
import { validatePivot } from './pivot'

export interface ExportContext { frameId: string; selectedFrames: string[]; clipId: string | null; resourcePrefix?: string }
export function safeFileName(name: string): string {
  const safe = name.trim().replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').replace(/^\.+|[. ]+$/g, '')
  if (!safe || safe.length > 120) throw new Error('请输入 1–120 字的有效文件名。')
  return safe
}
export function exportClips(doc: PixelDocument, settings: ExportSettings, context: ExportContext): Clip[] {
  const current = doc.clips.find(c => c.id === context.clipId)
  if (settings.scope === 'clip' && current) return [current]
  if (settings.scope === 'all' && doc.clips.length) return doc.clips
  const members = settings.scope === 'selected' ? context.selectedFrames : doc.frames.map(f => f.id)
  return [{ id: 'default', name: 'default', frameIds: members, direction: 'forward', loop: true, speedMultiplier: 1 }]
}
export function exportFrameIds(doc: PixelDocument, settings: ExportSettings, context: ExportContext): string[] {
  if (settings.mode === 'png') return [context.frameId]
  const members = new Set(exportClips(doc, settings, context).flatMap(c => c.frameIds))
  return doc.frames.filter(f => members.has(f.id)).map(f => f.id)
}
function commonBounds(images: Uint8ClampedArray[], width: number, height: number, trim: boolean): Rect {
  if (!trim) return { x: 0, y: 0, width, height }
  const bounds = images.map(p => visibleBounds(p, width, height)).filter((r): r is Rect => !!r)
  if (!bounds.length) return { x: 0, y: 0, width, height }
  const x = Math.min(...bounds.map(r => r.x)), y = Math.min(...bounds.map(r => r.y))
  return { x, y, width: Math.max(...bounds.map(r => r.x + r.width)) - x, height: Math.max(...bounds.map(r => r.y + r.height)) - y }
}
export function buildExport(doc: PixelDocument, settings: ExportSettings, context: ExportContext, progress: (stage: string, value: number) => void = () => {}): ExportFile[] {
  if (doc.pivot !== undefined) validatePivot(doc.pivot)
  const name = safeFileName(settings.name), frameIds = exportFrameIds(doc, settings, context)
  if (!frameIds.length) throw new Error('没有可导出的帧。')
  if (![1, 2, 4, 8].includes(settings.scale) || !Number.isInteger(settings.padding) || settings.padding < 0 || settings.padding > 32)
    throw new Error('导出倍率或边距无效。')
  const images = frameIds.map((frameId, i) => { progress('合成图层', .3 * i / frameIds.length); return compositeFrame(doc, frameId) })
  const bounds = commonBounds(images, doc.width, doc.height, settings.trim)
  const width = bounds.width * settings.scale, height = bounds.height * settings.scale, padding = settings.padding * settings.scale
  if (width * height * frameIds.length * 4 > 256 * 1024 * 1024) throw new Error('缩放后的帧组超过 256 MiB，请减小导出倍率或帧数。')
  if ((width + padding * 2) * (height + padding * 2) * 4 > 256 * 1024 * 1024) throw new Error('导出图片超过 256 MiB，请减小倍率。')
  const scaled = images.map((p, i) => { progress('缩放与裁边', .3 + .3 * i / images.length); return resizePixels(cropPixels(p, doc.width, bounds), bounds.width, bounds.height, width, height, true) })
  if (settings.mode === 'png') {
    progress('编码 PNG', .65)
    const padded = new Uint8ClampedArray((width + padding * 2) * (height + padding * 2) * 4)
    blit(padded, width + padding * 2, scaled[0], width, height, padding, padding)
    const files = [{ name: `${name}.png`, bytes: encodePNG(padded, width + padding * 2, height + padding * 2) }]
    progress('素材已生成', 1); return files
  }
  const columns = Math.max(1, Math.min(frameIds.length, settings.columns || Math.ceil(Math.sqrt(frameIds.length))))
  const rows = Math.ceil(frameIds.length / columns)
  const sheetWidth = columns * width + (columns + 1) * padding, sheetHeight = rows * height + (rows + 1) * padding
  if (sheetWidth > 16384 || sheetHeight > 16384 || sheetWidth * sheetHeight > 64 * 1024 * 1024)
    throw new Error('图集尺寸超过 16384px 或 64M 像素，请减小倍率或更改列数。')
  const regions = frameIds.map((frameId, index) => ({
    frameId, x: padding + index % columns * (width + padding), y: padding + Math.floor(index / columns) * (height + padding), width, height
  }))
  const clips = exportClips(doc, settings, context), durations = new Map(doc.frames.map(f => [f.id, f.durationMs]))
  const metadata = {
    frames: regions.map((region, i) => ({
      filename: `${name}_${String(i).padStart(4, '0')}.png`,
      frame: { x: region.x, y: region.y, w: width, h: height },
      duration: durations.get(region.frameId),
      rotated: false, trimmed: settings.trim,
      spriteSourceSize: { x: bounds.x * settings.scale, y: bounds.y * settings.scale, w: width, h: height },
      sourceSize: { w: doc.width * settings.scale, h: doc.height * settings.scale }
    })),
    meta: {
      app: 'Pixel Workshop', version: 1, image: `${name}.png`, size: { w: sheetWidth, h: sheetHeight }, scale: String(settings.scale),
      ...(doc.pivot ? { pixelWorkshopPivot: { x: doc.pivot.x * settings.scale, y: doc.pivot.y * settings.scale } } : {}),
      frameTags: clips.map(c => ({
        name: c.name, from: Math.min(...c.frameIds.map(f => frameIds.indexOf(f))), to: Math.max(...c.frameIds.map(f => frameIds.indexOf(f))),
        frameIndices: c.frameIds.map(f => frameIds.indexOf(f)), direction: c.direction, loop: c.loop, speedMultiplier: c.speedMultiplier
      }))
    }
  }
  if (settings.mode === 'sequence') return [
    ...scaled.map((pixels, i) => { progress('编码逐帧 PNG', .6 + .4 * i / scaled.length); return { name: `${name}_${String(i).padStart(4, '0')}.png`, bytes: encodePNG(pixels, width, height) } }),
    { name: `${name}.json`, bytes: strToU8(JSON.stringify({ ...metadata, meta: { ...metadata.meta, image: null, layout: 'sequence' } }, null, 2)) }
  ]
  const sheet = new Uint8ClampedArray(sheetWidth * sheetHeight * 4)
  for (let i = 0; i < regions.length; i++) blit(sheet, sheetWidth, scaled[i], width, height, regions[i].x, regions[i].y)
  progress('编码图集 PNG', .7)
  const files = [{ name: `${name}.png`, bytes: encodePNG(sheet, sheetWidth, sheetHeight) }]
  if (settings.mode === 'sheet') { progress('素材已生成', 1); return [...files, { name: `${name}.json`, bytes: strToU8(JSON.stringify(metadata, null, 2)) }] }
  progress('生成 Godot 资源', .9)
  const prefix = context.resourcePrefix ?? ''
  const texturePath = `${prefix}${name}.png`
  let resource = `[gd_resource type="SpriteFrames" load_steps=${regions.length + 2} format=3]\n\n`
  resource += `[ext_resource type="Texture2D" path=${JSON.stringify(texturePath)} id="1_texture"]\n\n`
  for (let i = 0; i < regions.length; i++) {
    const r = regions[i]
    resource += `[sub_resource type="AtlasTexture" id="Atlas_${i}"]\natlas = ExtResource("1_texture")\nregion = Rect2(${r.x}, ${r.y}, ${r.width}, ${r.height})\nfilter_clip = true\n\n`
  }
  const indexMap = new Map(frameIds.map((f, i) => [f, i])), names = new Set<string>()
  const animations = clips.map(clip => {
    if (!clip.name.trim() || names.has(clip.name)) throw new Error('动作名称为空或重复，请修改后再导出。')
    names.add(clip.name)
    const frames = clipSequence(doc, clip).map(frame => {
      if (!Number.isFinite(frame.durationMs) || frame.durationMs <= 0) throw new Error(`动作 ${clip.name} 的帧时长无效。`)
      return `{"duration": ${frame.durationMs / 100}, "texture": SubResource("Atlas_${indexMap.get(frame.frameId)}")}`
    }).join(', ')
    return `{\n"frames": [${frames}],\n"loop": ${clip.loop},\n"name": &${JSON.stringify(clip.name)},\n"speed": 10.0\n}`
  })
  resource += `[resource]\nanimations = [${animations.join(', ')}]\n`
  const pivot = doc.pivot ? { x: (doc.pivot.x - bounds.x) * settings.scale, y: (doc.pivot.y - bounds.y) * settings.scale } : null
  if (pivot) resource += `metadata/pixel_workshop_pivot = Vector2(${pivot.x}, ${pivot.y})\n`
  files.push({ name: `${name}.tres`, bytes: strToU8(resource) })
  if (settings.scene) {
    const scene = `[gd_scene load_steps=2 format=3]\n\n[ext_resource type="SpriteFrames" path=${JSON.stringify(`${prefix}${name}.tres`)} id="1_frames"]\n\n[node name=${JSON.stringify(name)} type="AnimatedSprite2D"]\ntexture_filter = 1\nsprite_frames = ExtResource("1_frames")\nanimation = &${JSON.stringify(clips[0].name)}\n${pivot ? `centered = false\noffset = Vector2(${-pivot.x}, ${-pivot.y})\n` : ''}`
    files.push({ name: `${name}.tscn`, bytes: strToU8(scene) })
  }
  progress('素材已生成', 1); return files
}
function blit(target: Uint8ClampedArray, targetWidth: number, source: Uint8ClampedArray, width: number, height: number, x: number, y: number): void {
  for (let row = 0; row < height; row++) target.set(source.subarray(row * width * 4, (row + 1) * width * 4), ((y + row) * targetWidth + x) * 4)
}
