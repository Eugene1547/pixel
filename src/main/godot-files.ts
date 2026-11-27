import { dirname, basename, join, resolve, relative, isAbsolute } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile, realpath, stat } from 'node:fs/promises'
import { parseGodotText } from '../core/godot-import'
import { t } from '../shared/i18n'
import type { GodotBundle } from '../shared/types'

export async function readGodotFiles(selected: string): Promise<GodotBundle> {
  const entry = await realpath(selected)
  let project = dirname(entry)
  while (!existsSync(join(project, 'project.godot')) && dirname(project) !== project) project = dirname(project)
  const root = await realpath(existsSync(join(project, 'project.godot')) ? project : dirname(entry))
  const bundle: GodotBundle = { entry, name: basename(entry).replace(/\.(tres|tscn)$/i, '').slice(0, 80), sources: Object.create(null), textures: Object.create(null), references: Object.create(null) }
  let total = 0, count = 0
  const visited = new Set<string>()
  const visit = async (path: string, depth = 0): Promise<void> => {
    if (visited.has(path)) return
    if (++count > 256 || depth > 32) throw new Error(t('Godot 资源数量过多或引用层级过深。'))
    visited.add(path)
    const info = await stat(path)
    if (!info.isFile() || (total += info.size) > 300 * 1024 * 1024) throw new Error(t('Godot 资源文件组超过 300 MiB。'))
    if (!/\.png$/i.test(path) && info.size > 8 * 1024 * 1024) throw new Error(t('Godot 文本资源超过 8 MiB。'))
    const bytes = await readFile(path)
    if (/\.png$/i.test(path)) { bundle.textures[path] = new Uint8Array(bytes); return }
    if (!/\.(tres|tscn)$/i.test(path)) throw new Error(t('仅支持 PNG 纹理与 AtlasTexture 图集。'))
    const text = bytes.toString('utf8')
    bundle.sources[path] = text; bundle.references[path] = Object.create(null)
    const parsed = parseGodotText(text)
    for (const section of parsed.sections) {
      if (section.kind !== 'ext_resource' || !['SpriteFrames', 'Texture2D', 'AtlasTexture'].includes(String(section.attributes.type))) continue
      const reference = section.attributes.path, id = section.attributes.id
      if (typeof reference !== 'string' || typeof id !== 'string' || !reference || reference.includes('\0')) throw new Error(t('Godot 资源引用无效或缺失。'))
      if (isAbsolute(reference) || /^[a-z]+:\/\//i.test(reference) && !reference.startsWith('res://')) throw new Error(t('Godot 资源需要项目内的 res:// 路径或相对路径：{0}', [reference]))
      if (reference.startsWith('res://') && !existsSync(join(project, 'project.godot'))) throw new Error(t('找不到 project.godot，请在原 Godot 项目中打开该资源。'))
      const candidate = reference.startsWith('res://') ? resolve(root, reference.slice(6)) : resolve(dirname(path), reference)
      let target: string
      try { target = await realpath(candidate) } catch {
        if (reference.startsWith('res://') && !existsSync(join(project, 'project.godot'))) throw new Error(t('找不到 project.godot，请在原 Godot 项目中打开该资源。'))
        throw new Error(t('缺少 Godot 资源：{0}', [reference]))
      }
      const part = relative(root, target)
      if (part === '..' || part.startsWith('../') || isAbsolute(part)) throw new Error(t('Godot 资源引用超出项目目录：{0}', [reference]))
      bundle.references[path][id] = target
      await visit(target, depth + 1)
    }
  }
  await visit(entry)
  return bundle
}
