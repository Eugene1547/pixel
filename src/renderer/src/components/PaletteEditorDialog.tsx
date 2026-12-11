import { useState } from 'react'
import { t, errorText } from '../../../shared/i18n'
import { applyPalette, documentPalette, paletteFromSlots, paletteSlots, resizePaletteSlots } from '../../../shared/palette-library'
import { useEditor } from '../store'
import { saveLibraryPalette, usePaletteLibrary } from '../palette-library'
import { Modal, NumberField } from './common'

export function PaletteEditorDialog({ create, name: initialName, updateId, onClose }: {
  create: boolean; name: string; updateId?: string; onClose: () => void
}) {
  const s = useEditor()
  const [origin] = useState({ session: s.activeSessionId, doc: s.doc })
  const [name, setName] = useState(initialName), [count, setCount] = useState(create ? 32 : paletteSlots(documentPalette(s.doc)).length)
  const [slots, setSlots] = useState<(string | null)[]>(create ? Array(32).fill(null) : [...paletteSlots(documentPalette(s.doc))])
  const [selected, setSelected] = useState(0), [removals, setRemovals] = useState<number[]>([])
  const [hex, setHex] = useState(slots[0] ?? s.color), [error, setError] = useState(''), [saving, setSaving] = useState(false)
  const needed = Math.max(0, slots.filter(Boolean).length - count)
  const changeCount = (value: number) => {
    const next = Math.round(value)
    setCount(next); setRemovals([]); setError('')
    if (next >= slots.filter(Boolean).length) {
      const resized = resizePaletteSlots(slots, next)
      setSlots(resized); setSelected(Math.min(selected, resized.length - 1)); setHex(resized[Math.min(selected, resized.length - 1)] ?? s.color)
    } else setSlots(slots.filter(c => c !== null))
  }
  const setColor = (value: string | null) => {
    setSlots(slots.map((c, i) => i === selected ? value : c)); setError('')
  }
  const save = async () => {
    setError('')
    try {
      if (useEditor.getState().floating) throw new Error(t('请先确认或取消浮动选区。'))
      const data = paletteFromSlots(resizePaletteSlots(slots, count, removals))
      setSaving(true)
      const id = await saveLibraryPalette(name, data.colors, updateId, data.slots)
      const current = useEditor.getState()
      if (current.activeSessionId === origin.session && current.doc === origin.doc &&
        current.transact(t(create ? '新增空白色板' : '编辑色板'), doc => applyPalette(doc, data)))
        usePaletteLibrary.setState({ activeId: id, activeDocumentId: current.doc.id })
      current.notify(t('色板已保存'), 'success'); onClose()
    } catch (e) { setError(errorText(e)) } finally { setSaving(false) }
  }
  return <Modal title={t(create ? '新增空白色板' : '编辑色板')} onClose={() => { if (!saving) onClose() }}>
    <div className="palette-editor-fields">
      <label className="field"><span>{t('色板名称')}</span><input aria-label={t('色板名称')} maxLength={80} disabled={saving} value={name} onChange={e => setName(e.target.value)} /></label>
      <NumberField label={t('色槽数量')} value={count} min={1} max={256} onChange={changeCount} />
    </div>
    {!!needed && <p className="palette-removal-note" role="status">{t('请勾选至少 {0} 个颜色移除，空槽自动缩减。', [needed])}</p>}
    <div className="palette-editor-grid" aria-label={t('色槽')}>
      {slots.map((color, i) => <button key={i} disabled={saving} className={`palette-slot ${color ? '' : 'empty-slot'} ${needed ? removals.includes(i) ? 'marked' : '' : i === selected ? 'selected' : ''}`}
        style={color ? { background: color } : undefined} aria-label={t('色槽 {0} · {1}', [i + 1, color ?? t('空')])}
        aria-pressed={needed ? removals.includes(i) : selected === i}
        onClick={() => {
          if (needed) { if (color) setRemovals(removals.includes(i) ? removals.filter(n => n !== i) : [...removals, i]) }
          else { setSelected(i); setHex(color ?? s.color) }
        }}>{needed && removals.includes(i) && <span className="palette-remove-mark" />}</button>)}
    </div>
    {!needed && <div className="palette-slot-editor">
      <span>{t('色槽 {0}', [selected + 1])}</span>
      <input type="color" aria-label={t('色槽颜色')} disabled={saving} value={/^#[0-9a-f]{6}/i.test(hex) ? hex.slice(0, 7) : '#000000'} onChange={e => { setHex(e.target.value); setColor(e.target.value) }} />
      <input aria-label={t('色槽 HEX')} value={hex} disabled={saving} onChange={e => setHex(e.target.value)} onBlur={() => {
        if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) setColor(hex)
        else setError(t('颜色格式应为 #RRGGBB 或 #RRGGBBAA。'))
      }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} />
      <button disabled={saving || slots[selected] === null} onClick={() => setColor(null)}>{t('清空')}</button>
    </div>}
    {error && <p className="inline-error" role="alert">{error}</p>}
    <div className="modal-footer"><button disabled={saving} onClick={onClose}>{t('取消')}</button><button className="primary" disabled={saving || !name.trim() || removals.length < needed} onClick={() => void save()}>{t(saving ? '正在保存…' : needed ? '保存并移除' : '保存')}</button></div>
  </Modal>
}
