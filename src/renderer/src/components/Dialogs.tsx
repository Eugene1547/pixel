import { t, errorText } from '../../../shared/i18n'
import { shortcutHint } from '../../../shared/shortcuts'
import { useEffect, useMemo, useState } from 'react'
import { FolderOpen, Check, ImageDown, Layers, Film, Link2, RefreshCw } from 'lucide-react'
import type { ConversionSettings, ExportFile, ExportSettings, ImageSource, PixelDocument } from '../../../shared/types'
import { createDocument, editablePixels } from '../../../core/document'
import { decodePNG } from '../../../core/png'
import { exportFrameIds } from '../../../core/export'
import { useEditor } from '../store'
import { openFile, processDocument, processCancelable, writeExport, type TaskHandler } from '../services'
import { Modal, NumberField, PixelPreview, Toggle } from './common'

export function SizeDialog({ mode, onClose }: { mode: 'new' | 'resize'; onClose: () => void }) {
  const s = useEditor(), [width, setWidth] = useState(mode === 'new' ? 32 : s.doc.width), [height, setHeight] = useState(mode === 'new' ? 32 : s.doc.height), [name, setName] = useState(t("未命名素材")), [resample, setResample] = useState(false), [anchor, setAnchor] = useState('0.5,0.5')
  return <Modal title={mode === 'new' ? t("新建画板") : t("调整素材尺寸")} onClose={onClose}>
    {mode === 'new' && <label className="field"><span>{t("素材名称")}</span><input value={name} onChange={e => setName(e.target.value.slice(0, 80))} /></label>}
    <div className="size-presets">{[16, 24, 32, 48, 64, 128, 256].map(n => <button key={n} className={width === n && height === n ? 'active' : ''} onClick={() => { setWidth(n); setHeight(n) }}>{n}</button>)}</div>
    <div className="field-row"><NumberField label={t("宽度 px")} value={width} onChange={setWidth} /><NumberField label={t("高度 px")} value={height} onChange={setHeight} /></div>
    {mode === 'resize' && <><Toggle checked={resample} onChange={setResample}>{t("最近邻重采样内容")}</Toggle>{!resample && <label className="field"><span>{t("原内容定位")}</span><select value={anchor} onChange={e => setAnchor(e.target.value)}><option value="0.5,0.5">{t("中心")}</option><option value="0,0">{t("左上")}</option><option value="1,0">{t("右上")}</option><option value="0,1">{t("左下")}</option><option value="1,1">{t("右下")}</option></select></label>}</>}
    <p className="subtle">{t('素材像素尺寸：{0} × {1}。可在编辑时放大查看。', [width, height])}</p>
    <div className="modal-footer"><button onClick={onClose}>{t("取消")}</button><button className="primary" onClick={() => {
      try { if (mode === 'new') s.load(createDocument(width, height, name.trim() || t("未命名素材")), null, false); else s.resize(width, height, resample, ...anchor.split(',').map(Number) as [number, number]); onClose() } catch (e) { s.notify(String(e), 'error') }
    }}>{mode === 'new' ? t("创建画板") : t("应用尺寸")}</button></div>
  </Modal>
}
export function ConvertDialog({ source, onClose }: { source: ImageSource; onClose: () => void }) {
  const s = useEditor(), [target, setTarget] = useState<'new' | 'layer'>('new'), [ratio, setRatio] = useState(true), [background, setBackground] = useState('checker')
  const [settings, setSettings] = useState<ConversionSettings>({
    width: 32, height: Math.max(1, Math.min(1024, Math.round(32 * source.height / source.width))), fit: 'contain', offsetX: 0, offsetY: 0, zoom: 1, sampling: 'nearest',
    colorMode: 'original', colorCount: 32, palette: s.doc.palette, dither: false, hardAlpha: false, alphaThreshold: 128
  })
  const [result, setResult] = useState<{ pixels: Uint8ClampedArray; palette: string[] } | null>(null), [progress, setProgress] = useState(0), [error, setError] = useState(''), [busy, setBusy] = useState(true)
  const patch = (value: Partial<ConversionSettings>) => { setBusy(true); setSettings(old => ({ ...old, ...value })) }
  useEffect(() => {
    setBusy(true); setError(''); setProgress(0)
    const worker = new Worker(new URL('../workers/conversion.worker.ts', import.meta.url), { type: 'module' })
    const timer = setTimeout(() => {
      worker.onmessage = e => {
        if (e.data.error) { setError(errorText(e.data.error)); setBusy(false) }
        else if (e.data.result) { setResult(e.data.result); setProgress(1); setBusy(false) }
        else setProgress(e.data.progress)
      }
      worker.onerror = () => { setError(t("图片转换失败，请缩小目标尺寸后重试。")); setBusy(false) }
      worker.postMessage({ id: 1, source, settings })
    }, 150)
    return () => { clearTimeout(timer); worker.terminate() }
  }, [source, settings])
  const dimension = (field: 'width' | 'height', value: number) => patch({ [field]: value, ...(ratio ? field === 'width' ? { height: Math.max(1, Math.min(1024, Math.round(value * source.height / source.width))) } : { width: Math.max(1, Math.min(1024, Math.round(value * source.width / source.height))) } : {}) })
  const apply = () => {
    if (!result || busy) return
    if (target === 'new') {
      const doc = createDocument(settings.width, settings.height, source.name.replace(/\.[^.]+$/, ''))
      editablePixels(doc, doc.frames[0].id, doc.layers[0].id).set(result.pixels); doc.palette = result.palette
      s.load(doc, null, false)
    } else {
      if (settings.width !== s.doc.width || settings.height !== s.doc.height) { s.notify(t("导入为图层时，目标宽高需与画板相同。"), 'error'); return }
      s.makeLayer(); const current = useEditor.getState(); current.paintCommit(result.pixels)
      if (settings.colorMode === 'extract') current.transact(t("应用提取调色板"), doc => { doc.palette = result.palette })
    }
    onClose()
  }
  return <Modal title={t("图片转像素")} onClose={onClose} wide>
    <div className="conversion-layout"><div className="conversion-preview">
      <div className="source-info"><span>{source.name}</span><span>{source.width} × {source.height}</span></div>
      <div className="conversion-comparison">
        <div className="compare-source"><PixelPreview pixels={source.pixels} width={source.width} height={source.height} /><span>{t("原图")}</span></div>
        <div className={`conversion-stage ${background}`}>{result && <PixelPreview pixels={result.pixels} width={settings.width} height={settings.height} />}<span>{settings.width} × {settings.height} px</span></div>
      </div>
      <div className="preview-background"><span>{t("透明背景")}</span>{[['checker', t("棋盘")], ['light', t("浅色")], ['dark', t("深色")]].map(([value, label]) => <button key={value} className={background === value ? 'active' : ''} onClick={() => setBackground(value)}>{label}</button>)}</div>
      <div className="progress-line" role="status"><span>{error || (busy ? t("\u6B63\u5728\u8F6C\u6362 {0}%", [Math.round(progress * 100)]) : t("预览已更新"))}</span><progress max={1} value={progress} /></div>
      {result && settings.colorMode === 'extract' && <div className="extracted-palette">{result.palette.map(c => <span key={c} style={{ background: c }} />)}</div>}
    </div><div className="conversion-settings">
      <label className="field"><span>{t("导入位置")}</span><select value={target} onChange={e => { setTarget(e.target.value as 'new'); if (e.target.value === 'layer') { setRatio(false); patch({ width: s.doc.width, height: s.doc.height }) } }}><option value="new">{t("新素材")}</option><option value="layer">{t("当前画板 · 新图层")}</option></select></label>
      <div className="field-row"><NumberField label={t("目标宽 px")} value={settings.width} onChange={n => dimension('width', n)} /><NumberField label={t("目标高 px")} value={settings.height} onChange={n => dimension('height', n)} /></div>
      <Toggle checked={ratio} onChange={setRatio}>{t("保持原图比例")}</Toggle>
      <label className="field"><span>{t("取景")}</span><select value={settings.fit} onChange={e => patch({ fit: e.target.value as 'contain' })}><option value="contain">{t("完整容纳 · 透明留边")}</option><option value="cover">{t("铺满画布 · 裁切")}</option></select></label>
      <label className="field"><span>{t("取景缩放 ")}{settings.zoom.toFixed(2)}×</span><input type="range" min={0.25} max={4} step={0.05} value={settings.zoom} onChange={e => patch({ zoom: +e.target.value })} /></label>
      <div className="field-row"><NumberField label={t("水平偏移 px")} min={-1024} value={settings.offsetX} onChange={offsetX => patch({ offsetX })} /><NumberField label={t("垂直偏移 px")} min={-1024} value={settings.offsetY} onChange={offsetY => patch({ offsetY })} /></div>
      <label className="field"><span>{t("采样方式")}</span><select value={settings.sampling} onChange={e => patch({ sampling: e.target.value as 'nearest' })}><option value="nearest">{t("最近邻 · 保留采样原色")}</option><option value="representative">{t("区域代表色")}</option></select></label>
      <label className="field"><span>{t("颜色模式")}</span><select value={settings.colorMode} onChange={e => patch({ colorMode: e.target.value as 'original' })}><option value="original">{t("保留原色")}</option><option value="palette">{t("映射到当前调色板")}</option><option value="extract">{t("从原图提取调色板")}</option></select></label>
      {settings.colorMode === 'extract' && <NumberField label={t("提取颜色数")} min={2} max={256} value={settings.colorCount} onChange={colorCount => patch({ colorCount })} />}
      {settings.colorMode !== 'original' && <Toggle checked={settings.dither} onChange={dither => patch({ dither })}>{t("抖动 · 混合相邻色块")}</Toggle>}
      <Toggle checked={settings.hardAlpha} onChange={hardAlpha => patch({ hardAlpha })}>{t("透明度硬边阈值")}</Toggle>
      {settings.hardAlpha && <NumberField label={t("透明度阈值")} min={1} max={255} value={settings.alphaThreshold} onChange={alphaThreshold => patch({ alphaThreshold })} />}
    </div></div>
    <div className="modal-footer"><button onClick={onClose}>{t("取消")}</button><button className="primary" disabled={busy || !result || !!error} onClick={apply}>{t("应用像素图片")}</button></div>
  </Modal>
}
export function SheetDialog({ source, onClose, onBusy }: { source: ImageSource; onClose: () => void; onBusy: (label: string | null) => void }) {
  const s = useEditor(), [grid, setGrid] = useState({ width: 32, height: 32, padding: 0, offsetX: 0, offsetY: 0, count: 0, durationMs: 100 }), [json, setJSON] = useState<unknown>(null), [jsonName, setJSONName] = useState(''), [error, setError] = useState('')
  const patch = (v: Partial<typeof grid>) => setGrid(old => ({ ...old, ...v }))
  const columns = Math.floor((source.width - grid.offsetX + grid.padding) / (grid.width + grid.padding)), rows = Math.floor((source.height - grid.offsetY + grid.padding) / (grid.height + grid.padding))
  return <Modal title={t("导入动画图集")} onClose={onClose} wide>
    <div className="conversion-layout"><div className="sheet-preview"><div className="sheet-image" style={{ width: source.width }}><PixelPreview pixels={source.pixels} width={source.width} height={source.height} />{!json && <svg className="sheet-grid-overlay" viewBox={`0 0 ${source.width} ${source.height}`} preserveAspectRatio="none">{Array.from({ length: Math.max(0, Math.min(4096, grid.count || columns * rows)) }, (_, i) => <rect key={i} x={grid.offsetX + i % Math.max(1, columns) * (grid.width + grid.padding)} y={grid.offsetY + Math.floor(i / Math.max(1, columns)) * (grid.height + grid.padding)} width={grid.width} height={grid.height} fill="none" stroke="#e6b85c" strokeWidth={Math.max(0.5, source.width / 600)} />)}</svg>}</div><p>{source.name} · {source.width} × {source.height}</p></div>
    <div className="conversion-settings"><div className="field-row"><NumberField label={t("帧宽 px")} value={grid.width} onChange={width => patch({ width })} /><NumberField label={t("帧高 px")} value={grid.height} onChange={height => patch({ height })} /></div>
      <div className="field-row"><NumberField label={t("起点 X")} min={0} value={grid.offsetX} onChange={offsetX => patch({ offsetX })} /><NumberField label={t("起点 Y")} min={0} value={grid.offsetY} onChange={offsetY => patch({ offsetY })} /></div>
      <NumberField label={t("帧间距 px")} min={0} max={32} value={grid.padding} onChange={padding => patch({ padding })} /><NumberField label={t("导入帧数 · 0 为全部")} min={0} max={4096} value={grid.count} onChange={count => patch({ count })} /><NumberField label={t("默认帧时长 ms")} max={60000} value={grid.durationMs} onChange={durationMs => patch({ durationMs })} />
      <p className="subtle">{Math.max(0, columns)} {t(" 列 × ")}{Math.max(0, rows)} {t(" 行 · ")}{grid.count || Math.max(0, columns * rows)} {t(" 帧")}</p>
      <button onClick={async () => { try { const file = await openFile('json'); if (file) { setJSON(JSON.parse(new TextDecoder().decode(file.bytes))); setJSONName(file.name); setError('') } } catch (e) { setError(String(e)) } }}>{t("选择 Aseprite JSON")}</button>{jsonName && <p className="subtle">{jsonName} <button onClick={() => { setJSON(null); setJSONName('') }}>{t("移除")}</button></p>}
      <p className="panel-note">{t("JSON 模式会恢复帧时长、动作及裁边偏移。支持未旋转的等原尺寸帧。")}</p>{error && <p className="error-text" role="alert">{error}</p>}
    </div></div>
    <div className="modal-footer"><button onClick={onClose}>{t("取消")}</button><button className="primary" onClick={async () => {
      onBusy(t("正在切分动画图集…"))
      try { const doc = await processDocument<PixelDocument>(json ? 'aseprite' : 'grid', { source, grid, json }); s.load(doc, null, false); onClose() } catch (e) { setError(String(e)) } finally { onBusy(null) }
    }}>{t("导入 ")}{json ? t("JSON 动画") : t("规则图集")}</button></div>
  </Modal>
}
export async function performExport(settings: ExportSettings, onBusy: TaskHandler, files?: ExportFile[]): Promise<boolean> {
  const s = useEditor.getState(), controller = new AbortController(), cancel = () => controller.abort()
  try {
    if (s.floating) { s.notify(t("请先确认浮动内容，再导出。"), 'error'); return false }
    if (window.desktop && !settings.directory) return false
    onBusy(t("准备导出…"), { progress: 0, cancel })
    const output = files ?? await processCancelable<ExportFile[]>('export', { doc: s.doc, settings, context: { frameId: s.frameId, selectedFrames: s.selectedFrames, clipId: s.clipId, resourcePrefix: settings.resourcePrefix } }, controller.signal, (stage, value) => onBusy(stage, { progress: value * .95, cancel }))
    onBusy(t("素材已生成 · 准备写入"), { progress: .95, cancel })
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
    if (controller.signal.aborted) throw new DOMException(t("已取消"), 'AbortError')
    onBusy(t("正在写入并替换文件…"), { progress: .98 })
    await writeExport(settings.directory ?? '', output)
    s.transact(t("记住导出设置"), doc => { doc.exportSettings = settings })
    s.notify(t("\u5DF2\u5BFC\u51FA {0} \u4E2A\u6587\u4EF6{1}", [output.length, settings.directory ? ` · ${settings.directory}` : '']), 'success')
    return true
  } catch (e) { s.notify(e instanceof DOMException && e.name === 'AbortError' ? t("导出已取消，原文件保持不变。") : t("\u7D20\u6750\u5BFC\u51FA\u5931\u8D25\uFF1A{0}", [String(e)]), e instanceof DOMException && e.name === 'AbortError' ? 'info' : 'error'); return false } finally { onBusy(null) }
}
export function ExportDialog({ onClose, onBusy }: { onClose: () => void; onBusy: TaskHandler }) {
  const s = useEditor(), [settings, setSettings] = useState<ExportSettings>(s.doc.exportSettings), [files, setFiles] = useState<ExportFile[] | null>(null), [preview, setPreview] = useState<ImageSource | null>(null), [error, setError] = useState(''), [loading, setLoading] = useState(true)
  const patch = (v: Partial<ExportSettings>) => { setLoading(true); setSettings(old => ({ ...old, ...v })) }
  const [progress, setProgress] = useState({ stage: t("准备预览"), value: 0 })
  useEffect(() => {
    let cancelled = false
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        setProgress({ stage: t("准备预览"), value: 0 })
        const output = await processCancelable<ExportFile[]>('export', { doc: s.doc, settings, context: { frameId: s.frameId, selectedFrames: s.selectedFrames, clipId: s.clipId, resourcePrefix: settings.resourcePrefix } }, controller.signal, (stage, value) => setProgress({ stage, value }))
        if (cancelled) return
        setFiles(output); setPreview(decodePNG(output[0].bytes)); setError('')
      } catch (e) { if (!cancelled) { setError(String(e)); setFiles(null) } } finally { if (!cancelled) setLoading(false) }
    }, 150)
    return () => { cancelled = true; clearTimeout(timer); controller.abort() }
  }, [settings, s.doc, s.frameId, s.selectedFrames, s.clipId])
  return <Modal title={t("导出素材")} onClose={onClose} wide>
    <div className="export-layout"><div className="export-preview"><div className="export-format-tabs">{[['png', t("当前帧 PNG")], ['godot', t("Godot 动画")], ['sheet', t("图集 + JSON")], ['sequence', t("逐帧 PNG")]].map(([value, label]) => <button key={value} className={settings.mode === value ? 'active' : ''} onClick={() => patch({ mode: value as 'png' })}>{label}</button>)}</div>
      <div className="export-image-stage">{preview && <PixelPreview pixels={preview.pixels} width={preview.width} height={preview.height} />}</div>
      <div className="export-preview-info" role="status">{loading ? t("{0} \u00B7 {1}% \u00B7 \u53EF\u53D6\u6D88", [progress.stage, Math.round(progress.value * 100)]) : error ? <span className="error-text">{error}</span> : preview ? t("{0} \u00D7 {1} px \u00B7 {2} \u4E2A\u6587\u4EF6", [preview.width, preview.height, files?.length]) : ''}</div>
      <div className="export-files">{files?.map(file => <span key={file.name}>{file.name}</span>)}</div>
      {settings.mode === 'godot' && <p className="export-help"><Check size={16} /> {t(" 导出到 Godot 项目目录后，将 .tscn 拖入场景。包含动作名称、帧时长和 Nearest 过滤。")}</p>}
    </div><div className="export-settings">
      <label className="field"><span>{t("文件名")}</span><input value={settings.name} onChange={e => patch({ name: e.target.value })} /></label>
      <label className="field"><span>{t("导出倍率")}</span><select value={settings.scale} onChange={e => patch({ scale: +e.target.value })}>{[1, 2, 4, 8].map(n => <option key={n} value={n}>{n}× {n === 1 ? t("· 原始素材尺寸") : ''}</option>)}</select></label>
      {settings.mode !== 'png' && <><label className="field"><span>{t("帧范围")}</span><select value={settings.scope} onChange={e => patch({ scope: e.target.value as 'all' })}><option value="all">{t("全部动作 · 无动作时全部帧")}</option><option value="frames">{t("全部帧 · default 动作")}</option><option value="selected">{t("选中的帧")}</option><option value="clip" disabled={!s.clipId}>{t("当前动作")}</option></select></label><NumberField label={t("图集列数 · 0 为自动")} min={0} max={4096} value={settings.columns} onChange={columns => patch({ columns })} /></>}
      {settings.mode !== 'sequence' && <NumberField label={t("透明间距 px")} min={0} max={32} value={settings.padding} onChange={padding => patch({ padding })} />}
      <Toggle checked={settings.trim} onChange={trim => patch({ trim })}>{t("裁掉外围透明区域")}</Toggle>
      {settings.trim && settings.mode !== 'png' && <p className="panel-note">{t("所有帧使用同一个裁边范围，保持动画对齐。")}</p>}
      {settings.mode === 'godot' && <Toggle checked={settings.scene} onChange={scene => patch({ scene })}>{t("附带 AnimatedSprite2D 场景")}</Toggle>}
      {window.desktop && <div className="directory-field"><label>{t("导出目录")}</label><button onClick={async () => { try { const selected = await window.desktop!.chooseExportDirectory(settings.directory); if (selected) patch({ ...selected }) } catch (e) { setError(String(e)) } }}><FolderOpen size={16} /><span>{settings.directory ?? t("选择目录")}</span></button>{settings.resourcePrefix && <span className="subtle">{settings.resourcePrefix}</span>}</div>}
    </div></div>
    <div className="modal-footer"><span className="subtle">{shortcutHint(t("⌘⇧E 再次导出到同一目录"))}</span><button onClick={onClose}>{t("取消")}</button><button className="primary" disabled={loading || !files || !!error || (!!window.desktop && !settings.directory)} onClick={async () => { if (await performExport(settings, onBusy, files!)) onClose() }}>{t("导出")}{settings.mode === 'godot' ? t(" Godot 素材") : ''}</button></div>
  </Modal>
}
