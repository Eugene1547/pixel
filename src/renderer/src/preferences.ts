import { create } from 'zustand'
import { DEFAULT_PREFERENCES, setLocale, validPreferences, type Preferences } from '../../shared/i18n'
import { useEditor } from './store'

const key = 'pixel-workshop.preferences'
function readLocal(): Preferences {
  try { const value: unknown = JSON.parse(localStorage.getItem(key) ?? 'null'); if (validPreferences(value)) return value } catch {}
  return { ...DEFAULT_PREFERENCES }
}
function apply(value: Preferences): void {
  setLocale(value.locale)
  document.documentElement.dataset.theme = value.theme
  document.documentElement.lang = value.locale === 'en' ? 'en' : 'zh-CN'
  try { localStorage.setItem(key, JSON.stringify(value)) } catch {}
}
const initial = readLocal()
apply(initial)

interface PreferencesState extends Preferences {
  change: (value: Partial<Preferences>) => void
}
let pending = Promise.resolve()
export const usePreferences = create<PreferencesState>((set, get) => ({
  ...initial,
  change: value => {
    const next = { theme: get().theme, locale: get().locale, ...value }
    if (!validPreferences(next)) return
    apply(next); set(next)
    // Apply immediately, serialize disk writes so rapid clicks cannot persist
    // an older value after a newer one.
    if (window.desktop) pending = pending.then(() => window.desktop!.setPreferences(next)).catch(error => {
      useEditor.getState().notify(`偏好设置保存失败：${String(error)}`, 'error')
    })
  }
}))
export async function initializePreferences(): Promise<void> {
  if (!window.desktop) return
  try {
    const value = await window.desktop.getPreferences()
    if (validPreferences(value)) { apply(value); usePreferences.setState(value) }
  } catch (error) {
    useEditor.getState().notify(`偏好设置读取失败：${String(error)}`, 'error')
  }
}
