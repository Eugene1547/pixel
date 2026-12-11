// Lucide v0.468.0 Pipette / PaintBucket paths, ISC license.
// A white outer stroke and dark inner stroke stay legible over any pixel color.
function iconCursor(paths: string[], x: number, y: number): string {
  const drawing = paths.map(d => `<path d="${d}"/>`).join('')
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="-2 -2 28 28"><g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="white" stroke-width="4">${drawing}</g><g stroke="#202124" stroke-width="2">${drawing}</g></g></svg>`
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") ${x} ${y}, crosshair`
}

export const eyedropperCursor = iconCursor([
  'm2 22 1-1h3l9-9', 'M3 21v-3l9-9',
  'm15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z'
], 4, 24)
export const fillCursor = iconCursor([
  'm19 11-8-8-8.6 8.6a2 2 0 0 0 0 2.8l5.2 5.2c.8.8 2 .8 2.8 0L19 11Z',
  'm5 2 5 5', 'M2 13h15', 'M22 20a2 2 0 1 1-4 0c0-1.6 1.7-2.4 2-4 .3 1.6 2 2.4 2 4Z'
], 21, 13)
export const penCursor = iconCursor([
  'm12 19 7-7 3 3-7 7-3-3Z', 'm18 13-1.5-7.5L2 2l3.5 14.5L13 18',
  'm2 2 7.5 7.5', 'M11.5 9.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z'
], 4, 4)
export const pathSelectionCursor = iconCursor([
  'M5 7C8 2 17 3 19 9S16 21 9 20 2 13 5 7Z',
  'M3 5h4v4H3Z', 'M17 7h4v4h-4Z'
], 7, 9)
