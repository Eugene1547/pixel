import type { Point, Selection } from '../shared/types'

export function selected(selection: Selection | null, x: number, y: number): boolean {
  if (!selection) return true
  const dx = x - selection.x, dy = y - selection.y
  return dx >= 0 && dy >= 0 && dx < selection.width && dy < selection.height &&
    (!selection.mask || !!selection.mask[dy * selection.width + dx])
}

function bounds(mask: Uint8Array, width: number, height: number): Selection {
  let left = width, top = height, right = -1, bottom = -1
  for (let i = 0; i < mask.length; i++) if (mask[i]) {
    const x = i % width, y = Math.floor(i / width)
    left = Math.min(left, x); right = Math.max(right, x); top = Math.min(top, y); bottom = Math.max(bottom, y)
  }
  if (right < 0) return { x: 0, y: 0, width: 0, height: 0, mask: new Uint8Array() }
  const w = right - left + 1, h = bottom - top + 1, cropped = new Uint8Array(w * h)
  for (let y = 0; y < h; y++) cropped.set(mask.subarray((top + y) * width + left, (top + y) * width + left + w), y * w)
  return { x: left, y: top, width: w, height: h, mask: cropped }
}
export { bounds as selectionFromMask }

export type SelectionMode = 'replace' | 'add' | 'subtract'

export function combineSelection(base: Selection | null, next: Selection, mode: SelectionMode, width: number, height: number): Selection | null {
  if (mode === 'replace' || !base) return mode !== 'subtract' && next.width && next.height ? next : null
  const adding = mode === 'add'
  const left = Math.max(0, adding ? Math.min(base.x, next.x) : base.x)
  const top = Math.max(0, adding ? Math.min(base.y, next.y) : base.y)
  const right = Math.min(width, adding ? Math.max(base.x + base.width, next.x + next.width) : base.x + base.width)
  const bottom = Math.min(height, adding ? Math.max(base.y + base.height, next.y + next.height) : base.y + base.height)
  if (right <= left || bottom <= top) return null
  const stride = right - left, mask = new Uint8Array(stride * (bottom - top))
  for (let y = top; y < bottom; y++) for (let x = left; x < right; x++) {
    const wasSelected = selected(base, x, y), isSelected = selected(next, x, y)
    mask[(y - top) * stride + x - left] = Number(adding ? wasSelected || isSelected : wasSelected && !isSelected)
  }
  const result = bounds(mask, stride, bottom - top)
  return result.width ? { ...result, x: result.x + left, y: result.y + top } : null
}

/** Compare visible RGBA, so invisible RGB values never split a transparent region. */
export function colorSelection(pixels: Uint8ClampedArray, width: number, height: number, point: Point, tolerance = 0, contiguous = true): Selection {
  if (!Number.isInteger(point.x) || !Number.isInteger(point.y) || point.x < 0 || point.y < 0 || point.x >= width || point.y >= height ||
    pixels.length !== width * height * 4) return bounds(new Uint8Array(), width, height)
  const seed = (point.y * width + point.x) * 4, limit = Math.max(0, Math.min(255, tolerance)), mask = new Uint8Array(width * height)
  const matches = (index: number) => {
    const at = index * 4, alpha = pixels[at + 3], seedAlpha = pixels[seed + 3]
    if (Math.abs(alpha - seedAlpha) > limit) return false
    for (let c = 0; c < 3; c++) if (Math.abs(pixels[at + c] * alpha / 255 - pixels[seed + c] * seedAlpha / 255) > limit) return false
    return true
  }
  if (!contiguous) {
    for (let i = 0; i < mask.length; i++) if (matches(i)) mask[i] = 1
  } else {
    const seen = new Uint8Array(mask.length), queue = new Int32Array(mask.length)
    let head = 0, tail = 0
    const visit = (i: number) => { if (!seen[i]) { seen[i] = 1; queue[tail++] = i } }
    visit(point.y * width + point.x)
    while (head < tail) {
      const i = queue[head++]
      if (!matches(i)) continue
      mask[i] = 1
      const x = i % width, y = Math.floor(i / width)
      if (x) visit(i - 1)
      if (x + 1 < width) visit(i + 1)
      if (y) visit(i - width)
      if (y + 1 < height) visit(i + width)
    }
  }
  return bounds(mask, width, height)
}

export function moveSelection(selection: Selection, width: number, height: number, dx: number, dy: number, wrap = false): Selection {
  const mask = new Uint8Array(width * height)
  for (let y = selection.y; y < selection.y + selection.height; y++) for (let x = selection.x; x < selection.x + selection.width; x++) if (selected(selection, x, y)) {
    const nx = wrap ? ((x + dx) % width + width) % width : x + dx
    const ny = wrap ? ((y + dy) % height + height) % height : y + dy
    if (nx >= 0 && ny >= 0 && nx < width && ny < height) mask[ny * width + nx] = 1
  }
  return bounds(mask, width, height)
}

export function flipSelection(selection: Selection, axis: 'x' | 'y'): Selection {
  if (!selection.mask) return selection
  const mask = new Uint8Array(selection.mask.length)
  for (let y = 0; y < selection.height; y++) for (let x = 0; x < selection.width; x++)
    mask[(axis === 'y' ? selection.height - 1 - y : y) * selection.width + (axis === 'x' ? selection.width - 1 - x : x)] = selection.mask[y * selection.width + x]
  return { ...selection, mask }
}

export function selectionCount(selection: Selection): number {
  return selection.mask ? selection.mask.reduce((sum, value) => sum + (value ? 1 : 0), 0) : selection.width * selection.height
}
