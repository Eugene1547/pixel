import { t, errorText } from '../../shared/i18n'
import { desktopPlatform, foregroundFillHint, shortcutHint } from '../../shared/shortcuts'
import { textureSize } from '../../core/texture-brush'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, FilePlus2, FolderOpen, ImagePlus, Save, Undo2, Redo2, Download, LoaderCircle, CheckCircle2, AlertCircle, X, Film, CircleHelp } from 'lucide-react'
import type { ImageSource, PixelDocument, RecoveryEntry } from '../../shared/types'
import { exampleDocument } from '../../core/example'
import { clipSequence, frameAtTime } from '../../core/animation'
import { encodePNG } from '../../core/png'
import { editorSessions, sessionDirty, useEditor } from './store'
import { clearSessionRecovery, currentRecoveryRevision, recoveryRevision } from './recovery'
import { DocumentTabs } from './components/DocumentTabs'
import { AuxiliaryPanel } from './components/AuxiliaryPanel'
import { ColorSmoothingDialog } from './components/ColorSmoothingDialog'
import { ColorAdjustmentDialog } from './components/ColorAdjustmentDialog'
import { PreferencesDialog } from './components/PreferencesDialog'
import { adjustmentDefaults, type AdjustmentResult } from '../../core/color-adjustment'
import { encodeProject, download, openFile, openGodot, openPNGSequence, readSequenceFiles, processCancelable, processDocument, readImage, type TaskProgress } from './services'
import { sequenceSize } from '../../core/sequence-import'
import { CanvasView, fittedZoom } from './components/CanvasView'
import { SidePanel, Timeline, ToolOptions, ToolRail, toolKeys } from './components/Panels'
import { SizeDialog, ImageImportDialog, ExportDialog, performExport } from './components/Dialogs'
import { SheetDialog, SequenceDialog, PivotDialog } from './components/AnimationImportDialogs'
import { IconButton, Modal, TooltipHost } from './components/common'
import { selectionCount } from '../../core/selection'
import { usePreferences } from './preferences'

function isTextEditor(node: Element | null): boolean {
  const field = node?.closest('input, textarea, [contenteditable="true"]')
  return field instanceof HTMLTextAreaElement || (field instanceof HTMLElement && field.isContentEditable) ||
    (field instanceof HTMLInputElement && !['checkbox', 'radio', 'range', 'color', 'button', 'submit', 'reset', 'image', 'hidden'].includes(field.type))
}

export default function App() {
  const preferences = usePreferences()
  const s = useEditor(), [modal, setModal] = useState<'new' | 'resize' | 'convert' | 'sheet' | 'sequence' | 'pivot' | 'smoothing' | 'adjust' | 'export' | 'help' | 'preferences' | null>(null)
  const [sequenceSources, setSequenceSources] = useState<ImageSource[]>([])
  const [source, setSource] = useState<ImageSource | null>(null), [busy, setBusy] = useState<string | null>(null), [menu, setMenu] = useState(false), [recent, setRecent] = useState<string[]>([]), [recovery, setRecovery] = useState<RecoveryEntry[]>([])
  const [closeRequest, setCloseRequest] = useState<{ name: string; resolve: (choice: 'save' | 'discard' | 'cancel') => void } | null>(null)
  const closingRef = useRef(false)
  const close = useCallback(() => { setModal(null); setSequenceSources([]) }, []), busyRef = useRef(false), localClipboard = useRef<{ pixels: Uint8ClampedArray; width: number; height: number } | null>(null), actions = useRef<(action: string) => void>(() => {})
  const dirty = sessionDirty(s)
  const sessions = useMemo(() => editorSessions(s), [s.sessions, s.activeSessionId, s.doc, s.savedDoc, s.path, s.floating])
  const fileMenuRef = useRef<HTMLDivElement>(null), fileMenuButtonRef = useRef<HTMLButtonElement>(null), menuEntry = useRef<'first' | 'last'>('first')
  const closeMenu = () => { setMenu(false); fileMenuButtonRef.current?.focus() }
  const menuKey = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(fileMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? [])
    const index = items.indexOf(document.activeElement as HTMLButtonElement)
    if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
      e.preventDefault()
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : (index + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
      items[next]?.focus()
    } else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); closeMenu() }
  }
  useEffect(() => {
    if (!menu) return
    const items = fileMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]')
    items?.[menuEntry.current === 'last' ? items.length - 1 : 0]?.focus()
  }, [menu])
  const [taskProgress, setTaskProgress] = useState<TaskProgress | undefined>()
  const setTask = useCallback((label: string | null, details?: TaskProgress) => { busyRef.current = !!label; setBusy(label); setTaskProgress(details) }, [])
  const importImage = async (sheet = false) => {
    setTask(t("正在读取图片…"))
    try { const file = await openFile('image'); if (file) { setSource(await readImage(file)); setModal(sheet ? 'sheet' : 'convert') } } catch (e) { s.notify(t("\u56FE\u7247\u8BFB\u53D6\u5931\u8D25\uFF1A{0}", [String(e)]), 'error') } finally { setTask(null) }
  }
  const importSequence = async (dropped?: File[]) => {
    const controller = new AbortController(), cancel = () => controller.abort()
    setTask(t('正在读取 PNG 序列…'), { progress: 0, cancel })
    try {
      const files = dropped ? await readSequenceFiles(dropped) : await openPNGSequence()
      if (!files.length || controller.signal.aborted) return
      const sources = await processCancelable<ImageSource[]>('sequence-decode', { files }, controller.signal, (label, progress) => setTask(label, { progress, cancel }))
      sequenceSize(sources)
      setSequenceSources(sources); setModal('sequence')
    } catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) s.notify(t('PNG 序列读取失败：{0}', [errorText(e)]), 'error') }
    finally { setTask(null) }
  }
  const loadFile = async (path?: string) => {
    if (path) {
      const existing = editorSessions(useEditor.getState()).find(session => session.path === path)
      if (existing) { s.activateSession(existing.sessionId); return }
    }
    setTask(t("正在打开项目…"))
    try {
      const file = path && window.desktop ? await window.desktop.openRecent(path) : await openFile('project')
      if (!file) return
      const existing = file.path && editorSessions(useEditor.getState()).find(session => session.path === file.path)
      if (existing) { s.activateSession(existing.sessionId); return }
      const godot = /\.(tres|tscn)$/i.test(file.name)
      const doc = godot ? await openGodot(file) : await processDocument<PixelDocument>('decode', { bytes: file.bytes })
      s.load(doc, godot ? null : file.path || null, !godot); setModal(null); s.notify(t(godot ? 'Godot 动画已打开，可另存为 .pxdoc 继续编辑。' : "项目已打开"), 'success')
      if (window.desktop) setRecent(await window.desktop.recentFiles())
    } catch (e) { s.notify(t("\u9879\u76EE\u6253\u5F00\u5931\u8D25\uFF1A{0}", [errorText(e)]), 'error') } finally { setTask(null) }
  }
  const save = async (as = false, sessionId = useEditor.getState().activeSessionId): Promise<boolean> => {
    const current = editorSessions(useEditor.getState()).find(session => session.sessionId === sessionId)
    if (!current) return false
    if (current.floating) { s.notify(t("请先确认浮动内容，再保存。"), 'error'); return false }
    setTask(t("正在保存项目…"))
    try {
      const snapshot = current.doc, bytes = await encodeProject(snapshot)
      if (window.desktop) {
        const result = await window.desktop.saveProject(bytes, as ? null : current.path, snapshot.name)
        if (!result) return false
        s.markSaved(sessionId, snapshot, result.path); setRecent(await window.desktop.recentFiles())
      } else { download(bytes, `${snapshot.name}.pxdoc`); s.markSaved(sessionId, snapshot, current.path) }
      const latest = editorSessions(useEditor.getState()).find(session => session.sessionId === sessionId)
      if (!latest || !sessionDirty(latest)) await clearSessionRecovery(sessionId)
      s.notify(t("项目已保存"), 'success')
      return true
    } catch (e) { s.notify(t("\u9879\u76EE\u4FDD\u5B58\u5931\u8D25\uFF1A{0}", [String(e)]), 'error'); return false } finally { setTask(null) }
  }
  const closeDocument = async (sessionId: string): Promise<boolean> => {
    const current = editorSessions(useEditor.getState()).find(session => session.sessionId === sessionId)
    if (!current) return true
    if (sessionDirty(current)) {
      const choice = await new Promise<'save' | 'discard' | 'cancel'>(resolve => setCloseRequest({ name: current.doc.name, resolve }))
      if (choice === 'cancel') return false
      if (choice === 'save') {
        if (!await save(false, sessionId)) return false
        const latest = editorSessions(useEditor.getState()).find(session => session.sessionId === sessionId)
        if (latest && sessionDirty(latest)) return false
      }
    }
    await clearSessionRecovery(sessionId)
    s.closeSession(sessionId)
    return true
  }
  const closeDocuments = async (sessionIds: string[], finishWindow = false) => {
    if (busyRef.current || closingRef.current) return
    closingRef.current = true
    try {
      for (const sessionId of sessionIds) if (!await closeDocument(sessionId)) return
      if (finishWindow) await window.desktop?.finishClose()
    } catch (e) { s.notify(t('关闭项目失败：{0}', [errorText(e)]), 'error') }
    finally { closingRef.current = false }
  }
  const command = async (action: string) => {
    if (menu) fileMenuButtonRef.current?.focus()
    setMenu(false)
    const current = useEditor.getState(), focused = document.activeElement
    if (['copy', 'cut', 'paste', 'undo', 'redo', 'select-all'].includes(action) && isTextEditor(focused)) {
      document.execCommand(action === 'select-all' ? 'selectAll' : action); return
    }
    if (action === 'close-window') { await closeDocuments(editorSessions(current).map(session => session.sessionId), true); return }
    if (action === 'close-tab') { await closeDocuments([current.activeSessionId]); return }
    if (closingRef.current) return
    if (busyRef.current) return
    if (action.startsWith('open-path:')) { await loadFile(action.slice(10)); return }
    try {
      switch (action) {
        case 'new': setModal('new'); break
        case 'open': await loadFile(); break
        case 'import': await importImage(); break
        case 'sheet': await importImage(true); break
        case 'sequence': await importSequence(); break
        case 'pivot': setModal('pivot'); break
        case 'smoothing':
        case 'adjust':
          if (current.floating) throw new Error(t('请先确认或取消浮动选区。'))
          current.set({ playing: false }); setModal(action); break
        case 'grayscale':
        case 'invert': {
          if (current.floating) throw new Error(t('请先确认或取消浮动选区。'))
          current.set({ playing: false })
          const controller = new AbortController(), origin = current.doc, sessionId = current.activeSessionId
          setTask(t('正在调整颜色…'), { progress: 0, cancel: () => controller.abort() })
          try {
            const result = await processCancelable<AdjustmentResult>('adjust', { doc: origin, frames: [current.frameId], layers: [current.layerId], selection: current.selection, settings: adjustmentDefaults(action) }, controller.signal,
              (_, progress) => setTask(t('正在调整颜色…'), { progress, cancel: () => controller.abort() }))
            const latest = useEditor.getState()
            if (latest.activeSessionId === sessionId && latest.doc === origin && result.changedPixels)
              latest.transact(t(action === 'grayscale' ? '灰度' : '反相'), doc => Object.assign(doc, result.doc))
          } finally { setTask(null) }
          break
        }
        case 'save': await save(); break
        case 'save-as': await save(true); break
        case 'fill-foreground': if (!document.querySelector('[role="dialog"]')) current.fillForeground(); break
        case 'resize': setModal('resize'); break
        case 'example': s.load(exampleDocument(), null, false); break
        case 'export': if (!current.doc.exportSettings.directory || !window.desktop) setModal('export'); else await performExport(current.doc.exportSettings, setTask); break
        case 'export-settings': setModal('export'); break
        case 'undo': current.undo(); break
        case 'redo': current.redo(); break
        case 'copy':
        case 'cut': {
          const copy = current.copyPixels(false)
          if (copy) { if (window.desktop) await window.desktop.copyImage(encodePNG(copy.pixels, copy.width, copy.height)); localClipboard.current = copy; if (action === 'cut') current.deletePixels(); current.notify(action === 'cut' ? t("像素已剪切") : t("像素已复制")) }
          break
        }
        case 'paste': {
          if (current.floating) { current.notify(t("请先确认当前浮动选区。")); break }
          const image = window.desktop ? await window.desktop.clipboardImage() : null
          const content = image ?? localClipboard.current
          if (content) current.pastePixels(content.pixels, content.width, content.height)
          else current.notify(t("剪贴板没有图片。"))
          break
        }
        case 'select-all': current.set({ selection: { x: 0, y: 0, width: current.doc.width, height: current.doc.height }, tool: 'selection' }); break
        case 'actual': current.set({ zoom: 1, pan: { x: 0, y: 0 } }); break
        case 'fit': current.set({ zoom: fittedZoom(Math.min((window.innerWidth - 420) / current.doc.width, (window.innerHeight - (current.timeline ? 400 : 240)) / current.doc.height), 64), pan: { x: 0, y: 0 } }); break
        case 'help': setModal('help'); break
        case 'preferences': if (!document.querySelector('[role="dialog"]')) setModal('preferences'); break
      }
    } catch (e) { current.notify(String(e), 'error'); setTask(null) }
  }
  actions.current = action => { void command(action) }
  useEffect(() => window.desktop?.onMenu(action => actions.current(action)), [])
  useEffect(() => {
    if (!window.desktop) return
    void window.desktop.recentFiles().then(setRecent).catch(() => {})
    void window.desktop.readRecovery().then(setRecovery).catch(e => s.notify(t("\u81EA\u52A8\u6062\u590D\u8BFB\u53D6\u5931\u8D25\uFF1A{0}", [String(e)]), 'error'))
  }, [])
  useEffect(() => {
    window.desktop?.setDirty(sessions.some(sessionDirty))
    document.title = t("{0}{1} \u2014 \u50CF\u7D20\u5DE5\u574A", [dirty ? '● ' : '', s.doc.name])
  }, [sessions, dirty, s.doc.name, preferences.locale])
  useEffect(() => {
    if (!window.desktop) return
    let cancelled = false
    const timers = sessions.map(session => {
      const revision = recoveryRevision(session.sessionId)
      if (!session.savedDoc || sessionDirty({ ...session, floating: null })) {
        return setTimeout(async () => {
          try {
            const bytes = await encodeProject(session.doc)
            const latest = editorSessions(useEditor.getState()).find(item => item.sessionId === session.sessionId)
            if (!cancelled && latest?.doc === session.doc && sessionDirty({ ...latest, floating: null }) && currentRecoveryRevision(session.sessionId, revision))
              await window.desktop!.writeRecovery({ id: session.sessionId, path: session.path, bytes }, revision)
          } catch (e) { if (!cancelled) s.notify(t("\u81EA\u52A8\u6062\u590D\u4FDD\u5B58\u5931\u8D25\uFF1A{0}", [String(e)]), 'error') }
        }, 1800)
      }
      void window.desktop!.clearRecovery(session.sessionId, revision).catch(e => s.notify(t('恢复记录清理失败：{0}', [errorText(e)]), 'error'))
      return undefined
    })
    return () => { cancelled = true; timers.forEach(clearTimeout) }
  }, [sessions])
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (!window.desktop && editorSessions(useEditor.getState()).some(sessionDirty)) { event.preventDefault(); event.returnValue = '' }
    }
    window.addEventListener('beforeunload', beforeUnload)
    return () => window.removeEventListener('beforeunload', beforeUnload)
  }, [])
  useEffect(() => {
    if (!s.playing) return
    const sequence = clipSequence(s.doc, s.doc.clips.find(c => c.id === s.clipId) ?? null), loop = s.doc.clips.find(c => c.id === s.clipId)?.loop ?? true
    let raf = 0; const start = performance.now()
    const tick = (time: number) => {
      const result = frameAtTime(sequence, time - start, loop)
      if (result) s.set({ frameId: result.frameId, ...(result.finished ? { playing: false } : {}) })
      if (!result?.finished) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf)
  }, [s.playing, s.doc, s.clipId])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null
      const modifier = e.metaKey || e.ctrlKey, k = e.key.toLowerCase()
      if (!e.defaultPrevented && !e.isComposing && modifier && k === ',' && !e.shiftKey && !e.altKey) {
        e.preventDefault()
        if (!modal && !recovery.length && !busyRef.current && !document.querySelector('[role="dialog"]')) actions.current('preferences')
        return
      }
      if (e.defaultPrevented || e.isComposing || isTextEditor(target) || target?.closest('select') || document.querySelector('[role="dialog"]') || menu || modal || recovery.length || busyRef.current) return
      const current = useEditor.getState()
      if (!modifier && !e.shiftKey && e.altKey && (k === 'backspace' || k === 'delete')) {
        e.preventDefault()
        if (!e.repeat) actions.current('fill-foreground')
        return
      }
      if (document.querySelector('.frame-context-menu') && ['ArrowUp', 'ArrowDown', 'Home', 'End', 'Escape', 'Enter', ' '].includes(e.key)) return
      if (e.target instanceof HTMLInputElement && e.target.type === 'range' && k.startsWith('arrow')) return
      if (e.code === 'Space' && target?.matches('input[type="checkbox"], input[type="radio"]')) return
      if (modifier) {
        const action = k === 'w' ? 'close-tab' : k === 'n' ? 'new' : k === 'o' ? e.shiftKey ? 'import' : 'open' : k === 's' ? e.shiftKey ? 'save-as' : 'save' : k === 'z' ? e.shiftKey ? 'redo' : 'undo' : k === 'e' && e.shiftKey ? 'export' : k === 'c' ? 'copy' : k === 'x' ? 'cut' : k === 'v' ? 'paste' : k === 'a' ? 'select-all' : null
        if (action) { e.preventDefault(); actions.current(action) }
        return
      }
      const tool = toolKeys[e.shiftKey ? `shift+${k}` : k] ?? toolKeys[k]
      if (tool) { e.preventDefault(); current.set({ tool }) }
      else if (k === 'g') current.set({ grid: !current.grid })
      else if (k === '0') actions.current('fit')
      else if (k === '[' || k === ']') {
        const step = k === '[' ? -1 : 1
        if (current.tool === 'texture') current.set({ textureBrush: { ...current.textureBrush, size: textureSize(current.textureBrush.size + step) } })
        else current.set({ brushSize: Math.max(1, Math.min(32, current.brushSize + step)) })
      }
      else if (k === 'escape' && current.penPath.length) { e.preventDefault(); current.cancelPenPath() }
      else if (k === 'escape') { current.cancelFloating(); current.set({ selection: null, playing: false, referenceEditing: false }) }
      else if (k === 'enter' && current.tool === 'pen' && current.penPath.length) { e.preventDefault(); current.finishPenSelection() }
      else if (k === 'enter' && current.tool === 'pen-draw' && current.penPath.length) { e.preventDefault(); current.finishPenStroke() }
      else if (k === 'enter' && current.referenceEditing && !target?.closest('button, summary, a, input, select, textarea, [role="button"]')) { e.preventDefault(); current.set({ referenceEditing: false }) }
      else if (k === 'enter' && current.floating) { e.preventDefault(); current.confirmFloating() }
      else if (e.code === 'Space') {
        if (current.spacePan) { e.preventDefault(); return }
        const area = current.pointerArea ?? (target?.closest('.timeline') ? 'timeline' : target?.closest('.canvas-workspace') ? 'canvas' : null)
        if (area === 'canvas') { e.preventDefault(); if (!e.repeat) current.set({ spacePan: true }) }
        else if (area === 'timeline') { e.preventDefault(); if (!e.repeat && !current.floating) current.set({ playing: !current.playing, timeline: true }) }
      }
      else if (k === 'backspace' || k === 'delete') {
        e.preventDefault()
        if (current.penPath.length) current.removePenAnchor()
        else if (current.referenceEditing && current.referenceId) {
          if (current.transact(t('删除参考图'), doc => { doc.references = doc.references?.filter(ref => ref.id !== current.referenceId) })) current.set({ referenceId: null, referenceEditing: false })
        } else current.deletePixels()
      }
      else if (k.startsWith('arrow')) {
        if (current.penPath.length) return
        e.preventDefault(); const step = e.shiftKey ? 2 : current.step
        const dx = k === 'arrowleft' ? -step : k === 'arrowright' ? step : 0, dy = k === 'arrowup' ? -step : k === 'arrowdown' ? step : 0
        if (current.referenceEditing && current.referenceId) current.transact(t('调整参考图'), doc => { const ref = doc.references?.find(ref => ref.id === current.referenceId); if (ref) { ref.x += dx; ref.y += dy } })
        else current.nudge(dx, dy)
      }
      else if (k === ',' || k === '.') { const index = current.doc.frames.findIndex(f => f.id === current.frameId); current.chooseFrame(current.doc.frames[(index + (k === ',' ? -1 : 1) + current.doc.frames.length) % current.doc.frames.length].id) }
    }
    const release = (e: KeyboardEvent) => { if (e.code === 'Space') useEditor.getState().set({ spacePan: false }) }
    const blur = () => useEditor.getState().set({ spacePan: false, pointerArea: null })
    window.addEventListener('keydown', key)
    window.addEventListener('keyup', release)
    window.addEventListener('blur', blur)
    return () => { window.removeEventListener('keydown', key); window.removeEventListener('keyup', release); window.removeEventListener('blur', blur) }
  }, [modal, recovery, menu])
  useEffect(() => { if (!s.notice || s.notice.kind === 'error') return; const timer = setTimeout(() => s.set({ notice: null }), 5000); return () => clearTimeout(timer) }, [s.notice])
  const drop = async (files: File[]) => {
    if (busyRef.current || modal) return
    if (files.length > 1 && files.every(file => /\.png$/i.test(file.name))) { await importSequence(files); return }
    if (files.length > 1 && !files.every(file => /\.pxdoc$/i.test(file.name))) { s.notify(t('请拖入项目文件，或一组 PNG 序列。'), 'error'); return }
    const file = files[0]
    if (!file) return
    setTask(t("正在读取文件…"))
    try {
      if (/\.pxdoc$/i.test(file.name)) {
        for (const project of files) {
          const path = await window.desktop?.droppedProjectPath(project) ?? null
          const existing = path && editorSessions(useEditor.getState()).find(session => session.path === path)
          if (existing) { s.activateSession(existing.sessionId); continue }
          const bytes = new Uint8Array(await project.arrayBuffer())
          s.load(await processDocument<PixelDocument>('decode', { bytes }), path, true)
        }
        if (window.desktop) setRecent(await window.desktop.recentFiles())
      } else { const bytes = new Uint8Array(await file.arrayBuffer()); setSource(await readImage({ bytes, name: file.name, path: '' })); setModal('convert') }
    } catch (e) { s.notify(t("\u5BFC\u5165\u5931\u8D25\uFF1A{0}", [String(e)]), 'error') } finally { setTask(null) }
  }
  return <div className={`app ${window.desktop ? 'desktop' : 'web'} ${desktopPlatform() === 'darwin' ? 'macos' : 'windows'}`}>
    <header className="file-bar"><div className="window-spacer" /><button ref={fileMenuButtonRef} className="file-menu-button" aria-haspopup="menu" aria-controls="file-menu" onClick={() => { menuEntry.current = 'first'; setMenu(!menu) }} onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); menuEntry.current = e.key === 'ArrowUp' ? 'last' : 'first'; setMenu(true) } }} aria-expanded={menu}>{t("像素工坊 ")}<ChevronDown size={14} /></button>
      <DocumentTabs sessions={sessions} activeId={s.activeSessionId} onSelect={s.activateSession} onClose={sessionId => void closeDocuments([sessionId])} />
      <div className="file-actions"><IconButton icon={FilePlus2} label={shortcutHint(t("新建画板 · ⌘N"))} onClick={() => actions.current('new')} /><IconButton icon={FolderOpen} label={shortcutHint(t("打开项目 · ⌘O"))} onClick={() => actions.current('open')} /><button onClick={() => actions.current('import')}><ImagePlus size={16} /> {t(" 导入图片")}</button><IconButton icon={Save} label={shortcutHint(t("保存项目 · ⌘S"))} onClick={() => actions.current('save')} /><span className="divider" /><IconButton icon={Undo2} label={shortcutHint(t("撤销 · ⌘Z"))} onClick={s.undo} disabled={!s.history.length || !!s.floating} /><IconButton icon={Redo2} label={shortcutHint(t("重做 · ⌘⇧Z"))} onClick={s.redo} disabled={!s.future.length || !!s.floating} /><button className="primary export-action" onClick={() => actions.current('export-settings')}><Download size={16} /> {t(" 导出素材")}</button></div>
      {menu && <><div className="menu-shield" onClick={closeMenu} /><div ref={fileMenuRef} id="file-menu" className="file-menu" role="menu" onKeyDown={menuKey}>
        {[['new', t("新建画板"), '⌘N'], ['open', t("打开项目"), '⌘O'], ['import', t("导入图片"), '⌘⇧O'], ['sheet', t("导入动画图集"), ''], ['sequence', t("导入 PNG 序列"), ''], ['pivot', t("素材基准点"), ''], ['resize', t("画布尺寸"), ''], ['save', t("保存项目"), '⌘S'], ['save-as', t("另存为…"), '⌘⇧S'], ['example', t("打开示例动画"), ''], ['help', t("快捷键与 Godot 使用"), '']].map(([action, text, key]) => <button key={action} role="menuitem" tabIndex={-1} onClick={() => actions.current(action)}>{text}<span>{shortcutHint(key)}</span></button>)}
        <div className="menu-section">{t("编辑")}</div>
        {[['adjust', '调整颜色…'], ['grayscale', '灰度'], ['invert', '反相'], ['smoothing', '颜色平滑']].map(([action, text]) => <button key={action} role="menuitem" tabIndex={-1} onClick={() => actions.current(action)}>{t(text)}</button>)}
        <button role="menuitem" tabIndex={-1} onClick={() => actions.current('fill-foreground')}>{t('前景色填充')}<span>{foregroundFillHint()}</span></button>
        <div className="menu-separator" role="separator" />
        <button role="menuitem" tabIndex={-1} onClick={() => actions.current('preferences')}>{t('偏好设置')}<span>{shortcutHint('⌘,')}</span></button>
        {recent.length > 0 && <><div className="menu-section">{t("最近项目")}</div>{recent.map(path => <button key={path} role="menuitem" tabIndex={-1} title={path} onClick={() => { closeMenu(); void loadFile(path) }}>{path.split(/[\\/]/).pop()}</button>)}</>}
      </div></>}
    </header>
    <ToolOptions />
    <main className="workspace" id="editor-workspace" role="tabpanel" aria-labelledby={`document-tab-${s.activeSessionId}`}><ToolRail /><div className="editor-column"><div className="canvas-region"><AuxiliaryPanel /><CanvasView key={s.activeSessionId} onResize={() => actions.current('resize')} onDropImage={file => { void drop(file) }} /></div><Timeline key={s.activeSessionId} /></div><SidePanel key={s.activeSessionId} /></main>
    <footer className="status-bar"><span>{s.doc.layers.find(l => l.id === s.layerId)?.name} {t(" · 帧 ")}{s.doc.frames.findIndex(f => f.id === s.frameId) + 1}</span>{s.selection && <span>{s.selection.mask ? t('已选 {0} px', [selectionCount(s.selection)]) : t("\u9009\u533A {0} \u00D7 {1}", [s.selection.width, s.selection.height])}</span>}<span className="spacer" /><span>{dirty ? t("有未保存修改 · 自动恢复已开启") : t("项目已保存")}</span><IconButton icon={CircleHelp} label={t("快捷键与帮助")} onClick={() => setModal('help')} /></footer>
    <TooltipHost />
    {s.notice && <div className={`toast ${s.notice.kind}`} role={s.notice.kind === 'error' ? 'alert' : 'status'}>{s.notice.kind === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}<span>{errorText(s.notice.message)}</span><IconButton icon={X} label={t("关闭提示")} onClick={() => s.set({ notice: null })} /></div>}
    {modal === 'new' || modal === 'resize' ? <SizeDialog mode={modal} onClose={close} /> : null}
    {modal === 'convert' && source && <ImageImportDialog source={source} onClose={close} />}
    {modal === 'sheet' && source && <SheetDialog source={source} onClose={close} onBusy={setTask} />}
    {modal === 'sequence' && sequenceSources.length > 0 && <SequenceDialog sources={sequenceSources} onClose={close} onBusy={setTask} />}
    {modal === 'pivot' && <PivotDialog onClose={close} />}
    {modal === 'smoothing' && <ColorSmoothingDialog key={s.activeSessionId} onClose={close} />}
    {modal === 'adjust' && <ColorAdjustmentDialog key={s.activeSessionId} onClose={close} />}
    {modal === 'preferences' && <PreferencesDialog onClose={close} />}
    {modal === 'export' && <ExportDialog onClose={close} onBusy={setTask} />}
    {modal === 'help' && <Modal title={t("快捷键与 Godot 使用")} onClose={close} focusStart>
      <div className="animation-guide"><h3>{t('如何绘制多帧')}</h3><p>{t('1. 展开底部「动画时间轴」，在第 1 帧画好素材。')}</p><p>{t('2. 点击「复制帧」。新帧自动选中，修改它不会影响前一帧。')}</p><p>{t('3. 开启「洋葱皮」，参考前一帧；重复复制并改动，形成动作。')}</p><p>{t('4. 先用 100 ms（10 FPS），点击播放，或在时间轴按空格预览。')}</p><p className="subtle">{t('空白帧从零开始；链接复制共享像素，修改会同步到链接帧。')}</p></div>
      <div className="help-keys">{[[t("画笔 / 橡皮 / 填充"), 'B / E / F'], [t("选区 / 移动 / 吸管"), 'M / K / I'], [t('魔法选取'), 'W'], [t("直线 / 矩形 / 椭圆"), 'L / R / O'], [t("拖动画布"), t("画布：按住空格拖动 / H / 中键")], [t("缩放 / 适应画布"), t("⌘ + 滚轮 / 0")], [t("位移 1px / 2px"), t("方向键 / Shift + 方向键")], [t("播放 / 暂停"), t('时间轴：空格')], [t('撤销 / 重做'), '⌘Z / ⌘⇧Z'], [t("确认 / 取消浮动选区"), 'Enter / Esc'], [t("上一帧 / 下一帧"), ', / .'], [t("保存 / 快速导出"), '⌘S / ⌘⇧E']].map(([label, key]) => <div key={label}><span>{label}</span><kbd>{shortcutHint(key)}</kbd></div>)}</div>
      <p>{t('钢笔：P 后单击添锚点，拖动拉出曲线；Enter 描边，点回起点闭合描边，Backspace 撤回锚点，Esc 取消路径。')}</p>
      <p>{t('路径选区：Shift+P，单击添锚点，拖动调整曲线；点回起点或 Enter 建立选区。')}</p>
      <div className="help-keys">
        <div><span>{t('纹理画笔')}</span><kbd>T</kbd></div>
        <div><span>{t('前景色填充')}</span><kbd>{foregroundFillHint()}</kbd></div>
        <div><span>{t('偏好设置')}</span><kbd>{shortcutHint('⌘,')}</kbd></div>
      </div>
      <p>{t('魔法选取：W 后点画布；连续同色选中相连区域，颜色范围选中同色像素。容差越大，包含的近似颜色越多。')}</p><p>{t('α 锁定透明像素：开启后只在已有像素上绘制，保留透明背景。')}</p>
      <p>{t('选中多帧后点「从选中帧建动作」，可命名为 idle、walk 等，再导出 Godot 动画。')}</p><p>{t("Godot 4：导出到项目目录，将 .tscn 拖入场景即可。也可把 .tres 指定到 AnimatedSprite2D 的 SpriteFrames。")}</p><p>{t('Godot：用「打开项目」选择 SpriteFrames .tres，或含单个 AnimatedSprite2D 的 .tscn。关联 PNG 必须保留在原项目中。')}</p><p className="subtle">{t("保存 .pxdoc 可继续编辑。图集 JSON 可还原动作；.aseprite 二进制文件不在支持范围。")}</p><div className="modal-footer"><button className="primary" onClick={close}>{t("知道了")}</button></div>
    </Modal>}
    {closeRequest && <Modal title={t('保存修改？')} onClose={() => { closeRequest.resolve('cancel'); setCloseRequest(null) }}>
      <p>{t('「{0}」有未保存修改。', [closeRequest.name])}</p><div className="modal-footer">
        {(['cancel', 'discard', 'save'] as const).map(choice => <button key={choice} className={choice === 'save' ? 'primary' : ''} onClick={() => { closeRequest.resolve(choice); setCloseRequest(null) }}>{t(choice === 'save' ? '保存' : choice === 'discard' ? '不保存' : '取消')}</button>)}
      </div>
    </Modal>}
    {!!recovery.length && <Modal title={t("发现未保存的项目")} onClose={() => setRecovery([])}><p>{t('发现 {0} 个未保存项目。', [recovery.length])}</p><p className="subtle">{t('上次编辑在 {0} 留下了恢复记录。', [new Date(recovery[0].savedAt).toLocaleString(preferences.locale)])}</p><div className="modal-footer"><button onClick={async () => {
      try { for (const entry of recovery) await clearSessionRecovery(entry.id); setRecovery([]) } catch (e) { s.notify(t('恢复记录清理失败：{0}', [errorText(e)]), 'error') }
    }}>{t("丢弃记录")}</button><button className="primary" onClick={async () => {
      setTask(t("正在恢复项目…"))
      try {
        for (const entry of recovery) {
          const doc = await processDocument<PixelDocument>('decode', { bytes: entry.bytes })
          s.load(doc, entry.path, false)
          const session = useEditor.getState()
          // Transfer the record before removing the old key, including when
          // restoring one document fails partway through a group.
          await window.desktop!.writeRecovery({ id: session.activeSessionId, path: entry.path, bytes: entry.bytes }, recoveryRevision(session.activeSessionId))
          await clearSessionRecovery(entry.id)
          setRecovery(entries => entries.filter(item => item.id !== entry.id))
        }
        s.notify(t("项目已恢复，请保存到文件。"), 'success')
      } catch (e) { s.notify(String(e), 'error') } finally { setTask(null) }
    }}>{t("恢复编辑")}</button></div></Modal>}
    {busy && <div className="busy-overlay"><div><LoaderCircle className="spinner" size={23} /><div className="task-status" role="status" aria-live="polite"><span>{t(busy)}</span>{taskProgress && <><progress aria-label={t("处理进度")} value={taskProgress.progress} max={1} /><span>{Math.round(taskProgress.progress * 100)}%</span></>}</div>{taskProgress?.cancel && <button autoFocus onClick={taskProgress.cancel}>{t("取消任务")}</button>}</div></div>}
  </div>
}
