export function desktopPlatform(): string {
  if (typeof window !== 'undefined') {
    return window.desktop?.platform ?? (/Mac|iPhone|iPad/.test(navigator.platform) ? 'darwin' : 'win32')
  }
  return typeof process !== 'undefined' ? process.platform : 'win32'
}

/** Keep the compact Mac notation; spell out modifiers on Windows/Linux. */
export function shortcutHint(text: string, platform = desktopPlatform()): string {
  if (platform === 'darwin') return text
  return text.replace(/⌘⇧(?=[A-Z])/g, 'Ctrl+Shift+').replace(/⌘(?=[A-Z,])/g, 'Ctrl+').replace(/⌘/g, 'Ctrl')
}

export function foregroundFillHint(platform = desktopPlatform()): string {
  return platform === 'darwin' ? '⌥ Delete' : 'Alt+Backspace'
}
