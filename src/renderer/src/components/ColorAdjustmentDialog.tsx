import { useEffect, useMemo, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { t, errorText } from '../../../shared/i18n'
import { adjustmentDefaults, type ColorAdjustment, type AdjustmentMode, type AdjustmentResult } from '../../../core/color-adjustment'
import { addAdjustment } from '../../../core/adjustment-layer'
import { compositeFrame } from '../../../core/pixels'
import type { PixelDocument, Selection } from '../../../shared/types'
import { useEditor } from '../store'
import { processCancelable } from '../services'
import { Modal, PixelPreview } from './common'
import { ToneCurve } from './ToneCurve'

const modes = { hsl: '色相／饱和度', brightness: '亮度／对比度', contrast: '对比度', curves: '曲线', balance: '色彩平衡', temperature: '冷暖' } as const
export const parameters = {
  hsl: [['色相', 180], ['饱和度', 100], ['明度', 100]],
  brightness: [['亮度', 100], ['对比度', 100]],
  contrast: [['对比度', 100]],
  balance: [['青色 — 红色', 100], ['洋红 — 绿色', 100], ['黄色 — 蓝色', 100]],
  temperature: [['色温', 100]]
} as const
export function ColorAdjustmentDialog({ onClose }: { onClose: () => void }) {
  const s = useEditor()
  const [mode, setMode] = useState<keyof typeof modes>('hsl'), [settings, setSettings] = useState<ColorAdjustment>(adjustmentDefaults('hsl'))
  const [frameScope, setFrameScope] = useState('current'), [layerScope, setLayerScope] = useState('current')
  const [previewFrame, setPreviewFrame] = useState(s.frameId), [error, setError] = useState('')
  const [result, setResult] = useState<{ source: PixelDocument; selection: Selection | null; key: string; value: AdjustmentResult } | null>(null)
  const [progress, setProgress] = useState(0)
  const [scale, setScale] = useState(Math.min(16, Math.max(.25, 2 ** Math.floor(Math.log2(180 / Math.max(s.doc.width, s.doc.height))))))
  const beforeView = useRef<HTMLDivElement>(null), afterView = useRef<HTMLDivElement>(null)
  const controller = useRef<AbortController | null>(null)
  const frameKey = (frameScope === 'all' ? s.doc.frames.map(f => f.id) : frameScope === 'selected' ? s.selectedFrames : [s.frameId]).join(',')
  const frames = useMemo(() => frameKey ? frameKey.split(',') : [], [frameKey])
  const layers = useMemo(() => layerScope === 'all' ? s.doc.layers.map(l => l.id) : [s.layerId], [layerScope, s.doc.layers, s.layerId])
  const selection = s.selection
  const key = `${mode}:${settings.values.join(',')}:${frameKey}:${layers.join(',')}`
  const current = result?.source === s.doc && result.key === key && result.selection === selection ? result.value : null
  const frameId = frames.includes(previewFrame) ? previewFrame : frames[0]
  useEffect(() => {
    const task = new AbortController(); controller.current = task
    setError(''); setProgress(0)
    const timer = setTimeout(() => {
      if (s.floating) { setError(t('请先确认或取消浮动选区。')); return }
      void processCancelable<AdjustmentResult>('adjust', { doc: s.doc, frames, layers, selection, settings }, task.signal, (_, value) => setProgress(value))
        .then(value => { if (!task.signal.aborted) setResult({ source: s.doc, selection, key, value }) })
        .catch(e => { if (!task.signal.aborted) setError(errorText(e)) })
    }, 100)
    return () => { clearTimeout(timer); task.abort() }
  }, [s.doc, s.floating, key, frames, layers, selection, settings])
  const before = useMemo(() => frameId ? compositeFrame(s.doc, frameId) : new Uint8ClampedArray(s.doc.width * s.doc.height * 4), [s.doc, frameId])
  const after = useMemo(() => current && frameId ? compositeFrame(current.doc, frameId) : null, [current, frameId])
  const sync = (node: HTMLDivElement, other: HTMLDivElement | null) => {
    if (other && other.scrollLeft !== node.scrollLeft) other.scrollLeft = node.scrollLeft
    if (other && other.scrollTop !== node.scrollTop) other.scrollTop = node.scrollTop
  }
  const close = () => { controller.current?.abort(); onClose() }
  const apply = () => {
    const state = useEditor.getState()
    if (!current?.changedPixels || state.doc !== result?.source || state.activeSessionId !== s.activeSessionId) return
    if (state.transact(t(modes[mode]), doc => Object.assign(doc, current.doc))) close()
  }
  const createLayer = () => {
    const state = useEditor.getState()
    if (state.doc !== s.doc || state.activeSessionId !== s.activeSessionId || !frames.length) return
    let layerId = ''
    if (state.transact(t('新建调整图层'), doc => {
      const above = layerScope === 'all' ? doc.layers[doc.layers.length - 1].id : state.layerId
      layerId = addAdjustment(doc, above, t(modes[mode]), mode, state.selection)
      const effect = doc.layers.find(layer => layer.id === layerId)!.adjustment!
      effect.settings = structuredClone(settings)
      effect.clipped = layerScope === 'current'
      if (frameScope !== 'all') effect.frameIds = [...frames]
    })) {
      state.set({ layerId, selection: null, referenceEditing: false, penPath: [] })
      close()
    }
  }
  return <Modal title={t('调整颜色')} onClose={close} wide>
    <div className="adjustment-scopes">
      <label className="field"><span>{t('调整')}</span><select aria-label={t('调整类型')} value={mode} onChange={e => { const next = e.target.value as keyof typeof modes; setMode(next); setSettings(adjustmentDefaults(next)) }}>{Object.entries(modes).map(([value, label]) => <option key={value} value={value}>{t(label)}</option>)}</select></label>
      <label className="field"><span>{t('帧')}</span><select aria-label={t('调整帧范围')} value={frameScope} onChange={e => setFrameScope(e.target.value)}><option value="current">{t('当前帧')}</option><option value="selected">{t('选中的帧')}</option><option value="all">{t('整个文档')}</option></select></label>
      <label className="field"><span>{t('图层')}</span><select aria-label={t('调整图层范围')} value={layerScope} onChange={e => setLayerScope(e.target.value)}><option value="current">{t('当前图层')}</option><option value="all">{t('所有图层')}</option></select></label>
      <label className="field"><span>{t('区域')}</span><select aria-label={t('调整区域')} disabled value={selection ? 'selection' : 'canvas'}><option value="canvas">{t('整个画布')}</option><option value="selection">{t('选区')}</option></select></label>
    </div>
    {mode === 'curves' ? <ToneCurve values={settings.values} onChange={values => setSettings({ mode, values })} /> : <div className="adjustment-sliders">
      {mode === 'temperature' && <span className="subtle">{t('负值偏冷，正值偏暖。')}</span>}
      {parameters[mode].map(([label, max], i) => <div className="adjustment-slider" key={label}><label htmlFor={`adjustment-${i}`}>{t(label)}</label>
        <input id={`adjustment-${i}`} type="range" min={-max} max={max} step={1} value={settings.values[i]} onChange={e => setSettings({ mode: mode as AdjustmentMode, values: settings.values.map((v, n) => n === i ? +e.target.value : v) })} />
        <input aria-label={t('{0}数值', [t(label)])} type="number" min={-max} max={max} step={1} value={settings.values[i]} onChange={e => setSettings({ mode, values: settings.values.map((v, n) => n === i ? Math.max(-max, Math.min(max, Math.round(+e.target.value))) : v) })} /></div>)}
    </div>}
    <div className="recolor-toolbar"><div className="smoothing-preview-fields">
      {frames.length > 1 && <label className="inline-field">{t('检查预览帧')}<select aria-label={t('检查预览帧')} value={frameId} onChange={e => setPreviewFrame(e.target.value)}>{s.doc.frames.filter(f => frames.includes(f.id)).map(f => <option key={f.id} value={f.id}>{t('帧 {0}', [s.doc.frames.indexOf(f) + 1])}</option>)}</select></label>}
      <label className="inline-field">{t('预览缩放')}<select aria-label={t('调整预览缩放')} value={scale} onChange={e => setScale(+e.target.value)}>{[.25, .5, 1, 2, 4, 8, 16].map(value => <option key={value} value={value}>{value}×</option>)}</select></label>
    </div><button onClick={() => setSettings(adjustmentDefaults(mode))}>{t('重置')}</button></div>
    <div className="recolor-preview adjustment-preview">
      <div><span>{t('原图')}</span><div className="recolor-viewport checker" ref={beforeView} onScroll={e => sync(e.currentTarget, afterView.current)}><div className="recolor-image"><PixelPreview pixels={before} width={s.doc.width} height={s.doc.height} scale={scale} /></div></div></div>
      <div><span>{t('调整后')}</span><div className="recolor-viewport checker" ref={afterView} onScroll={e => sync(e.currentTarget, beforeView.current)}>{after ? <div className="recolor-image"><PixelPreview pixels={after} width={s.doc.width} height={s.doc.height} scale={scale} /></div> : <div className="smoothing-progress" role="status">{error ? <span>{error}</span> : <><LoaderCircle size={18} className="spinner" /><span>{t('正在调整颜色…')}</span><progress aria-label={t('处理进度')} max={1} value={progress} /></>}</div>}</div></div>
    </div>
    {current && !current.changedPixels && <p className="subtle" role="status">{t('当前参数下没有颜色变化。')}</p>}
    <div className="modal-footer"><button onClick={close}>{t('取消')}</button><button onClick={createLayer} disabled={!frames.length}>{t('新建调整图层')}</button><button className="primary" disabled={!current?.changedPixels} onClick={apply}>{t('应用')}</button></div>
  </Modal>
}
