import { useEffect, useMemo, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { t, errorText } from '../../../shared/i18n'
import type { RecolorScope } from '../../../core/recolor'
import type { SmoothingResult } from '../../../core/color-smoothing'
import type { PixelDocument, Selection } from '../../../shared/types'
import { compositeFrame } from '../../../core/pixels'
import { useEditor } from '../store'
import { usePaletteLibrary, saveLibraryPalette } from '../palette-library'
import { processCancelable } from '../services'
import { Modal, PixelPreview, Toggle } from './common'

interface PreviewResult { source: PixelDocument; selection: Selection | null; key: string; value: SmoothingResult }
export function ColorSmoothingDialog({ onClose }: { onClose: () => void }) {
  const s = useEditor(), library = usePaletteLibrary()
  const [scope, setScope] = useState<RecolorScope>('current'), [strength, setStrength] = useState(15)
  const [previewFrame, setPreviewFrame] = useState(s.frameId), [result, setResult] = useState<PreviewResult | null>(null)
  const [error, setError] = useState(''), [progress, setProgress] = useState({ stage: t('正在统计颜色…'), value: 0 })
  const [savePalette, setSavePalette] = useState(false), [name, setName] = useState(`${s.doc.name} ${t('色板')}`.slice(0, 80)), [saving, setSaving] = useState(false)
  const [scale, setScale] = useState(Math.min(16, Math.max(.25, 2 ** Math.floor(Math.log2(170 / Math.max(s.doc.width, s.doc.height))))))
  const beforeView = useRef<HTMLDivElement>(null), afterView = useRef<HTMLDivElement>(null)
  const controller = useRef<AbortController | null>(null)
  const frameKey = (scope === 'all' ? s.doc.frames.map(f => f.id) : scope === 'selected' ? s.selectedFrames : [s.frameId]).join(',')
  const frames = useMemo(() => frameKey ? frameKey.split(',') : [], [frameKey])
  const key = `${strength}:${frameKey}`, frameId = frames.includes(previewFrame) ? previewFrame : frames[0]
  const current = result?.source === s.doc && result.selection === s.selection && result.key === key ? result.value : null
  useEffect(() => {
    const task = new AbortController(); controller.current = task
    setError(''); setProgress({ stage: t('正在统计颜色…'), value: 0 })
    // Debounce slider motion; aborting terminates the superseded worker.
    const timer = setTimeout(() => {
      void processCancelable<SmoothingResult>('smooth', { doc: s.doc, frames, strength, selection: s.selection }, task.signal,
        (stage, value) => { if (!task.signal.aborted) setProgress({ stage, value }) })
        .then(value => { if (!task.signal.aborted) setResult({ source: s.doc, selection: s.selection, key, value }) })
        .catch(e => { if (!task.signal.aborted) setError(errorText(e)) })
    }, 140)
    return () => { clearTimeout(timer); task.abort() }
  }, [s.doc, s.selection, key, frames, strength])
  const before = useMemo(() => frameId ? compositeFrame(s.doc, frameId) : new Uint8ClampedArray(s.doc.width * s.doc.height * 4), [s.doc, frameId])
  const after = useMemo(() => current && frameId ? compositeFrame(current.doc, frameId) : null, [current, frameId])
  const sync = (node: HTMLDivElement, other: HTMLDivElement | null) => {
    if (!other) return
    if (other.scrollLeft !== node.scrollLeft) other.scrollLeft = node.scrollLeft
    if (other.scrollTop !== node.scrollTop) other.scrollTop = node.scrollTop
  }
  const canSave = !!current && current.palette.length > 0 && current.palette.length <= 256 && library.ready
  const close = () => { if (!saving) { controller.current?.abort(); onClose() } }
  const apply = async () => {
    if (!current || useEditor.getState().doc !== result?.source || current.changedPixels === 0 || saving) return
    setError(''); setSaving(true)
    try {
      // Validate the document transaction before persisting an optional global palette.
      if (useEditor.getState().floating) throw new Error(t('请先确认或取消浮动选区。'))
      let savedId: string | undefined
      if (savePalette) savedId = await saveLibraryPalette(name, current.palette)
      if (useEditor.getState().doc !== result.source) throw new Error(t('工程已改变，请等待新预览后再应用。'))
      if (s.transact(t('颜色平滑'), doc => {
        Object.assign(doc, current.doc)
        if (savedId) { doc.palette = [...current.palette]; delete doc.paletteSlots }
      })) {
        if (savedId) {
          usePaletteLibrary.setState({ activeId: savedId, activeDocumentId: s.doc.id })
        }
        onClose()
      }
    } catch (e) { setError(errorText(e)) } finally { setSaving(false) }
  }
  return <Modal title={t('颜色平滑')} onClose={close} wide>
    <div className="smoothing-controls">
      <label className="field"><span>{t('处理范围')}</span><select aria-label={t('颜色平滑范围')} disabled={saving} value={scope} onChange={e => setScope(e.target.value as RecolorScope)}><option value="current">{t('当前帧 · 所有图层')}</option><option value="selected">{t('选中的帧 · 所有图层')}</option><option value="all">{t('整个文档')}</option></select></label>
      <div className="smoothing-strength"><label htmlFor="smoothing-strength">{t('平滑强度')}</label><input id="smoothing-strength" type="range" min={0} max={100} value={strength} disabled={saving} onChange={e => setStrength(+e.target.value)} /><input aria-label={t('平滑强度数值')} type="number" min={0} max={100} value={strength} disabled={saving} onChange={e => setStrength(Math.max(0, Math.min(100, Math.round(+e.target.value))))} /><span>%</span></div>
    </div>
    <p className="smoothing-explanation">{s.selection && `${t('区域')} · ${t('选区')} · `}{t('强度越高，相近颜色合并越多。保留像素位置、轮廓和透明度。')}</p>
    <div className="recolor-toolbar">
      <div className="smoothing-preview-fields">{frames.length > 1 && <label className="inline-field">{t('检查预览帧')}<select aria-label={t('检查预览帧')} value={frameId} onChange={e => setPreviewFrame(e.target.value)}>{s.doc.frames.filter(f => frames.includes(f.id)).map((f) => <option key={f.id} value={f.id}>{t('帧 {0}', [s.doc.frames.indexOf(f) + 1])}</option>)}</select></label>}
        <label className="inline-field">{t('预览缩放')}<select aria-label={t('平滑预览缩放')} value={scale} onChange={e => setScale(+e.target.value)}>{[.25, .5, 1, 2, 4, 8, 16].map(value => <option key={value} value={value}>{value}×</option>)}</select></label>
      </div><span className="subtle">{t('两侧同步滚动')}</span>
    </div>
    <div className="recolor-preview smoothing-preview"><div><span>{t('原图')}{current && <span className="smoothing-color-count">{t('{0} 种图层颜色', [current.beforeColors])}</span>}</span><div className="recolor-viewport checker" ref={beforeView} onScroll={e => sync(e.currentTarget, afterView.current)}><div className="recolor-image"><PixelPreview pixels={before} width={s.doc.width} height={s.doc.height} scale={scale} /></div></div></div>
      <div><span>{t('平滑后')}{current && <span className="smoothing-color-count">{t('{0} 种图层颜色', [current.afterColors])}</span>}</span><div className="recolor-viewport checker" ref={afterView} onScroll={e => sync(e.currentTarget, beforeView.current)}>
        {after ? <div className="recolor-image"><PixelPreview pixels={after} width={s.doc.width} height={s.doc.height} scale={scale} /></div> : <div className="smoothing-progress" role="status" aria-live="polite">{error ? <span>{error}</span> : <><LoaderCircle size={18} className="spinner" /><span>{progress.stage}</span><progress aria-label={t('处理进度')} max={1} value={progress.value} /></>}</div>}
      </div></div></div>
    <div className="smoothing-summary" aria-live="polite">{current ? <span>{current.changedPixels ? t('{0} → {1} 种颜色 · {2} 帧', [current.beforeColors, current.afterColors, frames.length]) : t('当前强度下没有需要合并的颜色。')}</span> : <span>{error || t('正在生成预览…')}</span>}<span className="subtle">{t('所有处理帧共用颜色映射')}</span></div>
    <div className="smoothing-save"><Toggle checked={savePalette} disabled={(!canSave && !savePalette) || saving} onChange={value => { setSavePalette(value); setError('') }}>{t('同时保存为色板')}</Toggle>{savePalette && <input aria-label={t('色板名称')} placeholder={t('色板名称')} maxLength={80} disabled={saving} value={name} onChange={e => { setName(e.target.value); setError('') }} />}</div>
    {current && current.palette.length > 256 && <p className="subtle">{t('结果超过 256 色，提高强度后可保存为色板。')}</p>}
    {error && current && <p className="inline-error" role="alert">{error}</p>}
    <div className="modal-footer"><button disabled={saving} onClick={close}>{t('取消')}</button><button className="primary" disabled={!current?.changedPixels || saving || (savePalette && (!canSave || !name.trim()))} onClick={() => void apply()}>{t(saving ? '正在保存…' : '应用平滑')}</button></div>
  </Modal>
}
