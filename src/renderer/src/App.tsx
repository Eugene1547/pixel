import { t, errorText } from '../../shared/i18n'
import { desktopPlatform, shortcutHint } from '../../shared/shortcuts'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ChevronDown, FilePlus2, FolderOpen, ImagePlus, Save, Undo2, Redo2, Download, LoaderCircle, CheckCircle2, AlertCircle, X, Film, CircleHelp, Sun, Moon } from 'lucide-react'
import type { ImageSource, PixelDocument, RecoveryEntry } from '../../shared/types'
import { exampleDocument } from '../../core/example'
import { clipSequence, frameAtTime } from '../../core/animation'
import { encodePNG } from '../../core/png'
import { useEditor } from './store'
import { encodeProject, download, openFile, openGodot, openPNGSequence, readSequenceFiles, processCancelable, processDocument, readImage, type TaskProgress } from './services'
import { sequenceSize } from '../../core/sequence-import'
import { CanvasView } from './components/CanvasView'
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
  const s = useEditor(), [modal, setModal] = useState<'new' | 'resize' | 'convert' | 'sheet' | 'sequence' | 'pivot' | 'export' | 'help' | null>(null)
  const [sequenceSources, setSequenceSources] = useState<ImageSource[]>([])
  const [source, setSource] = useState<ImageSource | null>(null), [busy, setBusy] = useState<string | null>(null), [menu, setMenu] = useState(false), [recent, setRecent] = useState<string[]>([]), [recovery, setRecovery] = useState<RecoveryEntry | null>(null)
  const close = useCallback(() => { setModal(null); setSequenceSources([]) }, []), busyRef = useRef(false), localClipboard = useRef<{ pixels: Uint8ClampedArray; width: number; height: number } | null>(null), actions = useRef<(action: string) => void>(() => {})
  const dirty = s.doc !== s.savedDoc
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
  const discard = async () => {
    const state = useEditor.getState()
    if (state.doc === state.savedDoc && !state.floating) return true
    return window.desktop ? window.desktop.confirmDiscard() : window.confirm(t("当前项目有未保存修改。确定放弃并继续吗？"))
  }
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
    if (!await discard()) return
    setTask(t("正在打开项目…"))
    try {
      const file = path && window.desktop ? await window.desktop.openRecent(path) : await openFile('project')
      if (!file) return
      const godot = /\.(tres|tscn)$/i.test(file.name)
      const doc = godot ? await openGodot(file) : await processDocument<PixelDocument>('decode', { bytes: file.bytes })
      s.load(doc, godot ? null : file.path || null, !godot); setModal(null); s.notify(t(godot ? 'Godot 动画已打开，可另存为 .pxdoc 继续编辑。' : "项目已打开"), 'success')
      if (window.desktop) setRecent(await window.desktop.recentFiles())
    } catch (e) { s.notify(t("\u9879\u76EE\u6253\u5F00\u5931\u8D25\uFF1A{0}", [errorText(e)]), 'error') } finally { setTask(null) }
  }
  const save = async (as = false) => {
    const current = useEditor.getState()
    if (current.floating) { current.notify(t("请先确认浮动内容，再保存。"), 'error'); return }
    setTask(t("正在保存项目…"))
    try {
      const snapshot = current.doc, bytes = await encodeProject(snapshot)
      if (window.desktop) {
        const result = await window.desktop.saveProject(bytes, as ? null : current.path, snapshot.name)
        if (!result) return
        s.set({ path: result.path, savedDoc: snapshot }); setRecent(await window.desktop.recentFiles())
        if (useEditor.getState().doc === snapshot) await window.desktop.clearRecovery()
      } else { download(bytes, `${snapshot.name}.pxdoc`); s.set({ savedDoc: snapshot }) }
      s.notify(t("项目已保存"), 'success')
    } catch (e) { s.notify(t("\u9879\u76EE\u4FDD\u5B58\u5931\u8D25\uFF1A{0}", [String(e)]), 'error') } finally { setTask(null) }
  }
  const command = async (action: string) => {
    if (menu) fileMenuButtonRef.current?.focus()
    setMenu(false)
    const current = useEditor.getState(), focused = document.activeElement
    if (['copy', 'cut', 'paste', 'undo', 'redo', 'select-all'].includes(action) && isTextEditor(focused)) {
      document.execCommand(action === 'select-all' ? 'selectAll' : action); return
    }
    if (action === 'close-approved') {
      try { await window.desktop?.writeRecovery(await encodeProject(current.doc)); await window.desktop?.finishClose() }
      catch (e) { current.notify(t("\u5173\u95ED\u524D\u6062\u590D\u4FDD\u5B58\u5931\u8D25\uFF1A{0}\u3002\u8BF7\u5148\u4FDD\u5B58\u9879\u76EE\u3002", [String(e)]), 'error') }
      return
    }
    if (busyRef.current) return
    if (action.startsWith('open-path:')) { await loadFile(action.slice(10)); return }
    try {
      switch (action) {
        case 'new': if (await discard()) setModal('new'); break
        case 'open': await loadFile(); break
        case 'import': await importImage(); break
        case 'sheet': await importImage(true); break
        case 'sequence': await importSequence(); break
        case 'pivot': setModal('pivot'); break
        case 'save': await save(); break
        case 'save-as': await save(true); break
        case 'resize': setModal('resize'); break
        case 'example': if (await discard()) s.load(exampleDocument(), null, false); break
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
        case 'fit': current.set({ zoom: Math.max(0.25, Math.min(64, Math.floor(Math.min((window.innerWidth - 420) / current.doc.width, (window.innerHeight - (current.timeline ? 400 : 240)) / current.doc.height) * 4) / 4)), pan: { x: 0, y: 0 } }); break
        case 'help': setModal('help'); break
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
    window.desktop?.setDirty(dirty || !!s.floating)
    document.title = t("{0}{1} \u2014 \u50CF\u7D20\u5DE5\u574A", [dirty ? '● ' : '', s.doc.name])
    if (!dirty || !window.desktop) return
    let cancelled = false
    const timer = setTimeout(async () => {
      try { const bytes = await encodeProject(s.doc); if (!cancelled && useEditor.getState().doc === s.doc) await window.desktop!.writeRecovery(bytes) }
      catch (e) { if (!cancelled) s.notify(t("\u81EA\u52A8\u6062\u590D\u4FDD\u5B58\u5931\u8D25\uFF1A{0}", [String(e)]), 'error') }
    }, 1800)
    return () => { cancelled = true; clearTimeout(timer) }
  }, [s.doc, dirty, s.floating, preferences.locale])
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
      if (e.defaultPrevented || e.isComposing || isTextEditor(target) || target?.closest('select') || document.querySelector('[role="dialog"]') || menu || modal || recovery || busyRef.current) return
      const current = useEditor.getState(), modifier = e.metaKey || e.ctrlKey, k = e.key.toLowerCase()
      if (e.target instanceof HTMLInputElement && e.target.type === 'range' && k.startsWith('arrow')) return
      if (e.code === 'Space' && target?.matches('input[type="checkbox"], input[type="radio"]')) return
      if (modifier) {
        const action = k === 'n' ? 'new' : k === 'o' ? e.shiftKey ? 'import' : 'open' : k === 's' ? e.shiftKey ? 'save-as' : 'save' : k === 'z' ? e.shiftKey ? 'redo' : 'undo' : k === 'e' && e.shiftKey ? 'export' : k === 'c' ? 'copy' : k === 'x' ? 'cut' : k === 'v' ? 'paste' : k === 'a' ? 'select-all' : null
        if (action) { e.preventDefault(); actions.current(action) }
        return
      }
      if (toolKeys[k]) { e.preventDefault(); current.set({ tool: toolKeys[k] }) }
      else if (k === 'g') current.set({ grid: !current.grid })
      else if (k === '0') actions.current('fit')
      else if (k === '[' || k === ']') current.set({ brushSize: Math.max(1, Math.min(32, current.brushSize + (k === '[' ? -1 : 1))) })
      else if (k === 'escape') { current.cancelFloating(); current.set({ selection: null, playing: false, referenceEditing: false }) }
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
        if (current.referenceEditing && current.referenceId) {
          if (current.transact(t('删除参考图'), doc => { doc.references = doc.references?.filter(ref => ref.id !== current.referenceId) })) current.set({ referenceId: null, referenceEditing: false })
        } else current.deletePixels()
      }
      else if (k.startsWith('arrow')) {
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
    if (files.length > 1) { await importSequence(files); return }
    const file = files[0]
    if (!file) return
    if (file.name.toLowerCase().endsWith('.pxdoc') && !await discard()) return
    setTask(t("正在读取文件…"))
    try {
      const bytes = new Uint8Array(await file.arrayBuffer())
      if (file.name.toLowerCase().endsWith('.pxdoc')) s.load(await processDocument<PixelDocument>('decode', { bytes }), null, false)
      else { setSource(await readImage({ bytes, name: file.name, path: '' })); setModal('convert') }
    } catch (e) { s.notify(t("\u5BFC\u5165\u5931\u8D25\uFF1A{0}", [String(e)]), 'error') } finally { setTask(null) }
  }
  return <div className={`app ${window.desktop ? 'desktop' : 'web'} ${desktopPlatform() === 'darwin' ? 'macos' : 'windows'}`}>
    <header className="file-bar"><div className="window-spacer" /><button ref={fileMenuButtonRef} className="file-menu-button" aria-haspopup="menu" aria-controls="file-menu" onClick={() => { menuEntry.current = 'first'; setMenu(!menu) }} onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); menuEntry.current = e.key === 'ArrowUp' ? 'last' : 'first'; setMenu(true) } }} aria-expanded={menu}>{t("像素工坊 ")}<ChevronDown size={14} /></button>
      <div className="document-title"><span className={dirty ? 'dirty-dot' : 'saved-dot'} /><span>{s.doc.name}</span><span className="document-ext">.pxdoc</span></div>
      <div className="file-actions"><IconButton icon={FilePlus2} label={shortcutHint(t("新建画板 · ⌘N"))} onClick={() => actions.current('new')} /><IconButton icon={FolderOpen} label={shortcutHint(t("打开项目 · ⌘O"))} onClick={() => actions.current('open')} /><button onClick={() => actions.current('import')}><ImagePlus size={16} /> {t(" 导入图片")}</button><IconButton icon={Save} label={shortcutHint(t("保存项目 · ⌘S"))} onClick={() => actions.current('save')} /><span className="divider" /><IconButton icon={Undo2} label={shortcutHint(t("撤销 · ⌘Z"))} onClick={s.undo} disabled={!s.history.length || !!s.floating} /><IconButton icon={Redo2} label={shortcutHint(t("重做 · ⌘⇧Z"))} onClick={s.redo} disabled={!s.future.length || !!s.floating} /><button className="primary export-action" onClick={() => actions.current('export-settings')}><Download size={16} /> {t(" 导出素材")}</button></div>
      <div className="preferences-controls" aria-label={t('偏好设置')}>
        <button className="theme-control" aria-label={t('界面主题')} data-tooltip={t(preferences.theme === 'dark' ? '深色 · 切换到浅色' : '浅色 · 切换到深色')} data-testid="theme-toggle" onClick={() => preferences.change({ theme: preferences.theme === 'dark' ? 'light' : 'dark' })}>{preferences.theme === 'dark' ? <Moon size={15} aria-hidden="true" /> : <Sun size={15} aria-hidden="true" />}</button>
        <button className="language-control" aria-label={t('界面语言')} data-tooltip={preferences.locale === 'zh-CN' ? '切换到 English' : 'Switch to 中文'} data-testid="locale-toggle" onClick={() => preferences.change({ locale: preferences.locale === 'zh-CN' ? 'en' : 'zh-CN' })}>{preferences.locale === 'zh-CN' ? '中' : 'EN'}</button>
      </div>
      {menu && <><div className="menu-shield" onClick={closeMenu} /><div ref={fileMenuRef} id="file-menu" className="file-menu" role="menu" onKeyDown={menuKey}>{[['new', t("新建画板"), '⌘N'], ['open', t("打开项目"), '⌘O'], ['import', t("导入图片"), '⌘⇧O'], ['sheet', t("导入动画图集"), ''], ['sequence', t("导入 PNG 序列"), ''], ['pivot', t("素材基准点"), ''], ['resize', t("画布尺寸"), ''], ['save', t("保存项目"), '⌘S'], ['save-as', t("另存为…"), '⌘⇧S'], ['example', t("打开示例动画"), ''], ['help', t("快捷键与 Godot 使用"), '']].map(([action, text, key]) => <button key={action} role="menuitem" tabIndex={-1} onClick={() => actions.current(action)}>{text}<span>{shortcutHint(key)}</span></button>)}{recent.length > 0 && <><div className="menu-section">{t("最近项目")}</div>{recent.map(path => <button key={path} role="menuitem" tabIndex={-1} title={path} onClick={() => { closeMenu(); void loadFile(path) }}>{path.split(/[\\/]/).pop()}</button>)}</>}</div></>}
    </header>
    <ToolOptions />
    <main className="workspace"><ToolRail /><div className="editor-column"><CanvasView onResize={() => actions.current('resize')} onDropImage={file => { void drop(file) }} /><Timeline /></div><SidePanel /></main>
    <footer className="status-bar"><span>{s.doc.layers.find(l => l.id === s.layerId)?.name} {t(" · 帧 ")}{s.doc.frames.findIndex(f => f.id === s.frameId) + 1}</span>{s.selection && <span>{s.selection.mask ? t('已选 {0} px', [selectionCount(s.selection)]) : t("\u9009\u533A {0} \u00D7 {1}", [s.selection.width, s.selection.height])}</span>}<span className="spacer" /><span>{dirty ? t("有未保存修改 · 自动恢复已开启") : t("项目已保存")}</span><IconButton icon={CircleHelp} label={t("快捷键与帮助")} onClick={() => setModal('help')} /></footer>
    <TooltipHost />
    {s.notice && <div className={`toast ${s.notice.kind}`} role={s.notice.kind === 'error' ? 'alert' : 'status'}>{s.notice.kind === 'error' ? <AlertCircle size={18} /> : <CheckCircle2 size={18} />}<span>{errorText(s.notice.message)}</span><IconButton icon={X} label={t("关闭提示")} onClick={() => s.set({ notice: null })} /></div>}
    {modal === 'new' || modal === 'resize' ? <SizeDialog mode={modal} onClose={close} /> : null}
    {modal === 'convert' && source && <ImageImportDialog source={source} onClose={close} confirmReplace={discard} />}
    {modal === 'sheet' && source && <SheetDialog source={source} onClose={close} onBusy={setTask} confirmReplace={discard} />}
    {modal === 'sequence' && sequenceSources.length > 0 && <SequenceDialog sources={sequenceSources} onClose={close} onBusy={setTask} confirmReplace={discard} />}
    {modal === 'pivot' && <PivotDialog onClose={close} />}
    {modal === 'export' && <ExportDialog onClose={close} onBusy={setTask} />}
    {modal === 'help' && <Modal title={t("快捷键与 Godot 使用")} onClose={close} focusStart>
      <div className="animation-guide"><h3>{t('如何绘制多帧')}</h3><p>{t('1. 展开底部「动画时间轴」，在第 1 帧画好素材。')}</p><p>{t('2. 点击「复制帧」。新帧自动选中，修改它不会影响前一帧。')}</p><p>{t('3. 开启「洋葱皮」，参考前一帧；重复复制并改动，形成动作。')}</p><p>{t('4. 先用 100 ms（10 FPS），点击播放，或在时间轴按空格预览。')}</p><p className="subtle">{t('空白帧从零开始；链接复制共享像素，修改会同步到链接帧。')}</p></div>
      <div className="help-keys">{[[t("画笔 / 橡皮 / 填充"), 'B / E / F'], [t("选区 / 移动 / 吸管"), 'M / V / I'], [t('魔法选取'), 'W'], [t("直线 / 矩形 / 椭圆"), 'L / R / O'], [t("拖动画布"), t("画布：按住空格拖动 / H / 中键")], [t("缩放 / 适应画布"), t("⌘ + 滚轮 / 0")], [t("位移 1px / 2px"), t("方向键 / Shift + 方向键")], [t("播放 / 暂停"), t('时间轴：空格')], [t('撤销 / 重做'), '⌘Z / ⌘⇧Z'], [t("确认 / 取消浮动选区"), 'Enter / Esc'], [t("上一帧 / 下一帧"), ', / .'], [t("保存 / 快速导出"), '⌘S / ⌘⇧E']].map(([label, key]) => <div key={label}><span>{label}</span><kbd>{shortcutHint(key)}</kbd></div>)}</div>
      <p>{t('魔法选取：W 后点画布；连续同色选中相连区域，颜色范围选中同色像素。容差越大，包含的近似颜色越多。')}</p><p>{t('α 锁定透明像素：开启后只在已有像素上绘制，保留透明背景。')}</p>
      <p>{t('选中多帧后点「从选中帧建动作」，可命名为 idle、walk 等，再导出 Godot 动画。')}</p><p>{t("Godot 4：导出到项目目录，将 .tscn 拖入场景即可。也可把 .tres 指定到 AnimatedSprite2D 的 SpriteFrames。")}</p><p>{t('Godot：用「打开项目」选择 SpriteFrames .tres，或含单个 AnimatedSprite2D 的 .tscn。关联 PNG 必须保留在原项目中。')}</p><p className="subtle">{t("保存 .pxdoc 可继续编辑。图集 JSON 可还原动作；.aseprite 二进制文件不在支持范围。")}</p><div className="modal-footer"><button className="primary" onClick={close}>{t("知道了")}</button></div>
    </Modal>}
{recovery && <Modal title={t("发现未保存的项目")} onClose={() => setRecovery(null)}><p>{t('上次编辑在 {0} 留下了恢复记录。', [new Date(recovery.savedAt).toLocaleString(preferences.locale)])}</p><div className="modal-footer"><button onClick={async () => { await window.desktop?.clearRecovery(); setRecovery(null) }}>{t("丢弃记录")}</button><button className="primary" onClick={async () => { setTask(t("正在恢复项目…")); try { const doc = await processDocument<PixelDocument>('decode', { bytes: recovery.bytes }); s.load(doc, null, false); setRecovery(null); s.notify(t("项目已恢复，请保存到文件。"), 'success') } catch (e) { s.notify(String(e), 'error') } finally { setTask(null) } }}>{t("恢复编辑")}</button></div></Modal>}
    {busy && <div className="busy-overlay"><div><LoaderCircle className="spinner" size={23} /><div className="task-status" role="status" aria-live="polite"><span>{t(busy)}</span>{taskProgress && <><progress aria-label={t("处理进度")} value={taskProgress.progress} max={1} /><span>{Math.round(taskProgress.progress * 100)}%</span></>}</div>{taskProgress?.cancel && <button autoFocus onClick={taskProgress.cancel}>{t("取消任务")}</button>}</div></div>}
  </div>
}
