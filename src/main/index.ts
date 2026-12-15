import { t, DEFAULT_PREFERENCES, normalizePreferences, setLocale, validPreferences, type Preferences } from '../shared/i18n'
import { app, BrowserWindow, clipboard, ClipboardItem, dialog, ipcMain, Menu, nativeTheme, shell } from 'electron'
import { dirname, join, resolve, basename, relative, sep } from 'node:path'
import { existsSync } from 'node:fs'
import { readFile, writeFile, rename, mkdir, rm, stat } from 'node:fs/promises'
import type { ExportFile, RecoveryEntry } from '../shared/types'
import { RecoveryRepository } from './recovery'
import { deserializeProject } from '../core/project'
import { documentsEqual } from '../core/document-equality'
import { decodePNG } from '../core/png'
import { readGodotFiles } from './godot-files'
import { EMPTY_PALETTE_LIBRARY, MAX_PALETTE_FILE_BYTES, validatePaletteLibrary } from '../shared/palette-library'

let window: BrowserWindow | null = null
let dirty = false, closing = false
let pendingOpen: string | null = null
const allowedFiles = new Set<string>(), allowedDirectories = new Set<string>()
let clipboardCache: { systemPNG: Buffer; originalPNG: Uint8Array } | null = null
const statePath = () => join(app.getPath('userData'), 'recent.json')
const directoriesPath = () => join(app.getPath('userData'), 'directories.json')
const recoveryPath = () => join(app.getPath('userData'), 'recovery.pxdoc')
const preferencesPath = () => join(app.getPath('userData'), 'preferences.json')
const palettesPath = () => join(app.getPath('userData'), 'palettes.json')
let preferences: Preferences = { ...DEFAULT_PREFERENCES }

function applyPreferences(): void {
  setLocale(preferences.locale)
  nativeTheme.themeSource = preferences.theme
  window?.setBackgroundColor(preferences.theme === 'light' ? '#e9eaec' : '#292b2f')
  app.setAboutPanelOptions({ applicationName: t('像素工坊'), applicationVersion: '1.0.0', copyright: t('本地像素素材与逐帧动画工作台') })
}

async function atomicWrite(path: string, bytes: Uint8Array): Promise<void> {
  await mkdir(dirname(path), { recursive: true })
  const temporary = `${path}.${crypto.randomUUID()}.tmp`
  try { await writeFile(temporary, bytes); await rename(temporary, path) }
  finally { await rm(temporary, { force: true }).catch(() => {}) }
}
async function recent(): Promise<string[]> {
  try { const data = JSON.parse(await readFile(statePath(), 'utf8')); return Array.isArray(data) ? data.filter(v => typeof v === 'string').slice(0, 10) : [] }
  catch { return [] }
}
async function remember(path: string): Promise<void> {
  await atomicWrite(statePath(), Buffer.from(JSON.stringify([path, ...(await recent()).filter(v => v !== path)].slice(0, 10))))
}
async function readSelected(path: string): Promise<{ path: string; name: string; bytes: Uint8Array }> {
  const info = await stat(path)
  if (!info.isFile() || info.size > 300 * 1024 * 1024) throw new Error(t("文件不存在或超过 300 MiB。"))
  allowedFiles.add(resolve(path))
  return { path, name: basename(path), bytes: new Uint8Array(await readFile(path)) }
}
function resourcePrefix(directory: string): string {
  let parent = directory
  while (true) {
    if (existsSync(join(parent, 'project.godot'))) {
      const part = relative(parent, directory).split(sep).join('/')
      return `res://${part ? part + '/' : ''}`
    }
    if (dirname(parent) === parent) return ''
    parent = dirname(parent)
  }
}
function checkBytes(bytes: unknown): asserts bytes is Uint8Array {
  if (!(bytes instanceof Uint8Array) || bytes.length > 300 * 1024 * 1024) throw new Error(t("文件写入数据无效或过大。"))
}
function installIPC(): void {
  const recoveries = new RecoveryRepository(join(app.getPath('userData'), 'recoveries'))
  const handle = (channel: string, callback: (...args: any[]) => unknown): void => {
    ipcMain.handle(channel, (event, ...args) => {
      if (event.sender !== window?.webContents || event.senderFrame !== window?.webContents.mainFrame) throw new Error(t("文件操作来源无效。"))
      return callback(...args)
    })
  }
  handle('preferences:get', () => preferences)
  handle('palettes:get', async () => {
    try {
      if ((await stat(palettesPath())).size > MAX_PALETTE_FILE_BYTES) throw new Error(t('色板文件超过 1 MiB，请选择较小的 JSON 文件。'))
      return validatePaletteLibrary(JSON.parse(await readFile(palettesPath(), 'utf8')))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return EMPTY_PALETTE_LIBRARY
      throw error
    }
  })
  handle('palettes:set', async (value: unknown) => {
    const library = validatePaletteLibrary(value)
    await atomicWrite(palettesPath(), Buffer.from(JSON.stringify(library)))
  })
  handle('preferences:set', async (value: unknown) => {
    if (!validPreferences(value)) throw new Error(t('偏好设置无效，请检查数值范围。'))
    preferences = normalizePreferences(value)!
    applyPreferences(); createApplicationMenu()
    await atomicWrite(preferencesPath(), Buffer.from(JSON.stringify(preferences)))
  })
  handle('file:open-references', async () => {
    const result = await dialog.showOpenDialog(window!, { properties: ['openFile', 'multiSelections'], filters: [{ name: t('参考图'), extensions: ['png', 'jpg', 'jpeg', 'webp'] }] })
    if (result.canceled) return []
    if (result.filePaths.length > 32) throw new Error(t('一个项目最多添加 32 张参考图。'))
    let total = 0
    for (const path of result.filePaths) {
      const info = await stat(path)
      if (!info.isFile() || info.size > 32 * 1024 * 1024) throw new Error(t('单张参考图文件需在 32 MiB 以内。'))
      total += info.size
      if (total > 64 * 1024 * 1024) throw new Error(t('参考图文件合计需在 64 MiB 以内。'))
    }
    const files = []
    for (const path of result.filePaths) files.push(await readSelected(path))
    return files
  })
  handle('file:open-png-sequence', async () => {
    const result = await dialog.showOpenDialog(window!, { properties: ['openFile', 'multiSelections'], filters: [{ name: t('PNG 序列'), extensions: ['png'] }] })
    if (result.canceled) return []
    if (!result.filePaths.length || result.filePaths.length > 4096) throw new Error(t('PNG 序列需要 1–4096 张图片。'))
    let total = 0
    for (const path of result.filePaths) {
      const info = await stat(path)
      if (!info.isFile() || !/\.png$/i.test(path)) throw new Error(t('请选择 PNG 图片。'))
      total += info.size
      if (total > 300 * 1024 * 1024) throw new Error(t('PNG 序列文件总大小超过 300 MiB。'))
    }
    const files = []
    for (const path of result.filePaths) files.push(await readSelected(path))
    return files
  })
  handle('file:open', async (kind: string) => {
    const filters = kind === 'project' ? [{ name: t("像素项目与 Godot 动画"), extensions: ['pxdoc', 'tres', 'tscn'] }] :
      kind === 'image' ? [{ name: t("图片"), extensions: ['png', 'jpg', 'jpeg', 'webp'] }] : [{ name: 'JSON', extensions: ['json'] }]
    const result = await dialog.showOpenDialog(window!, { properties: ['openFile'], filters })
    if (result.canceled || !result.filePaths[0]) return null
    const file = await readSelected(result.filePaths[0])
    if (kind === 'project') await remember(file.path)
    return file
  })
  handle('file:register-dropped-project', async (path: string) => {
    if (typeof path !== 'string' || !/\.pxdoc$/i.test(path)) throw new Error(t('请选择像素项目文件。'))
    const normalized = resolve(path), info = await stat(normalized)
    if (!info.isFile() || info.size > 300 * 1024 * 1024) throw new Error(t("文件不存在或超过 300 MiB。"))
    allowedFiles.add(normalized); await remember(normalized)
    return normalized
  })
  handle('godot:read', async (path: string) => {
    if (typeof path !== 'string' || !allowedFiles.has(resolve(path))) throw new Error(t('请先通过系统对话框打开 Godot 资源。'))
    return readGodotFiles(path)
  })
  handle('file:save-project', async (bytes: Uint8Array, existing: string | null, name: string) => {
    checkBytes(bytes)
    let path = existing && allowedFiles.has(resolve(existing)) ? existing : null
    if (!path) {
      const result = await dialog.showSaveDialog(window!, { defaultPath: `${basename(name)}.pxdoc`, filters: [{ name: t("像素项目"), extensions: ['pxdoc'] }] })
      if (result.canceled || !result.filePath) return null
      path = result.filePath
    }
    await atomicWrite(path, bytes)
    allowedFiles.add(resolve(path)); await remember(path)
    return { path, name: basename(path) }
  })
  for (const [channel, extension] of [['file:save-png', 'png'], ['file:save-palette', 'json']]) handle(channel, async (bytes: Uint8Array, name: string) => {
    checkBytes(bytes)
    const result = await dialog.showSaveDialog(window!, { defaultPath: basename(name), filters: [{ name: extension.toUpperCase(), extensions: [extension] }] })
    if (result.canceled || !result.filePath) return null
    await atomicWrite(result.filePath, bytes); allowedFiles.add(resolve(result.filePath))
    return { path: result.filePath, name: basename(result.filePath) }
  })
  handle('export:directory', async (current?: string) => {
    const result = await dialog.showOpenDialog(window!, { title: t("选择素材导出目录"), defaultPath: current, properties: ['openDirectory', 'createDirectory'] })
    if (result.canceled || !result.filePaths[0]) return null
    const directory = resolve(result.filePaths[0])
    allowedDirectories.add(directory)
    await atomicWrite(directoriesPath(), Buffer.from(JSON.stringify([...allowedDirectories])))
    return { directory, resourcePrefix: resourcePrefix(directory) }
  })
  handle('export:write', async (directory: string, files: ExportFile[]) => {
    directory = resolve(directory)
    if (!allowedDirectories.has(directory)) throw new Error(t("请先通过系统对话框选择导出目录。"))
    if (!Array.isArray(files) || !files.length || files.length > 4097) throw new Error(t("导出文件数量无效。"))
    let total = 0
    const names = new Set<string>()
    for (const file of files) {
      if (!file || typeof file.name !== 'string' || basename(file.name) !== file.name || file.name === '.' || file.name === '..' ||
        names.has(file.name) || !/\.(png|json|tres|tscn)$/.test(file.name)) throw new Error(t("导出文件名无效。"))
      checkBytes(file.bytes); total += file.bytes.byteLength; names.add(file.name)
    }
    if (total > 300 * 1024 * 1024) throw new Error(t("导出文件组超过 300 MiB。"))
    const staging = join(directory, `.pixel-export-${crypto.randomUUID()}`)
    await mkdir(staging)
    const replaced: string[] = [], backedUp: string[] = []
    try {
      for (const file of files) await writeFile(join(staging, file.name), file.bytes)
      for (const file of files) {
        const target = join(directory, file.name)
        if (existsSync(target)) { await rename(target, join(staging, `${file.name}.bak`)); backedUp.push(file.name) }
        await rename(join(staging, file.name), target); replaced.push(file.name)
      }
    } catch (error) {
      for (const name of replaced) await rm(join(directory, name), { force: true }).catch(() => {})
      for (const name of backedUp) await rename(join(staging, `${name}.bak`), join(directory, name)).catch(() => {})
      throw new Error(t("\u5BFC\u51FA\u6587\u4EF6\u5199\u5165\u5931\u8D25\uFF1A{0}", [error instanceof Error ? error.message : String(error)]))
    } finally { await rm(staging, { recursive: true, force: true }).catch(() => {}) }
    return { directory, files: files.map(f => join(directory, f.name)) }
  })
  handle('recovery:write', (entry: Pick<RecoveryEntry, 'id' | 'path' | 'bytes'>, revision: number) => {
    if (!entry) throw new Error('Invalid recovery entry')
    checkBytes(entry.bytes)
    return recoveries.write(entry, revision)
  })
  handle('recovery:read', async () => {
    const entries = await recoveries.read()
    // Migrate old single-document records, ignoring the saved copies produced
    // by the former unconditional close handler.
    try {
      const info = await stat(recoveryPath())
      if (info.size <= 300 * 1024 * 1024) {
        const bytes = new Uint8Array(await readFile(recoveryPath())), doc = deserializeProject(bytes)
        let saved = false
        for (const path of await recent()) {
          try { if (documentsEqual(doc, deserializeProject(new Uint8Array(await readFile(path))))) { saved = true; break } } catch {}
        }
        if (!saved) {
          const entry = { id: crypto.randomUUID(), path: null, bytes, savedAt: info.mtimeMs }
          await recoveries.write(entry, 1); entries.push(entry)
        }
      }
      await rm(recoveryPath(), { force: true })
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
    return entries
  })
  handle('recovery:clear', (id: string, revision: number) => recoveries.clear(id, revision))
  handle('recent:list', recent)
  handle('recent:open', async (path: string) => {
    if (!(await recent()).includes(path)) throw new Error(t("此文件不在最近项目列表中。"))
    return readSelected(path)
  })
  handle('clipboard:image', async () => {
    const item = (await clipboard.read()).find(entry => entry.types.includes('image/png'))
    if (!item) return null
    const png = await item.getType('image/png')
    const systemPNG = Buffer.from(await png.arrayBuffer())
    const bytes = clipboardCache?.systemPNG.equals(systemPNG) ? clipboardCache.originalPNG : new Uint8Array(systemPNG)
    return decodePNG(bytes, t("剪贴板图片"))
  })
  handle('clipboard:copy', async (bytes: Uint8Array) => {
    checkBytes(bytes)
    await clipboard.write([new ClipboardItem({ 'image/png': new Blob([bytes.slice().buffer], { type: 'image/png' }) })])
    // macOS normalizes image representations through premultiplied pixels.
    // Keep our original PNG only while the system clipboard still matches.
    const item = (await clipboard.read()).find(entry => entry.types.includes('image/png'))
    clipboardCache = item ? { systemPNG: Buffer.from(await (await item.getType('image/png')).arrayBuffer()), originalPNG: bytes.slice() } : null
  })
  handle('shell:reveal', (path: string) => {
    const file = resolve(path)
    if (!allowedFiles.has(file) && !allowedDirectories.has(dirname(file)) && !allowedDirectories.has(file)) throw new Error(t("该目录未获授权。"))
    shell.showItemInFolder(file)
  })
  handle('document:finish-close', () => { closing = true; window?.close() })
  ipcMain.on('document:dirty', (event, value) => {
    if (event.sender !== window?.webContents || typeof value !== 'boolean') return
    dirty = value; window?.setDocumentEdited(value)
  })
}
function createWindow(): void {
  closing = false
  window = new BrowserWindow({
    width: 1360, height: 900, minWidth: 1024, minHeight: 680, title: t("像素工坊"), backgroundColor: preferences.theme === 'light' ? '#e9eaec' : '#292b2f',
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset' as const, trafficLightPosition: { x: 16, y: 12 } } : {}),
    webPreferences: { preload: join(__dirname, '../preload/index.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  })
  window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  // Handle editor accelerators once, before Chromium and the native menu.
  window.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown' || !(input.meta || input.control)) return
    const key = input.key.toLowerCase(), shift = input.shift
    const action = key === 'n' ? 'new' : key === 'o' ? shift ? 'import' : 'open' :
      key === 'w' ? 'close-tab' : key === 's' ? shift ? 'save-as' : 'save' : key === 'z' ? shift ? 'redo' : 'undo' :
      key === ',' && !shift && !input.alt ? 'preferences' : key === 'e' && shift ? 'export' : key === 'c' ? 'copy' : key === 'x' ? 'cut' : key === 'v' ? 'paste' : null
    if (action) { event.preventDefault(); window?.webContents.send('menu:action', action) }
  })
  window.webContents.on('will-navigate', (event, url) => {
    if (url !== window?.webContents.getURL()) event.preventDefault()
  })
  window.on('close', event => {
    if (!closing) { event.preventDefault(); window?.webContents.send('menu:action', 'close-window') }
  })
  window.webContents.on('did-finish-load', () => {
    if (pendingOpen) { window?.webContents.send('menu:action', `open-path:${pendingOpen}`); pendingOpen = null }
  })
  if (process.env.ELECTRON_RENDERER_URL) void window.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void window.loadFile(join(__dirname, '../renderer/index.html'))
  createApplicationMenu()
}
function createApplicationMenu(): void {
  const send = (action: string) => () => window?.webContents.send('menu:action', action)
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: t("像素工坊"), submenu: [
      { role: 'about', label: t('关于像素工坊') },
      { type: 'separator' }, { label: t('偏好设置'), accelerator: 'CmdOrCtrl+,', click: send('preferences') },
      ...(process.platform === 'darwin' ? [{ type: 'separator' as const }, { role: 'hide' as const, label: t('隐藏像素工坊') }, { role: 'hideOthers' as const, label: t('隐藏其他应用') }] : []),
      { type: 'separator' }, { role: 'quit', label: t('退出像素工坊') }
    ] },
    { label: t("文件"), submenu: [
      { label: t("新建画板"), accelerator: 'CmdOrCtrl+N', click: send('new') },
      { label: t("打开项目"), accelerator: 'CmdOrCtrl+O', click: send('open') },
      { label: t("导入图片"), accelerator: 'CmdOrCtrl+Shift+O', click: send('import') },
      { label: t("导入动画图集"), click: send('sheet') },
      { label: t("导入 PNG 序列"), click: send('sequence') },
      { type: 'separator' }, { label: t("保存项目"), accelerator: 'CmdOrCtrl+S', click: send('save') },
      { label: t("另存为"), accelerator: 'CmdOrCtrl+Shift+S', click: send('save-as') },
      { label: t("快速导出"), accelerator: 'CmdOrCtrl+Shift+E', click: send('export') },
      { type: 'separator' }, { label: t('关闭文件'), accelerator: 'CmdOrCtrl+W', click: send('close-tab') }
    ] },
    { label: t("编辑"), submenu: [
      { label: t("素材基准点"), click: send('pivot') },
      { label: t("调整颜色"), submenu: [
        { label: t("调整颜色…"), click: send('adjust') },
        { label: t("灰度"), click: send('grayscale') }, { label: t("反相"), click: send('invert') },
        { type: 'separator' }, { label: t("颜色平滑"), click: send('smoothing') }
      ] },
      { label: t('前景色填充'), click: send('fill-foreground') },
      { type: 'separator' },
      { label: t("撤销"), accelerator: 'CmdOrCtrl+Z', click: send('undo') },
      { label: t("重做"), accelerator: 'CmdOrCtrl+Shift+Z', click: send('redo') },
      { type: 'separator' }, { label: t("复制像素"), accelerator: 'CmdOrCtrl+C', click: send('copy') },
      { label: t("剪切像素"), accelerator: 'CmdOrCtrl+X', click: send('cut') }, { label: t("粘贴"), accelerator: 'CmdOrCtrl+V', click: send('paste') }
    ] },
    { label: t("视图"), submenu: [{ role: 'togglefullscreen', label: t('全屏') }, { label: t("实际像素"), click: send('actual') }, { label: t("适应画布"), click: send('fit') }, { role: 'toggleDevTools', label: t('开发者工具') }] },
    { label: t('窗口'), submenu: [{ role: 'minimize', label: t('最小化') }, { role: 'zoom', label: t('缩放窗口') }, ...(process.platform === 'darwin' ? [{ role: 'front' as const, label: t('前置所有窗口') }] : []), { role: 'close', label: t('关闭窗口') }] },
    { label: t('快捷键与帮助'), submenu: [{ label: t('如何绘制多帧'), click: send('help') }] }
  ]))
}
if (process.env.PIXEL_USER_DATA) app.setPath('userData', resolve(process.env.PIXEL_USER_DATA))
const ownsInstance = process.platform !== 'win32' || app.requestSingleInstanceLock()
if (!ownsInstance) app.quit()
function argumentFile(argv: string[]): string | undefined {
  return argv.slice(app.isPackaged ? 1 : 2).find(path => !path.startsWith('-') && /\.(pxdoc|tres|tscn)$/i.test(path))
}
async function queueOpen(path: string): Promise<void> {
  const file = await readSelected(resolve(path))
  await remember(file.path)
  pendingOpen = file.path
  if (window && !window.webContents.isLoading()) {
    window.webContents.send('menu:action', `open-path:${file.path}`)
    pendingOpen = null
  }
}
app.on('second-instance', (_event, argv) => {
  if (window?.isMinimized()) window.restore()
  window?.focus()
  const path = argumentFile(argv)
  if (path) void queueOpen(path).catch(() => {})
})
if (ownsInstance) app.whenReady().then(async () => {
  try {
    const value = normalizePreferences(JSON.parse(await readFile(preferencesPath(), 'utf8')))
    if (value) preferences = value
  } catch {}
  applyPreferences()
  try {
    const directories = JSON.parse(await readFile(directoriesPath(), 'utf8'))
    if (Array.isArray(directories)) for (const path of directories) if (typeof path === 'string') allowedDirectories.add(resolve(path))
  } catch {}
  if (process.platform === 'win32') {
    const path = argumentFile(process.argv)
    if (path) await queueOpen(path).catch(() => {})
  }
  installIPC(); createWindow()
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow() })
})
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit() })
app.on('open-file', (event, path) => {
  event.preventDefault()
  if (/\.(pxdoc|tres|tscn)$/i.test(path)) {
    void queueOpen(path).catch(() => {})
  }
})
