export type Color = [number, number, number, number]
export interface Point { x: number; y: number }
export interface Rect extends Point { width: number; height: number }
export interface Selection extends Rect { mask?: Uint8Array }
export interface ReferenceImage extends Rect {
  id: string
  name: string
  bytes: Uint8Array
  mime: 'image/png' | 'image/jpeg' | 'image/webp'
  sourceWidth: number
  sourceHeight: number
  opacity: number
  visible: boolean
  keepAspect: boolean
}
export type Direction = 'forward' | 'reverse' | 'pingpong'
export interface LayerAdjustment {
  settings: import('../core/color-adjustment').ColorAdjustment
  opacity: number
  clipped: boolean
  maskId?: string
  maskDisabled?: boolean
  frameIds?: string[]
  clipId?: string
}
export interface Layer { id: string; name: string; visible: boolean; locked: boolean; alphaLock: boolean; adjustment?: LayerAdjustment }
export interface Frame { id: string; durationMs: number }
export interface Clip {
  id: string; name: string; frameIds: string[]; direction: Direction; loop: boolean; speedMultiplier: number
}
export type ExportMode = 'png' | 'godot' | 'sheet' | 'sequence'
export interface ExportSettings {
  mode: ExportMode
  name: string
  directory?: string
  resourcePrefix?: string
  scale: number
  columns: number
  padding: number
  trim: boolean
  scene: boolean
  scope: 'all' | 'clip' | 'selected' | 'frames'
}
export interface PixelDocument {
  version: 1
  id: string
  name: string
  width: number
  height: number
  pivot?: Point
  references?: ReferenceImage[]
  palette: string[]
  paletteSlots?: (string | null)[]
  paletteConstraint: boolean
  layers: Layer[]
  frames: Frame[]
  cels: Record<string, Record<string, string | null>>
  contents: Record<string, Uint8ClampedArray>
  clips: Clip[]
  exportSettings: ExportSettings
}
export interface ImageSource { width: number; height: number; pixels: Uint8ClampedArray; name: string }
export interface GodotBundle {
  entry: string
  name: string
  sources: Record<string, string>
  textures: Record<string, Uint8Array>
  references: Record<string, Record<string, string>>
}
export interface ConversionSettings {
  width: number
  height: number
  fit: 'contain' | 'cover'
  offsetX: number
  offsetY: number
  zoom: number
  sampling: 'nearest' | 'representative'
  colorMode: 'original' | 'palette' | 'extract'
  colorCount: number
  palette: string[]
  dither: boolean
  hardAlpha: boolean
  alphaThreshold: number
}
export interface ExportFile { name: string; bytes: Uint8Array }
export interface DialogFile { path: string; name: string; bytes: Uint8Array }
export interface SavedResult { path: string; name: string }
export interface ExportResult { directory: string; files: string[] }
export interface RecoveryEntry { id: string; path: string | null; bytes: Uint8Array; savedAt: number }
export interface DesktopAPI {
  readonly platform: string
  getPreferences(): Promise<import('./i18n').Preferences>
  setPreferences(value: import('./i18n').Preferences): Promise<void>
  getPaletteLibrary(): Promise<import('./palette-library').PaletteLibrary>
  setPaletteLibrary(value: import('./palette-library').PaletteLibrary): Promise<void>
  openFile(kind: 'project' | 'image' | 'palette' | 'json'): Promise<DialogFile | null>
  droppedProjectPath(file: File): Promise<string | null>
  openPNGSequence(): Promise<DialogFile[]>
  openReferenceImages(): Promise<DialogFile[]>
  readGodot(path: string): Promise<GodotBundle>
  saveProject(bytes: Uint8Array, path: string | null, name: string): Promise<SavedResult | null>
  chooseExportDirectory(current?: string): Promise<{ directory: string; resourcePrefix: string } | null>
  exportFiles(directory: string, files: ExportFile[]): Promise<ExportResult>
  savePNG(bytes: Uint8Array, name: string): Promise<SavedResult | null>
  savePalette(bytes: Uint8Array, name: string): Promise<SavedResult | null>
  writeRecovery(entry: Pick<RecoveryEntry, 'id' | 'path' | 'bytes'>, revision: number): Promise<void>
  readRecovery(): Promise<RecoveryEntry[]>
  clearRecovery(id: string, revision: number): Promise<void>
  recentFiles(): Promise<string[]>
  openRecent(path: string): Promise<DialogFile>
  clipboardImage(): Promise<ImageSource | null>
  copyImage(bytes: Uint8Array): Promise<void>
  showInFolder(path: string): Promise<void>
  setDirty(dirty: boolean): void
  onMenu(callback: (action: string) => void): () => void
  finishClose(): Promise<void>
}
declare global { interface Window { desktop?: DesktopAPI } }
