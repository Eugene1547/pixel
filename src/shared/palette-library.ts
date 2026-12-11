import type { PixelDocument } from './types'

export interface PaletteData { colors: string[]; slots?: (string | null)[] }
export interface SavedPalette extends PaletteData { id: string; name: string }
export interface PaletteLibrary { version: 1; palettes: SavedPalette[] }
export const EMPTY_PALETTE_LIBRARY: PaletteLibrary = { version: 1, palettes: [] }
export const MAX_PALETTE_FILE_BYTES = 1024 * 1024
const canonical = (color: string) => color.toLowerCase().replace(/^(.{7})ff$/, '$1')
const validColor = (color: unknown): color is string => typeof color === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(color)

export function paletteSlots(value: PaletteData): (string | null)[] { return value.slots ?? value.colors }
export function documentPalette(doc: PixelDocument): PaletteData { return { colors: doc.palette, slots: doc.paletteSlots } }
export function paletteFromSlots(slots: (string | null)[]): PaletteData {
  if (!slots.length || slots.length > 256 || !slots.every(c => c === null || validColor(c))) throw new Error('色板需要 1–256 个色槽，颜色需为 HEX 格式。')
  const normalized = slots.map(c => c === null ? null : canonical(c))
  return { colors: [...new Set(normalized.filter((c): c is string => c !== null))], slots: normalized }
}
export function normalizePalette(value: PaletteData): PaletteData {
  if (!value || typeof value !== 'object') throw new Error('色板格式无效。')
  if (value.slots === undefined) return { colors: normalizeColors(value.colors) }
  if (!Array.isArray(value.slots)) throw new Error('色板色槽格式无效。')
  const result = paletteFromSlots(value.slots)
  if (!Array.isArray(value.colors) || value.colors.length > 256 || !value.colors.every(validColor) || !samePalette([...new Set(value.colors.map(canonical))], result.colors))
    throw new Error('色板颜色与色槽不一致。')
  return result
}
export function applyPalette(doc: PixelDocument, value: PaletteData): void {
  const palette = normalizePalette(value)
  doc.palette = [...palette.colors]
  if (palette.slots) doc.paletteSlots = [...palette.slots]; else delete doc.paletteSlots
  if (!doc.palette.length) doc.paletteConstraint = false
}
export function samePaletteData(a: PaletteData, b: PaletteData): boolean {
  const left = paletteSlots(a), right = paletteSlots(b)
  return left.length === right.length && left.every((c, i) => c === null ? right[i] === null : right[i] !== null && canonical(c) === canonical(right[i]!))
}
/** Remove empty slots first; callers explicitly choose every occupied slot removed. */
export function resizePaletteSlots(slots: (string | null)[], count: number, removals: number[] = []): (string | null)[] {
  if (!Number.isInteger(count) || count < 1 || count > 256) throw new Error('色槽数量需为 1–256 的整数。')
  const removed = new Set(removals)
  if ([...removed].some(i => !Number.isInteger(i) || i < 0 || i >= slots.length)) throw new Error('请选择有效的色槽。')
  const kept = slots.filter((_, i) => !removed.has(i))
  while (kept.length > count) {
    const empty = kept.lastIndexOf(null)
    if (empty < 0) throw new Error('请勾选需要移除的颜色。')
    kept.splice(empty, 1)
  }
  return [...kept, ...Array<string | null>(Math.max(0, count - kept.length)).fill(null)]
}

export function normalizeColors(value: unknown): string[] {
  if (!Array.isArray(value) || !value.length || value.length > 256 ||
    !value.every(c => typeof c === 'string' && /^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(c)))
    throw new Error('色板需要 1–256 种 HEX 颜色，例如 #172038 或 #ffffff。')
  return [...new Set(value.map((c: string) => c.toLowerCase().replace(/^(.{7})ff$/, '$1')))]
}
export function paletteName(value: unknown): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 80) throw new Error('色板名称需为 1–80 个字符。')
  return value.trim()
}
export function validatePaletteLibrary(value: unknown): PaletteLibrary {
  const library = value as Partial<PaletteLibrary> | null
  if (!library || library.version !== 1 || !Array.isArray(library.palettes) || library.palettes.length > 128)
    throw new Error('色板库格式无效，最多可保存 128 个色板。')
  const names = new Set<string>(), ids = new Set<string>()
  const palettes = library.palettes.map(p => {
    if (!p || typeof p.id !== 'string' || !p.id || p.id.length > 100) throw new Error('色板标识无效。')
    const name = paletteName(p.name), key = name.toLowerCase()
    if (names.has(key) || ids.has(p.id)) throw new Error('色板名称或标识重复，请使用不同名称。')
    names.add(key); ids.add(p.id)
    return { id: p.id, name, ...normalizePalette(p) }
  })
  return { version: 1, palettes }
}
export function parsePaletteImport(bytes: Uint8Array, fallbackName: string): (PaletteData & { name: string })[] {
  if (bytes.byteLength > MAX_PALETTE_FILE_BYTES) throw new Error('色板文件超过 1 MiB，请选择较小的 JSON 文件。')
  let value: unknown
  try { value = JSON.parse(new TextDecoder().decode(bytes)) } catch { throw new Error('色板文件不是有效的 JSON。') }
  if (value && typeof value === 'object' && 'palettes' in value) return validatePaletteLibrary(value).palettes
  const single = value as (PaletteData & { name?: unknown }) | null
  return [{ name: paletteName(Array.isArray(value) ? fallbackName : single?.name ?? fallbackName), ...normalizePalette(Array.isArray(value) ? { colors: value } : single!) }]
}
export function samePalette(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((color, i) => canonical(color) === canonical(b[i]))
}
