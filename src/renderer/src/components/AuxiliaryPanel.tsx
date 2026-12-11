import { useMemo } from 'react'
import { X } from 'lucide-react'
import { t } from '../../../shared/i18n'
import { compositeFrame } from '../../../core/pixels'
import { useEditor } from '../store'
import { IconButton, PixelPreview } from './common'
import { ReferencePanel } from './ReferencePanel'

export function AuxiliaryPanel() {
  const s = useEditor(), pixels = useMemo(() => compositeFrame(s.doc, s.frameId), [s.doc, s.frameId])
  if (!s.auxiliary) return null
  return <aside className="auxiliary-panel" aria-label={t(s.auxiliary === 'reference' ? '参考' : '预览')}>
    <div className="auxiliary-heading"><h2>{t(s.auxiliary === 'reference' ? '参考' : '预览')}</h2><IconButton icon={X} label={t('收起面板')} onClick={() => s.set({ auxiliary: null })} /></div>
    <div className="auxiliary-body">
      {s.auxiliary === 'reference' ? <ReferencePanel key={s.activeSessionId} /> : <>
        <div className="preview-toolbar"><span>{t("帧 ")}{s.doc.frames.findIndex(f => f.id === s.frameId) + 1}</span><select aria-label={t("预览倍率")} value={s.previewScale} onChange={e => s.set({ previewScale: +e.target.value })}><option value={1}>{t("1× 原始尺寸")}</option><option value={2}>2×</option><option value={4}>4×</option></select></div>
        <div className="preview-stage"><PixelPreview pixels={pixels} width={s.doc.width} height={s.doc.height} scale={s.previewScale} /></div>
      </>}
    </div>
  </aside>
}
