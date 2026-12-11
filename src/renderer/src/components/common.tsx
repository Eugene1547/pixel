import { t } from '../../../shared/i18n'
import { useEffect, useRef, useState, type ReactNode, type ButtonHTMLAttributes } from 'react'
import { createPortal } from 'react-dom'
import { X, type LucideIcon } from 'lucide-react'

export function IconButton({ icon: Icon, label, active, ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { icon: LucideIcon; label: string; active?: boolean }) {
  return <button {...props} aria-label={label} aria-pressed={active} data-tooltip={label} className={`icon-button ${active ? 'active' : ''} ${props.className ?? ''}`}><Icon size={16} strokeWidth={1.7} /></button>
}
export function TooltipHost() {
  const [tip, setTip] = useState<{ text: string; x: number; y: number; above: boolean } | null>(null)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined, target: HTMLElement | null = null
    const hide = () => {
      clearTimeout(timer)
      target?.removeAttribute('aria-describedby')
      target = null; setTip(null)
    }
    const enter = (event: Event) => {
      const next = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-tooltip], button[aria-label]') : null
      if (target === next) return
      hide()
      if (!next || next.matches(':disabled')) return
      if (event.type === 'focusin' && !next.matches(':focus-visible')) return
      const text = next.dataset.tooltip || next.getAttribute('aria-label')
      if (!text) return
      target = next
      timer = setTimeout(() => {
        if (!next.isConnected) return
        const box = next.getBoundingClientRect(), above = box.bottom + 48 > window.innerHeight
        next.setAttribute('aria-describedby', 'editor-tooltip')
        setTip({ text, x: Math.max(110, Math.min(window.innerWidth - 110, box.x + box.width / 2)), y: above ? box.y - 8 : box.bottom + 8, above })
      }, 500)
    }
    const leave = (event: Event) => {
      const related = (event as MouseEvent | FocusEvent).relatedTarget
      if (!(related instanceof Node) || !target?.contains(related)) hide()
    }
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape' || event.key === 'Tab') hide() }
    document.addEventListener('pointerover', enter)
    document.addEventListener('pointerout', leave)
    document.addEventListener('focusin', enter)
    document.addEventListener('focusout', leave)
    document.addEventListener('pointerdown', hide)
    document.addEventListener('keydown', key)
    document.addEventListener('scroll', hide, true)
    window.addEventListener('blur', hide)
    window.addEventListener('resize', hide)
    return () => {
      hide()
      document.removeEventListener('pointerover', enter)
      document.removeEventListener('pointerout', leave)
      document.removeEventListener('focusin', enter)
      document.removeEventListener('focusout', leave)
      document.removeEventListener('pointerdown', hide)
      document.removeEventListener('keydown', key)
      document.removeEventListener('scroll', hide, true)
      window.removeEventListener('blur', hide)
      window.removeEventListener('resize', hide)
    }
  }, [])
  return tip ? createPortal(<div id="editor-tooltip" role="tooltip" className={`editor-tooltip ${tip.above ? 'above' : ''}`} style={{ left: tip.x, top: tip.y }}>{tip.text}</div>, document.body) : null
}
export function Toggle({ checked, onChange, children, disabled = false }: { checked: boolean; onChange: (checked: boolean) => void; children: ReactNode; disabled?: boolean }) {
  return <label className="toggle"><input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} /><span>{children}</span></label>
}
export function NumberField({ label, value, onChange, min = 1, max = 1024, step = 1 }: { label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number }) {
  return <label className="field"><span>{label}</span><input aria-label={label} type="number" min={min} max={max} step={step} value={value} onChange={e => { const n = Number(e.target.value); if (Number.isFinite(n)) onChange(Math.max(min, Math.min(max, n))) }} /></label>
}
export function Modal({ title, children, onClose, wide = false, focusStart = false }: { title: string; children: ReactNode; onClose: () => void; wide?: boolean; focusStart?: boolean }) {
  const ref = useRef<HTMLDivElement>(null), close = useRef(onClose)
  close.current = onClose
  useEffect(() => {
    const previous = document.activeElement as HTMLElement
    const node = ref.current!
    const items = () => Array.from(node.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), summary, [tabindex="0"]')).filter(el => el.getClientRects().length > 0)
    if (focusStart) { node.focus({ preventScroll: true }); node.scrollTop = 0 }
    else items().find(el => !el.classList.contains('modal-close'))?.focus()
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.stopPropagation(); close.current() }
      if (event.key === 'Tab') {
        const list = items(), first = list[0], last = list[list.length - 1]
        if (event.shiftKey && (document.activeElement === first || document.activeElement === node)) { event.preventDefault(); last?.focus() }
        if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
      }
    }
    node.addEventListener('keydown', key)
    return () => { node.removeEventListener('keydown', key); previous?.focus() }
  }, [])
  return <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }}>
    <div ref={ref} tabIndex={-1} className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
      <div className="modal-heading"><h2>{title}</h2><IconButton className="modal-close" icon={X} label={t("关闭")} onClick={onClose} /></div>
      {children}
    </div>
  </div>
}
export function PixelPreview({ pixels, width, height, scale, className = '' }: { pixels: Uint8ClampedArray; width: number; height: number; scale?: number; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => { canvas.current?.getContext('2d')?.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0) }, [pixels, width, height])
  return <canvas className={`pixel-preview ${className}`} ref={canvas} width={width} height={height} style={scale ? { width: width * scale, height: height * scale } : undefined} />
}
