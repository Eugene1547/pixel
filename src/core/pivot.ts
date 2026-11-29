import type { Point } from '../shared/types'

export function validatePivot(value: unknown): asserts value is Point {
  const point = value as Point | null
  if (!point || typeof point !== 'object' || Array.isArray(point) ||
    ![point.x, point.y].every(n => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 16384))
    throw new Error('基准点坐标需为 -16384–16384 的有限数值。')
}
