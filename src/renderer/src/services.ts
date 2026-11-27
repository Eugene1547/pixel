import { t, errorText, getLocale } from '../../shared/i18n'
import type { DialogFile, ImageSource, PixelDocument, ExportFile } from '../../shared/types'
import { decodePNG } from '../../core/png'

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
export async function readImage(file: DialogFile): Promise<ImageSource> {
  if (file.bytes[0] === 137) return decodePNG(file.bytes, file.name)
  const bitmap = await createImageBitmap(new Blob([file.bytes.slice().buffer]))
  try {
    if (bitmap.width * bitmap.height > 32 * 1024 * 1024) throw new Error(t("原图过大，请缩小至 32M 像素以内。"))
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
