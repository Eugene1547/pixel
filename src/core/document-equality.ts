import type { PixelDocument } from '../shared/types'

// Immutable snapshots share most pixel arrays. Cache the comparison so pointer,
// playback and view updates never rescan document pixels.
const comparisons = new WeakMap<PixelDocument, WeakMap<PixelDocument, boolean>>()
function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true
  if (a == null || b == null || typeof a !== 'object' || typeof b !== 'object') return false
  if (ArrayBuffer.isView(a) || ArrayBuffer.isView(b)) {
    if (!ArrayBuffer.isView(a) || !ArrayBuffer.isView(b) || a.byteLength !== b.byteLength) return false
    const left = new Uint8Array(a.buffer, a.byteOffset, a.byteLength), right = new Uint8Array(b.buffer, b.byteOffset, b.byteLength)
    return left.every((value, index) => value === right[index])
  }
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const left = a as Record<string, unknown>, right = b as Record<string, unknown>
  const keys = Object.keys(left).filter(key => left[key] !== undefined)
  return keys.length === Object.keys(right).filter(key => right[key] !== undefined).length &&
    keys.every(key => Object.hasOwn(right, key) && equal(left[key], right[key]))
}
export function documentsEqual(a: PixelDocument, b: PixelDocument): boolean {
  if (a === b) return true
  let cache = comparisons.get(a)
  if (!cache) { cache = new WeakMap(); comparisons.set(a, cache) }
  const result = cache.get(b)
  if (result !== undefined) return result
  const matches = equal(a, b)
  cache.set(b, matches)
  return matches
}
