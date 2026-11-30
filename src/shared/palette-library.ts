export interface SavedPalette { id: string; name: string; colors: string[] }
export interface PaletteLibrary { version: 1; palettes: SavedPalette[] }
export const EMPTY_PALETTE_LIBRARY: PaletteLibrary = { version: 1, palettes: [] }
export const MAX_PALETTE_FILE_BYTES = 1024 * 1024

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
    return { id: p.id, name, colors: normalizeColors(p.colors) }
  })
  return { version: 1, palettes }
}
export function parsePaletteImport(bytes: Uint8Array, fallbackName: string): { name: string; colors: string[] }[] {
  if (bytes.byteLength > MAX_PALETTE_FILE_BYTES) throw new Error('色板文件超过 1 MiB，请选择较小的 JSON 文件。')
  let value: unknown
  try { value = JSON.parse(new TextDecoder().decode(bytes)) } catch { throw new Error('色板文件不是有效的 JSON。') }
  if (value && typeof value === 'object' && 'palettes' in value) return validatePaletteLibrary(value).palettes
  const single = value as { name?: unknown; colors?: unknown } | null
  return [{ name: paletteName(Array.isArray(value) ? fallbackName : single?.name ?? fallbackName), colors: normalizeColors(Array.isArray(value) ? value : single?.colors) }]
}
export function samePalette(a: string[], b: string[]): boolean {
  const canonical = (color: string) => color.toLowerCase().replace(/^(.{7})ff$/, '$1')
  return a.length === b.length && a.every((color, i) => canonical(color) === canonical(b[i]))
}
