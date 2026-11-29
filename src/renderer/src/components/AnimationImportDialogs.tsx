import { useMemo, useRef, useState } from 'react'
import type { ImageSource, PixelDocument, Point } from '../../../shared/types'
import { t, errorText } from '../../../shared/i18n'
import { sheetFrameIndices, sheetLayout, type SheetGrid } from '../../../core/sheet-import'
import { sequenceSize, sequencePixels, type SequenceSettings } from '../../../core/sequence-import'
import { compositeFrame } from '../../../core/pixels'
import { useEditor } from '../store'
import { openFile, processDocument, type TaskHandler } from '../services'
import { Modal, NumberField, PixelPreview, Toggle } from './common'

interface ImportProps { onClose: () => void; onBusy: TaskHandler; confirmReplace: () => Promise<boolean> }

export function SheetDialog({ source, onClose, onBusy, confirmReplace }: ImportProps & { source: ImageSource }) {
  const [grid, setGrid] = useState<SheetGrid>({ width: Math.min(32, source.width), height: Math.min(32, source.height), padding: 0, offsetX: 0, offsetY: 0, count: 0, durationMs: 100 })
  const [json, setJSON] = useState<unknown>(null), [jsonName, setJSONName] = useState(''), [error, setError] = useState('')
  const [applying, setApplying] = useState(false), applyingRef = useRef(false), [activeCell, setActiveCell] = useState(0)
  const layout = useMemo(() => {
    try { return { ...sheetLayout(source, grid), indices: sheetFrameIndices(source, grid), error: '' } }
    catch (e) { return { columns: 0, rows: 0, count: 0, indices: [] as number[], error: errorText(e) } }
  }, [source, grid])
  const selected = new Set(grid.selectedIndices ?? Array.from({ length: layout.count }, (_, i) => i))
  const activeRows = [...new Set(layout.indices.map(i => Math.floor(i / layout.columns)))]
  const patch = (value: Partial<SheetGrid>, reset = false) => {
    setGrid(old => ({ ...old, ...value, ...(reset ? { selectedIndices: undefined } : {}) })); setError('')
    if (reset) setActiveCell(0)
  }
  const toggle = (index: number) => {
    const next = new Set(selected); if (next.has(index)) next.delete(index); else next.add(index)
    setActiveCell(index); patch({ selectedIndices: [...next] })
  }
  const apply = async () => {
    if (applyingRef.current) return
    applyingRef.current = true; setApplying(true); setError(''); onBusy(t('正在切分动画图集…'))
    try {
      const doc = await processDocument<PixelDocument>(jsonName ? 'aseprite' : 'grid', { source, grid, json })
      if (!await confirmReplace()) return
      useEditor.getState().load(doc, null, false); onClose()
    } catch (e) { setError(errorText(e)) }
    finally { applyingRef.current = false; setApplying(false); onBusy(null) }
  }
  return <Modal title={t('导入动画图集')} onClose={() => { if (!applyingRef.current) onClose() }} wide>
    <div className="conversion-layout animation-import-layout">
      <div className="animation-import-preview">
        <div className="source-info"><span>{source.name}</span><span>{source.width} × {source.height} px</span></div>
        <div className="sheet-preview selectable-sheet">
          <div className="sheet-image" style={{ width: source.width * Math.min(8, 520 / source.width, 320 / source.height) }}>
            <PixelPreview pixels={source.pixels} width={source.width} height={source.height} />
            {!jsonName && Array.from({ length: layout.count }, (_, i) => <button
              key={i} type="button" className={`sheet-cell ${selected.has(i) ? 'selected' : ''}`}
              tabIndex={i === activeCell ? 0 : -1} disabled={applying}
              aria-label={t('第 {0} 行，第 {1} 帧', [Math.floor(i / layout.columns) + 1, i % layout.columns + 1])}
              aria-pressed={selected.has(i)}
              style={{ left: `${(grid.offsetX + i % layout.columns * (grid.width + grid.padding)) / source.width * 100}%`, top: `${(grid.offsetY + Math.floor(i / layout.columns) * (grid.height + grid.padding)) / source.height * 100}%`, width: `${grid.width / source.width * 100}%`, height: `${grid.height / source.height * 100}%` }}
              onClick={() => toggle(i)} onKeyDown={e => {
                const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowDown' ? layout.columns : e.key === 'ArrowUp' ? -layout.columns : 0
                if (!delta) return
                e.preventDefault()
                const next = Math.max(0, Math.min(layout.count - 1, i + delta))
                setActiveCell(next); e.currentTarget.parentElement?.querySelectorAll<HTMLButtonElement>('.sheet-cell')[next]?.focus()
              }} />)}
          </div>
        </div>
        {!jsonName && <div className="sheet-selection-toolbar"><span role="status">{t('将导入 {0} 帧', [layout.indices.length])}</span><button disabled={applying || !layout.count} onClick={() => patch({ selectedIndices: undefined })}>{t('全选')}</button><button disabled={applying || !layout.count} onClick={() => patch({ selectedIndices: [] })}>{t('清空选择')}</button></div>}
        <p className="panel-note">{jsonName ? t('JSON 模式会恢复帧时长、动作及裁边偏移。支持未旋转的等原尺寸帧。') : t('点击格子选择或取消；按从左到右、从上到下导入。')}</p>
      </div>
      <div className="conversion-settings">
        <fieldset disabled={applying} className="import-fields">
          {!jsonName ? <>
            <div className="field-row"><NumberField label={t('帧宽 px')} value={grid.width} onChange={width => patch({ width }, true)} /><NumberField label={t('帧高 px')} value={grid.height} onChange={height => patch({ height }, true)} /></div>
            <div className="field-row"><NumberField label={t('起点 X')} min={0} max={source.width - 1} value={grid.offsetX} onChange={offsetX => patch({ offsetX }, true)} /><NumberField label={t('起点 Y')} min={0} max={source.height - 1} value={grid.offsetY} onChange={offsetY => patch({ offsetY }, true)} /></div>
            <div className="field-row"><NumberField label={t('帧间距 px')} min={0} max={32} value={grid.padding} onChange={padding => patch({ padding }, true)} /><NumberField label={t('默认帧时长 ms')} max={60000} value={grid.durationMs} onChange={durationMs => patch({ durationMs })} /></div>
            <NumberField label={t('导入帧数 · 0 为全部')} min={0} max={4096} value={grid.count} onChange={count => patch({ count }, true)} />
            <Toggle checked={!!grid.skipEmpty} onChange={skipEmpty => patch({ skipEmpty })}>{t('跳过透明空帧')}</Toggle>
            <Toggle checked={!!grid.rowsAsClips} onChange={rowsAsClips => patch({ rowsAsClips })}>{t('每行建立一个动作')}</Toggle>
            {grid.rowsAsClips && <div className="sheet-row-names">{activeRows.map(row => <label className="field" key={row}><span>{t('第 {0} 行动作', [row + 1])}</span><input value={grid.rowNames?.[row] ?? `row_${row + 1}`} maxLength={80} onChange={e => patch({ rowNames: { ...grid.rowNames, [row]: e.target.value } })} /></label>)}</div>}
          </> : <div className="sheet-json-info"><p>{jsonName}</p><button onClick={() => { setJSON(null); setJSONName(''); setError('') }}>{t('移除 JSON')}</button></div>}
          <button onClick={async () => {
            try {
              const file = await openFile('json')
              if (!file) return
              const data: unknown = JSON.parse(new TextDecoder().decode(file.bytes))
              if (!data || typeof data !== 'object') throw new Error(t('图集 JSON 格式无效。'))
              setJSON(data); setJSONName(file.name); setError('')
            } catch (e) { setError(errorText(e)) }
          }}>{t('选择 Aseprite JSON')}</button>
        </fieldset>
      </div>
    </div>
    {(error || (!jsonName && layout.error)) && <p className="error-text" role="alert">{error || layout.error}</p>}
    {!jsonName && !layout.error && !layout.indices.length && <p className="subtle" role="status">{t('请至少选择一个非空帧，或关闭「跳过透明空帧」。')}</p>}
    <div className="modal-footer"><button disabled={applying} onClick={onClose}>{t('取消')}</button><button className="primary" disabled={applying || (!jsonName && (!layout.indices.length || !!layout.error))} onClick={() => { void apply() }}>{applying ? t('正在导入…') : jsonName ? t('导入 JSON 动画') : t('导入选中帧')}</button></div>
  </Modal>
}

export function SequenceDialog({ sources, onClose, onBusy, confirmReplace }: ImportProps & { sources: ImageSource[] }) {
  const [settings, setSettings] = useState<SequenceSettings>({ name: sources[0].name.replace(/\.[^.]+$/, '').replace(/[_-]?\d+$/, '').slice(0, 80) || t('未命名素材'), clipName: 'idle', durationMs: 100, align: 'center' })
  const [index, setIndex] = useState(0), [error, setError] = useState(''), [applying, setApplying] = useState(false), applyingRef = useRef(false)
  const size = useMemo(() => sequenceSize(sources), [sources])
  const pixels = useMemo(() => sequencePixels(sources[index], size.width, size.height, settings.align), [sources, index, size, settings.align])
  const differentSizes = sources.some(source => source.width !== size.width || source.height !== size.height)
  const patch = (value: Partial<SequenceSettings>) => { setSettings(old => ({ ...old, ...value })); setError('') }
  const apply = async () => {
    if (applyingRef.current) return
    applyingRef.current = true; setApplying(true); setError(''); onBusy(t('正在导入 PNG 序列…'))
    try {
      const doc = await processDocument<PixelDocument>('sequence', { sources, settings })
      if (!await confirmReplace()) return
      useEditor.getState().load(doc, null, false); onClose()
    } catch (e) { setError(errorText(e)) }
    finally { applyingRef.current = false; setApplying(false); onBusy(null) }
  }
  return <Modal title={t('导入 PNG 序列')} onClose={() => { if (!applyingRef.current) onClose() }} wide>
    <div className="conversion-layout animation-import-layout">
      <div className="animation-import-preview">
        <div className="source-info"><span>{sources[index].name}</span><span>{size.width} × {size.height} px</span></div>
        <div className="sequence-stage"><PixelPreview pixels={pixels} width={size.width} height={size.height} scale={Math.max(0.25, Math.min(8, 380 / size.width, 240 / size.height))} /></div>
        <div className="sequence-list" role="group" aria-label={t('帧顺序')}>{sources.map((source, i) => <button key={i} aria-pressed={index === i} disabled={applying} onClick={() => setIndex(i)}><span>{i + 1}</span><span>{source.name}</span><span>{source.width} × {source.height}</span></button>)}</div>
        <p className="panel-note">{t('按文件名数字排序，例如 1、2、10。每张图片成为可独立编辑的一帧。')}</p>
      </div>
      <div className="conversion-settings"><fieldset disabled={applying} className="import-fields">
        <label className="field"><span>{t('素材名称')}</span><input maxLength={80} value={settings.name} onChange={e => patch({ name: e.target.value })} /></label>
        <label className="field"><span>{t('动作名称')}</span><input maxLength={80} value={settings.clipName} onChange={e => patch({ clipName: e.target.value })} /></label>
        <NumberField label={t('默认帧时长 ms')} value={settings.durationMs} max={60000} onChange={durationMs => patch({ durationMs })} />
        {differentSizes && <label className="field"><span>{t('不同尺寸图片对齐')}</span><select aria-label={t('不同尺寸图片对齐')} value={settings.align} onChange={e => patch({ align: e.target.value as SequenceSettings['align'] })}><option value="center">{t('中心')}</option><option value="bottom">{t('脚底居中')}</option></select></label>}
        <p>{t('将导入 {0} 帧', [sources.length])}</p>
        <p className="panel-note">{differentSizes ? t('按最大宽高建立画板，1:1 放入，空白处透明。') : t('保留原尺寸、颜色与透明度。')}</p>
      </fieldset></div>
    </div>
    {error && <p className="error-text" role="alert">{error}</p>}
    <div className="modal-footer"><button disabled={applying} onClick={onClose}>{t('取消')}</button><button className="primary" disabled={applying || !settings.name.trim() || !settings.clipName.trim()} onClick={() => { void apply() }}>{applying ? t('正在导入…') : t('导入序列')}</button></div>
  </Modal>
}

export function PivotDialog({ onClose }: { onClose: () => void }) {
  const s = useEditor(), { doc } = s
  const [point, setPoint] = useState<Point>(doc.pivot ?? { x: doc.width / 2, y: doc.height / 2 }), [enabled, setEnabled] = useState(!!doc.pivot)
  const pixels = useMemo(() => compositeFrame(doc, s.frameId), [doc, s.frameId])
  const scale = Math.max(0.1, Math.min(8, 340 / doc.width, 240 / doc.height))
  return <Modal title={t('素材基准点')} onClose={onClose}>
    <Toggle checked={enabled} onChange={setEnabled}>{t('导出时使用基准点')}</Toggle>
    <div className={`pivot-stage ${enabled ? 'enabled' : ''}`}>
      <div className="pivot-image" style={{ width: doc.width * scale, height: doc.height * scale }}>
        <PixelPreview pixels={pixels} width={doc.width} height={doc.height} />
        <svg viewBox={`0 0 ${doc.width} ${doc.height}`} aria-hidden="true">{enabled && <g stroke="var(--gold)" strokeWidth={1.5 / scale}><path d={`M ${point.x - 8 / scale} ${point.y} h ${16 / scale} M ${point.x} ${point.y - 8 / scale} v ${16 / scale}`} /><circle cx={point.x} cy={point.y} r={4 / scale} fill="none" /></g>}</svg>
        <button className="pivot-hit-area" disabled={!enabled} aria-label={t('点击预览设置基准点')} onClick={e => {
          if (!e.detail) return
          const box = e.currentTarget.getBoundingClientRect()
          setPoint({ x: Math.round((e.clientX - box.left) / box.width * doc.width * 2) / 2, y: Math.round((e.clientY - box.top) / box.height * doc.height * 2) / 2 })
        }} onKeyDown={e => {
          if (!e.key.startsWith('Arrow')) return
          e.preventDefault(); const step = e.shiftKey ? 0.5 : 1
          setPoint(p => ({ x: Math.max(-16384, Math.min(16384, p.x + (e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0))), y: Math.max(-16384, Math.min(16384, p.y + (e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0))) }))
        }} />
      </div>
    </div>
    <fieldset disabled={!enabled} className="import-fields">
      <div className="pivot-presets"><button aria-pressed={point.x === doc.width / 2 && point.y === doc.height / 2} onClick={() => setPoint({ x: doc.width / 2, y: doc.height / 2 })}>{t('中心')}</button><button aria-pressed={point.x === doc.width / 2 && point.y === doc.height} onClick={() => setPoint({ x: doc.width / 2, y: doc.height })}>{t('脚底居中')}</button></div>
      <div className="field-row"><NumberField label={t('基准点 X')} value={point.x} min={-16384} max={16384} step={0.5} onChange={x => setPoint(p => ({ ...p, x }))} /><NumberField label={t('基准点 Y')} value={point.y} min={-16384} max={16384} step={0.5} onChange={y => setPoint(p => ({ ...p, y }))} /></div>
    </fieldset>
    <p className="panel-note">{t('以画板左上角为 (0, 0)。Godot 场景会将此点放在节点原点；导出裁边和倍率会同步换算。')}</p>
    <div className="modal-footer"><button onClick={onClose}>{t('取消')}</button><button className="primary" onClick={() => {
      if (useEditor.getState().transact('设置素材基准点', document => { if (enabled) document.pivot = { ...point }; else delete document.pivot })) onClose()
    }}>{t('应用')}</button></div>
  </Modal>
}
