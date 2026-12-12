import { serializeProject, deserializeProject } from '../../../core/project'
import { buildExport } from '../../../core/export'
import { importGrid, importAsepriteSheet } from '../../../core/sheet-import'
import { remapDocument } from '../../../core/recolor'
import { smoothColors } from '../../../core/color-smoothing'
import { adjustColors } from '../../../core/color-adjustment'
import { setLocale } from '../../../shared/i18n'
import { importGodot } from '../../../core/godot-import'
import { decodeSequence, importSequence } from '../../../core/sequence-import'

self.onmessage = (event: MessageEvent) => {
  const { id, action, args } = event.data
  setLocale(event.data.locale === 'en' ? 'en' : 'zh-CN')
  try {
    const result = action === 'encode' ? serializeProject(args.doc) :
      action === 'decode' ? deserializeProject(args.bytes) :
      action === 'grid' ? importGrid(args.source, args.grid) :
      action === 'aseprite' ? importAsepriteSheet(args.source, args.json) :
      action === 'sequence-decode' ? decodeSequence(args.files, (stage, progress) => self.postMessage({ id, stage, progress })) :
      action === 'sequence' ? importSequence(args.sources, args.settings) :
      action === 'godot' ? importGodot(args.bundle) :
      action === 'recolor' ? (() => { remapDocument(args.doc, args.frames, args.selection); return args.doc })() :
      action === 'smooth' ? smoothColors(args.doc, args.frames, args.strength, (stage, progress) => self.postMessage({ id, stage, progress }), args.selection) :
      action === 'adjust' ? adjustColors(args.doc, args.frames, args.layers, args.selection, args.settings, (stage, progress) => self.postMessage({ id, stage, progress })) :
      buildExport(args.doc, args.settings, args.context, (stage, progress) => self.postMessage({ id, stage, progress }))
    self.postMessage({ id, result })
  } catch (error) { self.postMessage({ id, error: error instanceof Error ? error.message : String(error) }) }
}
