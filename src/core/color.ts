import type { Color } from '../shared/types'

export function hexToColor(hex: string): Color {
  const value = hex.replace('#', '')
  if (!/^[a-f\d]{6}([a-f\d]{2})?$/i.test(value)) throw new Error('颜色格式应为 #RRGGBB 或 #RRGGBBAA。')
  return [parseInt(value.slice(0, 2), 16), parseInt(value.slice(2, 4), 16), parseInt(value.slice(4, 6), 16),
    value.length === 8 ? parseInt(value.slice(6, 8), 16) : 255]
}
export function colorToHex(color: ArrayLike<number>, alpha = false): string {
  return '#' + Array.from(color).slice(0, alpha ? 4 : 3).map(v => Math.round(v).toString(16).padStart(2, '0')).join('')
}
const linear = (v: number): number => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
export function oklab(color: Color): [number, number, number] {
  const r = linear(color[0] / 255), g = linear(color[1] / 255), b = linear(color[2] / 255)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s]
}
export function paletteMapper(palette: string[]): (color: Color) => Color {
  if (!palette.length) throw new Error('调色板至少需要一种颜色。')
  const colors = palette.map(hexToColor), labs = colors.map(oklab)
  const cache = new Map<number, Color>()
  return color => {
    if (!color[3]) return [0, 0, 0, 0]
    const key = (color[0] << 16) | (color[1] << 8) | color[2]
    const cached = cache.get(key)
    if (cached) return [cached[0], cached[1], cached[2], color[3]]
    const lab = oklab(color)
    let best = 0, distance = Infinity
    for (let i = 0; i < labs.length; i++) {
      const d = labs[i].reduce((sum, value, axis) => sum + (value - lab[axis]) ** 2, 0)
      if (d < distance) { distance = d; best = i }
    }
    const result: Color = [colors[best][0], colors[best][1], colors[best][2], color[3]]
    if (cache.size < 100000) cache.set(key, result)
    return result
  }
}
export function extractPalette(pixels: Uint8ClampedArray, count: number): string[] {
  count = Math.max(2, Math.min(256, Math.round(count)))
  const histogram = new Map<number, { color: Color; weight: number }>()
  const step = Math.max(1, Math.floor(pixels.length / 4 / 200000))
  for (let i = 0; i < pixels.length; i += 4 * step) {
    if (!pixels[i + 3]) continue
    const key = ((pixels[i] >> 3) << 10) | ((pixels[i + 1] >> 3) << 5) | (pixels[i + 2] >> 3)
    const entry = histogram.get(key)
    if (entry) entry.weight += pixels[i + 3] / 255
    else histogram.set(key, { color: [pixels[i], pixels[i + 1], pixels[i + 2], 255], weight: pixels[i + 3] / 255 })
  }
  const entries = [...histogram.values()].sort((a, b) => b.weight - a.weight)
  if (!entries.length) return ['#000000', '#ffffff']
  const selected = [entries[0]], labs = entries.map(e => oklab(e.color))
  const distances = new Float64Array(entries.length).fill(Infinity)
  while (selected.length < Math.min(count, entries.length)) {
    const last = oklab(selected[selected.length - 1].color)
    let bestIndex = -1, score = -1
    for (let i = 0; i < entries.length; i++) {
      const d = labs[i].reduce((sum, value, axis) => sum + (value - last[axis]) ** 2, 0)
      distances[i] = Math.min(distances[i], d)
      const weighted = distances[i] * Math.sqrt(entries[i].weight)
      if (weighted > score) { score = weighted; bestIndex = i }
    }
    if (bestIndex < 0 || score <= 0) break
    selected.push(entries[bestIndex])
  }
  return selected.sort((a, b) => oklab(a.color)[0] - oklab(b.color)[0]).map(e => colorToHex(e.color))
}
