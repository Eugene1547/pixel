import { addFrame, createDocument, editablePixels, newClip } from './document'
import { hexToColor } from './color'

/** Original pixel art drawn for this application's local example. */
export function exampleDocument() {
  const doc = createDocument(32, 32, '林间小精灵')
  const rows = [
    '        ss        ',
    '       sggs       ',
    '        gg        ',
    '      sssss       ',
    '    ssaaaaass     ',
    '   saaaaaaaaass   ',
    '  saaaaaaaaaaaas  ',
    ' saaaaaaaaabbbbas ',
    ' saaaaaaaabbbbbbas',
    'saaaaaaaabbbbbbbbs',
    'saaaeeaaabbeeabbb s',
    'saaaeewaaabeewabb s',
    'saaaaaaaabbbbbbbbs',
    'saaaaaaaabbbbbbbbs',
    ' saaacccabbbbbbas ',
    ' saaaaacbbbbbbbas ',
    '  saaaaabbbbbbas  ',
    '   saaaabbbbass   ',
    '    sssssssss     '
  ]
  const colors: Record<string, string> = { s: '#172038', a: '#a9c777', b: '#7da354', g: '#58754a', e: '#172038', w: '#f2f3e8', c: '#d49c87' }
  for (let frame = 0; frame < 4; frame++) {
    const fid = frame ? addFrame(doc, doc.frames[frame - 1].id, 'blank') : doc.frames[0].id
    const pixels = editablePixels(doc, fid, doc.layers[0].id), dy = [0, -1, -2, -1][frame]
    rows.forEach((row, y) => [...row].forEach((char, x) => {
      if (colors[char]) pixels.set(hexToColor(colors[char]), ((y + 7 + dy) * 32 + x + 6) * 4)
    }))
    doc.frames[frame].durationMs = [150, 100, 150, 100][frame]
  }
  doc.layers[0].name = '小精灵'
  const clip = newClip(doc, doc.frames.map(f => f.id)); clip.name = 'idle'
  doc.exportSettings = { ...doc.exportSettings, mode: 'godot', name: 'forest_spirit', columns: 4 }
  return doc
}
