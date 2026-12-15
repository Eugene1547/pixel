import { createLucideIcon } from 'lucide-react'

// A selected contour with two anchors distinguishes the path-to-selection action
// from the fountain nib used for drawing paths.
export const PathSelectionIcon = createLucideIcon('PathSelection', [
  ['path', { d: 'M5 7C8 2 17 3 19 9S16 21 9 20 2 13 5 7Z', strokeDasharray: '2.5 2.5', key: 'contour' }],
  ['rect', { x: '3', y: '5', width: '4', height: '4', rx: '.5', fill: 'var(--panel)', key: 'first' }],
  ['rect', { x: '17', y: '7', width: '4', height: '4', rx: '.5', fill: 'var(--panel)', key: 'second' }]
])

export const TextureBrushIcon = createLucideIcon('TextureBrush', [
  ['path', { d: 'm9.5 10.5 8-8a2.8 2.8 0 0 1 4 4l-8 8M9.5 10.5l4 4m-4-4a4 4 0 0 0-4 4v2.5l3.5-.5a4 4 0 0 0 4.5-2.5', key: 'brush' }],
  ['path', { d: 'M3 19h.01M7 22h.01M12 19h.01', strokeWidth: '2.4', key: 'grain' }]
])
