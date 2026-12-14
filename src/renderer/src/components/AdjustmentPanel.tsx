import { useId, useRef, useState } from 'react'
import { Blend, ChevronDown, ChevronRight, CircleDashed, Contrast, Copy, Eye, EyeOff, FlipHorizontal, Palette, RotateCcw, Scale, Spline, Sun, Thermometer, Trash2 } from 'lucide-react'
import { addAdjustment, setMask } from '../../../core/adjustment-layer'
import { adjustmentDefaults, type AdjustmentMode } from '../../../core/color-adjustment'
import type { LayerAdjustment, PixelDocument } from '../../../shared/types'
import { t } from '../../../shared/i18n'
import { useEditor } from '../store'
import { parameters } from './ColorAdjustmentDialog'
import { ToneCurve } from './ToneCurve'
import { IconButton, Toggle } from './common'

const effects = {
  brightness: [Sun, '亮度'], contrast: [Contrast, '对比度'], curves: [Spline, '曲线'], hsl: [Palette, '色相／饱和度'],
  balance: [Scale, '色彩平衡'], temperature: [Thermometer, '冷暖'], grayscale: [Blend, '灰度'], invert: [FlipHorizontal, '反相']
} as const

export function AdjustmentPanel() {
  const s = useEditor()
  const [adjustmentsOpen, setAdjustmentsOpen] = useState(true)
  const [propertiesOpen, setPropertiesOpen] = useState(true)
  const adjustmentsId = useId(), propertiesId = useId()
  const layer = s.doc.layers.find(item => item.id === s.layerId) ?? s.doc.layers[0]
  const effect = layer.adjustment
  const group = useRef<symbol | undefined>(undefined)
  const create = (mode: AdjustmentMode) => {
    const label = t(effects[mode][1])
    const number = s.doc.layers.filter(item => item.adjustment?.settings.mode === mode).length + 1
    let layerId = ''
    if (s.transact(t('新建调整图层'), doc => {
      layerId = addAdjustment(doc, layer.id, label + ' ' + number, mode, s.selection)
    })) {
      s.set({ layerId, playing: false, selection: null, referenceEditing: false, penPath: [] })
      setPropertiesOpen(true)
    }
  }
  const modify = (change: (effect: LayerAdjustment, doc: PixelDocument) => void) => {
    if (layer.locked) return
    return s.transact(t('修改调整图层'), doc => {
      const target = doc.layers.find(item => item.id === layer.id)?.adjustment
      if (target) change(target, doc)
    }, group.current)
  }
  const slider = (name: string, value: number, min: number, max: number, change: (value: number) => void) =>
    <label className="effect-slider" key={name}>
      <span title={name}>{name}</span>
      <input aria-label={name} type="range" min={min} max={max} value={value} onChange={e => change(+e.target.value)} />
      <input aria-label={t('{0}数值', [name])} type="number" min={min} max={max} value={value}
        onChange={e => change(Math.round(Math.max(min, Math.min(max, +e.target.value))))} />
    </label>
  const mode = effect?.settings.mode
  return <>
    <section className="adjustment-panel" aria-label={t('调整图层')}>
      <div className="effect-section-header">
        <button aria-expanded={adjustmentsOpen} aria-controls={adjustmentsId} onClick={() => setAdjustmentsOpen(!adjustmentsOpen)}>
          {adjustmentsOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}{t('调整')}
        </button>
      </div>
      <div id={adjustmentsId} className="effect-grid" hidden={!adjustmentsOpen}>
        {(Object.keys(effects) as AdjustmentMode[]).map(key => {
          const [Icon, label] = effects[key]
          return <button key={key} data-testid={'add-effect-' + key} disabled={!!s.floating} onClick={() => create(key)}
            data-tooltip={t(label)}><Icon size={16} /><span>{t(label)}</span></button>
        })}
      </div>
    </section>
    {effect && mode && <section className="adjustment-panel properties-panel" aria-label={t('属性')}>
      <div className="effect-section-header">
        <button aria-expanded={propertiesOpen} aria-controls={propertiesId} onClick={() => setPropertiesOpen(!propertiesOpen)}>
          {propertiesOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}{t('属性')}
        </button>
        {propertiesOpen && <>
          <IconButton icon={RotateCcw} label={t('重置')} disabled={layer.locked} onClick={() => modify(a => { a.settings = adjustmentDefaults(a.settings.mode) })} />
          <IconButton icon={Copy} label={t('复制图层')} onClick={s.duplicateLayer} />
          <IconButton icon={Trash2} label={t('删除图层')} disabled={layer.locked} onClick={s.removeLayer} />
        </>}
      </div>
      <fieldset id={propertiesId} key={layer.id} className="effect-properties" hidden={!propertiesOpen} disabled={layer.locked || !!s.floating}
        onPointerDownCapture={event => {
          if ((event.target as Element).closest('input[type=range], .tone-curve svg')) group.current = Symbol()
        }}
        onPointerUpCapture={() => { group.current = undefined }} onPointerCancel={() => { group.current = undefined }}
        onLostPointerCapture={() => { group.current = undefined }}>
        <div className="effect-heading"><strong>{t(mode === 'brightness' ? '亮度／对比度' : effects[mode][1])}</strong>
          <select aria-label={t('调整帧范围')} value={effect.clipId ? 'clip:' + effect.clipId : effect.frameIds ? 'range' : 'all'}
            onChange={event => modify(a => {
              const scope = event.target.value
              delete a.frameIds; delete a.clipId
              if (scope === 'current') a.frameIds = [s.frameId]
              if (scope === 'selected') a.frameIds = [...s.selectedFrames]
              if (scope.startsWith('clip:')) a.clipId = scope.slice(5)
            })}>
            <option value="all">{t('全部帧')}</option>
            {effect.frameIds && <option value="range" disabled>{effect.frameIds.map(id => s.doc.frames.findIndex(f => f.id === id) + 1).join(', ') || t('无匹配帧')}</option>}
            {effect.clipId && !s.doc.clips.some(c => c.id === effect.clipId) && <option value={'clip:' + effect.clipId} disabled>{t('无匹配帧')}</option>}
            <option value="current">{t('当前帧')}</option>
            <option value="selected" disabled={!s.selectedFrames.length}>{t('选中的帧')}</option>
            {s.doc.clips.map(clip => <option key={clip.id} value={'clip:' + clip.id}>{clip.name}</option>)}
          </select>
        </div>
        {mode === 'curves' ? <ToneCurve values={effect.settings.values} onChange={values => modify(a => { a.settings.values = values })} /> :
          mode !== 'grayscale' && mode !== 'invert' && parameters[mode].map(([name, max], i) =>
            slider(t(name), effect.settings.values[i], -max, max, value => modify(a => { a.settings.values[i] = value })))}
        {slider(t('不透明度'), Math.round(effect.opacity * 100), 0, 100, value => modify(a => { a.opacity = value / 100 }))}
        <Toggle checked={effect.clipped} onChange={value => modify(a => { a.clipped = value })}>{t('剪贴到下方像素层')}</Toggle>
        <div className="mask-actions">
          {!effect.maskId ? <button onClick={() => {
            if (modify((a, doc) => setMask(doc, a, s.selection))) s.set({ maskTarget: layer.id, selection: null, tool: 'brush' })
          }}><CircleDashed size={14} />{t('添加蒙版')}</button> : <>
            <button aria-pressed={s.maskTarget === layer.id} onClick={() => s.set(s.maskTarget === layer.id ? { maskTarget: null } : { maskTarget: layer.id, tool: 'brush' })}>{t('绘制蒙版')}</button>
            <button onClick={() => modify((a, doc) => {
              const pixels = doc.contents[a.maskId!].slice()
              for (let i = 0; i < pixels.length; i += 4) {
                pixels.fill(255 - Math.round(pixels[i] * pixels[i + 3] / 255), i, i + 3)
                pixels[i + 3] = 255
              }
              doc.contents[a.maskId!] = pixels
            })}>{t('反转')}</button>
            <IconButton icon={effect.maskDisabled ? EyeOff : Eye} label={t(effect.maskDisabled ? '启用蒙版' : '停用蒙版')} onClick={() => modify(a => { a.maskDisabled = !a.maskDisabled })} />
            <IconButton icon={Trash2} label={t('删除蒙版')} onClick={() => { modify(a => { delete a.maskId; delete a.maskDisabled }); s.set({ maskTarget: null }) }} />
          </>}
        </div>
        {effect.maskId && s.maskTarget === layer.id && <>
          {slider(t('蒙版灰度'), s.maskTone, 0, 255, maskTone => s.set({ maskTone }))}
          <small>{t('黑色隐藏，白色显示，橡皮擦除效果。')}</small>
        </>}
      </fieldset>
    </section>}
  </>
}
