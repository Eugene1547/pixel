import { create } from 'zustand'
import { DEFAULT_PREFERENCES, normalizePreferences, setLocale, t, validPreferences, type Preferences } from '../../shared/i18n'
import { editorPreferenceKeys, useEditor, type EditorPreferences } from './store'

const key = 'pixel-workshop.preferences'
function readLocal(): Preferences {
  try { const value = normalizePreferences(JSON.parse(localStorage.getItem(key) ?? 'null')); if (value) return value } catch {}
  return { ...DEFAULT_PREFERENCES }
}
function apply(value: Preferences, changed: Partial<Preferences>): void {
  setLocale(value.locale)
  document.documentElement.dataset.theme = value.theme
  document.documentElement.lang = value.locale === 'en' ? 'en' : 'zh-CN'
  const defaults = Object.fromEntries(editorPreferenceKeys.filter(key => key in changed).map(key => [key, value[key]])) as Partial<EditorPreferences>
  if (Object.keys(defaults).length) useEditor.getState().applyPreferenceDefaults(defaults)
  try { localStorage.setItem(key, JSON.stringify(value)) } catch {
    if (!window.desktop) useEditor.getState().notify(t('浏览器偏好设置保存失败，请检查存储空间。'), 'error')
  }
}
const initial = readLocal()
apply(initial, initial)

interface PreferencesState extends Preferences {
  change: (value: Partial<Preferences>) => void
}
let pending = Promise.resolve()
export const usePreferences = create<PreferencesState>((set, get) => ({
  ...initial,
  change: value => {
    const current = get()
    const next = { ...Object.fromEntries(Object.keys(DEFAULT_PREFERENCES).map(key => [key, current[key as keyof Preferences]])), ...value }
    if (!validPreferences(next)) { useEditor.getState().notify(t('偏好设置无效，请检查数值范围。'), 'error'); return }
    const changed = Object.fromEntries(Object.keys(DEFAULT_PREFERENCES).filter(key => next[key as keyof Preferences] !== current[key as keyof Preferences]).map(key => [key, next[key as keyof Preferences]]))
    if (!Object.keys(changed).length) return
    apply(next, changed); set(next)
    // Apply immediately, serialize disk writes so rapid clicks cannot persist
    // an older value after a newer one.
    if (window.desktop) pending = pending.then(() => window.desktop!.setPreferences(next)).catch(error => {
      useEditor.getState().notify(t('偏好设置保存失败：{0}', [String(error)]), 'error')
    })
  }
}))
export async function initializePreferences(): Promise<void> {
  if (!window.desktop) return
  try {
    const value = normalizePreferences(await window.desktop.getPreferences())
    if (!value) throw new Error(t('偏好设置无效，请检查数值范围。'))
    apply(value, value); usePreferences.setState(value)
  } catch (error) {
    useEditor.getState().notify(t('偏好设置读取失败：{0}', [String(error)]), 'error')
  }
}
