import { describe, expect, it } from 'vitest'
import { shortcutHint } from '../../src/shared/shortcuts'
import { setLocale, t } from '../../src/shared/i18n'

describe('platform shortcut hints', () => {
  it('uses Ctrl on Windows for buttons, help, timeline and export hints in both languages', () => {
    for (const locale of ['zh-CN', 'en'] as const) {
      setLocale(locale)
      expect(shortcutHint(t('重做 · ⌘⇧Z'), 'win32')).toBe(locale === 'en' ? 'Redo · Ctrl+Shift+Z' : '重做 · Ctrl+Shift+Z')
      expect(shortcutHint(t('保存项目 · ⌘S'), 'win32')).toContain('Ctrl+S')
      expect(shortcutHint(t('⌘ + 滚轮 / 0'), 'win32')).toContain('Ctrl +')
      expect(shortcutHint(t('Shift 连选 · ⌘ 多选 · 拖动排序'), 'win32')).toContain('Ctrl')
      expect(shortcutHint(t('⌘⇧E 再次导出到同一目录'), 'win32')).toContain('Ctrl+Shift+E')
    }
    setLocale('zh-CN')
  })
  it('keeps Mac notation and unmodified tool keys', () => {
    expect(shortcutHint('⌘Z / ⌘⇧Z', 'darwin')).toBe('⌘Z / ⌘⇧Z')
    expect(shortcutHint('L / R / O / Space', 'win32')).toBe('L / R / O / Space')
  })
})
