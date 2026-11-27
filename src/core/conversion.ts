import type { Color, ConversionSettings, ImageSource } from '../shared/types'
import { extractPalette, paletteMapper } from './color'
import { validateSize } from './document'

const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5]
export function convertImage(source: ImageSource, settings: ConversionSettings, progress?: (value: number) => void): { pixels: Uint8ClampedArray; palette: string[] } {
  validateSize(settings.width, settings.height)
  const { width, height } = settings, output = new Uint8ClampedArray(width * height * 4)
  const palette = settings.colorMode === 'extract' ? extractPalette(source.pixels, settings.colorCount) : settings.palette
  const map = settings.colorMode === 'original' ? null : paletteMapper(palette)
  const factor = (settings.fit === 'contain' ? Math.min(width / source.width, height / source.height) :
    Math.max(width / source.width, height / source.height)) * settings.zoom
  const displayedWidth = source.width * factor, displayedHeight = source.height * factor
  const left = (width - displayedWidth) / 2 + settings.offsetX, top = (height - displayedHeight) / 2 + settings.offsetY
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sx = (x + 0.5 - left) / factor, sy = (y + 0.5 - top) / factor
      if (sx < 0 || sy < 0 || sx >= source.width || sy >= source.height) continue
      let at = (Math.floor(sy) * source.width + Math.floor(sx)) * 4
      if (settings.sampling === 'representative' && factor < 0.5) {
        const samples = new Map<number, { at: number; count: number }>()
        const radius = Math.min(16, Math.max(1, Math.floor(0.5 / factor)))
        for (let yy = -radius; yy <= radius; yy += Math.max(1, Math.floor(radius / 3)))
          for (let xx = -radius; xx <= radius; xx += Math.max(1, Math.floor(radius / 3))) {
            const px = Math.max(0, Math.min(source.width - 1, Math.floor(sx + xx)))
            const py = Math.max(0, Math.min(source.height - 1, Math.floor(sy + yy)))
            const pos = (py * source.width + px) * 4
            const key = ((source.pixels[pos] >> 4) << 12) | ((source.pixels[pos + 1] >> 4) << 8) |
              ((source.pixels[pos + 2] >> 4) << 4) | (source.pixels[pos + 3] >> 4)
            const existing = samples.get(key)
            if (existing) existing.count++
            else samples.set(key, { at: pos, count: 1 })
          }
        at = [...samples.values()].sort((a, b) => b.count - a.count)[0]?.at ?? at
      }
      let color: Color = [source.pixels[at], source.pixels[at + 1], source.pixels[at + 2], source.pixels[at + 3]]
      if (settings.hardAlpha) color[3] = color[3] >= settings.alphaThreshold ? 255 : 0
      if (!color[3]) continue
      if (map) {
        if (settings.dither) {
          const offset = (bayer[(y % 4) * 4 + x % 4] / 16 - 0.5) * 32
          color = [Math.max(0, Math.min(255, color[0] + offset)), Math.max(0, Math.min(255, color[1] + offset)), Math.max(0, Math.min(255, color[2] + offset)), color[3]]
        }
        color = map(color)
      }
      output.set(color, (y * width + x) * 4)
    }
    if (y % 16 === 0) progress?.((y + 1) / height)
  }
  progress?.(1)
  return { pixels: output, palette }
}
