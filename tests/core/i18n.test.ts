import { afterEach, describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, errorText, normalizePreferences, setLocale, t, validPreferences } from '../../src/shared/i18n'
import { addLayer, createDocument } from '../../src/core/document'

afterEach(() => setLocale('zh-CN'))
describe('interface translations and preferences', () => {
  it('interpolates in each language and preserves user-entered names', () => {
    const name = '我的 walk 雪人 🎨'
    expect(t('动作 {0} 的帧时长无效。', [name])).toBe(`动作 ${name} 的帧时长无效。`)
    setLocale('en')
    expect(t('动作 {0} 的帧时长无效。', [name])).toBe(`Clip ${name} has an invalid frame duration.`)
    expect(t(' 浅色 ')).toBe(' Light ')
    expect(t('未知文本')).toBe('未知文本')
    expect(t('{0} 帧', [1])).toBe('Frames: 1')
  })
  it('translates complete worker errors and nested native errors', () => {
    setLocale('en')
    expect(errorText(new Error('项目缺少像素内容 cel-42。'))).toBe('The project is missing pixel content cel-42.')
    expect(errorText('动作 画笔 的帧时长无效。')).toBe('Clip 画笔 has an invalid frame duration.')
    expect(errorText('素材导出失败：Error: 动作 walk 的帧时长无效。')).toBe('Asset export failed: Error: Clip walk has an invalid frame duration.')
  })
  it('uses locale for new default names while retaining existing names', () => {
    const zh = createDocument()
    setLocale('en')
    const en = createDocument()
    expect(en.name).toBe('Untitled'); expect(en.layers[0].name).toBe('Layer 1')
    addLayer(en); expect(en.layers[1].name).toBe('Layer 2')
    expect(zh.name).toBe('未命名素材'); expect(zh.layers[0].name).toBe('图层 1')
    expect(createDocument(32, 32, '画笔').name).toBe('画笔')
  })
  it('accepts only supported complete preference values', () => {
    expect(validPreferences({ ...DEFAULT_PREFERENCES, theme: 'light', locale: 'en' })).toBe(true)
    expect(normalizePreferences({ theme: 'light', locale: 'en' })).toEqual({ ...DEFAULT_PREFERENCES, theme: 'light', locale: 'en' })
    for (const value of [null, [], {}, { theme: 'dark' }, { theme: 'system', locale: 'zh-CN' }, { theme: 'light', locale: 'fr' }]) expect(validPreferences(value)).toBe(false)
  })
})
