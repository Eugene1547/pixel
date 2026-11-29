import { t } from '../shared/i18n'
import type { GodotBundle, ImageSource, PixelDocument } from '../shared/types'
import { checkMemory, createDocument, id, validateSize } from './document'
import { decodePNG } from './png'
import { validatePivot } from './pivot'

type Value = string | number | boolean | null | Value[] | { [key: string]: Value }
interface Call { $call: string; args: Value[] }
export interface GodotSection { kind: string; attributes: Record<string, Value>; properties: Record<string, Value> }
export interface GodotText { header: GodotSection; sections: GodotSection[] }
function call(value: Value | undefined, name?: string): value is Value & Call {
  return !!value && !Array.isArray(value) && typeof value === 'object' && typeof value.$call === 'string' && (!name || value.$call === name)
}
function object(value: Value | undefined): Record<string, Value> {
  if (!value || typeof value !== 'object' || Array.isArray(value) || call(value)) throw new Error(t('Godot 动画数据无效。'))
  return value
}
function array(value: Value | undefined): Value[] {
  if (call(value, 'Array')) value = value.args[0]
  if (!Array.isArray(value)) throw new Error(t('Godot 动画数据无效。'))
  return value
}

// Parse the text resource grammar as data. Constructors remain tagged values;
// no Godot code, script or expression is executed.
export function parseGodotText(text: string): GodotText {
  if (text.length > 8 * 1024 * 1024) throw new Error(t('Godot 文本资源超过 8 MiB。'))
  let at = 0, count = 0, depth = 0
  const fail = (): never => { throw new Error(t('Godot 文件格式无效（位置 {0}）。', [at])) }
  const skip = () => {
    while (at < text.length) {
      if (/\s/.test(text[at])) at++
      else if (text[at] === ';') { while (at < text.length && text[at] !== '\n') at++ }
      else break
    }
  }
  const take = (character: string) => { skip(); if (text[at] !== character) fail(); at++ }
  const word = (): string => {
    skip()
    const value = /^[A-Za-z_][A-Za-z0-9_/.:-]*/.exec(text.slice(at))?.[0]
    if (!value) return fail()
    at += value.length; return value
  }
  const string = (): string => {
    skip(); const start = at; take('"')
    while (at < text.length) {
      if (text[at] === '\\') { at += 2; continue }
      if (text[at++] === '"') {
        try { return JSON.parse(text.slice(start, at)) as string } catch { return fail() }
      }
    }
    return fail()
  }
  const value = (): Value => {
    if (++count > 200000 || ++depth > 64) fail()
    try {
      skip()
      if (text[at] === '&') { at++; return string() }
      if (text[at] === '"') return string()
      if (text[at] === '[') {
        at++; const result: Value[] = []; skip()
        while (text[at] !== ']') {
          result.push(value()); skip()
          if (text[at] === ']') break
          take(','); skip(); if (text[at] === ']') break
        }
        take(']'); return result
      }
      if (text[at] === '{') {
        at++; const result: Record<string, Value> = Object.create(null); skip()
        while (text[at] !== '}') {
          const key = value()
          if (typeof key !== 'string' && typeof key !== 'number') fail()
          take(':'); result[String(key)] = value(); skip()
          if (text[at] === '}') break
          take(','); skip(); if (text[at] === '}') break
        }
        take('}'); return result
      }
      const number = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/.exec(text.slice(at))?.[0]
      if (number) { at += number.length; const n = Number(number); if (!Number.isFinite(n)) fail(); return n }
      const name = word()
      if (name === 'true' || name === 'false') return name === 'true'
      if (name === 'null') return null
      skip()
      if (text[at] === '[') { value(); skip() } // Array[Dictionary](...)
      if (text[at] !== '(') return name
      at++; const args: Value[] = []; skip()
      while (text[at] !== ')') {
        args.push(value()); skip()
        if (text[at] === ')') break
        take(','); skip(); if (text[at] === ')') break
      }
      take(')'); return { $call: name, args }
    } finally { depth-- }
  }
  const sections: GodotSection[] = []
  while (true) {
    skip(); if (at >= text.length) break
    if (text[at] === '[') {
      at++
      const section: GodotSection = { kind: word(), attributes: Object.create(null), properties: Object.create(null) }
      skip()
      while (text[at] !== ']') { const key = word(); take('='); section.attributes[key] = value(); skip() }
      take(']'); sections.push(section)
    } else {
      const section = sections[sections.length - 1]
      if (!section) fail()
      const key = text[at] === '"' ? string() : word(); take('='); section.properties[key] = value()
    }
  }
  const header = sections.shift()
  if (!header || !['gd_resource', 'gd_scene'].includes(header.kind) || header.attributes.format !== 3) throw new Error(t('仅支持 Godot 4 的文本 .tres / .tscn 资源。'))
  return { header, sections }
}

export function importGodot(bundle: GodotBundle): PixelDocument {
  const parsed = new Map<string, GodotText>(), imageCache = new Map<string, ImageSource>()
  const text = (file: string) => {
    if (!parsed.has(file)) {
      const source = bundle.sources[file]
      if (typeof source !== 'string') throw new Error(t('缺少 Godot 资源：{0}', [file]))
      parsed.set(file, parseGodotText(source))
    }
    return parsed.get(file)!
  }
  type Resource = { file: string; section: GodotSection }
  const root = (file: string): Resource => {
    const source = text(file), section = source.sections.find(s => s.kind === 'resource')
    if (!section) throw new Error(t('Godot 动画数据无效。'))
    return { file, section: { ...section, attributes: { ...section.attributes, type: source.header.attributes.type } } }
  }
  const reference = (file: string, ref: Value | undefined): Resource => {
    if (call(ref, 'SubResource')) {
      const section = text(file).sections.find(s => s.kind === 'sub_resource' && s.attributes.id === ref.args[0])
      if (section) return { file, section }
    } else if (call(ref, 'ExtResource')) {
      const path = bundle.references[file]?.[String(ref.args[0])]
      if (path) {
        if (bundle.textures[path]) return { file: path, section: { kind: 'image', attributes: { type: 'Texture2D' }, properties: {} } }
        return root(path)
      }
    }
    throw new Error(t('Godot 资源引用无效或缺失。'))
  }
  const entry = text(bundle.entry)
  let sprite: Resource, spriteNode: GodotSection | undefined
  if (entry.header.kind === 'gd_resource') sprite = root(bundle.entry)
  else {
    const nodes = entry.sections.filter(s => s.kind === 'node' && s.attributes.type === 'AnimatedSprite2D' && s.properties.sprite_frames)
    if (nodes.length > 1) throw new Error(t('场景含多个 AnimatedSprite2D，请将需要编辑的 SpriteFrames 单独保存为 .tres 后打开。'))
    if (nodes.length !== 1) throw new Error(t('场景没有可导入的 AnimatedSprite2D。请打开 SpriteFrames 的 .tres 文件。'))
    sprite = reference(bundle.entry, nodes[0].properties.sprite_frames)
    spriteNode = nodes[0]
  }
  if (sprite.section.attributes.type !== 'SpriteFrames') throw new Error(t('该资源不是 SpriteFrames 逐帧动画。'))
  let decodedBytes = 0
  const image = (resource: Resource, ancestors = new Set<string>()): ImageSource => {
    const key = `${resource.file}:${resource.section.attributes.id ?? 'root'}`
    const cached = imageCache.get(key)
    if (cached) return cached
    if (ancestors.has(key) || ancestors.size > 32) throw new Error(t('Godot 纹理引用存在循环或层级过深。'))
    const next = new Set(ancestors).add(key)
    let result: ImageSource
    if (resource.section.kind === 'image') {
      const bytes = bundle.textures[resource.file]
      if (!bytes) throw new Error(t('缺少 Godot 资源：{0}', [resource.file]))
      result = decodePNG(bytes, resource.file)
      decodedBytes += result.pixels.byteLength
      if (decodedBytes > 256 * 1024 * 1024) throw new Error(t('Godot 纹理像素超过 256 MiB。'))
    } else if (resource.section.attributes.type === 'AtlasTexture') {
      const properties = resource.section.properties, atlas = image(reference(resource.file, properties.atlas), next)
      const rect = (v: Value | undefined, fallback: number[]): number[] => {
        if (v === undefined) return fallback
        if (!call(v, 'Rect2') || v.args.length !== 4 || !v.args.every(n => typeof n === 'number' && Number.isFinite(n))) throw new Error(t('Godot 图集区域无效。'))
        return (v.args as number[]).map(Math.floor)
      }
      const [x, y, rw, rh] = rect(properties.region, [0, 0, 0, 0]), [mx, my, mw, mh] = rect(properties.margin, [0, 0, 0, 0])
      const w = rw || atlas.width, h = rh || atlas.height, width = w + mw, height = h + mh
      validateSize(width, height)
      if (w < 1 || h < 1) throw new Error(t('Godot 图集区域无效。'))
      const pixels = new Uint8ClampedArray(width * height * 4)
      for (let row = 0; row < height; row++) for (let col = 0; col < width; col++) {
        const sx = x + col - mx, sy = y + row - my
        if (col - mx < 0 || row - my < 0 || col - mx >= w || row - my >= h || sx < 0 || sy < 0 || sx >= atlas.width || sy >= atlas.height) continue
        pixels.set(atlas.pixels.subarray((sy * atlas.width + sx) * 4, (sy * atlas.width + sx) * 4 + 4), (row * width + col) * 4)
      }
      result = { name: key, width, height, pixels }
      decodedBytes += pixels.byteLength
      if (decodedBytes > 256 * 1024 * 1024) throw new Error(t('Godot 纹理像素超过 256 MiB。'))
    } else throw new Error(t('仅支持 PNG 纹理与 AtlasTexture 图集。'))
    imageCache.set(key, result); return result
  }
  const animations = array(sprite.section.properties.animations), frames: { image: ImageSource | null; duration: number }[] = []
  const clips: { name: string; loop: boolean; direction: 'forward' | 'pingpong'; start: number; length: number }[] = []
  const names = new Set<string>()
  for (const value of animations) {
    const animation = object(value), entries = array(animation.frames)
    if (!entries.length) continue
    if (typeof animation.name !== 'string' || !animation.name.trim() || animation.name.length > 80 || names.has(animation.name)) throw new Error(t('Godot 动作名称为空、重复或超过 80 字。'))
    names.add(animation.name)
    const speed = animation.speed ?? 5
    if (typeof speed !== 'number' || !Number.isFinite(speed) || speed <= 0) throw new Error(t('Godot 动画速度必须大于 0。'))
    const loopMode = animation.loop_mode
    if (loopMode !== undefined && ![0, 1, 2].includes(loopMode as number)) throw new Error(t('Godot 动画循环模式无效。'))
    const start = frames.length
    for (const entry of entries) {
      if (frames.length >= 4096) throw new Error(t('文档最多支持 4096 帧。'))
      const frame = object(entry), relative = frame.duration ?? 1
      const duration = typeof relative === 'number' ? 1000 * relative / speed : NaN
      if (!Number.isFinite(duration) || duration < 1 || duration > 60000) throw new Error(t('Godot 帧时长必须在 1–60000 ms 内。'))
      frames.push({ image: frame.texture === null ? null : image(reference(sprite.file, frame.texture)), duration })
    }
    clips.push({ name: animation.name, loop: loopMode === undefined ? animation.loop !== false : loopMode !== 0, direction: loopMode === 2 ? 'pingpong' : 'forward', start, length: entries.length })
  }
  if (!frames.length) throw new Error(t('Godot 动画没有可编辑的帧。'))
  const width = Math.max(1, ...frames.map(f => f.image?.width ?? 1)), height = Math.max(1, ...frames.map(f => f.image?.height ?? 1))
  const doc = createDocument(width, height, bundle.name), layer = doc.layers[0].id
  const vector = (value: Value | undefined): { x: number; y: number } => {
    if (!call(value, 'Vector2') || value.args.length !== 2) throw new Error(t('基准点坐标需为 -16384–16384 的有限数值。'))
    const point = { x: value.args[0] as number, y: value.args[1] as number }
    validatePivot(point); return point
  }
  const metadataPivot = sprite.section.properties['metadata/pixel_workshop_pivot']
  if (metadataPivot !== undefined) doc.pivot = vector(metadataPivot)
  if (spriteNode && frames.every(f => !f.image || (f.image.width === width && f.image.height === height)) &&
    (spriteNode.properties.centered === false || spriteNode.properties.offset !== undefined)) {
    const offset = spriteNode.properties.offset === undefined ? { x: 0, y: 0 } : vector(spriteNode.properties.offset)
    doc.pivot = { x: (spriteNode.properties.centered === false ? 0 : width / 2) - offset.x,
      y: (spriteNode.properties.centered === false ? 0 : height / 2) - offset.y }
    validatePivot(doc.pivot)
  }
  doc.frames = []; doc.cels = {}
  for (const frame of frames) {
    const frameId = id()
    doc.frames.push({ id: frameId, durationMs: frame.duration }); doc.cels[frameId] = { [layer]: null }
    if (frame.image) {
      checkMemory(doc, width * height * 4)
      const pixels = new Uint8ClampedArray(width * height * 4), source = frame.image
      const ox = Math.floor((width - source.width) / 2), oy = Math.floor((height - source.height) / 2)
      for (let row = 0; row < source.height; row++) pixels.set(source.pixels.subarray(row * source.width * 4, (row + 1) * source.width * 4), ((oy + row) * width + ox) * 4)
      const contentId = id(); doc.contents[contentId] = pixels; doc.cels[frameId][layer] = contentId
    }
  }
  doc.clips = clips.map(c => ({ id: id(), name: c.name, frameIds: doc.frames.slice(c.start, c.start + c.length).map(f => f.id), direction: c.direction, loop: c.loop, speedMultiplier: 1 }))
  doc.exportSettings = { ...doc.exportSettings, mode: 'godot', name: bundle.name }
  return doc
}
