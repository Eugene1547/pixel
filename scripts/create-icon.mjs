import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { encode } from 'fast-png'

const dir = new URL('../build/', import.meta.url)
await mkdir(new URL('icon.iconset/', dir), { recursive: true })
const bitmap = new Uint8Array(1024 * 1024 * 4)
const glyph = ['11110', '10001', '10001', '11110', '10000', '10000']
for (let y = 0; y < 1024; y++) for (let x = 0; x < 1024; x++) {
  const nearX = Math.max(172 - x, x - 852, 0), nearY = Math.max(172 - y, y - 852, 0)
  if (nearX * nearX + nearY * nearY > 148 * 148 || x < 24 || y < 24 || x >= 1000 || y >= 1000) continue
  let color = [32, 45, 61, 255]
  const gx = Math.floor((x - 266) / 100), gy = Math.floor((y - 210) / 100)
  if (gx >= 0 && gx < 5 && gy >= 0 && gy < 6 && glyph[gy][gx] === '1' && (x - 266) % 100 < 84 && (y - 210) % 100 < 84) color = [115, 190, 211, 255]
  if (x >= 680 && x < 764 && y >= 710 && y < 794) color = [230, 184, 92, 255]
  bitmap.set(color, (y * 1024 + x) * 4)
}
const png = Buffer.from(encode({ width: 1024, height: 1024, data: bitmap, channels: 4, depth: 8 }))
const origin = 'Original app icon authored locally by scripts/create-icon.mjs: a mint pixel letter P on a blue-gray rounded square with one warm gold pixel. No external image or generated asset source.'
const text = Buffer.from(`impeccable:prompt\0${origin}`, 'utf8'), chunk = Buffer.alloc(text.length + 12)
chunk.writeUInt32BE(text.length, 0); chunk.write('tEXt', 4); text.copy(chunk, 8)
let crc = 0xffffffff
for (const byte of chunk.subarray(4, text.length + 8)) {
  crc ^= byte
  for (let bit = 0; bit < 8; bit++) crc = crc >>> 1 ^ (crc & 1 ? 0xedb88320 : 0)
}
chunk.writeUInt32BE((crc ^ 0xffffffff) >>> 0, text.length + 8)
const withOrigin = bytes => bytes.includes(Buffer.from('impeccable:prompt\0')) ? bytes : Buffer.concat([bytes.subarray(0, -12), chunk, bytes.subarray(-12)])
await writeFile(new URL('icon.png', dir), withOrigin(png))
for (const size of [16, 32, 128, 256, 512]) for (const retina of [false, true]) {
  const output = new URL(`icon.iconset/icon_${size}x${size}${retina ? '@2x' : ''}.png`, dir)
  const result = spawnSync('sips', ['-z', String(size * (retina ? 2 : 1)), String(size * (retina ? 2 : 1)), new URL('icon.png', dir).pathname, '--out', output.pathname])
  if (result.status !== 0) throw new Error(result.stderr.toString())
  await writeFile(output, withOrigin(await readFile(output)))
}
const result = spawnSync('iconutil', ['-c', 'icns', new URL('icon.iconset/', dir).pathname, '-o', new URL('icon.icns', dir).pathname])
if (result.status !== 0) throw new Error(result.stderr.toString())
console.log('Created build/icon.icns — original pixel P icon, scripts/create-icon.mjs')
