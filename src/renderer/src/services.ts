import { t, errorText, getLocale } from '../../shared/i18n'
import type { DialogFile, ImageSource, PixelDocument, ExportFile, ReferenceImage } from '../../shared/types'
import { validateSize } from '../../core/document'
import { decodePNG } from '../../core/png'
import { MAX_REFERENCES, MAX_REFERENCE_BYTES, MAX_REFERENCE_FILE_BYTES, referenceMime, validateReferenceSource } from '../../core/reference'

let nextId = 0
const worker = new Worker(new URL('./workers/document.worker.ts', import.meta.url), { type: 'module' })
const requests = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>()
worker.onmessage = event => {
  if ('progress' in event.data) return
  const entry = requests.get(event.data.id)
  if (!entry) return
  requests.delete(event.data.id)
  if (event.data.error) entry.reject(new Error(errorText(event.data.error)))
  else entry.resolve(event.data.result)
}
worker.onerror = event => {
  for (const entry of requests.values()) entry.reject(new Error(t("\u9879\u76EE\u5904\u7406\u5931\u8D25\uFF1A{0}", [event.message])))
  requests.clear()
}
export function processDocument<T = any>(action: string, args: object): Promise<T> {
  return new Promise((resolve, reject) => {
    const id = ++nextId; requests.set(id, { resolve, reject }); worker.postMessage({ id, action, args, locale: getLocale() })
  })
}
export interface TaskProgress { progress: number; cancel?: () => void }
export type TaskHandler = (label: string | null, details?: TaskProgress) => void
export function processCancelable<T>(action: string, args: object, signal: AbortSignal, progress?: (stage: string, value: number) => void): Promise<T> {
  return new Promise((resolve, reject) => {
    const task = new Worker(new URL('./workers/document.worker.ts', import.meta.url), { type: 'module' })
    const cleanup = () => { task.terminate(); signal.removeEventListener('abort', cancel) }
    const cancel = () => { cleanup(); reject(new DOMException(t("已取消"), 'AbortError')) }
    signal.addEventListener('abort', cancel, { once: true })
    if (signal.aborted) { cancel(); return }
    task.onmessage = event => {
      if ('progress' in event.data) { progress?.(t(event.data.stage), event.data.progress); return }
      cleanup()
      if (event.data.error) reject(new Error(errorText(event.data.error))); else resolve(event.data.result)
    }
    task.onerror = event => { cleanup(); reject(new Error(t("\u7D20\u6750\u5904\u7406\u5931\u8D25\uFF1A{0}", [event.message]))) }
    task.postMessage({ id: 1, action, args, locale: getLocale() })
  })
}
export const encodeProject = (doc: PixelDocument) => processDocument<Uint8Array>('encode', { doc })
export function download(bytes: Uint8Array, name: string): void {
  const url = URL.createObjectURL(new Blob([bytes.slice().buffer]))
  const a = document.createElement('a'); a.href = url; a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}
export function webFile(accept: string): Promise<DialogFile | null> {
  return new Promise(resolve => {
    const input = document.createElement('input'); input.type = 'file'; input.accept = accept
    input.onchange = async () => {
      const file = input.files?.[0]
      resolve(file ? { name: file.name, path: '', bytes: new Uint8Array(await file.arrayBuffer()) } : null)
    }
    input.oncancel = () => resolve(null); input.click()
  })
}
export async function openFile(kind: 'project' | 'image' | 'palette' | 'json'): Promise<DialogFile | null> {
  return window.desktop ? window.desktop.openFile(kind) : webFile(kind === 'project' ? '.pxdoc,.tres,.tscn' : kind === 'image' ? 'image/png,image/jpeg,image/webp' : '.json')
}
export async function readSequenceFiles(files: File[]): Promise<DialogFile[]> {
  if (!files.length || files.length > 4096) throw new Error(t('PNG 序列需要 1–4096 张图片。'))
  if (files.some(file => !/\.png$/i.test(file.name))) throw new Error(t('请选择 PNG 图片。'))
  if (files.reduce((total, file) => total + file.size, 0) > 300 * 1024 * 1024) throw new Error(t('PNG 序列文件总大小超过 300 MiB。'))
  const result: DialogFile[] = []
  for (const file of files) result.push({ name: file.name, path: '', bytes: new Uint8Array(await file.arrayBuffer()) })
  return result
}
export function openPNGSequence(): Promise<DialogFile[]> {
  if (window.desktop) return window.desktop.openPNGSequence()
  return new Promise((resolve, reject) => {
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.png'; input.multiple = true
    input.onchange = () => { void readSequenceFiles(Array.from(input.files ?? [])).then(resolve, reject) }
    input.oncancel = () => resolve([]); input.click()
  })
}
export async function openGodot(file: DialogFile): Promise<PixelDocument> {
  if (!window.desktop) throw new Error(t('请在桌面应用中打开 Godot 动画，以读取关联纹理。'))
  let bundle
  try { bundle = await window.desktop.readGodot(file.path) }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    throw new Error(message.replace(/^(?:Error: )?Error invoking remote method 'godot:read': (?:Error: )?/, ''))
  }
  return processDocument<PixelDocument>('godot', { bundle })
}
export function openReferenceImages(): Promise<DialogFile[]> {
  if (window.desktop) return window.desktop.openReferenceImages()
  return new Promise((resolve, reject) => {
    const input = document.createElement('input'); input.type = 'file'; input.accept = '.png,.jpg,.jpeg,.webp'; input.multiple = true
    input.onchange = async () => {
      try {
        const files = Array.from(input.files ?? [])
        if (files.length > MAX_REFERENCES) throw new Error(t('一个项目最多添加 32 张参考图。'))
        if (files.some(file => file.size > MAX_REFERENCE_FILE_BYTES)) throw new Error(t('单张参考图文件需在 32 MiB 以内。'))
        if (files.reduce((sum, file) => sum + file.size, 0) > MAX_REFERENCE_BYTES) throw new Error(t('参考图文件合计需在 64 MiB 以内。'))
        resolve(await Promise.all(files.map(async file => ({ name: file.name, path: '', bytes: new Uint8Array(await file.arrayBuffer()) }))))
      } catch (error) { reject(error) }
    }
    input.oncancel = () => resolve([]); input.click()
  })
}
export async function readReferenceImage(file: DialogFile): Promise<ReferenceImage> {
  if (file.bytes.byteLength > MAX_REFERENCE_FILE_BYTES) throw new Error(t('单张参考图文件需在 32 MiB 以内。'))
  const mime = referenceMime(file.bytes)
  const bitmap = await createImageBitmap(new Blob([file.bytes.slice().buffer], { type: mime }))
  try {
    validateReferenceSource(bitmap.width, bitmap.height)
    return { id: crypto.randomUUID(), name: file.name.slice(0, 255), bytes: file.bytes, mime,
      sourceWidth: bitmap.width, sourceHeight: bitmap.height, x: 0, y: 0, width: bitmap.width, height: bitmap.height, opacity: 0.5, visible: true, keepAspect: true }
  } finally { bitmap.close() }
}
export async function readImage(file: DialogFile): Promise<ImageSource> {
  if (file.bytes[0] === 137) {
    const source = decodePNG(file.bytes, file.name)
    validateSize(source.width, source.height)
    return source
  }
  const bitmap = await createImageBitmap(new Blob([file.bytes.slice().buffer]))
  try {
    validateSize(bitmap.width, bitmap.height)
    const canvas = document.createElement('canvas'); canvas.width = bitmap.width; canvas.height = bitmap.height
    const context = canvas.getContext('2d')!; context.drawImage(bitmap, 0, 0)
    return { name: file.name, width: bitmap.width, height: bitmap.height, pixels: context.getImageData(0, 0, bitmap.width, bitmap.height).data }
  } finally { bitmap.close() }
}
export async function writeExport(directory: string, files: ExportFile[]): Promise<void> {
  if (window.desktop) { await window.desktop.exportFiles(directory, files); return }
  const { zipSync } = await import('fflate')
  if (files.length === 1) download(files[0].bytes, files[0].name)
  else download(zipSync(Object.fromEntries(files.map(file => [file.name, file.bytes]))), 'pixel-export.zip')
}
