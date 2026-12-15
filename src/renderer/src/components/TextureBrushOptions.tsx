import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { hexToColor } from '../../../core/color'
import { MAX_TEXTURE_SIZE, MIN_TEXTURE_SIZE, TEXTURE_SHAPES, textureSize, textureStamp, type TextureBrushSettings } from '../../../core/texture-brush'
import { t } from '../../../shared/i18n'
import { foregroundHex, useEditor } from '../store'
import { PixelPreview } from './common'

const shapeNames: Record<TextureBrushSettings['shape'], string> = { round: '圆形', ellipse: '椭圆', cluster: '团簇', taper: '尖梢' }

export function TextureBrushOptions() {
  const settings = useEditor(s => s.textureBrush), seed = useEditor(s => s.textureSeed)
  const foreground = useEditor(s => foregroundHex(s.doc, s.color))
  const [open, setOpen] = useState(false)
  const [sizeDraft, setSizeDraft] = useState<string | null>(null)
  const id = useId(), root = useRef<HTMLDivElement>(null), trigger = useRef<HTMLButtonElement>(null)
  const update = (patch: Partial<TextureBrushSettings>) => {
    const s = useEditor.getState()
    s.set({ textureBrush: { ...s.textureBrush, ...patch } })
  }
  const preview = useMemo(() => {
    const tip = textureStamp(settings, seed), color = hexToColor(foreground)
    const pixels = new Uint8ClampedArray(tip.width * tip.height * 4)
    for (const p of tip.points) pixels.set(color, ((p.y + tip.anchorY) * tip.width + p.x + tip.anchorX) * 4)
    return { width: tip.width, height: tip.height, pixels }
  }, [settings, seed, foreground])
  useEffect(() => {
    if (!open) return
    const dismiss = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', dismiss, true)
    return () => document.removeEventListener('pointerdown', dismiss, true)
  }, [open])

  return <>
    <div className="texture-options" ref={root} onBlur={event => {
      if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
    }} onKeyDown={event => {
      if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); setOpen(false); trigger.current?.focus() }
    }}>
      <button ref={trigger} className="texture-trigger" aria-expanded={open} aria-controls={id} aria-label={t('树叶笔尖：{0}', [t(shapeNames[settings.shape])])} onClick={() => setOpen(!open)}>
        <span className="texture-thumb checker"><PixelPreview {...preview} scale={18 / Math.max(preview.width, preview.height)} /></span>
        <span>{t(shapeNames[settings.shape])}</span><ChevronDown size={13} aria-hidden="true" />
      </button>
      {open && <section className="texture-popover" id={id} aria-label={t('树叶笔尖')}>
        <div className="texture-preview checker" role="img" aria-label={t('笔尖预览')}><PixelPreview {...preview} scale={Math.min(82 / settings.size, 100 / preview.height, 226 / preview.width)} /></div>
        <label className="texture-row"><span>{t('形状')}</span><select value={settings.shape} onChange={event => update({ shape: event.target.value as TextureBrushSettings['shape'] })}>
          {TEXTURE_SHAPES.map(shape => <option value={shape} key={shape}>{t(shapeNames[shape])}</option>)}
        </select></label>
        {settings.shape === 'ellipse' && <TextureRange label={t('椭圆率')} min={25} value={settings.ratio} onChange={ratio => update({ ratio })} />}
        <TextureRange label={t('边缘波动')} value={settings.edge} onChange={edge => update({ edge })} />
        <TextureRange label={t('波动随机性')} value={settings.edgeRandomness} disabled={settings.edge === 0} onChange={edgeRandomness => update({ edgeRandomness })} />
        <TextureRange label={t('稀疏过渡')} value={settings.falloff} onChange={falloff => update({ falloff })} />
        <TextureRange label={t('外缘散布')} value={settings.scatter} onChange={scatter => update({ scatter })} />
        <div className="texture-row">
          <span id={`${id}-grain`}>{t('颗粒大小')}</span>
          <div className="texture-grain" role="group" aria-labelledby={`${id}-grain`}>
            {[1, 2, 3].map(grain => <button key={grain} aria-pressed={settings.grain === grain} onClick={() => update({ grain })}>{grain} px</button>)}
          </div>
        </div>
      </section>}
    </div>
    <label className="inline-field">{t('大小 ')}<input aria-label={t('纹理画笔大小')} type="number" min={MIN_TEXTURE_SIZE} max={MAX_TEXTURE_SIZE} value={sizeDraft ?? settings.size}
      onChange={event => {
        const { value, valueAsNumber } = event.currentTarget
        setSizeDraft(value)
        if (Number.isInteger(valueAsNumber) && valueAsNumber >= MIN_TEXTURE_SIZE && valueAsNumber <= MAX_TEXTURE_SIZE) update({ size: valueAsNumber })
      }} onBlur={event => {
        if (Number.isFinite(event.currentTarget.valueAsNumber)) update({ size: textureSize(event.currentTarget.valueAsNumber) })
        setSizeDraft(null)
      }} onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur() }} /> px</label>
  </>
}
function TextureRange({ label, min = 0, value, disabled, onChange }: { label: string; min?: number; value: number; disabled?: boolean; onChange: (value: number) => void }) {
  return <label className="texture-row"><span>{label}</span><input type="range" min={min} max={100} value={value} disabled={disabled} onChange={event => onChange(+event.target.value)} /><span className="texture-percent" aria-hidden="true">{value}%</span></label>
}
