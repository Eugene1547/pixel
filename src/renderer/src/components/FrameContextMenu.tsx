import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { t } from '../../../shared/i18n'
import { useEditor } from '../store'

export interface FrameMenuTarget {
  frameId: string
  layerId: string
  x: number
  y: number
  keyboard: boolean
  anchor: HTMLButtonElement
}

export function FrameContextMenu({ target, linked, onClose }: { target: FrameMenuTarget; linked: boolean; onClose: () => void }) {
  const s = useEditor(), node = useRef<HTMLDivElement>(null), source = useRef(s.doc)
  const close = useCallback(() => {
    if (target.keyboard && target.anchor.isConnected) target.anchor.focus({ preventScroll: true })
    onClose()
  }, [target, onClose])
  useLayoutEffect(() => {
    const menu = node.current!
    menu.style.left = `${Math.max(4, Math.min(target.x, window.innerWidth - menu.offsetWidth - 4))}px`
    menu.style.top = `${Math.max(4, Math.min(target.y, window.innerHeight - menu.offsetHeight - 4))}px`
    if (target.keyboard) menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus({ preventScroll: true })
  }, [target])
  useEffect(() => {
    const outside = (event: PointerEvent) => { if (!node.current?.contains(event.target as Node)) onClose() }
    const hide = () => onClose()
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); return }
      if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) {
        event.preventDefault(); event.stopPropagation()
        const items = Array.from(node.current!.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
        const index = items.indexOf(document.activeElement as HTMLButtonElement)
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? items.length - 1 : index < 0 ? event.key === 'ArrowUp' ? items.length - 1 : 0 : (index + (event.key === 'ArrowUp' ? -1 : 1) + items.length) % items.length
        items[next]?.focus({ preventScroll: true })
      } else if (['Enter', ' '].includes(event.key)) {
        // Keep button activation local; the editor still receives tool shortcuts.
        event.stopPropagation()
        if (!node.current?.contains(document.activeElement)) { event.preventDefault(); close() }
      } else onClose()
    }
    document.addEventListener('pointerdown', outside)
    window.addEventListener('keydown', key, true)
    window.addEventListener('resize', hide); window.addEventListener('blur', hide)
    document.addEventListener('scroll', hide, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      window.removeEventListener('keydown', key, true)
      window.removeEventListener('resize', hide); window.removeEventListener('blur', hide)
      document.removeEventListener('scroll', hide, true)
    }
  }, [close, onClose])
  useEffect(() => {
    if (s.doc !== source.current || s.frameId !== target.frameId || s.layerId !== target.layerId || !s.timeline || s.playing) onClose()
  }, [s.doc, s.frameId, s.layerId, s.timeline, s.playing, target, onClose])
  const action = (fn: () => void) => { close(); fn() }
  const multiple = s.selectedFrames.length > 1
  return createPortal(<div ref={node} className="frame-context-menu" role="menu" aria-label={t('帧操作')} style={{ left: target.x, top: target.y }}
    onPointerDown={event => { if (!target.keyboard) event.preventDefault() }} onContextMenu={event => event.preventDefault()}>
    <button role="menuitem" tabIndex={-1} disabled={s.doc.frames.length >= 4096} onClick={() => action(() => s.appendFrame('blank'))}>{t('空白帧')}</button>
    <button role="menuitem" tabIndex={-1} disabled={s.doc.frames.length >= 4096} onClick={() => action(() => s.appendFrame('copy'))}>{t(multiple ? '复制当前帧' : '复制帧')}</button>
    <button role="menuitem" tabIndex={-1} disabled={s.doc.frames.length >= 4096} onClick={() => action(() => s.appendFrame('link'))}>{t(multiple ? '链接复制当前帧' : '链接复制')}</button>
    <button role="menuitem" tabIndex={-1} disabled={!linked} onClick={() => action(s.unlink)}>{t('解除选中帧格链接')}</button>
    <div className="context-separator" />
    <button role="menuitem" tabIndex={-1} onClick={() => action(s.makeClip)}>{t('从选中帧建动作')}</button>
    <div className="context-separator" />
    <button role="menuitem" tabIndex={-1} disabled={s.selectedFrames.length >= s.doc.frames.length} onClick={() => action(s.removeFrames)}>{t('删除选中的帧')}</button>
  </div>, document.body)
}
