import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Eye, EyeOff, Lock, LockOpen, Plus, SlidersHorizontal, CornerDownRight } from 'lucide-react'
import { t } from '../../../shared/i18n'
import { useEditor } from '../store'
import { canMergeLayers } from '../../../core/adjustment-layer'
import { rasterizeAdjustment } from '../../../core/pixels'
import { IconButton, Modal, PixelPreview } from './common'

export function LayerPanel({ compact = false }: { compact?: boolean }) {
  const s = useEditor(), [menu, setMenu] = useState<{ id: string; x: number; y: number; keyboard: boolean } | null>(null)
  const [rename, setRename] = useState<{ id: string; name: string } | null>(null), [dragging, setDragging] = useState<string | null>(null)
  const [drop, setDrop] = useState<{ id: string; edge: 'above' | 'below' } | null>(null)
  const [bake, setBake] = useState<string | null>(null)
  const menuNode = useRef<HTMLDivElement>(null), input = useRef<HTMLInputElement>(null)
  const rows = useRef(new Map<string, HTMLDivElement>()), cancelled = useRef(false)
  const change = (id: string, field: 'visible' | 'locked' | 'alphaLock' | 'name', value: unknown) => s.transact(t("修改图层"), doc => {
    const layer = doc.layers.find(layer => layer.id === id)
    if (layer) Object.assign(layer, { [field]: value })
  })
  const select = (id: string) => {
    if (s.floating) { s.notify(t("请先确认或取消浮动选区。")); return false }
    s.set({ layerId: id }); return true
  }
  const openMenu = (id: string, x: number, y: number, keyboard = false) => {
    if (!keyboard && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (select(id)) setMenu({ id, x: Math.max(4, Math.min(x, window.innerWidth - 192)), y: Math.max(4, Math.min(y, window.innerHeight - 270)), keyboard })
  }
  const closeMenu = () => {
    if (menu?.keyboard) rows.current.get(menu.id)?.focus({ preventScroll: true })
    setMenu(null)
  }
  useEffect(() => {
    if (!menu) return
    if (menu.keyboard) menuNode.current?.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
    const outside = (event: PointerEvent) => { if (!menuNode.current?.contains(event.target as Node)) setMenu(null) }
    const keyboard = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeMenu() }
      else if (event.key === 'Tab') setMenu(null)
      else if (!['ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter', ' '].includes(event.key) && !event.metaKey && !event.ctrlKey) setMenu(null)
    }
    const hide = () => setMenu(null)
    document.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', keyboard, true)
    window.addEventListener('resize', hide); window.addEventListener('blur', hide)
    return () => { document.removeEventListener('pointerdown', outside); window.removeEventListener('keydown', keyboard, true); window.removeEventListener('resize', hide); window.removeEventListener('blur', hide) }
  }, [menu])
  useEffect(() => { if (rename) { input.current?.focus({ preventScroll: true }); input.current?.select() } }, [rename?.id])
  useEffect(() => { setMenu(null); setRename(null); setDragging(null); setDrop(null) }, [s.activeSessionId])
  useEffect(() => { setMenu(null) }, [s.doc])
  useEffect(() => { if (menu && menu.id !== s.layerId) setMenu(null) }, [s.layerId, menu])
  const commitRename = () => {
    if (!rename) return
    const name = rename.name.trim()
    if (!cancelled.current && name) change(rename.id, 'name', name)
    cancelled.current = false; setRename(null)
  }
  const index = s.doc.layers.findIndex(layer => layer.id === menu?.id), layer = s.doc.layers[index]
  const canMerge = (offset: number) => canMergeLayers(layer, s.doc.layers[index + offset])
  useEffect(() => {
    rows.current.get(s.layerId)?.scrollIntoView({ block: 'nearest' })
  }, [s.layerId])
  const action = (fn: () => void) => { closeMenu(); fn() }
  return <div className={`layer-panel ${compact ? 'compact' : ''}`}>
    <div className="layer-actions"><h2>{t("图层 ")}<span className="panel-count">{s.doc.layers.length}</span></h2><span className="spacer" /><IconButton icon={Plus} label={t("新建图层")} onClick={s.makeLayer} disabled={!!s.floating} /></div>
    <div className="layer-list">{[...s.doc.layers].reverse().map(layer => <div key={layer.id} ref={node => { if (node) rows.current.set(layer.id, node); else rows.current.delete(layer.id) }}
      tabIndex={0} aria-label={layer.name} className={`layer-row ${s.layerId === layer.id ? 'selected' : ''} ${dragging === layer.id ? 'dragging' : ''} ${drop?.id === layer.id ? `drop-${drop.edge}` : ''}`}
      draggable={!s.floating && !rename} onPointerDown={event => { if (event.button === 2) event.preventDefault() }} onClick={() => select(layer.id)} onContextMenu={event => { event.preventDefault(); openMenu(layer.id, event.clientX, event.clientY) }}
      onKeyDown={event => {
        if (event.target !== event.currentTarget) return
        if (event.key === 'Enter') { event.preventDefault(); select(layer.id) }
        if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) {
          event.preventDefault(); const rect = event.currentTarget.getBoundingClientRect(); openMenu(layer.id, rect.left + 24, rect.bottom, true)
        }
      }}
      onDragStart={event => {
        if (!select(layer.id)) { event.preventDefault(); return }
        event.dataTransfer.setData('application/x-pixel-layer', layer.id); event.dataTransfer.effectAllowed = 'move'; setDragging(layer.id); setMenu(null)
      }} onDragOver={event => {
        if (!dragging || dragging === layer.id) return
        event.preventDefault(); event.dataTransfer.dropEffect = 'move'
        const rect = event.currentTarget.getBoundingClientRect(); setDrop({ id: layer.id, edge: event.clientY < rect.top + rect.height / 2 ? 'above' : 'below' })
      }} onDrop={event => {
        event.preventDefault(); event.stopPropagation()
        const source = event.dataTransfer.getData('application/x-pixel-layer')
        if (source === dragging && drop?.id === layer.id) s.reorderLayer(source, layer.id, drop.edge)
        setDragging(null); setDrop(null)
      }} onDragEnd={() => { setDragging(null); setDrop(null) }}>
      <IconButton icon={layer.visible ? Eye : EyeOff} label={`${layer.visible ? t("隐藏") : t("显示")} ${layer.name}`} onClick={event => { event.stopPropagation(); change(layer.id, 'visible', !layer.visible) }} />
      {layer.adjustment && <>{layer.adjustment.clipped && <CornerDownRight size={12} />}<SlidersHorizontal size={14} /></>}
      {rename?.id === layer.id ? <input ref={input} aria-label={t("图层名称 {0}", [layer.name])} value={rename.name} maxLength={80} onClick={event => event.stopPropagation()} onChange={event => setRename({ ...rename, name: event.target.value })} onBlur={commitRename} onKeyDown={event => {
        if (event.key === 'Enter') { event.preventDefault(); event.currentTarget.blur() }
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); cancelled.current = true; event.currentTarget.blur() }
      }} /> : <span className="layer-name">{layer.name}</span>}
      {layer.adjustment ? layer.adjustment.maskId && <button className="mask-thumb" aria-label={t('绘制蒙版') + ' · ' + layer.name} aria-pressed={s.maskTarget === layer.id && s.layerId === layer.id}
        disabled={layer.locked || !!s.floating} onClick={event => { event.stopPropagation(); s.set({ layerId: layer.id, maskTarget: layer.id, tool: 'brush', referenceEditing: false }) }}>
        <PixelPreview pixels={s.doc.contents[layer.adjustment.maskId]} width={s.doc.width} height={s.doc.height} />
        {layer.adjustment.maskDisabled && <span>×</span>}
      </button> : <button data-tooltip={t("锁定透明像素")} aria-label={t("Alpha 锁定 {0}", [layer.name])} aria-pressed={layer.alphaLock} className={`alpha-lock ${layer.alphaLock ? 'active' : ''}`} onClick={event => { event.stopPropagation(); change(layer.id, 'alphaLock', !layer.alphaLock) }}>α</button>}
      <IconButton className="layer-lock" icon={layer.locked ? Lock : LockOpen} label={`${layer.locked ? t("解锁") : t("锁定")} ${layer.name}`} active={layer.locked} onClick={event => { event.stopPropagation(); change(layer.id, 'locked', !layer.locked) }} />
    </div>)}</div>
    {menu && layer && createPortal(<div ref={menuNode} className="layer-context-menu" role="menu" aria-label={t('图层操作')} style={{ left: menu.x, top: menu.y }} onPointerDown={event => { if (!menu.keyboard) event.preventDefault() }}
      onKeyDown={event => {
        if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return
        event.preventDefault(); event.stopPropagation()
        const items = Array.from(menuNode.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)')), current = items.indexOf(document.activeElement as HTMLButtonElement)
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : current < 0 ? event.key === 'ArrowUp' ? items.length - 1 : 0 : (current + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length
        items[next]?.focus()
      }}>
      <button role="menuitem" tabIndex={-1} onClick={() => action(() => setRename({ id: layer.id, name: layer.name }))}>{t('重命名')}</button>
      <button role="menuitem" tabIndex={-1} onClick={() => action(s.duplicateLayer)}>{t('复制图层')}</button>
      <div className="context-separator" />
      <button role="menuitem" tabIndex={-1} disabled={index === s.doc.layers.length - 1} onClick={() => action(() => s.moveLayer('up'))}>{t('上移图层')}</button>
      <button role="menuitem" tabIndex={-1} disabled={index === 0} onClick={() => action(() => s.moveLayer('down'))}>{t('下移图层')}</button>
      <button role="menuitem" tabIndex={-1} disabled={!canMerge(1)} onClick={() => action(() => s.mergeLayer('up'))}>{t('向上合并图层')}</button>
      <button role="menuitem" tabIndex={-1} disabled={!canMerge(-1)} onClick={() => action(() => s.mergeLayer('down'))}>{t('向下合并图层')}</button>
      {layer.adjustment && <button role="menuitem" tabIndex={-1} disabled={layer.locked || !layer.visible || index === 0} onClick={() => action(() => setBake(layer.id))}>{t('栅格化调整…')}</button>}
      <div className="context-separator" />
      <button role="menuitem" tabIndex={-1} disabled={layer.locked || !s.doc.layers.some(item => item.id !== layer.id && !item.adjustment)} onClick={() => action(s.removeLayer)}>{t('删除图层')}</button>
    </div>, document.body)}
    {bake && bake === s.layerId && <Modal title={t('栅格化调整')} onClose={() => setBake(null)}>
      <p>{t(s.doc.layers.find(item => item.id === bake)?.adjustment?.clipped ?
        '将此调整及下方连续剪贴调整合并到对应像素层。可撤销。' : '将此调整和下方所有图层合并为一个像素层。可撤销。')}</p>
      <div className="modal-footer"><button onClick={() => setBake(null)}>{t('取消')}</button>
        <button className="primary" onClick={() => {
          setBake(null)
          if (s.transact(t('栅格化调整'), doc => rasterizeAdjustment(doc, bake))) s.set({ maskTarget: null })
        }}>{t('栅格化调整')}</button></div>
    </Modal>}
  </div>
}
