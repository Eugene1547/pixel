import { useLayoutEffect, useId, useRef, useState } from 'react'
import { t } from '../../../shared/i18n'
import { colorToHex, hexToColor } from '../../../core/color'

interface HSV { h: number; s: number; v: number }
function fromHex(hex: string): HSV {
  const [r, g, b] = hexToColor(hex).map(value => value / 255)
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return { h: h * 60, s: max ? d / max : 0, v: max }
}
function toHex({ h, s, v }: HSV, alpha: number): string {
  const c = v * s, x = c * (1 - Math.abs(h / 60 % 2 - 1)), m = v - c
  const rgb = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return colorToHex([...rgb.map(value => (value + m) * 255), alpha], alpha !== 255)
}

export function ColorPicker({ color, onChange }: { color: string; onChange: (value: string) => void }) {
  const [hsv, setHSV] = useState(() => fromHex(color)), emitted = useRef(''), description = useId()
  useLayoutEffect(() => {
    if (color.toLowerCase() === emitted.current) return
    emitted.current = ''
    const next = fromHex(color)
    setHSV(previous => ({ ...next, h: next.s && next.v ? next.h : previous.h }))
  }, [color])
  const change = (next: HSV) => {
    setHSV(next)
    emitted.current = toHex(next, hexToColor(color)[3])
    onChange(emitted.current)
  }
  const point = (event: React.PointerEvent<HTMLDivElement>) => {
    const bounds = event.currentTarget.getBoundingClientRect()
    change({ ...hsv, s: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)), v: 1 - Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) })
  }
  return <div className="color-picker" data-testid="color-picker">
    <div className="color-area" role="group" tabIndex={0} aria-label={t('饱和度与明度')} aria-describedby={description} style={{ backgroundColor: `hsl(${hsv.h} 100% 50%)` }}
      onPointerDown={event => { if (event.button !== 0) return; event.currentTarget.focus(); event.currentTarget.setPointerCapture(event.pointerId); point(event) }}
      onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) point(event) }}
      onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return
        event.preventDefault(); event.stopPropagation()
        const step = event.shiftKey ? .1 : .01
        change({ ...hsv, s: Math.max(0, Math.min(1, hsv.s + (event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0))), v: Math.max(0, Math.min(1, hsv.v + (event.key === 'ArrowUp' ? step : event.key === 'ArrowDown' ? -step : 0))) })
      }}>
      <span className="color-marker" style={{ left: `${hsv.s * 100}%`, top: `${(1 - hsv.v) * 100}%` }} />
    </div>
    <span id={description} className="visually-hidden">{t('左右调饱和度，上下调明度；Shift 加速。')} {Math.round(hsv.s * 100)}%, {Math.round(hsv.v * 100)}%</span>
    <input className="hue-slider" aria-label={t('色相')} type="range" min={0} max={359} step={1} value={Math.round(hsv.h)} onChange={event => change({ ...hsv, h: +event.target.value })} />
  </div>
}
