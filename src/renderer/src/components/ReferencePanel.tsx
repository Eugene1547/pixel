import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, ImagePlus, LoaderCircle, Replace, Trash2 } from 'lucide-react'
import { t, errorText } from '../../../shared/i18n'
import type { ReferenceImage } from '../../../shared/types'
import { referencePreset, MIN_REFERENCE_SIZE, MAX_REFERENCE_SIZE } from '../../../core/reference'
import { useEditor } from '../store'
import { openFile, openReferenceImages, readReferenceImage } from '../services'
import { IconButton, Toggle } from './common'

function ReferenceNumber({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) {
  const [text, setText] = useState(String(value)), [editing, setEditing] = useState(false)
  const cancelled = useRef(false)
  const commit = () => {
    const n = Number(text)
    if (!cancelled.current && text.trim() && Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n)))
    cancelled.current = false
    setEditing(false)
  }
  return <label className="reference-number"><span>{label}</span><input type="number" aria-label={label} min={min} max={max} step="0.5"
    value={editing ? text : String(Math.round(value * 1000) / 1000)} onFocus={() => { setText(String(Math.round(value * 1000) / 1000)); setEditing(true) }}
    onChange={e => { setText(e.target.value); setEditing(true) }} onBlur={commit}
    onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); if (e.key === 'Escape') { cancelled.current = true; e.currentTarget.blur() } }} /></label>
}
export function ReferencePanel() {
  const s = useEditor(), refs = s.doc.references ?? [], selected = refs.find(ref => ref.id === s.referenceId) ?? refs[refs.length - 1]
  const panel = useRef<HTMLDetailsElement>(null)
  const progress = useRef<HTMLSpanElement>(null)
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false)
  useEffect(() => { if (s.referenceEditing) setOpen(true) }, [s.referenceEditing])
  useEffect(() => {
    if (!busy) return
    const frame = requestAnimationFrame(() => progress.current?.scrollIntoView({ block: 'nearest' }))
    return () => cancelAnimationFrame(frame)
  }, [busy])
  const change = (patch: Partial<ReferenceImage>, label = t('调整参考图')) => {
    if (!selected || Object.entries(patch).every(([key, value]) => selected[key as keyof ReferenceImage] === value)) return
    s.transact(label, doc => {
      const ref = doc.references?.find(ref => ref.id === selected.id)
      if (ref) Object.assign(ref, patch)
    })
  }
  const add = async (replace = false) => {
    if (busy) return
    const docId = s.doc.id, targetId = selected?.id
    setBusy(true); setOpen(true)
    try {
      const files = replace ? await openFile('image').then(file => file ? [file] : []) : await openReferenceImages()
      if (!files.length) return
      const images: ReferenceImage[] = []
      for (const file of files) images.push(await readReferenceImage(file))
      const current = useEditor.getState()
      if (current.doc.id !== docId) return
      const applied = current.transact(t(replace ? '替换参考图' : '添加参考图'), doc => {
        if (replace) {
          const ref = doc.references?.find(ref => ref.id === targetId)
          if (!ref) return
          const image = images[0], width = ref.width, height = ref.keepAspect ? width * image.sourceHeight / image.sourceWidth : ref.height
          Object.assign(ref, { name: image.name, bytes: image.bytes, mime: image.mime, sourceWidth: image.sourceWidth, sourceHeight: image.sourceHeight, height })
        } else {
          for (const image of images) Object.assign(image, referencePreset(image, doc, 'fit'))
          doc.references = [...(doc.references ?? []), ...images]
        }
      })
      if (applied) {
        current.set({ referenceId: replace ? targetId : images[images.length - 1].id, referenceEditing: true, referencePreview: null, playing: false })
        requestAnimationFrame(() => panel.current?.scrollIntoView({ block: 'nearest' }))
      }
    } catch (error) { useEditor.getState().notify(t('参考图读取失败：{0}', [errorText(error)]), 'error') }
    finally { setBusy(false) }
  }
  const opacity = selected && s.referencePreview?.id === selected.id ? s.referencePreview.patch.opacity ?? selected.opacity : selected?.opacity ?? 0.5
  const commitOpacity = () => {
    const preview = useEditor.getState().referencePreview
    if (preview?.id === selected?.id && preview.patch.opacity !== undefined) {
      change({ opacity: preview.patch.opacity }); s.set({ referencePreview: null })
    }
  }
  const dimensions = (axis: 'width' | 'height', value: number) => {
    if (!selected) return
    const patch = { [axis]: value }
    if (selected.keepAspect) patch[axis === 'width' ? 'height' : 'width'] = value * (axis === 'width' ? selected.height / selected.width : selected.width / selected.height)
    change(patch)
  }
  return <details className="reference-panel" ref={panel} open={open} onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{t('参考')}<span className="panel-count">{refs.length || ''}</span></summary>
    <div className="reference-body">
      <button className="reference-add" aria-busy={busy} disabled={busy || refs.length >= 32 || !!s.floating} onClick={() => void add()}>
        {busy ? <LoaderCircle size={14} className="spinner" /> : <ImagePlus size={14} />}
        <span ref={progress} role={busy ? 'status' : undefined}>{t(busy ? '正在读取参考图…' : '添加参考')}</span>
      </button>
      {!refs.length && <p className="panel-note">{t('PNG / JPG / WebP，显示在绘制内容背后。')}</p>}
      {!!refs.length && <div className="reference-list" aria-label={t('参考图列表')}>{refs.map(ref => <div key={ref.id} className={`reference-row ${selected?.id === ref.id ? 'selected' : ''}`}>
        <IconButton icon={ref.visible ? Eye : EyeOff} label={t(ref.visible ? '隐藏参考图' : '显示参考图')} disabled={busy || !!s.floating}
          onClick={() => s.transact(t('参考图显隐'), doc => { const item = doc.references!.find(item => item.id === ref.id)!; item.visible = !item.visible })} />
        <button className="reference-name" aria-pressed={selected?.id === ref.id} onClick={() => s.set({ referenceId: ref.id, referencePreview: null })}>{ref.name}</button>
      </div>)}</div>}
      {selected && <fieldset className="reference-settings" disabled={busy || !!s.floating}>
        <button className={`reference-mode ${s.referenceEditing ? 'active' : ''}`} aria-pressed={s.referenceEditing} disabled={!selected.visible && !s.referenceEditing}
          onClick={() => s.set({ referenceId: selected.id, referenceEditing: !s.referenceEditing, referencePreview: null, playing: false })}>{t(s.referenceEditing ? '完成调整' : '调整参考')}</button>
        <p className="reference-help">{t(s.referenceEditing ? '拖动移动，拉动四角缩放。Esc 退出。' : '参考随画布缩放，所有帧共用。')}</p>
        <div className="reference-opacity"><span>{t('透明度')}</span><output>{Math.round(opacity * 100)}%</output>
          <input type="range" aria-label={t('参考透明度')} min={0} max={100} value={Math.round(opacity * 100)}
            onChange={e => s.set({ referencePreview: { id: selected.id, patch: { opacity: Number(e.target.value) / 100 } } })}
            onPointerUp={commitOpacity} onKeyUp={commitOpacity} onBlur={commitOpacity} onPointerCancel={() => s.set({ referencePreview: null })} />
        </div>
        <div className="reference-numbers">
          <ReferenceNumber key={`${selected.id}-x`} label={t('参考 X')} value={selected.x} min={-MAX_REFERENCE_SIZE} max={MAX_REFERENCE_SIZE} onChange={x => change({ x })} />
          <ReferenceNumber key={`${selected.id}-y`} label={t('参考 Y')} value={selected.y} min={-MAX_REFERENCE_SIZE} max={MAX_REFERENCE_SIZE} onChange={y => change({ y })} />
          <ReferenceNumber key={`${selected.id}-w`} label={t('参考宽')} value={selected.width} min={MIN_REFERENCE_SIZE} max={MAX_REFERENCE_SIZE} onChange={value => dimensions('width', value)} />
          <ReferenceNumber key={`${selected.id}-h`} label={t('参考高')} value={selected.height} min={MIN_REFERENCE_SIZE} max={MAX_REFERENCE_SIZE} onChange={value => dimensions('height', value)} />
        </div>
        <Toggle checked={selected.keepAspect} onChange={keepAspect => change({ keepAspect })}>{t('保持比例')}</Toggle>
        <div className="reference-presets">
          <button onClick={() => change(referencePreset(selected, s.doc, 'center'))}>{t('居中')}</button>
          <button onClick={() => change(referencePreset(selected, s.doc, 'fit'))}>{t('适应画布')}</button>
          <button onClick={() => change(referencePreset(selected, s.doc, 'original'))}>{t('原始尺寸')}</button>
        </div>
        <div className="reference-file-actions"><button onClick={() => void add(true)}><Replace size={13} />{t('替换')}</button><button onClick={() => {
          if (s.transact(t('删除参考图'), doc => { doc.references = doc.references!.filter(ref => ref.id !== selected.id) })) s.set({ referenceId: null, referenceEditing: false, referencePreview: null })
        }}><Trash2 size={13} />{t('删除')}</button></div>
        <p className="reference-help">{t('仅作参考，不参与导出。')}</p>
      </fieldset>}
    </div>
  </details>
}
