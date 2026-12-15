import { t } from '../../../shared/i18n'
import { shortcutHint } from '../../../shared/shortcuts'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Pencil, Eraser, PaintBucket, Pipette, Scan, PenTool, WandSparkles, Move, Minus, Square, Circle, Hand, Plus, Trash2, Eye, EyeOff, Lock, LockOpen, Copy, Link2, Unlink, ChevronUp, ChevronDown, Layers, Download, Upload, ArrowDownToLine, SlidersHorizontal, Play, Pause, SkipBack, SkipForward, Ghost, ArrowLeft, ArrowRight, ArrowUp, ArrowDown, FlipHorizontal2, FlipVertical2, RotateCw } from 'lucide-react'
import { DEFAULT_PALETTE, contentReferences, MAX_CANVAS_DIMENSION } from '../../../core/document'
import { compositeFrame } from '../../../core/pixels'
import { extractPalette } from '../../../core/color'
import { applyPalette, documentPalette, paletteFromSlots, paletteSlots } from '../../../shared/palette-library'
import type { PixelDocument } from '../../../shared/types'
import type { RecolorScope } from '../../../core/recolor'
import type { SelectionMode } from '../../../core/selection'
import { useEditor, foregroundHex, canUseTool, type Tool } from '../store'
import { processCancelable } from '../services'
import { IconButton, PixelPreview, Toggle, NumberField, Modal } from './common'
import { ColorPicker } from './ColorPicker'
import { AdjustmentPanel } from './AdjustmentPanel'
import { inAdjustmentRange } from '../../../core/adjustment-layer'
import { LayerPanel } from './LayerPanel'
export { LayerPanel } from './LayerPanel'
import { PaletteLibraryControls } from './PaletteLibraryControls'
import { FrameContextMenu, type FrameMenuTarget } from './FrameContextMenu'
import { PathSelectionIcon, TextureBrushIcon } from './tool-icons'
import { TextureBrushOptions } from './TextureBrushOptions'

const tools: { id: Tool; icon: typeof Pencil; name: string; key: string }[] = [
  { id: 'brush', icon: Pencil, name: '画笔', key: 'B' }, { id: 'pen-draw', icon: PenTool, name: '钢笔', key: 'P' },
  { id: 'texture', icon: TextureBrushIcon, name: '纹理画笔', key: 'T' }, { id: 'eraser', icon: Eraser, name: '橡皮', key: 'E' },
  { id: 'fill', icon: PaintBucket, name: '填充', key: 'F' }, { id: 'eyedropper', icon: Pipette, name: '吸管', key: 'I' },
  { id: 'selection', icon: Scan, name: '矩形选区', key: 'M' }, { id: 'pen', icon: PathSelectionIcon, name: '路径选区', key: 'Shift+P' }, { id: 'wand', icon: WandSparkles, name: '魔法选取', key: 'W' }, { id: 'move', icon: Move, name: '移动', key: 'K' },
  { id: 'line', icon: Minus, name: '直线', key: 'L' }, { id: 'rectangle', icon: Square, name: '矩形', key: 'R' },
  { id: 'ellipse', icon: Circle, name: '椭圆', key: 'O' }, { id: 'pan', icon: Hand, name: '拖动画布', key: 'H' }
]
export const toolKeys: Record<string, Tool> = { ...Object.fromEntries(tools.map(t => [t.key.toLowerCase(), t.id])), v: 'move' }
export function ToolRail() {
  const state = useEditor()
  return <nav className="tool-rail" aria-label={t("绘制工具")}>{tools.map(tool => <div key={tool.id}>{tool.id === 'selection' || tool.id === 'line' || tool.id === 'pan' ? <div className="tool-separator" /> : null}<IconButton icon={tool.icon} label={`${t(tool.name)} · ${tool.key}`} active={(state.spacePan ? 'pan' : state.tool) === tool.id} disabled={!canUseTool(tool.id, state)} onClick={() => state.set({ tool: tool.id })} data-testid={`tool-${tool.id}`} /></div>)}</nav>
}
export function ToolOptions() {
  const s = useEditor(), erasing = s.tool === 'eraser', opacity = erasing ? s.eraserOpacity : s.paintOpacity
  const setOpacity = (value: number) => s.set({ [erasing ? 'eraserOpacity' : 'paintOpacity']: Math.max(0, Math.min(100, Math.round(value))) / 100 })
  return <div className="tool-options"><span className="tool-name">{t(tools.find(tool => tool.id === s.tool)?.name ?? '')}</span>
    {s.tool === 'texture' && <TextureBrushOptions />}
    {['selection', 'pen', 'wand'].includes(s.tool) && <select aria-label={t('选区模式')} value={s.selectionMode} onChange={e => s.set({ selectionMode: e.target.value as SelectionMode })}>
      <option value="replace">{t('新建选区')}</option><option value="add">{t('添加到选区')}</option><option value="subtract">{t('从选区减去')}</option>
    </select>}
    {['brush', 'pen-draw', 'eraser', 'line', 'rectangle', 'ellipse'].includes(s.tool) && <>
      <label className="inline-field">{t("大小 ")}<input aria-label={t("画笔大小")} type="number" min={1} max={32} value={s.brushSize} onChange={e => s.set({ brushSize: Math.max(1, Math.min(32, +e.target.value || 1)) })} /> px</label>
      {s.tool === 'brush' && <Toggle checked={s.perfect && s.brushSize === 1} disabled={s.brushSize !== 1} onChange={perfect => s.set({ perfect })}>Pixel-perfect{s.brushSize !== 1 && <span className="perfect-reason"> {t(" · 仅 1px")}</span>}</Toggle>}
      {['rectangle', 'ellipse'].includes(s.tool) && <Toggle checked={s.filled} onChange={filled => s.set({ filled })}>{t("实心")}</Toggle>}
    </>}
    {['brush', 'pen-draw', 'eraser', 'fill', 'line', 'rectangle', 'ellipse'].includes(s.tool) && <div className="brush-opacity">
      <span>{t('不透明度')}</span>
      <input aria-label={t(erasing ? '擦除不透明度滑杆' : '绘制不透明度滑杆')} type="range" min={0} max={100} step={1} value={Math.round(opacity * 100)} onChange={e => setOpacity(+e.target.value)} />
      <label className="inline-field"><input aria-label={t(erasing ? '擦除不透明度' : '绘制不透明度')} type="number" min={0} max={100} step={1} value={Math.round(opacity * 100)} onChange={e => setOpacity(+e.target.value)} />%</label>
    </div>}
    {s.tool === 'eyedropper' && <Toggle checked={s.sampleLayer} onChange={sampleLayer => s.set({ sampleLayer })}>{t("仅取当前图层")}</Toggle>}
    {['pen', 'pen-draw'].includes(s.tool) && <>
      {s.tool === 'pen' ? <button disabled={s.penPath.length < 3} onClick={s.finishPenSelection}>{t('闭合选区 · Enter')}</button> :
        <button disabled={s.penPath.length < 2} onClick={() => s.finishPenStroke()}>{t('描边路径 · Enter')}</button>}
      <button disabled={!s.penPath.length} onClick={s.removePenAnchor}>{t('撤回锚点 · Backspace')}</button>
      {s.penPath.length > 0 ? <button onClick={s.cancelPenPath}>{t('取消路径 · Esc')}</button> : s.tool === 'pen' && s.selection && <button onClick={() => s.set({ selection: null })}>{t('取消选区')}</button>}
    </>}
    {s.tool === 'wand' && <>
      <div className="button-group wand-modes" aria-label={t('选取模式')}>
        <button aria-pressed={s.wandContiguous} data-tooltip={t('只选相连的同色区域')} onClick={() => s.set({ wandContiguous: true })}>{t('连续同色')}</button>
        <button aria-pressed={!s.wandContiguous} data-tooltip={t('选取所有相近颜色')} onClick={() => s.set({ wandContiguous: false })}>{t('颜色范围')}</button>
      </div>
      <label className="inline-field" data-tooltip={t('0 为同色，数值越大范围越宽')}>{t('容差')} <input aria-label={t('容差')} type="number" min={0} max={255} value={s.wandTolerance} onChange={e => s.set({ wandTolerance: Math.max(0, Math.min(255, Math.round(+e.target.value || 0))) })} /></label>
      <Toggle checked={s.wandSampleLayer} onChange={wandSampleLayer => s.set({ wandSampleLayer })}>{t('仅当前图层')}</Toggle>
      {s.selection && <button onClick={() => s.set({ selection: null })}>{t('取消选区')}</button>}
    </>}
    {(s.tool === 'selection' || s.tool === 'move') && <>
      <select aria-label={t("移动图层范围")} disabled={!!s.floating} value={s.moveScope} onChange={e => s.set({ moveScope: e.target.value as 'cel' })}><option value="cel">{t("当前图层")}</option><option value="frame">{t("整帧 · 所有图层")}</option></select>
      <select aria-label={t("移动帧范围")} disabled={!!s.floating} value={s.frameScope} onChange={e => s.set({ frameScope: e.target.value as 'current' })}><option value="current">{t("当前帧")}</option><option value="selected">{t("选中的帧")}</option><option value="clip">{t("当前动作")}</option></select>
      <select aria-label={t("位移步长")} value={s.step} onChange={e => s.set({ step: +e.target.value })}><option value={1}>1 px</option><option value={2}>2 px</option></select>
      <div className="button-group">{[[ArrowLeft, -1, 0, t("左移")], [ArrowRight, 1, 0, t("右移")], [ArrowUp, 0, -1, t("上移")], [ArrowDown, 0, 1, t("下移")]].map(([icon, dx, dy, label]) => <IconButton key={String(label)} icon={icon as typeof ArrowLeft} label={String(label)} onClick={() => s.nudge(Number(dx) * s.step, Number(dy) * s.step)} />)}</div>
      <Toggle checked={s.wrap} disabled={!!s.floating} onChange={wrap => s.set({ wrap })}>{t("回绕")}</Toggle>
      {s.tool === 'move' && (s.floating || s.selection) && <SelectionSize />}
      {s.selection && <button onClick={() => { s.cancelFloating(); s.set({ selection: null }) }}>{t("取消选区")}</button>}
    </>}
    <div className="options-tail"><IconButton icon={FlipHorizontal2} label={t("水平翻转")} onClick={() => s.flip('x')} /><IconButton icon={FlipVertical2} label={t("垂直翻转")} onClick={() => s.flip('y')} /><IconButton icon={RotateCw} label={t("整幅旋转 90°")} onClick={s.rotate} /></div>
  </div>
}
function SelectionSize() {
  const s = useEditor(), rect = s.floating ?? s.selection!
  const change = (axis: 'width' | 'height', value: number) => {
    if (!Number.isInteger(value) || value < 1 || value > MAX_CANVAS_DIMENSION || value === rect[axis]) return
    const other = axis === 'width' ? 'height' : 'width'
    s.resizeFloating({ ...rect, [axis]: value, [other]: s.transformAspect ? Math.max(1, Math.min(MAX_CANVAS_DIMENSION, Math.round(rect[other] * value / rect[axis]))) : rect[other] })
  }
  return <div className="selection-size"><label className="inline-field">{t('宽')}<input aria-label={t('选区宽度')} type="number" min={1} max={MAX_CANVAS_DIMENSION} value={rect.width} onChange={event => change('width', +event.target.value)} /></label><label className="inline-field">{t('高')}<input aria-label={t('选区高度')} type="number" min={1} max={MAX_CANVAS_DIMENSION} value={rect.height} onChange={event => change('height', +event.target.value)} />px</label><IconButton icon={s.transformAspect ? Link2 : Unlink} active={s.transformAspect} label={t('保持比例')} onClick={() => s.set({ transformAspect: !s.transformAspect })} /></div>
}
export function SidePanel() {
  const s = useEditor(), [hex, setHex] = useState(s.color), [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [hexEditing, setHexEditing] = useState(false), [recolorScope, setRecolorScope] = useState<RecolorScope>('current'), [recolorOpen, setRecolorOpen] = useState(false)
  const color = foregroundHex(s.doc, s.color)
  const pixels = useMemo(() => compositeFrame(s.doc, s.frameId), [s.doc, s.frameId])
  const slots = paletteSlots(documentPalette(s.doc))
  const changePalette = (palette: string[]) => s.transact(t("修改调色板"), doc => applyPalette(doc, { colors: palette }))
  const changeSlots = (next: (string | null)[]) => s.transact(t("修改调色板"), doc => applyPalette(doc, paletteFromSlots(next)))
  const addColor = (index?: number) => {
    if (index === undefined && s.doc.palette.includes(s.color)) return
    const target = index ?? slots.indexOf(null)
    if (target < 0) changeSlots([...slots, s.color])
    else changeSlots(slots.map((c, i) => i === target ? s.color : c))
  }
  const [width, setWidth] = useState(276)
  const activeEffect = !!s.doc.layers.find(layer => layer.id === s.layerId)?.adjustment
  const [paletteOpen, setPaletteOpen] = useState(!activeEffect)
  useEffect(() => { setPaletteOpen(!activeEffect) }, [activeEffect])
  return <aside className="side-panel" style={{ width }}>
    <div className="panel-resizer" onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={e => { if (e.currentTarget.hasPointerCapture(e.pointerId)) setWidth(Math.max(248, Math.min(430, window.innerWidth - e.clientX))) }} />
    <button className="palette-heading" aria-expanded={paletteOpen} onClick={() => setPaletteOpen(!paletteOpen)}>
      {paletteOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}{t('调色板')}<span className="spacer" /><i style={{ background: color }} />
    </button>
    <section className="palette-scroll" hidden={!paletteOpen} aria-label={t("调色板")}>
    <div className="color-controls"><ColorPicker color={s.color} onChange={color => s.set({ color })} /></div>
    <div className="palette-panel">
      <PaletteLibraryControls />
      <div className="current-color"><input aria-label={t("颜色选择器")} type="color" value={color.slice(0, 7)} onChange={e => s.set({ color: e.target.value })} /><input aria-label={t("HEX 颜色")} value={hexEditing ? hex : color} onFocus={() => { setHex(color); setHexEditing(true) }} onChange={e => setHex(e.target.value)} onBlur={() => { if (/^#[0-9a-f]{6}([0-9a-f]{2})?$/i.test(hex)) s.set({ color: hex }); setHexEditing(false) }} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} /><IconButton icon={Plus} label={t("加入当前颜色")} onClick={() => addColor()} /></div>
      {s.doc.paletteConstraint && color.toLowerCase().slice(0, 7) !== s.color.toLowerCase().slice(0, 7) && <p className="color-match">{t("输入 ")}{s.color} {t(" · 已匹配调色板")}</p>}
      <div className="swatches">{slots.map((swatch, index) => <button key={index} aria-label={swatch ? t("颜色 {0}", [swatch]) : t('空色槽 {0}', [index + 1])} className={swatch ? color.toLowerCase() === swatch.toLowerCase() ? 'selected' : '' : 'empty-slot'}
        style={swatch ? { background: swatch } : undefined} data-tooltip={swatch ? t("{0} · 右键移除", [swatch]) : t('点击加入当前颜色')}
        onClick={() => { if (swatch) s.set({ color: swatch }); else addColor(index); setEditingIndex(index) }}
        onContextMenu={e => { e.preventDefault(); changeSlots(slots.map((c, i) => i === index ? null : c)); setEditingIndex(null) }} />)}</div>
      <Toggle checked={s.doc.paletteConstraint} disabled={!s.doc.palette.length} onChange={value => s.transact(t("限制画笔颜色"), doc => { doc.paletteConstraint = value })}>{t("绘制限于调色板")}</Toggle>
      <details className="palette-settings"><summary>{t("调色板设置")}</summary>
      <div className="palette-actions"><button onClick={() => changePalette(DEFAULT_PALETTE)}>{t("默认 32 色")}</button><button onClick={() => changePalette(extractPalette(pixels, 32))}>{t("从当前帧提取")}</button></div>
      {editingIndex !== null && editingIndex < slots.length && <button className="full-width" onClick={() => addColor(editingIndex)}>{t("用当前颜色替换色块 ")}{editingIndex + 1}</button>}
      <div className="recolor-controls"><select aria-label={t("重映射范围")} value={recolorScope} onChange={e => setRecolorScope(e.target.value as RecolorScope)}><option value="current">{t("当前帧 · 所有图层")}</option><option value="selected">{t("选中的帧 · 所有图层")}</option><option value="all">{t("整个文档")}</option></select><button className="full-width" disabled={!s.doc.palette.length} onClick={() => { s.set({ playing: false }); setRecolorOpen(true) }}>{t("预览调色板重映射")}</button></div>
      </details>
    </div>
    </section>
    <AdjustmentPanel />
    <section className="layers-section" aria-label={t("图层")}><LayerPanel /></section>
    {recolorOpen && <RecolorDialog scope={recolorScope} onClose={() => setRecolorOpen(false)} />}
  </aside>
}
function RecolorDialog({ scope, onClose }: { scope: RecolorScope; onClose: () => void }) {
  const s = useEditor(), [result, setResult] = useState<PixelDocument | null>(null), [error, setError] = useState(''), [previewFrame, setPreviewFrame] = useState(s.frameId)
  const [scale, setScale] = useState(Math.max(1, Math.min(8, 2 ** Math.floor(Math.log2(128 / Math.max(s.doc.width, s.doc.height))))))
  const beforeView = useRef<HTMLDivElement>(null), afterView = useRef<HTMLDivElement>(null)
  const frames = useMemo(() => scope === 'all' ? s.doc.frames.map(f => f.id) : scope === 'selected' ? s.selectedFrames : [s.frameId], [scope, s.doc, s.selectedFrames, s.frameId])
  const frameId = frames.includes(previewFrame) ? previewFrame : frames[0]
  useEffect(() => {
    const controller = new AbortController()
    setResult(null); setError('')
    void processCancelable<PixelDocument>('recolor', { doc: s.doc, frames, selection: s.selection }, controller.signal).then(result => { if (!controller.signal.aborted) setResult(result) }).catch(e => { if (!controller.signal.aborted) setError(String(e)) })
    return () => controller.abort()
  }, [s.doc, s.selection, frames])
  const before = useMemo(() => compositeFrame(s.doc, frameId), [s.doc, frameId])
  const after = useMemo(() => result ? compositeFrame(result, frameId) : null, [result, frameId])
  const contentCenter = useMemo(() => {
    let minX = s.doc.width, minY = s.doc.height, maxX = -1, maxY = -1
    for (let i = 3; i < before.length; i += 4) if (before[i] || after?.[i]) {
      const pixel = (i - 3) / 4, x = pixel % s.doc.width, y = Math.floor(pixel / s.doc.width)
      minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y)
    }
    return maxX < 0 ? { x: s.doc.width / 2, y: s.doc.height / 2 } : { x: (minX + maxX + 1) / 2, y: (minY + maxY + 1) / 2 }
  }, [before, after, s.doc.width, s.doc.height])
  useEffect(() => {
    for (const node of [beforeView.current, afterView.current]) if (node) {
      node.scrollLeft = contentCenter.x * scale - node.clientWidth / 2
      node.scrollTop = contentCenter.y * scale - node.clientHeight / 2
    }
  }, [scale, contentCenter])
  const syncScroll = (source: HTMLDivElement, target: HTMLDivElement | null) => {
    if (!target) return
    if (target.scrollLeft !== source.scrollLeft) target.scrollLeft = source.scrollLeft
    if (target.scrollTop !== source.scrollTop) target.scrollTop = source.scrollTop
  }
  return <Modal title={t("调色板重映射预览")} onClose={onClose}>
    <p>{scope === 'all' ? t("整个文档") : scope === 'selected' ? t("选中的帧") : t("当前帧")} · {frames.length} {t(" 帧 · 所有图层")}{s.selection && ` · ${t('选区')}`}</p>
    {frames.length > 1 && <label className="field"><span>{t("检查预览帧")}</span><select value={frameId} onChange={e => setPreviewFrame(e.target.value)}>{s.doc.frames.filter(f => frames.includes(f.id)).map(f => <option key={f.id} value={f.id}>{t("帧 ")}{s.doc.frames.indexOf(f) + 1}</option>)}</select></label>}
    <div className="recolor-toolbar"><label className="inline-field">{t("预览缩放 ")}<select aria-label={t("重映射预览缩放")} value={scale} onChange={e => setScale(+e.target.value)}>{[1, 2, 4, 8, 16].map(value => <option key={value} value={value}>{value}×</option>)}</select></label><span className="subtle">{t("两侧同步滚动")}</span></div>
    <div className="recolor-preview"><div><span>{t("原图")}</span><div className="recolor-viewport checker" ref={beforeView} onScroll={e => syncScroll(e.currentTarget, afterView.current)}><div className="recolor-image"><PixelPreview pixels={before} width={s.doc.width} height={s.doc.height} scale={scale} /></div></div></div><div><span>{t("重映射后")}</span><div className="recolor-viewport checker" ref={afterView} onScroll={e => syncScroll(e.currentTarget, beforeView.current)}>{after ? <div className="recolor-image"><PixelPreview pixels={after} width={s.doc.width} height={s.doc.height} scale={scale} /></div> : <p role="status">{error || t("正在生成预览…")}</p>}</div></div></div>
    <p className="subtle">{t("透明度保留。范围外的链接帧格会自动分离，确认后可一次撤销。")}</p>
    <div className="modal-footer"><button onClick={onClose}>{t("取消")}</button><button className="primary" disabled={!result || !!error} onClick={() => { if (result && s.transact(t("重映射到调色板"), doc => Object.assign(doc, result))) onClose() }}>{t("应用重映射")}</button></div>
  </Modal>
}
export function Timeline() {
  const s = useEditor(), [clipEdit, setClipEdit] = useState(false), [onionEdit, setOnionEdit] = useState(false)
  const [durationEditing, setDurationEditing] = useState(false), [durationDraft, setDurationDraft] = useState('')
  const clip = s.doc.clips.find(c => c.id === s.clipId)
  const frame = s.doc.frames.find(f => f.id === s.frameId)!
  const durations = new Set(s.doc.frames.filter(f => s.selectedFrames.includes(f.id)).map(f => f.durationMs))
  const duration = s.playing ? frame.durationMs : durations.size === 1 ? [...durations][0] : ''
  const jump = (amount: number) => { const index = s.doc.frames.findIndex(f => f.id === s.frameId); s.chooseFrame(s.doc.frames[(index + amount + s.doc.frames.length) % s.doc.frames.length].id) }
  return <>
    <div className={`timeline ${s.timeline ? 'expanded' : ''}`} onPointerEnter={() => s.set({ pointerArea: 'timeline' })} onPointerLeave={() => s.set({ pointerArea: null })}>
      <div className="timeline-heading">
        <button className="timeline-toggle" onClick={() => s.set({ timeline: !s.timeline })}><Layers size={16} /> {t(" 动画时间轴 ")}{s.timeline ? <ChevronDown size={15} /> : <ChevronUp size={15} />}</button>
<span className="timeline-summary">{t('{0} 帧', [s.doc.frames.length])} · {s.doc.frames.reduce((n, f) => n + f.durationMs, 0)} ms</span>
        <div className="playback"><IconButton icon={SkipBack} label={t("上一帧 · ,")} onClick={() => jump(-1)} /><IconButton className="play-button" icon={s.playing ? Pause : Play} label={s.playing ? t("暂停 · 空格") : t("播放 · 空格")} active={s.playing} onClick={() => s.set({ playing: !s.playing, timeline: true })} /><IconButton icon={SkipForward} label={t("下一帧 · .")} onClick={() => jump(1)} /></div>
        <select aria-label={t("当前动作")} value={s.clipId ?? ''} onChange={e => s.set({ clipId: e.target.value || null, playing: false })}><option value="">{t("全部帧")}</option>{s.doc.clips.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <IconButton icon={SlidersHorizontal} label={t("编辑动作")} disabled={!clip} onClick={() => setClipEdit(true)} />
        <button onClick={s.makeClip}>{t("从选中帧建动作")}</button>
        <IconButton icon={Ghost} label={t("洋葱皮")} active={s.onion} onClick={() => s.set({ onion: !s.onion })} />
        <IconButton icon={SlidersHorizontal} label={t("洋葱皮设置")} onClick={() => setOnionEdit(true)} />
      </div>
      {s.timeline && <div className="timeline-body">
        <div className="frame-area"><div className="frame-actions"><button onClick={() => s.appendFrame('blank')}><Plus size={14} /> {t(" 空白帧")}</button><button onClick={() => s.appendFrame('copy')}><Copy size={14} /> {t(" 复制帧")}</button><button onClick={() => s.appendFrame('link')}><Link2 size={14} /> {t(" 链接复制")}</button><IconButton icon={Unlink} label={t("解除选中帧格链接")} onClick={s.unlink} /><IconButton icon={Trash2} label={t("删除选中的帧")} onClick={s.removeFrames} disabled={s.doc.frames.length < 2} /><span className="spacer" /><label className="inline-field">{s.playing ? t("播放时长") : t("帧时长")} <input aria-label={t("帧时长")} type="number" min={1} max={60000} step="any" disabled={s.playing} placeholder={t("混合")} title={duration === '' ? t("选中帧的时长不同") : t("\u7CBE\u786E\u65F6\u957F {0} ms", [duration])} value={durationEditing ? durationDraft : duration === '' ? '' : Number(duration.toFixed(2))} onFocus={() => { setDurationDraft(String(duration)); setDurationEditing(true) }} onBlur={() => setDurationEditing(false)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur() }} onChange={e => { setDurationDraft(e.target.value); const n = +e.target.value; if (n >= 1 && n <= 60000) s.transact(t("设置帧时长"), doc => { for (const f of doc.frames) if (s.selectedFrames.includes(f.id)) f.durationMs = n }) }} /> ms</label><select className="fps-select" aria-label={t("按 FPS 设置选中帧时长")} disabled={s.playing} value="" onChange={e => { const fps = +e.target.value; if (fps) s.transact(t("FPS 换算帧时长"), doc => { for (const f of doc.frames) if (s.selectedFrames.includes(f.id)) f.durationMs = 1000 / fps }) }}><option value="">FPS</option>{[6, 8, 10, 12, 16, 24, 30, 60].map(fps => <option key={fps} value={fps}>{fps}</option>)}</select></div>
          <CelGrid />
<div className="timeline-help">{durationEditing && duration !== '' ? <span className="duration-precision" role="status">{t("精确时长 ")}{duration}{t(" ms · 输入可使用小数")}</span> : shortcutHint(t("Shift 连选 · ⌘ 多选 · 拖动排序"))}<span>{t('{0} 帧选中', [s.selectedFrames.length])}{clip ? ` · ${clip.name}` : ''}</span></div>
        </div>
      </div>}
    </div>
    {clipEdit && clip && <Modal title={t("动作设置")} onClose={() => setClipEdit(false)}>
      <label className="field"><span>{t("动作名称")}</span><input value={clip.name} onChange={e => s.transact(t("修改动作名称"), doc => { doc.clips.find(c => c.id === clip.id)!.name = e.target.value.slice(0, 80) })} /></label>
      <label className="field"><span>{t("播放方向")}</span><select value={clip.direction} onChange={e => s.transact(t("修改动作方向"), doc => { doc.clips.find(c => c.id === clip.id)!.direction = e.target.value as 'forward' })}><option value="forward">{t("正向")}</option><option value="reverse">{t("反向")}</option><option value="pingpong">{t("往返")}</option></select></label>
      <NumberField label={t("播放速度倍率")} value={clip.speedMultiplier} min={0.1} max={10} step={0.1} onChange={n => s.transact(t("动作速度"), doc => { doc.clips.find(c => c.id === clip.id)!.speedMultiplier = n })} />
      <Toggle checked={clip.loop} onChange={loop => s.transact(t("动作循环"), doc => { doc.clips.find(c => c.id === clip.id)!.loop = loop })}>{t("循环播放")}</Toggle>
<p className="subtle">{t('包含 {0} 帧。Godot 使用相同名称、时长与播放顺序。', [clip.frameIds.length])}</p>
      <div className="modal-footer"><button className="danger" onClick={() => { s.transact(t("删除动作"), doc => { doc.clips = doc.clips.filter(c => c.id !== clip.id) }); s.set({ clipId: null }); setClipEdit(false) }}>{t("删除动作")}</button><button onClick={() => s.transact(t("更新动作范围"), doc => { doc.clips.find(c => c.id === clip.id)!.frameIds = [...s.selectedFrames] })}>{t("改为当前选中帧")}</button><button className="primary" onClick={() => setClipEdit(false)}>{t("完成")}</button></div>
    </Modal>}
    {onionEdit && <Modal title={t("洋葱皮设置")} onClose={() => setOnionEdit(false)}>
      <div className="field-row"><NumberField label={t("前帧数量")} min={0} max={5} value={s.onionBefore} onChange={onionBefore => s.set({ onionBefore })} /><NumberField label={t("后帧数量")} min={0} max={5} value={s.onionAfter} onChange={onionAfter => s.set({ onionAfter })} /></div>
      <label className="field"><span>{t("透明度 ")}{Math.round(s.onionOpacity * 100)}%</span><input aria-label={t("洋葱皮透明度")} type="range" min={0.05} max={0.8} step={0.05} value={s.onionOpacity} onChange={e => s.set({ onionOpacity: +e.target.value })} /></label>
      <Toggle checked={s.onionTint} onChange={onionTint => s.set({ onionTint })}>{t("前帧暖红 · 后帧浅蓝")}</Toggle><p className="subtle">{t("洋葱皮只出现在编辑视图，播放时自动隐藏。")}</p>
      <div className="modal-footer"><button className="primary" onClick={() => { s.set({ onion: true }); setOnionEdit(false) }}>{t("完成")}</button></div>
    </Modal>}
  </>
}
function CelGrid() {
  const s = useEditor(), [menu, setMenu] = useState<FrameMenuTarget | null>(null)
  const closeMenu = useCallback(() => setMenu(null), [])
  const openMenu = (event: React.MouseEvent<HTMLButtonElement> | React.KeyboardEvent<HTMLButtonElement>, frameId: string, layerId = s.layerId, keyboard = false) => {
    event.preventDefault()
    if (s.floating) { s.notify(t("请先确认或取消浮动选区。")); return }
    if (!keyboard && document.activeElement instanceof HTMLElement) document.activeElement.blur()
    if (s.selectedFrames.includes(frameId)) s.set({ frameId, layerId, playing: false, wandSeed: null })
    else { s.chooseFrame(frameId); s.set({ layerId }) }
    const rect = event.currentTarget.getBoundingClientRect()
    setMenu({ frameId, layerId, keyboard, anchor: event.currentTarget,
      x: keyboard ? rect.left : (event as React.MouseEvent).clientX,
      y: keyboard ? rect.bottom : (event as React.MouseEvent).clientY })
  }
  const menuKey = (event: React.KeyboardEvent<HTMLButtonElement>, frameId: string, layerId = s.layerId) => {
    if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) openMenu(event, frameId, layerId, true)
  }
  const references = useMemo(() => {
    const counts = new Map<string, number>()
    for (const row of Object.values(s.doc.cels)) for (const cid of Object.values(row)) if (cid) counts.set(cid, (counts.get(cid) ?? 0) + 1)
    return counts
  }, [s.doc.cels])
  const canUnlink = !!menu && s.selectedFrames.some(frameId => {
    const cid = s.doc.cels[frameId]?.[menu.layerId]
    return !!cid && (references.get(cid) ?? 0) > 1
  })
  return <><div className="cel-grid-scroll" aria-label={t("图层与帧格")}><div className="cel-grid" style={{ gridTemplateColumns: `var(--cel-label-width) repeat(${s.doc.frames.length}, var(--cel-width))` }}>
    <div className="cel-label cel-tools"><span>{t("合成")}</span></div>
    {s.doc.frames.map((f, i) => <FrameTile key={f.id} id={f.id} index={i} onContextMenu={event => openMenu(event, f.id)} onKeyDown={event => menuKey(event, f.id)} />)}
    {[...s.doc.layers].reverse().map((layer, row) => <div className="cel-grid-row" key={layer.id}>
      <div className={`cel-label ${layer.id === s.layerId ? 'selected' : ''}`}><button className="cel-layer-name" onClick={() => { if (!s.floating) s.set({ layerId: layer.id }); else s.notify(t("请先确认或取消浮动选区。")) }}>{layer.locked && <Lock size={12} />}<span>{layer.name}</span></button><IconButton icon={layer.visible ? Eye : EyeOff} label={t("\u65F6\u95F4\u8F74{0} {1}", [layer.visible ? t("\u9690\u85CF") : t("\u663E\u793A"), layer.name])} onClick={() => s.transact(t("修改图层可见性"), doc => { doc.layers.find(l => l.id === layer.id)!.visible = !layer.visible })} /></div>
      {s.doc.frames.map((f, column) => {
        const cid = s.doc.cels[f.id]?.[layer.id], pixels = cid ? s.doc.contents[cid] : null
        const adjusted = layer.adjustment && inAdjustmentRange(s.doc, f.id, layer.adjustment)
        const empty = !pixels || !pixels.some((alpha, i) => i % 4 === 3 && alpha > 0), linked = !!cid && (references.get(cid) ?? 0) > 1
        const active = s.frameId === f.id && s.layerId === layer.id
        return <button key={f.id} className={`cel ${active ? 'active' : ''} ${s.selectedFrames.includes(f.id) ? 'selected-column' : ''}`} aria-label={t("{0} \u00B7 \u5E27 {1} \u00B7 {2}", [layer.name, column + 1, adjusted ? t('调整') : empty ? t("\u7A7A\u767D") : linked ? t("\u94FE\u63A5") : t("\u72EC\u7ACB")])} aria-pressed={active} data-testid={`cel-${row}-${column}`}
          onPointerDown={event => { if (event.button === 2) event.preventDefault() }} onContextMenu={event => openMenu(event, f.id, layer.id)} onKeyDown={event => menuKey(event, f.id, layer.id)}
          onClick={e => { if (s.floating) { s.notify(t("请先确认或取消浮动选区。")); return } s.chooseFrame(f.id, e.metaKey || e.ctrlKey, e.shiftKey); s.set({ layerId: layer.id }) }}>
          {adjusted ? <SlidersHorizontal size={13} /> : <>{!empty && pixels && <PixelPreview pixels={pixels} width={s.doc.width} height={s.doc.height} />}{linked ? <Link2 size={12} /> : empty ? <Circle size={8} /> : null}<span>{linked ? t("链接") : empty ? t("空") : ''}</span></>}
        </button>
      })}
    </div>)}
  </div></div>{menu && <FrameContextMenu target={menu} linked={canUnlink} onClose={closeMenu} />}</>
}
function FrameTile({ id, index, onContextMenu, onKeyDown }: { id: string; index: number; onContextMenu: React.MouseEventHandler<HTMLButtonElement>; onKeyDown: React.KeyboardEventHandler<HTMLButtonElement> }) {
  const s = useEditor(), pixels = useMemo(() => compositeFrame(s.doc, id), [s.doc, id])
  const frame = s.doc.frames[index], cid = s.doc.cels[id]?.[s.layerId]
  const linked = cid ? contentReferences(s.doc, cid).length > 1 : false
  return <button className={`frame-tile ${s.selectedFrames.includes(id) ? 'selected' : ''} ${s.frameId === id ? 'current' : ''}`} data-testid={`frame-${index}`}
    onPointerDown={event => { if (event.button === 2) event.preventDefault() }} onContextMenu={onContextMenu} onKeyDown={onKeyDown}
    onClick={e => s.chooseFrame(id, e.metaKey || e.ctrlKey, e.shiftKey)} draggable onDragStart={e => e.dataTransfer.setData('application/x-pixel-frame', id)} onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); s.reorderFrame(e.dataTransfer.getData('application/x-pixel-frame'), id) }}>
    <div className="frame-number"><span>{String(index + 1).padStart(2, '0')}</span>{linked && <Link2 size={12} />}</div>
    <PixelPreview pixels={pixels} width={s.doc.width} height={s.doc.height} /><div className="frame-duration" title={`${frame.durationMs} ms`}>{Number(frame.durationMs.toFixed(2))} ms</div>
  </button>
}
