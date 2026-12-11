import { createLucideIcon } from 'lucide-react'

// A selected contour with two anchors distinguishes the path-to-selection action
// from the fountain nib used for drawing paths.
export const PathSelectionIcon = createLucideIcon('PathSelection', [
  ['path', { d: 'M5 7C8 2 17 3 19 9S16 21 9 20 2 13 5 7Z', strokeDasharray: '2.5 2.5', key: 'contour' }],
  ['rect', { x: '3', y: '5', width: '4', height: '4', rx: '.5', fill: 'var(--panel)', key: 'first' }],
  ['rect', { x: '17', y: '7', width: '4', height: '4', rx: '.5', fill: 'var(--panel)', key: 'second' }]
])
