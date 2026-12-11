import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { t } from '../../../shared/i18n'
import { type DocumentSession, sessionDirty } from '../store'

export function DocumentTabs({ sessions, activeId, onSelect, onClose }: {
  sessions: DocumentSession[]; activeId: string; onSelect: (id: string) => void; onClose: (id: string) => void
}) {
  const scroll = useRef<HTMLDivElement>(null), [overflow, setOverflow] = useState(false)
  const updateOverflow = () => { const node = scroll.current; if (node) setOverflow(node.scrollLeft + node.clientWidth < node.scrollWidth - 1) }
  useEffect(() => {
    const node = scroll.current!, observer = new ResizeObserver(updateOverflow)
    observer.observe(node); updateOverflow()
    return () => observer.disconnect()
  }, [])
  useEffect(() => {
    const node = scroll.current!, tab = document.getElementById(`document-tab-${activeId}`)
    if (tab) {
      const parent = tab.parentElement!
      if (parent.offsetLeft < node.scrollLeft) node.scrollLeft = parent.offsetLeft
      else if (parent.offsetLeft + parent.offsetWidth > node.scrollLeft + node.clientWidth) node.scrollLeft = parent.offsetLeft + parent.offsetWidth - node.clientWidth
    }
    updateOverflow()
  }, [activeId, sessions.length])
  return <div className={`document-tabs-wrap ${overflow ? 'has-overflow' : ''}`}>
    <div ref={scroll} className="document-tabs" role="tablist" aria-label={t('打开的文件')} onScroll={updateOverflow}>
      {sessions.map((session, index) => <div key={session.sessionId} className={`document-tab ${session.sessionId === activeId ? 'active' : ''}`}>
        <button id={`document-tab-${session.sessionId}`} role="tab" aria-controls="editor-workspace" aria-selected={session.sessionId === activeId} tabIndex={session.sessionId === activeId ? 0 : -1}
          title={session.path ?? session.doc.name} className="document-tab-select" onClick={() => onSelect(session.sessionId)} onKeyDown={event => {
            if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
            event.preventDefault(); event.stopPropagation()
            const next = event.key === 'Home' ? 0 : event.key === 'End' ? sessions.length - 1 : (index + (event.key === 'ArrowLeft' ? -1 : 1) + sessions.length) % sessions.length
            const id = sessions[next].sessionId; onSelect(id); document.getElementById(`document-tab-${id}`)?.focus({ preventScroll: true })
          }}>
          {sessionDirty(session) && <span className="dirty-dot" aria-label={t('未保存')} />}
          <span className="document-tab-name">{session.doc.name}</span><span className="document-ext">.pxdoc</span>
        </button>
        <button className="document-tab-close" aria-label={t('关闭文件 {0}', [session.doc.name])} onClick={() => onClose(session.sessionId)}><X size={12} /></button>
      </div>)}
    </div>
  </div>
}
