import { useRef, useState, type PointerEvent } from 'react'
import { curveLookup, MAX_CURVE_POINTS } from '../../../core/color-adjustment'
import { t } from '../../../shared/i18n'

const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value)))

export function ToneCurve({ values, onChange }: { values: number[]; onChange: (values: number[]) => void }) {
  const [active, setActive] = useState(0)
  const drag = useRef<number | null>(null)
  const points = Array.from({ length: values.length / 2 }, (_, i) => ({ x: values[2 * i], y: values[2 * i + 1] }))
  const index = Math.min(active, points.length - 1), point = points[index]
  const endpoint = (i: number) => i === 0 || i === points.length - 1
  const lookup = curveLookup(values)
  const line = Array.from(lookup, (value, i) => `${i},${255 - value}`).join(' ')
  const coordinates = (event: PointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect()
    return { x: byte((event.clientX - rect.left) * 255 / rect.width), y: byte(255 - (event.clientY - rect.top) * 255 / rect.height) }
  }
  const update = (i: number, x: number, y: number) => {
    const next = [...values]
    if (!endpoint(i)) next[i * 2] = Math.max(points[i - 1].x + 1, Math.min(points[i + 1].x - 1, byte(x)))
    next[i * 2 + 1] = byte(y)
    if (next[i * 2] !== values[i * 2] || next[i * 2 + 1] !== values[i * 2 + 1]) onChange(next)
  }
  const start = (event: PointerEvent<SVGSVGElement>) => {
    if (event.button !== 0) return
    const { x, y } = coordinates(event)
    let i = points.findIndex(point => point.x === x || Math.hypot(point.x - x, point.y - y) <= 9)
    if (i < 0) {
      if (points.length >= MAX_CURVE_POINTS) return
      i = points.findIndex(point => point.x > x)
      const next = [...values]; next.splice(i * 2, 0, x, y); onChange(next)
    }
    setActive(i); drag.current = i; event.currentTarget.setPointerCapture(event.pointerId)
  }
  const addPoint = () => {
    let right = 1
    for (let i = 2; i < points.length; i++) if (points[i].x - points[i - 1].x > points[right].x - points[right - 1].x) right = i
    const x = Math.floor((points[right - 1].x + points[right].x) / 2)
    const next = [...values]; next.splice(right * 2, 0, x, lookup[x]); onChange(next); setActive(right)
  }
  return <div className="tone-curve">
    <svg data-testid="tone-curve" role="img" aria-label={t('RGB 曲线')} viewBox="0 0 255 255" onPointerDown={start}
      onPointerMove={event => { if (drag.current !== null) { const { x, y } = coordinates(event); update(drag.current, x, y) } }}
      onLostPointerCapture={() => { drag.current = null }}>
      {[64, 128, 192].map(n => <path key={n} className="curve-grid" d={`M${n} 0V255 M0 ${n}H255`} />)}
      <path className="curve-grid" strokeDasharray="5 5" d="M0 255L255 0" />
      <polyline className="curve-line" points={line} />
      {points.map(({ x, y }, i) => <circle className={i === index ? 'active' : ''} key={i} cx={x} cy={255 - y} r="6" />)}
    </svg>
    <div className="curve-fields">
      <label className="field"><span>{t('曲线控制点')}</span><select value={index} onChange={e => setActive(+e.target.value)}>{points.map(({ x, y }, i) => <option key={i} value={i}>{x} → {y}</option>)}</select></label>
      <label className="field"><span>{t('输入色阶')}</span><input type="number" min={0} max={255} value={point.x} disabled={endpoint(index)} onChange={e => update(index, +e.target.value, point.y)} /></label>
      <label className="field"><span>{t('输出色阶')}</span><input type="number" min={0} max={255} value={point.y} onChange={e => update(index, point.x, +e.target.value)} /></label>
      <button disabled={points.length >= MAX_CURVE_POINTS} onClick={addPoint}>{t('添加控制点')}</button>
      <button disabled={endpoint(index)} onClick={() => { onChange(values.filter((_, i) => Math.floor(i / 2) !== index)); setActive(index - 1) }}>{t('删除控制点')}</button>
      <span className="subtle">{t('点击添加控制点，拖动修改曲线。')}</span>
    </div>
  </div>
}
