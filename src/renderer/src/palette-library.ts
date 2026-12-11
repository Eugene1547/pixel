import { create } from 'zustand'
import { t, errorText } from '../../shared/i18n'
import { EMPTY_PALETTE_LIBRARY, normalizePalette, paletteName, validatePaletteLibrary, type PaletteData, type PaletteLibrary, type SavedPalette } from '../../shared/palette-library'

const key = 'pixel-workshop.palette-library'
function readCache(): PaletteLibrary {
  try { return validatePaletteLibrary(JSON.parse(localStorage.getItem(key) ?? 'null')) } catch { return { ...EMPTY_PALETTE_LIBRARY, palettes: [] } }
}
interface LibraryState {
  palettes: SavedPalette[]
  activeId: string | null
  activeDocumentId: string | null
  ready: boolean
  busy: boolean
  error: string
}
export const usePaletteLibrary = create<LibraryState>(() => ({
  palettes: readCache().palettes, activeId: null, activeDocumentId: null, ready: !window.desktop, busy: false, error: ''
}))
let initialization: Promise<void> | undefined, pending: Promise<unknown> = Promise.resolve()
export function initializePaletteLibrary(): Promise<void> {
  if (!window.desktop || usePaletteLibrary.getState().ready) return Promise.resolve()
  if (initialization) return initialization
  initialization = window.desktop.getPaletteLibrary().then(value => {
    const library = validatePaletteLibrary(value)
    try { localStorage.setItem(key, JSON.stringify(library)) } catch {}
    usePaletteLibrary.setState({ palettes: library.palettes, ready: true, error: '' })
  }).catch(error => {
    usePaletteLibrary.setState({ error: t('色板库读取失败：{0}', [errorText(String(error))]) })
  }).finally(() => { initialization = undefined })
  return initialization
}
function mutate(change: (palettes: SavedPalette[]) => SavedPalette[]): Promise<void> {
  const operation = pending.then(async () => {
    const state = usePaletteLibrary.getState()
    if (!state.ready) throw new Error(t('色板库尚未读取，请重试。'))
    usePaletteLibrary.setState({ busy: true, error: '' })
    const next = validatePaletteLibrary({ version: 1, palettes: change(state.palettes.map(p => ({ ...p, colors: [...p.colors], ...(p.slots ? { slots: [...p.slots] } : {}) }))) })
    if (window.desktop) await window.desktop.setPaletteLibrary(next)
    else {
      try { localStorage.setItem(key, JSON.stringify(next)) } catch { throw new Error(t('浏览器无法保存色板，请检查存储空间。')) }
    }
    if (window.desktop) { try { localStorage.setItem(key, JSON.stringify(next)) } catch {} }
    usePaletteLibrary.setState({ palettes: next.palettes })
  }).catch(error => {
    const message = t('色板库保存失败：{0}', [errorText(String(error))])
    usePaletteLibrary.setState({ error: message })
    throw new Error(message)
  }).finally(() => usePaletteLibrary.setState({ busy: false }))
  pending = operation.catch(() => {})
  return operation
}
export async function saveLibraryPalette(name: string, colors: string[], updateId?: string, slots?: (string | null)[]): Promise<string> {
  const nextId = updateId ?? crypto.randomUUID(), normalized = normalizePalette({ colors, slots }), title = paletteName(name)
  await mutate(palettes => {
    if (palettes.some(p => p.id !== updateId && p.name.toLowerCase() === title.toLowerCase())) throw new Error(t('已有同名色板，请换个名称。'))
    const index = palettes.findIndex(p => p.id === updateId)
    if (updateId && index < 0) throw new Error(t('此色板已被删除，请另存为新色板。'))
    const item = { id: nextId, name: title, ...normalized }
    if (index < 0) palettes.push(item); else palettes[index] = item
    return palettes
  })
  return nextId
}
export function renameLibraryPalette(id: string, name: string): Promise<void> {
  const title = paletteName(name)
  return mutate(palettes => {
    const item = palettes.find(p => p.id === id)
    if (!item) throw new Error(t('此色板已被删除，请另存为新色板。'))
    item.name = title
    return palettes
  })
}
export function deleteLibraryPalette(id: string): Promise<void> {
  return mutate(palettes => palettes.filter(p => p.id !== id))
}
export async function importLibraryPalettes(items: (PaletteData & { name: string })[]): Promise<string[]> {
  const ids: string[] = []
  await mutate(palettes => {
    for (const item of items) {
      const base = paletteName(item.name), names = new Set(palettes.map(p => p.name.toLowerCase()))
      let name = base, suffix = 2
      while (names.has(name.toLowerCase())) { const ending = ` (${suffix++})`; name = base.slice(0, 80 - ending.length) + ending }
      const id = crypto.randomUUID()
      palettes.push({ id, name, ...normalizePalette(item) }); ids.push(id)
    }
    return palettes
  })
  return ids
}
