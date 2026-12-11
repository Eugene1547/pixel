import { ChevronRight } from 'lucide-react'
import { t } from '../../../shared/i18n'
import { usePreferences } from '../preferences'
import { Modal, NumberField, Toggle } from './common'

export function PreferencesDialog({ onClose }: { onClose: () => void }) {
  const p = usePreferences()
  return <Modal title={t('偏好设置')} onClose={onClose} focusStart>
    <div className="preferences-dialog">
      <section aria-labelledby="preferences-interface">
        <h3 id="preferences-interface">{t('界面')}</h3>
        <div className="preference-row">
          <span id="preferences-theme">{t('界面主题')}</span>
          <div className="preference-segments" role="group" aria-labelledby="preferences-theme">
            <button aria-pressed={p.theme === 'dark'} onClick={() => p.change({ theme: 'dark' })}>{t('深色')}</button>
            <button aria-pressed={p.theme === 'light'} onClick={() => p.change({ theme: 'light' })}>{t('浅色')}</button>
          </div>
        </div>
        <div className="preference-row">
          <span id="preferences-language">{t('界面语言')}</span>
          <div className="preference-segments" role="group" aria-labelledby="preferences-language">
            <button aria-pressed={p.locale === 'zh-CN'} onClick={() => p.change({ locale: 'zh-CN' })}>中文</button>
            <button aria-pressed={p.locale === 'en'} onClick={() => p.change({ locale: 'en' })}>English</button>
          </div>
        </div>
      </section>
      <details>
        <summary><ChevronRight size={14} aria-hidden="true" />{t('绘制默认')}</summary>
        <div className="preference-section">
          <Toggle checked={p.perfect} onChange={perfect => p.change({ perfect })}>Pixel-perfect</Toggle>
          <label className="preference-row"><span>{t('取色范围')}</span>
            <select value={p.sampleLayer ? 'layer' : 'merged'} onChange={e => p.change({ sampleLayer: e.target.value === 'layer' })}>
              <option value="merged">{t('合成图像')}</option><option value="layer">{t('当前图层')}</option>
            </select>
          </label>
        </div>
      </details>
      <details>
        <summary><ChevronRight size={14} aria-hidden="true" />{t('动画默认')}</summary>
        <div className="preference-section">
          <div className="field-row">
            <NumberField label={t('前帧数量')} min={0} max={5} value={p.onionBefore} onChange={value => p.change({ onionBefore: Math.round(value) })} />
            <NumberField label={t('后帧数量')} min={0} max={5} value={p.onionAfter} onChange={value => p.change({ onionAfter: Math.round(value) })} />
          </div>
          <div className="preference-row">
            <span id="preferences-onion-opacity">{t('洋葱皮透明度')}</span>
            <div className="preference-opacity">
              <input type="range" aria-labelledby="preferences-onion-opacity" min={5} max={80} step={5} value={Math.round(p.onionOpacity * 100)} onChange={e => p.change({ onionOpacity: +e.target.value / 100 })} />
              <input type="number" aria-label={t('洋葱皮透明度数值')} min={5} max={80} value={Math.round(p.onionOpacity * 100)} onChange={e => {
                if (e.target.value !== '') p.change({ onionOpacity: Math.max(5, Math.min(80, Math.round(+e.target.value))) / 100 })
              }} /><span>%</span>
            </div>
          </div>
          <Toggle checked={p.onionTint} onChange={onionTint => p.change({ onionTint })}>{t('前帧暖红 · 后帧浅蓝')}</Toggle>
        </div>
      </details>
    </div>
  </Modal>
}
