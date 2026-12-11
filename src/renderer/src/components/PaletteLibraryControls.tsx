import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, MoreHorizontal, Save, LoaderCircle, Plus } from 'lucide-react'
import { DEFAULT_PALETTE } from '../../../core/document'
import { t, errorText } from '../../../shared/i18n'
import { applyPalette, documentPalette, paletteSlots, parsePaletteImport, samePaletteData, type SavedPalette } from '../../../shared/palette-library'
import { useEditor } from '../store'
import { usePaletteLibrary, initializePaletteLibrary, saveLibraryPalette, renameLibraryPalette, deleteLibraryPalette, importLibraryPalettes } from '../palette-library'
import { download, openFile } from '../services'
import { IconButton, Modal } from './common'
import { PaletteEditorDialog } from './PaletteEditorDialog'

const builtins: SavedPalette[] = [
  { id: 'builtin-default', name: '默认 32 色', colors: DEFAULT_PALETTE },
  { id: 'builtin-gray', name: '灰阶 16 色', colors: Array.from({ length: 16 }, (_, i) => `#${(i * 17).toString(16).padStart(2, '0').repeat(3)}`) }
]
function Chips({ colors }: { colors: (string | null)[] }) {
  return <span className="palette-chips" aria-hidden="true">{colors.slice(0, 8).map((color, i) => <i key={i} className={color ? '' : 'empty-slot'} style={color ? { background: color } : undefined} />)}</span>
}
export function PaletteLibraryControls() {
  const s = useEditor(), library = usePaletteLibrary()
  const items = [...builtins.map(p => ({ ...p, name: t(p.name) })), ...library.palettes]
  const remembered = library.activeDocumentId === s.doc.id ? items.find(p => p.id === library.activeId) : undefined
  const data = documentPalette(s.doc)
  const exact = items.find(p => samePaletteData(p, data))
  const active = remembered && samePaletteData(remembered, data) ? remembered : exact ?? remembered
  const modified = !!active && !samePaletteData(active, data)
  const owned = library.palettes.find(p => p.id === active?.id)
  const [popup, setPopup] = useState<'list' | 'more' | null>(null), [highlight, setHighlight] = useState(0)
  const [dialog, setDialog] = useState<'save' | 'rename' | 'delete' | null>(null), [name, setName] = useState(''), [error, setError] = useState('')
  const [editor, setEditor] = useState<'create' | 'edit' | null>(null)
  const trigger = useRef<HTMLButtonElement>(null), more = useRef<HTMLButtonElement>(null), pop = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ left: 0, top: 0, width: 210 })
  const unavailable = !library.ready || library.busy
  useEffect(() => { void initializePaletteLibrary() }, [])
  useEffect(() => {
    if (active && !modified && (library.activeId !== active.id || library.activeDocumentId !== s.doc.id))
      usePaletteLibrary.setState({ activeId: active.id, activeDocumentId: s.doc.id })
  }, [active?.id, modified, library.activeId, library.activeDocumentId, s.doc.id])
  useEffect(() => {
    if (!popup) return
    const element = popup === 'list' ? trigger.current : more.current
    const rect = element!.getBoundingClientRect()
    setPosition({ left: Math.max(8, Math.min(rect.left, innerWidth - 238)), top: Math.min(rect.bottom + 4, Math.max(8, innerHeight - 320)), width: Math.max(220, rect.width) })
    pop.current?.focus()
    const outside = (e: PointerEvent) => {
      if (!pop.current?.contains(e.target as Node) && !element?.contains(e.target as Node)) setPopup(null)
    }
    const close = () => setPopup(null)
    document.addEventListener('pointerdown', outside); window.addEventListener('resize', close)
    return () => { document.removeEventListener('pointerdown', outside); window.removeEventListener('resize', close) }
  }, [popup])
  useEffect(() => { pop.current?.querySelector<HTMLElement>(`[data-option-index="${highlight}"]`)?.scrollIntoView({ block: 'nearest' }) }, [highlight])
  const select = (p: SavedPalette) => {
    if (s.transact(t('切换色板'), doc => applyPalette(doc, p))) {
      usePaletteLibrary.setState({ activeId: p.id, activeDocumentId: s.doc.id })
      setPopup(null); trigger.current?.focus()
    }
  }
  const openDialog = (mode: 'save' | 'rename' | 'delete') => {
    setPopup(null); setError('')
    setName(mode === 'save' ? `${s.doc.name} ${t('色板')}`.slice(0, 80) : owned?.name ?? '')
    setDialog(mode)
  }
  const save = async () => {
    if (!owned) { openDialog('save'); return }
    try { await saveLibraryPalette(owned.name, s.doc.palette, owned.id, s.doc.paletteSlots); s.notify(t('色板已保存'), 'success') }
    catch (e) { s.notify(errorText(e), 'error') }
  }
  const confirm = async () => {
    setError('')
    try {
      if (dialog === 'save') {
        const origin = s.doc, sessionId = s.activeSessionId
        const id = await saveLibraryPalette(name, origin.palette, undefined, origin.paletteSlots)
        if (useEditor.getState().activeSessionId === sessionId && useEditor.getState().doc === origin)
          usePaletteLibrary.setState({ activeId: id, activeDocumentId: origin.id })
      } else if (dialog === 'rename' && owned) await renameLibraryPalette(owned.id, name)
      else if (dialog === 'delete' && owned) {
        await deleteLibraryPalette(owned.id)
        if (library.activeId === owned.id) usePaletteLibrary.setState({ activeId: null })
      }
      setDialog(null); s.notify(t(dialog === 'delete' ? '色板已删除' : '色板已保存'), 'success')
    } catch (e) { setError(errorText(e)) }
  }
  const importFile = async () => {
    const sessionId = s.activeSessionId
    setPopup(null)
    try {
      const file = await openFile('palette'); if (!file) return
      const imported = parsePaletteImport(file.bytes, file.name.replace(/\.json$/i, '').slice(0, 80))
      const ids = await importLibraryPalettes(imported)
      const current = useEditor.getState()
      if (current.activeSessionId === sessionId && imported.length === 1 && current.transact(t('切换色板'), doc => applyPalette(doc, imported[0])))
        usePaletteLibrary.setState({ activeId: ids[0], activeDocumentId: current.doc.id })
      s.notify(t('已导入 {0} 个色板', [imported.length]), 'success')
    } catch (e) { s.notify(errorText(e), 'error') }
  }
  const exportFile = async (all: boolean) => {
    setPopup(null)
    try {
      const value = all ? { version: 1, palettes: library.palettes } : { name: active?.name ?? s.doc.name, ...data }
      const bytes = new TextEncoder().encode(JSON.stringify(value, null, 2)), filename = all ? 'palette-library.json' : 'palette.json'
      if (window.desktop) await window.desktop.savePalette(bytes, filename); else download(bytes, filename)
    } catch (e) { s.notify(errorText(e), 'error') }
  }
  const actions = [
    { text: '编辑色板', run: () => { setPopup(null); setEditor('edit') }, disabled: unavailable },
    { text: '另存为新色板', run: () => openDialog('save'), disabled: unavailable },
    { text: '重命名色板', run: () => openDialog('rename'), disabled: unavailable || !owned },
    { text: '删除色板', run: () => openDialog('delete'), disabled: unavailable || !owned },
    { text: '导入色板 JSON', run: importFile, disabled: unavailable },
    { text: '导出当前色板', run: () => exportFile(false), disabled: false },
    { text: '导出色板库', run: () => exportFile(true), disabled: unavailable || !library.palettes.length }
  ]
  return <>
    <div className="palette-library-controls">
      <button ref={trigger} className="palette-selector" aria-label={t('选择色板')} aria-haspopup="listbox" aria-expanded={popup === 'list'} aria-controls={popup === 'list' ? 'palette-listbox' : undefined}
        onClick={() => { setHighlight(Math.max(0, items.findIndex(p => p.id === active?.id))); setPopup(popup === 'list' ? null : 'list') }}
        onKeyDown={e => { if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setHighlight(Math.max(0, items.findIndex(p => p.id === active?.id))); setPopup('list') } }}>
        <span><span className="palette-selector-name">{active?.name ?? t('当前工程 · 自定义')}{modified && <span className="palette-modified" aria-label={t('已修改')}> *</span>}</span><span className="palette-selector-detail"><Chips colors={paletteSlots(data)} /><span className="palette-option-count">{s.doc.palette.length}/{paletteSlots(data).length}</span></span></span><ChevronDown size={14} />
      </button>
      <IconButton icon={library.busy ? LoaderCircle : Save} className={library.busy ? 'spinner' : ''} label={t(owned ? '保存色板修改' : '保存为色板')} disabled={unavailable} onClick={() => void save()} />
      <button ref={more} className="icon-button" aria-label={t('色板操作')} data-tooltip={t('色板操作')} aria-haspopup="menu" aria-expanded={popup === 'more'}
        onClick={() => { setHighlight(0); setPopup(popup === 'more' ? null : 'more') }}><MoreHorizontal size={16} /></button>
    </div>
    {library.error && <div className="palette-library-error" role="alert">{library.error}{!library.ready && <button onClick={() => void initializePaletteLibrary()}>{t('重试')}</button>}</div>}
    {popup && createPortal(<div ref={pop} className={`palette-popup ${popup === 'more' ? 'palette-menu' : ''}`} style={position} tabIndex={0} role={popup === 'list' ? 'listbox' : 'menu'}
      id={popup === 'list' ? 'palette-listbox' : 'palette-menu'} aria-label={t(popup === 'list' ? '选择色板' : '色板操作')} aria-activedescendant={`palette-option-${highlight}`}
      onKeyDown={e => {
        e.stopPropagation()
        const count = popup === 'list' ? items.length + 1 : actions.length
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
          e.preventDefault(); setHighlight(e.key === 'Home' ? 0 : e.key === 'End' ? count - 1 : (highlight + (e.key === 'ArrowDown' ? 1 : -1) + count) % count)
        } else if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          if (popup === 'list') { if (highlight === items.length) { if (!unavailable) { setPopup(null); setEditor('create') } } else select(items[highlight]) }
          else if (!actions[highlight].disabled) void actions[highlight].run()
        } else if (e.key === 'Escape' || e.key === 'Tab') { if (e.key === 'Escape') e.preventDefault(); setPopup(null); (popup === 'list' ? trigger : more).current?.focus() }
      }}>
      {popup === 'list' ? <>{items.map((p, index) => <div key={p.id} id={`palette-option-${index}`} data-option-index={index} role="option" aria-selected={active?.id === p.id && !modified}
        className={`palette-option ${highlight === index ? 'highlighted' : ''}`} onPointerMove={() => setHighlight(index)} onClick={() => select(p)}>
        <span className="palette-option-title"><span>{p.name}</span><span className="palette-option-count">{p.colors.length}/{paletteSlots(p).length}{active?.id === p.id && !modified && <Check size={12} />}</span></span><Chips colors={paletteSlots(p)} />
      </div>)}<button className={`palette-create ${highlight === items.length ? 'highlighted' : ''}`} role="option" aria-selected={false} tabIndex={-1} disabled={unavailable}
        id={`palette-option-${items.length}`} data-option-index={items.length} onPointerMove={() => setHighlight(items.length)} onClick={() => { setPopup(null); setEditor('create') }}><Plus size={14} />{t('新增空白色板')}</button></> : actions.map((action, index) => <button key={action.text} id={`palette-option-${index}`} data-option-index={index} role="menuitem" tabIndex={-1} disabled={action.disabled}
        className={highlight === index ? 'highlighted' : ''} onPointerMove={() => setHighlight(index)} onClick={() => void action.run()}>{t(action.text)}</button>)}
    </div>, document.body)}
    {editor && <PaletteEditorDialog create={editor === 'create'} name={editor === 'create' ? t('空白色板') : owned?.name ?? `${active?.name ?? s.doc.name} ${t('副本')}`.slice(0, 80)}
      updateId={editor === 'edit' ? owned?.id : undefined} onClose={() => setEditor(null)} />}
    {dialog && <Modal title={t(dialog === 'save' ? '另存为新色板' : dialog === 'rename' ? '重命名色板' : '删除色板')} onClose={() => { if (!library.busy) setDialog(null) }}>
      {dialog === 'delete' ? <p>{t('删除「{0}」？当前工程的色板会保留。', [owned?.name])}</p> : <label className="field"><span>{t('色板名称')}</span><input aria-label={t('色板名称')} maxLength={80} value={name} disabled={library.busy} onChange={e => setName(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && name.trim() && !library.busy) void confirm() }} /></label>}
      {dialog !== 'delete' && <div className="palette-save-preview"><Chips colors={dialog === 'rename' ? owned?.colors ?? [] : s.doc.palette} /><span>{(dialog === 'rename' ? owned?.colors : s.doc.palette)?.length} {t('种颜色')}</span></div>}
      {error && <p className="inline-error" role="alert">{error}</p>}
      <div className="modal-footer"><button disabled={library.busy} onClick={() => setDialog(null)}>{t('取消')}</button><button className="primary" disabled={library.busy || (dialog !== 'delete' && !name.trim())} onClick={() => void confirm()}>{t(library.busy ? '正在保存…' : dialog === 'delete' ? '删除' : '保存')}</button></div>
    </Modal>}
  </>
}
