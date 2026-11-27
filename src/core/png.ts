import { decode, encode } from 'fast-png'
import type { ImageSource } from '../shared/types'

export function encodePNG(pixels: Uint8ClampedArray, width: number, height: number): Uint8Array {
  if (pixels.length !== width * height * 4) throw new Error('PNG 编码失败：像素长度与尺寸不符。')
  return encode({ width, height, data: new Uint8Array(pixels), channels: 4, depth: 8 })
}
export function decodePNG(bytes: Uint8Array, name = 'image.png', maxPixels = 32 * 1024 * 1024): ImageSource {
  if (bytes.length < 24 || bytes[0] !== 137 || bytes[1] !== 80 || bytes[2] !== 78 || bytes[3] !== 71) throw new Error('图片不是有效 PNG。')
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const width = header.getUint32(16), height = header.getUint32(20)
  if (!width || !height || width * height > maxPixels) throw new Error('图片尺寸过大，请先缩小原图。')
  const decoded = decode(bytes), pixels = new Uint8ClampedArray(width * height * 4)
  const scale = 255 / (2 ** decoded.depth - 1)
  for (let i = 0; i < width * height; i++) {
    const at = i * decoded.channels, dest = i * 4
    if (decoded.palette) {
      const color = decoded.palette[decoded.data[at]]
      if (!color) throw new Error('PNG 调色板索引无效。')
      pixels.set([color[0], color[1], color[2], color[3] ?? 255], dest)
    } else if (decoded.channels === 1 || decoded.channels === 2) {
      pixels[dest] = pixels[dest + 1] = pixels[dest + 2] = decoded.data[at] * scale
      pixels[dest + 3] = decoded.channels === 2 ? decoded.data[at + 1] * scale : 255
    } else {
      pixels[dest] = decoded.data[at] * scale; pixels[dest + 1] = decoded.data[at + 1] * scale; pixels[dest + 2] = decoded.data[at + 2] * scale
      pixels[dest + 3] = decoded.channels === 4 ? decoded.data[at + 3] * scale : 255
    }
    if (!decoded.palette && decoded.transparency && Array.from(decoded.transparency).every((v, k) => v === decoded.data[at + k])) pixels[dest + 3] = 0
  }
  return { width, height, pixels, name }
}
