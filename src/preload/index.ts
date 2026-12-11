import { contextBridge, ipcRenderer, webUtils } from 'electron'
import type { DesktopAPI } from '../shared/types'

const api: DesktopAPI = {
  platform: process.platform,
  getPreferences: () => ipcRenderer.invoke('preferences:get'),
  setPreferences: value => ipcRenderer.invoke('preferences:set', value),
  getPaletteLibrary: () => ipcRenderer.invoke('palettes:get'),
  setPaletteLibrary: value => ipcRenderer.invoke('palettes:set', value),
  openFile: kind => ipcRenderer.invoke('file:open', kind),
  droppedProjectPath: file => {
    const path = webUtils.getPathForFile(file)
    return path ? ipcRenderer.invoke('file:register-dropped-project', path) : Promise.resolve(null)
  },
  openPNGSequence: () => ipcRenderer.invoke('file:open-png-sequence'),
  openReferenceImages: () => ipcRenderer.invoke('file:open-references'),
  readGodot: path => ipcRenderer.invoke('godot:read', path),
  saveProject: (bytes, path, name) => ipcRenderer.invoke('file:save-project', bytes, path, name),
  chooseExportDirectory: current => ipcRenderer.invoke('export:directory', current),
  exportFiles: (directory, files) => ipcRenderer.invoke('export:write', directory, files),
  savePNG: (bytes, name) => ipcRenderer.invoke('file:save-png', bytes, name),
  savePalette: (bytes, name) => ipcRenderer.invoke('file:save-palette', bytes, name),
  writeRecovery: (entry, revision) => ipcRenderer.invoke('recovery:write', entry, revision),
  readRecovery: () => ipcRenderer.invoke('recovery:read'),
  clearRecovery: (id, revision) => ipcRenderer.invoke('recovery:clear', id, revision),
  recentFiles: () => ipcRenderer.invoke('recent:list'),
  openRecent: path => ipcRenderer.invoke('recent:open', path),
  clipboardImage: () => ipcRenderer.invoke('clipboard:image'),
  copyImage: bytes => ipcRenderer.invoke('clipboard:copy', bytes),
  showInFolder: path => ipcRenderer.invoke('shell:reveal', path),
  setDirty: dirty => ipcRenderer.send('document:dirty', dirty),
  finishClose: () => ipcRenderer.invoke('document:finish-close'),
  onMenu: callback => {
    const listener = (_event: Electron.IpcRendererEvent, action: string) => callback(action)
    ipcRenderer.on('menu:action', listener)
    return () => ipcRenderer.removeListener('menu:action', listener)
  }
}
contextBridge.exposeInMainWorld('desktop', api)
