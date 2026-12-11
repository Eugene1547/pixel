---
name: "Desktop pixel editor"
description: "A lightweight, precise desktop editor with paired dark/light surfaces, muted-blue states, and Chinese/English controls."
colors:
  # Unprefixed entries are :root defaults; light-* entries are the same
  # variables under :root[data-theme="light"], not new runtime variable names.
  shell: "#292b2f"
  workspace: "#1e2023"
  panel: "#303236"
  panel-deep: "#24262a"
  border: "#484b50"
  text: "#e2e3e5"
  muted: "#aaadb3"
  gold: "#90aabb"
  gold-text: "#172128"
  blue: "#a2c2d7"
  selected: "#46535e"
  danger: "#f1aaa3"
  hover: "#3e4146"
  pressed: "#4a4e55"
  checker-base: "#393c40"
  checker-raised: "#42454a"
  edge: "#191a1d"
  scrollbar: "#60646c"
  scrollbar-hover: "#787d86"
  canvas-edge: "#777b83"
  primary-hover: "#aac1d0"
  export-bg: "#3e4248"
  export-border: "#5b6068"
  export-hover: "#4a5058"
  export-hover-border: "#727a86"
  active-text: "#eaf1f6"
  rail-active: "#4a5058"
  rail-active-border: "#78828f"
  swatch-border: "#ffffff12"
  row-border: "#383b40"
  selected-text: "#d5dfe6"
  frame-active-bg: "#536d80"
  frame-active-text: "#f1f5f8"
  field-text: "#c6c9ce"
  help-text: "#c7d7bf"
  floating-border: "#737b86"
  menu-border: "#626770"
  modal-border: "#686d76"
  toast-bg: "#393e45"
  toast-border: "#727b86"
  error-bg: "#493539"
  error-border: "#906363"
  canvas-grid: "rgba(24,26,29,.3)"
  canvas-mark: "#eaf1f6"
  light-shell: "#e9eaec"
  light-workspace: "#d9dcdf"
  light-panel: "#f5f5f6"
  light-panel-deep: "#ffffff"
  light-border: "#b8bdc4"
  light-text: "#252a31"
  light-muted: "#555c65"
  light-gold: "#3f637c"
  light-gold-text: "#ffffff"
  light-blue: "#355f7a"
  light-selected: "#d2dce3"
  light-danger: "#9e3832"
  light-hover: "#dfe2e6"
  light-pressed: "#d0d5db"
  light-checker-base: "#f3f4f5"
  light-checker-raised: "#e0e3e6"
  light-edge: "#b4bac2"
  light-scrollbar: "#969ea8"
  light-scrollbar-hover: "#747e8a"
  light-canvas-edge: "#7a8591"
  light-primary-hover: "#31536a"
  light-export-bg: "#dce1e6"
  light-export-border: "#a4aeb9"
  light-export-hover: "#cbd4dd"
  light-export-hover-border: "#8494a3"
  light-active-text: "#182b37"
  light-rail-active: "#d2dce3"
  light-rail-active-border: "#879aa9"
  light-swatch-border: "#00000020"
  light-row-border: "#d7dbe0"
  light-selected-text: "#263d4d"
  light-frame-active-bg: "#45677f"
  light-frame-active-text: "#ffffff"
  light-field-text: "#414953"
  light-help-text: "#3f5e38"
  light-floating-border: "#8796a4"
  light-menu-border: "#a1aab4"
  light-modal-border: "#9ea8b3"
  light-toast-bg: "#f5f5f6"
  light-toast-border: "#969fa9"
  light-error-bg: "#faeceb"
  light-error-border: "#c4857e"
  light-canvas-grid: "rgba(39,47,57,.2)"
  light-canvas-mark: "#243a4a"
  # Shared source literals, not theme overrides.
  transparent: "transparent"
  color-well-border: "#969ca5"
  preview-light: "#e5e5e5"
  preview-dark: "#16181b"
  scrim: "#0008"
typography:
  body:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "12px"
  action:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "12px"
    fontWeight: 600
  menu:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "12px"
    fontWeight: 500
  export-action:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "12px"
    fontWeight: 500
  title:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "11px"
    fontWeight: 600
  headline:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "16px"
    fontWeight: 600
  label:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "11px"
  tooltip:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "11px"
    lineHeight: 1.5
  helper:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "11px"
    lineHeight: 1.6
  export-help:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "11px"
    lineHeight: 1.8
  metadata:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "10px"
  frame-number:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "11px"
  timing:
    fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    fontSize: "10px"
rounded:
  square: "0"
  small: "2px"
  control: "3px"
  menu: "4px"
  dialog: "5px"
  dot: "50%"
spacing:
  unit: "1px"
  tight: "2px"
  inset: "3px"
  compact: "4px"
  control-gap: "5px"
  control: "6px"
  inline: "7px"
  small: "8px"
  row: "10px"
  group: "12px"
  field: "14px"
  section: "16px"
  heading: "18px"
  dialog: "20px"
  compact-scrim: "22px"
  task: "24px"
  scrim: "28px"
components:
  button-primary:
    backgroundColor: "{colors.gold}"
    textColor: "{colors.gold-text}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "3px 8px"
  button-primary-hover:
    backgroundColor: "{colors.primary-hover}"
  light-button-primary:
    backgroundColor: "{colors.light-gold}"
    textColor: "{colors.light-gold-text}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "3px 8px"
  light-button-primary-hover:
    backgroundColor: "{colors.light-primary-hover}"
  button-export:
    backgroundColor: "{colors.export-bg}"
    textColor: "{colors.text}"
    typography: "{typography.export-action}"
    rounded: "{rounded.control}"
    padding: "3px 10px"
  button-export-hover:
    backgroundColor: "{colors.export-hover}"
  light-button-export:
    backgroundColor: "{colors.light-export-bg}"
    textColor: "{colors.light-text}"
    typography: "{typography.export-action}"
    rounded: "{rounded.control}"
    padding: "3px 10px"
  light-button-export-hover:
    backgroundColor: "{colors.light-export-hover}"
  button-ghost:
    backgroundColor: "{colors.transparent}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "3px 8px"
  button-ghost-hover:
    backgroundColor: "{colors.hover}"
  button-ghost-active:
    backgroundColor: "{colors.pressed}"
  light-button-ghost:
    backgroundColor: "{colors.transparent}"
    textColor: "{colors.light-text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "3px 8px"
  light-button-ghost-hover:
    backgroundColor: "{colors.light-hover}"
  light-button-ghost-active:
    backgroundColor: "{colors.light-pressed}"
  button-icon:
    rounded: "{rounded.control}"
    padding: "0"
    width: "26px"
    height: "26px"
  button-icon-selected:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.active-text}"
  light-button-icon-selected:
    backgroundColor: "{colors.light-selected}"
    textColor: "{colors.light-active-text}"
  button-tool:
    backgroundColor: "{colors.transparent}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
    padding: "0"
    width: "32px"
    height: "32px"
  button-tool-selected:
    backgroundColor: "{colors.rail-active}"
    textColor: "{colors.active-text}"
    rounded: "{rounded.control}"
    padding: "0"
    width: "32px"
    height: "32px"
  light-button-tool-selected:
    backgroundColor: "{colors.light-rail-active}"
    textColor: "{colors.light-active-text}"
    rounded: "{rounded.control}"
    padding: "0"
    width: "32px"
    height: "32px"
  text-field:
    backgroundColor: "{colors.panel-deep}"
    textColor: "{colors.text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "3px 6px"
  light-text-field:
    backgroundColor: "{colors.light-panel-deep}"
    textColor: "{colors.light-text}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "3px 6px"
  theme-control:
    backgroundColor: "{colors.transparent}"
    textColor: "{colors.text}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "2px 5px"
    height: "26px"
  light-theme-control:
    backgroundColor: "{colors.transparent}"
    textColor: "{colors.light-text}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "2px 5px"
    height: "26px"
  language-control:
    backgroundColor: "{colors.transparent}"
    textColor: "{colors.text}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "2px 5px"
    height: "26px"
  light-language-control:
    backgroundColor: "{colors.transparent}"
    textColor: "{colors.light-text}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "2px 5px"
    height: "26px"
  wand-mode:
    backgroundColor: "{colors.transparent}"
    textColor: "{colors.text}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "3px 8px"
  wand-mode-selected:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.text}"
  light-wand-mode:
    backgroundColor: "{colors.transparent}"
    textColor: "{colors.light-text}"
    typography: "{typography.label}"
    rounded: "{rounded.control}"
    padding: "3px 8px"
  light-wand-mode-selected:
    backgroundColor: "{colors.light-selected}"
    textColor: "{colors.light-text}"
  tooltip:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    typography: "{typography.tooltip}"
    rounded: "{rounded.control}"
    padding: "5px 8px"
  light-tooltip:
    backgroundColor: "{colors.light-panel}"
    textColor: "{colors.light-text}"
    typography: "{typography.tooltip}"
    rounded: "{rounded.control}"
    padding: "5px 8px"
  color-area:
    rounded: "{rounded.small}"
    height: "104px"
  hue-slider:
    rounded: "{rounded.small}"
    padding: "0"
    width: "100%"
    height: "12px"
  export-file-tag:
    textColor: "{colors.field-text}"
    typography: "{typography.label}"
    rounded: "{rounded.small}"
    padding: "3px 6px"
  light-export-file-tag:
    textColor: "{colors.light-field-text}"
    typography: "{typography.label}"
    rounded: "{rounded.small}"
    padding: "3px 6px"
  dialog:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.dialog}"
    padding: "20px"
    width: "450px"
  light-dialog:
    backgroundColor: "{colors.light-panel}"
    textColor: "{colors.light-text}"
    rounded: "{rounded.dialog}"
    padding: "20px"
    width: "450px"
  frame-tile:
    backgroundColor: "{colors.panel-deep}"
    textColor: "{colors.text}"
    rounded: "{rounded.square}"
    padding: "0"
    width: "56px"
    height: "64px"
  frame-tile-selected:
    backgroundColor: "{colors.selected}"
  light-frame-tile:
    backgroundColor: "{colors.light-panel-deep}"
    textColor: "{colors.light-text}"
    rounded: "{rounded.square}"
    padding: "0"
    width: "56px"
    height: "64px"
  light-frame-tile-selected:
    backgroundColor: "{colors.light-selected}"
  cel:
    backgroundColor: "{colors.panel-deep}"
    textColor: "{colors.muted}"
    typography: "{typography.timing}"
    rounded: "{rounded.square}"
    padding: "1px 3px"
    width: "56px"
    height: "26px"
  cel-selected-column:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.selected-text}"
  cel-active:
    textColor: "{colors.active-text}"
  light-cel:
    backgroundColor: "{colors.light-panel-deep}"
    textColor: "{colors.light-muted}"
    typography: "{typography.timing}"
    rounded: "{rounded.square}"
    padding: "1px 3px"
    width: "56px"
    height: "26px"
  light-cel-selected-column:
    backgroundColor: "{colors.light-selected}"
    textColor: "{colors.light-selected-text}"
  light-cel-active:
    textColor: "{colors.light-active-text}"
  task-card:
    backgroundColor: "{colors.panel}"
    textColor: "{colors.text}"
    rounded: "{rounded.dialog}"
    padding: "24px 28px"
  light-task-card:
    backgroundColor: "{colors.light-panel}"
    textColor: "{colors.light-text}"
    rounded: "{rounded.dialog}"
    padding: "24px 28px"
  toast:
    backgroundColor: "{colors.toast-bg}"
    textColor: "{colors.text}"
    rounded: "{rounded.menu}"
    padding: "8px 10px 8px 14px"
  toast-error:
    backgroundColor: "{colors.error-bg}"
  light-toast:
    backgroundColor: "{colors.light-toast-bg}"
    textColor: "{colors.light-text}"
    rounded: "{rounded.menu}"
    padding: "8px 10px 8px 14px"
  light-toast-error:
    backgroundColor: "{colors.light-error-bg}"
---

# Design System: Desktop pixel editor

## Overview

**Creative North Star: "Conventional desktop pixel editor"**

The confirmed direction remains "常规深色编辑器": a lightweight, precisely aligned desktop pixel editor with immediate interaction. Flat charcoal-gray surfaces, system UI fonts, explicit borders, and restrained muted-blue states let the artwork remain the focus. The added light appearance uses the same geometry and density with pale neutral surfaces and darker blue state signals; it extends the established identity rather than replacing it.

The implementation is code-led. Its working application name is "像素工坊" in Chinese and "Pixel Workshop" in English. Theme and interface language are independent, persisted preferences available from the application menu's Preferences dialog. Chinese/English chrome does not translate user-entered asset, layer, or clip names. No generated shipping imagery is introduced by this system or this documentation pass.

**Key Characteristics:**
- System UI typography with compact Chinese and English operational labels.
- Paired dark/light neutral chrome with unchanged docked geometry and density.
- Theme-aware muted-blue selection, focus, current-frame, and progress signals.
- Simultaneously readable palette and layers, with preview collapsed by default.
- Square continuous cel grids, pixelated previews, and tabular timing.
- Direct, persisted current-state Moon/Sun and 中/EN click toggles without duplicate labels or a locale dropdown.
- Resident HSV color editing above the palette, synchronized with foreground HEX and alpha.
- Inline magic-wand modes and tolerance, native workspace Tab focus, and shared delayed icon-control help.

Frontmatter owns normative primitives and compact component tokens. [.impeccable/design.json](.impeccable/design.json) is a schemaVersion 2 extension with metadata, shadows, motion, breakpoints, narrative, and ten self-contained source-component specimens. Its synthesized eight-step tonal ramps are non-normative panel illustrations, not additional runtime colors. State CSS uses the active source variables, not fixed dark literals.

Shipped authority is [release/mac-arm64/像素工坊.app](release/mac-arm64/像素工坊.app/); its main renderer CSS and JavaScript match [out/renderer](out/renderer/) byte-for-byte. Corresponding source authority: [styles.css](src/renderer/src/styles.css), [App.tsx](src/renderer/src/App.tsx), [ColorPicker.tsx](src/renderer/src/components/ColorPicker.tsx), [common.tsx](src/renderer/src/components/common.tsx), [Panels.tsx](src/renderer/src/components/Panels.tsx), [CanvasView.tsx](src/renderer/src/components/CanvasView.tsx), [preferences.ts](src/renderer/src/preferences.ts), and [main/index.ts](src/main/index.ts). [Dialogs.tsx](src/renderer/src/components/Dialogs.tsx), [store.ts](src/renderer/src/store.ts), [i18n.ts](src/shared/i18n.ts), [selection.ts](src/core/selection.ts), [services.ts](src/renderer/src/services.ts), [godot-import.ts](src/core/godot-import.ts), and [godot-files.ts](src/main/godot-files.ts) support documented behavior. [PRODUCT.md](PRODUCT.md) supplies durable product constraints; the [surface brief](.impeccable/surfaces/src-renderer-src-app-tsx.md) records the approved compact controls, keyboard/wand extension, resident picker, and bounded Godot opening workflow. PRODUCT.md's Chinese/dark operating description is the historical baseline, not a reason to omit the implemented English/light modes; it is not rewritten here.

Current render evidence is in [.impeccable/review/keyboard-wand](.impeccable/review/keyboard-wand/), supplied as captures from the actual packaged app. This pass visually sampled [dark Chinese](.impeccable/review/keyboard-wand/dark-zh-CN-1360.png), [minimum light English wand](.impeccable/review/keyboard-wand/wand-light-en-1024.png), and [Alpha tooltip](.impeccable/review/keyboard-wand/tooltip-alpha-1360.png) against source. They show icon-only theme/current locale buttons, a selected contour including a hole, inline wand controls, and concise Alpha help; screenshots do not establish delay, keyboard handling, or editing correctness. The (1024px) sample is (2048 by 1360) raster pixels. Native startup dimensions come from main-process source, not capture filenames. The existing [packaged log](.test-data/keyboard-wand-packaged.log) records 17 checks passed; the [unit log](.test-data/keyboard-wand-unit.log) records 31 passed. Those are inherited results, not runs performed here. This is a scoped source-led REFRESH with static artifact/schema reconciliation, not an audit, browser run, new screenshot, detector, or application-workflow rerun.

Source exceptions, not reusable canon: the slicing-grid overlay still has a one-off warm-gold stroke, and the task spinner lacks reduced-motion suppression. Neither is repaired here. Artwork palette colors, onion-skin tints, and screenshot test inputs are not chrome tokens.

The ordinary cursor/Windows extension adds only reusable tool feedback and platform-native conventions. Its source authority also includes [tool-cursors.ts](src/renderer/src/tool-cursors.ts), [shortcuts.ts](src/shared/shortcuts.ts), [preload/index.ts](src/preload/index.ts), and the `DesktopAPI` declaration in [types.ts](src/shared/types.ts). The neutral editor world, frontmatter, paired colors, tonal ramps, and ten specimens remain unchanged. Windows native runtime has not been tested; simulated renderer captures and cursor previews do not establish native window or pointer behavior.

The ordinary image-import extension is a scoped prose refresh, not a new visual world or token extraction. Its behavior is grounded in `ImageImportDialog` in [Dialogs.tsx](src/renderer/src/components/Dialogs.tsx), image selection/drop in [App.tsx](src/renderer/src/App.tsx), [image-import.ts](src/core/image-import.ts), `importLayer` in [store.ts](src/renderer/src/store.ts), and the shared modal/import rules in [styles.css](src/renderer/src/styles.css). The correction follow-up reads the local range-margin and inset-focus rules without re-auditing import behavior. Supplied final `/tmp/pixel-import-parity.json`, `/tmp/pixel-import-zips.json`, and `/tmp/pixel-import-installer.json` record matching packaged payloads and passing archive integrity, not native Windows runtime evidence. The supplied final Mac packaged workflow log records (23/23) passed; the capture inventory lists (18) stable images. This follow-up visually inspects only [light English conversion](.impeccable/review/image-import/light-en-1024-convert.png) and [dark Chinese conversion](.impeccable/review/image-import/dark-zh-CN-1360-convert.png): the range focus outline is complete and inset, no horizontal scrollbar is visible, and vertical body scrolling remains available. Supplied before/after bounds record client/scroll widths (838/840px) becoming (838/838px). These are scoped source, render, and supplied runtime/package evidence, not exact RGBA, undo, asynchronous, or whole-UI validation by this pass. Review scoring and verdicts belong to separate review records. The frontmatter and entire schemaVersion 2 sidecar remain unchanged; [documenter.md](.impeccable/review/image-import/documenter.md) records the evidence and limits.

## Colors

The palette pairs neutral charcoal and pale gray with low-saturation blue operational state. Unprefixed frontmatter colors match `:root`; every `light-X` matches `--X` in `:root[data-theme="light"]`. Identical values can retain separate entries when they are independently overridden semantic variables. There is no `themes` token group and no runtime `--light-X` variable.

Source still defines 44 paired semantic variables, or 88 theme values, plus the five existing shared frontmatter literals. The resident picker adds no semantic brand colors: its hue spectrum (`#f00`, `#ff0`, `#0f0`, `#0ff`, `#00f`, `#f0f`, returning to red), black/white saturation-value planes, hue-dependent `hsl()` background, and white/dark marker outlines are functional color-model values. They remain in component CSS and do not expand the theme palette.

### Primary
- **Action Blue** (`gold` / `light-gold`), **Action Ink** (`gold-text` / `light-gold-text`), and **Action Hover** (`primary-hover` / `light-primary-hover`): Filled modal commits, floating-selection confirmation, dirty indicator, and task spinner. `--gold` is a legacy blue name, not permission to restore gold chrome.
- **Focus Blue** (`blue` / `light-blue`): Keyboard outlines, field borders/caret, checkbox/range accents, current-frame/active-cel borders, progress fill, and normal-notice icons.
- **Selection Fill** (`selected` / `light-selected`) and **Active Ink** (`active-text` / `light-active-text`): Generic selected controls and active cels. Browser text selection uses this same pair.
- **Selected Ink** (`selected-text` / `light-selected-text`): Selected frame headers/durations, selected-column cels, and selected-layer Alpha controls.
- **Current Frame Band/Ink** (`frame-active-bg` / `light-frame-active-bg`, `frame-active-text` / `light-frame-active-text`): The current header's numbered band. When selected and current coincide, the later equal-specificity current-header rule wins; selected durations keep Selected Ink.

### Neutral
- **Window, Workspace, Panel, Inset** (`shell`, `workspace`, `panel`, `panel-deep`, each paired with `light-*`): Chrome, drawing recess, docked/temporary surfaces, and fields/cels. Light fields use the light inset, not a hard-coded dark surface.
- **Structure and Text** (`border`, `edge`, `text`, `muted`, `field-text`, each paired): General outlines, major chrome boundaries, primary text, supporting text, and dialog/export labels.
- **Hover and Pressed** (`hover`, `pressed`, each paired): Immediate generic button feedback. `transparent` is shared ghost-control rest.
- **Neutral Export** (`export-bg`, `export-border`, `export-hover`, `export-hover-border`, each paired): The top-right export action stays neutral in both appearances, including hover. **Selected Tool** (`rail-active`, `rail-active-border`, each paired) uses Active Ink, not a separate removed tool-ink literal.
- **Transparency and Canvas Marks** (`checker-base`, `checker-raised`, `canvas-edge`, `canvas-grid`, `canvas-mark`, each paired): Checker, boundary, pixel grid, and selection/brush outlines. Canvas 2D reads computed root variables and redraws on theme change; the appearance does not rewrite artwork pixels.
- **Local Boundaries** (`swatch-border`, `row-border`, `floating-border`, `menu-border`, `modal-border`, each paired): Palette, layer, floating-action, menu, and modal outlines.
- **Notice and Scroll** (`toast-bg`, `toast-border`, `scrollbar`, `scrollbar-hover`, each paired): Feedback and compact scroll affordances; task cards also use the notice border.
- **Shared Literals** (`color-well-border`, `preview-light`, `preview-dark`, `scrim`): Native color-well edge, explicitly chosen conversion-preview backgrounds, and modal/task scrim. Preview Light/Dark are independent of the interface theme.

### Semantic Feedback
- **Error** (`danger`, `error-bg`, `error-border`, each paired): Destructive/error text and persistent error notices.
- **Export Guidance** (`help-text` / `light-help-text`): The existing green Godot-export note, not a second action accent.

**The Theme Pairing Rule.** Resolve theme-dependent chrome through the active source variable; use its light-* frontmatter entry to document the override, never as a new runtime variable or a separate visual identity.

**The State Separation Rule.** Use shared muted-blue column selection and a complete focus-blue current-frame/active-cel border; keep export neutral and distinguish errors with the existing red treatments in both appearances.

## Typography

**UI Font:** The system stack in frontmatter, inherited by controls and keyboard hints. No custom font, display face, or separate monospaced family is shipped. Chinese and English use the same stack, sizes, and weights.

**Character:** Compact desktop text with semibold headings and regular operational labels. Numeric alignment comes from `font-variant-numeric: tabular-nums`, not a new font.

### Hierarchy
- **Headline** (`headline`): Modal headings (16px, weight 600).
- **Body / Action / Menu** (`body`, `action`, `menu`, `export-action`): Standard controls (12px); filled commits are weight 600, file-menu trigger and neutral export weight 500.
- **Title / Label** (`title`, `label`): Panel headings, property/field labels, wand modes, and compact locale button (11px); panel titles are weight 600. The theme button has no visible text. The animation-guide subheading is (12px, weight 600).
- **Tooltip** (`tooltip`): Shared delayed control help (11px, line height 1.5), separate from the longer panel helper rhythm.
- **Frame Number / Timing / Metadata** (`frame-number`, `timing`, `metadata`): Frame numbers (11px), millisecond durations/cel text/status (10px).
- **Helper / Export Help** (`helper`, `export-help`): Existing local line heights (1.6 and 1.8). Generic paragraphs use (1.7), notices (1.5); there is no universal root line height.

English copy uses the implemented compact vocabulary, including "Export", "Timeline", and "Create clip", not literal expanded translations of Chinese labels. Moon/Sun alone show the current appearance; the delayed theme tooltip names the current state and destination. `中` / `EN` show the current locale without a language icon; the locale tooltip names the destination. Do not shrink the shared text scale to fit English. Paragraphs may wrap; toolbar labels remain single-line. No unimplemented universal line-length limit or locale-specific type scale is prescribed.

**The Numeric Alignment Rule.** Preserve tabular numerals for numeric inputs, frame numbers, durations, counts, dimensions, zoom, and coordinates; do not add a decorative pixel font.

## Layout

The workspace is a fixed-density desktop flex layout with a flexible center, docked rails, and localized scrolling. The renderer occupies (100dvh) with minimum width (960px). Electron starts at (1360 by 900px) and enforces minimum window dimensions (1024 by 680px); renderer minimum width does not redefine that native limit. These dimensions and compression rules are identical across themes and locales.

The implemented surface has a file bar (38px), property bar (34px), left tool rail (44px), right panel (232px), docked canvas-control row (30px), and bottom status row (24px). Palette and layers are simultaneous sections, not exclusive tabs. A resident saturation/value area (104px high) and hue strip (12px high) sit above the palette heading, with wrapper padding (10px 10px 0) and hue margins (9px 0 2px); they do not open a popover. Palette uses eight equal columns with gaps (2px) and square swatches (24px high). Layers use rows (30px), minimum section height (150px), and list scrolling above (300px); the side panel itself scrolls vertically when needed.

The macOS file bar reserves a native traffic-light spacer (70px); Windows and web use only the compact inset (4px), not Mac traffic-light clearance. Main-process source applies `hiddenInset` and traffic-light position (16px, 12px) only on macOS; Windows retains its native titlebar and window controls. Document title is flexible with `min-width: 50px`; its name truncates with ellipsis, while file actions and the preference group remain compact. Preferences have a left divider, inset (8px), gap (4px), and no shrinking. Theme and locale buttons share minimum width (28px), height (26px), and padding (2px 5px). Theme is icon-only; locale uses the shared label type and has no accompanying icon or select. Minimum width is not a fixed width and remains in the sidecar CSS, outside the frontmatter's width property. File-bar buttons remain outside the title-bar drag region.

**The Native Platform Rule.** Keep macOS traffic-light clearance and Windows native window controls platform-specific; show each platform's shortcut notation without removing the accepted Cmd/Ctrl aliases.

Magic-wand mode buttons, tolerance, and current-layer sampling stay inline in the existing property bar (34px). Mode buttons have minimum height (24px), gap (2px), and shared label type. Tolerance uses the existing property-number field (48px wide, minimum height 24px, padding 2px 5px); no extra panel or dock is introduced.

Preview is a native `details` element without `open`: collapsed initially, expandable by the user. Expanded stage height is (124px). The initial single-frame document has `timeline: false`; loading multiple frames, adding frames, creating a clip, or starting playback expands it. The collapsed timeline retains its heading (34px); expanded body is (184px high).

The animation table has a sticky label column (132px), frame columns (56px), header height (64px), cel rows (26px), and zero grid gap. Header thumbnails are (24px square), cel thumbnails (20px square). Shared fill and adjoining square borders preserve frame/layer context. This editor composition is recorded in the surface brief, not mandated for every future surface.

Spacing is compact and locally chosen, not a synthesized geometric scale. General buttons use padding (3px 8px), fields (3px 6px), property-number fields (2px 5px), modal footer actions (4px 12px), and modal shells (20px). Timeline duration field is (84px wide). Normal/wide modals are (450px)/(880px); conversion/export use `minmax(0,1fr) 260px` columns, a gap (20px), and a settings divider/inset (20px).

Image import inherits the wide (880px) dual-column modal, flexible preview column, settings sidebar (260px), column gap (20px), and existing neutral surfaces, system fonts, borders, and radii. Its mode buttons have minimum height (30px), padding (4px 12px), gap (4px), and bottom spacing (18px). The original-size preview stage is (340px high). The preview/settings body has `max-height: calc(100dvh - 240px)` and `overflow-y: auto`; the heading/close control, mode selector, and footer are siblings outside that scrolling body. Keep those actions accessible while scrolling the content, without shrinking type or collapsing the sidebar. The shared outer modal still retains its own maximum height and overflow; these controls are not globally fixed or sticky.

Within image-import body fields only, native ranges have zero margin (0px), so their full-width controls do not add browser-default horizontal margins. Input/select keyboard focus retains the shared Focus Blue outline (2px) with an inset offset (-2px), keeping the indicator within the field bounds. Preserve vertical body scrolling; neither overflow hiding nor clipping is a workaround for control or focus bounds. These local corrections do not change shared range or focus rules or add tokens.

At `max-width: 1150px`, property gaps compress to (8px), left inset to (52px), optional direct-child subtle help and timeline summary disappear, timeline/file gaps compress, frame-action padding becomes (4px), and document extension is hidden. The rail remains visible; preferences live in the application menu.

At `max-height: 740px`, preview becomes (100px high), timeline body (166px), backdrop padding (22px), modal maximum height `calc(100dvh - 44px)`, and conversion-mode stage (225px), reduced from its default (310px). The more specific original-size stage rule keeps its height (340px); the import body scrolls instead of inheriting that reduction. Default modal maximum height is `calc(100dvh - 56px)` with internal vertical scrolling. There is no mobile reflow breakpoint.

### Locale Length Handling
- Toolbar labels and toggles are nonwrapping. The compact width rule and the flexible title absorb the implemented English labels without changing density.
- User-entered names retain their text. Layer-name inputs flex with `min-width: 0`; timeline layer labels ellipsize in the sticky column. New-asset, layer, and clip name editors cap input at (80 characters); this is not a universal filename limit.
- Source filenames in conversion previews ellipsize. File-menu entries constrain overflow, and recent items expose the full path in `title`.
- Export-format tabs and output filename tags wrap as groups. Directory buttons explicitly allow normal whitespace and `overflow-wrap: anywhere`; their accompanying path text and notice messages also wrap anywhere.
- Help uses wrapped paragraphs above shortcut rows; key hints do not shrink. At minimum height, scroll the modal rather than compress its guide or change the type scale.

This is observed handling for the two implemented locales, not proof of arbitrary-language, long-filename, or every-tool-state coverage.

## Elevation & Depth

Docked chrome is flat: paired tonal surfaces and one-pixel borders establish structure. Zoom controls are a docked row without a pill or shadow. Temporary tooltips, floating selection actions, the file menu, dialogs, notices, and task cards receive shadows. Light mode preserves these shadow values; it is not a raised-card redesign.

### Shadow Vocabulary
- **Control Tooltip:** `0 3px 10px rgba(0,0,0,.22)`
- **Floating Selection:** `0 6px 20px #0006`
- **File Menu:** `0 10px 30px #0008`
- **Modal:** `0 18px 60px #0008`
- **Toast:** `0 8px 24px #0006`
- **Task Card:** `0 14px 50px #0005`

Z-order is menu shield (19), file menu (20), modal backdrop (50), toast (70), busy overlay (100), and control tooltip (1000). Modal and busy overlays share the scrim.

Modal entrance is `140ms cubic-bezier(.16,1,.3,1)`, changing `clip-path` from `inset(2% 0 0)` to `inset(0)`. Tooltips wait (500ms), then reveal opacity from (.75) to (1) over `90ms cubic-bezier(.16, 1, .3, 1)`; the ease-out reveal does not translate or scale. Reduced motion removes modal and tooltip animations, not the tooltip delay. The task spinner uses `1s linear infinite` rotation to (360deg); its missing reduced-motion suppression is a source gap, not a rule to inherit. No CSS transitions or animated selection dashes are declared. Functional sprite playback uses `requestAnimationFrame`.

**The Flat Chrome Rule.** Keep docked controls shadowless; reserve the observed shadows for temporary surfaces, and retain the flat canvas-control row in both appearances.

## Shapes

Square corners belong to palette swatches, frame headers, cel labels, and cels. Small corners (2px) belong to color wells, the saturation/value area and hue track, extracted-color tiles, filename tags, and scrollbar thumbs. Control corners (3px) belong to buttons, fields, compact preferences, tooltips, floating selection actions, and conversion captions. Menu/notice corners (4px), dialog/task corners (5px), and circular saved/dirty dots (50%) remain explicit exceptions.

Picker geometry is functional: the circular saturation/value marker is (9px square), with a white border (1px), dark outline (1px), and `translate(-50%, -50%)` positioning at saturation and inverse value. The hue thumb is (6px by 16px), transparent with a white border (2px), dark outline-shadow (1px), and intentional radius (1px). These contrast/position affordances do not add a general radius step, elevation token, or brand-color role.

Control borders are generally (1px). Keyboard focus is an outline (2px) with offset (2px); summaries use offset (-2px). Selected swatches use a text-color outline (2px), offset (1px), and raised local z-index. These are state signals, not elevation.

Common `IconButton` icons are inline Lucide strokes (16px, stroke width 1.7); contextual source icons range from (8px) to (23px). Theme Moon/Sun icons are (15px) with Lucide's default stroke width (2); locale has no language icon. Help uses the stroked `CircleHelp` icon, and the wand uses `WandSparkles`. The existing Alpha control retains its semantic `α` label, not a decorative glyph-icon vocabulary. No external icon image is required by the sidecar.

Canvas pixels are unsmoothed. Canvas boundaries use (1px) strokes; selection outlines use (1.5px) with dash pattern `[4, 4]`. Rectangular selections outline their bounds; masked selections outline actual pixel edges, including holes, rather than just the bounding box. Brush outlines use (1px). The pixel grid appears only at zoom (6 or above), with line width `1 / devicePixelRatio`. Theme changes affect checker and marks, not pixel dimensions or sampling.

## Components

### Buttons
Compact desktop actions with a clear hierarchy.

Ghost buttons are transparent with minimum height (26px), control corners, neutral hover/pressed fills, and shared keyboard outlines. Generic icon buttons are (26px square), tool-rail buttons (32px square), and canvas/layer-toolbar buttons (24px square). The selected tool uses its own fill/border and shared Active Ink.

Primary modal/confirmation actions use Action Blue. The top-right `primary export-action` cascade resolves to neutral export fill, border, text, weight, and padding in both themes. Variant hover overrides generic pressed fill when both apply; selected fills persist through hover. Disabled buttons use opacity (.35), default cursor, and transparent hovered background.

### Theme and Language Controls
Preferences open from the application menu or Cmd/Ctrl+, in the existing (450px) modal. The file bar has no resident theme/language controls.

Interface settings stay expanded. Theme and language use labeled button groups with `aria-pressed` for the current values: Dark/Light and 中文/English. Drawing defaults and Animation defaults are native collapsed details with a compact chevron, full-width separators, and keyboard navigation. No save step or extra explanatory text is added.

Defaults are dark and `zh-CN`, Pixel-perfect on, merged eyedropper sampling, onion before/after (1), opacity (.25), and tint on. Renderer preferences apply immediately, set root `data-theme`, `lang`, and the shared translation locale, and cache at localStorage key `pixel-workshop.preferences`. Desktop initialization reads main-process preferences; changes serialize IPC writes to userData `preferences.json`. Old theme/locale-only records acquire the new defaults. Changed drawing/animation defaults apply to the current file and newly opened files; other tabs retain their onion settings. Toolbar/timeline overrides are temporary and do not update persisted defaults. Preferences never modify pixels, undo history, or dirty state. Main updates `nativeTheme.themeSource`, matching window background, About text, and custom application-menu labels. There is no "system" appearance choice. Failed writes surface notices; do not promise persistence when storage fails.

Translations cover implemented UI labels, tooltips, app-defined native menu/dialog copy, and known worker/native error messages. Unrecognized external error text can remain unchanged; OS-owned chrome is not promised to follow the app locale. Positional values keep user names and pixel/timing data intact. Existing entered names do not relocalize.

### Inputs / Fields
Direct editable values with native behavior.

Fields/selects use Inset, Structure, control corners, and minimum height (26px); modal fields use (30px), conversion fields (31px), property fields (24px). Locale is a button, not a field. Focus changes border and shows the keyboard outline. Caret and checkbox/range accents use Focus Blue. No custom input-error border or universal disabled-input opacity is implemented.

The color well is (26px square) with small corners. The HEX field displays effective palette-mapped color outside draft editing; valid six/eight-digit HEX commits on blur/Enter, invalid drafts revert. The resident picker is described below; palette swatches are artwork data. Pixel-perfect is disabled above brush size (1px).

Mixed selected-frame durations show an empty field with localized "混合" / "Mixed". Playback displays current duration and disables duration/FPS editing. At rest duration rounds to two decimals; focus exposes exact draft and precision status, while `step="any"` permits fractional milliseconds. Display rounding does not rewrite stored timing.

### Resident HSV Color Picker
Direct foreground editing without a palette-registration prerequisite.

The saturation/value area remains above the palette in both themes and locales. Its horizontal coordinate controls saturation, its vertical coordinate controls inverse value, and its hue background follows the native range below. Primary-pointer press focuses the area, captures the pointer, and updates immediately; captured dragging clamps both axes to their bounds. The native hue range covers (0-359 degrees) in (1-degree) steps.

The area is a focusable `role="group"` labeled "饱和度与明度" / "Saturation and brightness", with a localized hidden keyboard description and rounded current percentages. Left/right changes saturation, up/down changes value, by (1 percentage point); Shift increases the step to (10 percentage points). Handled arrow keys prevent default behavior and stop propagation, so they do not nudge artwork. The hue range is labeled "色相" / "Hue" and retains native keyboard behavior. Area focus uses the shared outline with offset (2px); hue focus uses offset (3px).

Picker changes update raw `s.color`, not the palette. Drawing can use the chosen color immediately without adding a swatch unless the user explicitly enabled "绘制限于调色板" / "Draw with palette colors only". That constraint remains enabled when chosen; effective palette mapping still applies to drawing and the displayed color well/HEX, while the picker follows raw foreground color. No automatic palette insertion or constraint disabling occurs.

On external HEX commits, swatch clicks, native color-well changes, or eyedropper updates, `useLayoutEffect` synchronizes the picker from the new foreground. Achromatic/black updates retain the prior hue; current self-emitted colors avoid a redundant resync. External foreground updates clear the historical `emitted.current` cache: after self-emitting A and selecting palette color B, committing A through HEX restores A's HSV and marker, and subsequent arrow adjustments compute from A. HSV edits preserve the incoming alpha byte and emit eight-digit HEX when alpha is not (255). The native RGB-only color well itself emits six-digit HEX; do not claim that control preserves an existing alpha byte. Static specimens document the geometry and native focus states, not React synchronization or two-axis keyboard handlers.

### Navigation
Drawing tools and file commands, not site navigation.

The tool rail is a labeled `nav` with accessible icon buttons and localized delayed shortcut tooltips; the redundant lower-left color block is removed. File menu uses `menu`/`menuitem`, width (270px), shortcut text (10px), menu corners, and its observed shadow. Its left inset follows platform chrome (88px macOS, 22px Windows, 15px web). Its trigger declares popup/control/expanded state. ArrowDown/ArrowUp opens at first/last item; arrows wrap, Home/End jump, Escape/Tab or outside dismissal closes and restores trigger focus. Export-format buttons wrap with structural borders and generic active treatment. Palette and layers are not tabs.

### Delayed Control Tooltips
One compact help surface, shared by the main icon controls.

`IconButton` keeps its accessible label and uses `data-tooltip` instead of native `title`. A single `TooltipHost` mounts one `role="tooltip"` portal in `document.body` after pointer dwell or keyboard-visible focus (500ms); disabled targets are ignored. It adds `aria-describedby` only while shown. The panel uses Panel, Text, Structure, control corners, padding (5px 8px), maximum width (220px), and the documented tooltip shadow/reveal. It is fixed-position, centered on the target with horizontal clamping, below it by (8px), or above when the bottom would approach the viewport edge; it is noninteractive.

Pointer/focus departure, pointerdown, Escape/Tab, scroll, resize, or window blur dismisses it and clears the pending timer. Theme and locale use their destination-specific text; `α` keeps its existing transparency-lock behavior with short "锁定透明像素" / "Lock transparent pixels" help. Native `title` remains on recent-file paths; do not claim every title was removed. Static specimens show an already-visible panel and native focus/hover states, not portal, timing, or dismissal logic.

### Wand and Workspace Keyboard
Selection options stay beside the active tool; editing keys remain available after button focus.

W selects Magic wand. Contiguous and Color range are two inline buttons with mutually exclusive `aria-pressed` states, concise delayed help, and shared selected fill, Text, and Focus Blue border. The integer tolerance field accepts (0-255); the current-layer checkbox chooses the sampling scope. Selection preserves the actual mask and holes for pixel editing and contour rendering. This is not a new color palette or elevation vocabulary.

Space toggles play/pause after canvas or button focus, without repeat activation, and expands the timeline when no floating content is pending; focused checkbox/radio inputs retain native Space activation instead. Cmd/Ctrl+Z undoes; Cmd/Ctrl+Shift+Z redoes, with native accelerators handled once before Chromium/menu dispatch. R chooses Rectangle, L Line, W Wand, and H Pan; middle-mouse drag pans directly. Space is not pan. Enter confirms floating content and otherwise retains native button activation, not playback.

Workspace Tab remains native focus navigation; focused buttons do not block editor shortcuts. Text-edit commands use `isTextEditor` for textarea, contenteditable, and text-editing inputs; it excludes checkbox, radio, range, color, button, submit, reset, image, and hidden inputs, so undo/redo from those controls use pixel history. Editable text/select/contenteditable targets, dialogs, menus, recovery, busy operations, composition, and already-handled events suppress renderer editing keys. Native range arrows retain local field behavior rather than nudging artwork. This does not remove the established file-menu dismissal or modal Tab containment rules.

### Platform Shortcut Labels
Notation follows the operating platform, independently of theme and interface language.

The shared `shortcutHint` keeps compact `⌘` / `⌘⇧` notation on macOS and displays `Ctrl` / `Ctrl+Shift+` on Windows. It runs after translation for toolbar button labels/tooltips, file-menu hints, help rows, timeline multiselection guidance, and quick-export guidance. Examples are `⌘Z` / `Ctrl+Z` and `⌘⇧E` / `Ctrl+Shift+E`; modifier-only and wheel hints retain their surrounding localized text.

The renderer reads the readonly `DesktopAPI.platform` exposed by preload from `process.platform`; web fallback uses `navigator.platform`. Native menus retain Electron `CmdOrCtrl` accelerators, and main/renderer handlers continue accepting either Meta or Control. Platform notation does not remove aliases or change the unmodified tool keys.

### Tool Cursors

The Pen tool sits directly below Pencil, uses the fountain-nib PenTool icon and P, and strokes open or closed Bézier paths into the current pixel layer. Path selection sits with the selection tools, uses a dashed contour with square anchors and Shift+P, and converts a closed path to a binary selection. This project-specific selection icon distinguishes the conversion action from Photoshop's Pen tool; it is not the Lasso tool. Both retain the existing anchor/handle editing and temporary pan behavior. Strokes use drawing size/opacity, selection constraints, and transparent pixel locking, with one undo entry; selecting a path does not change artwork.
The canvas repeats the toolbar tool's recognizable outline, not a new icon vocabulary.

`tool-cursors.ts` reuses the installed Lucide (0.468.0) Pipette and PaintBucket SVG paths in a (28px square) cursor with viewBox `-2 -2 28 28`, no fill, round caps/joins, a white outer stroke (4px), and dark inner stroke (`#202124`, 2px). These theme-independent outlines provide functional canvas contrast, not additional semantic palette entries. Pipette hotspot is (4, 24), at its tip; PaintBucket hotspot is (21, 13), at its spout. Both data-URI cursors retain a `crosshair` fallback.

CanvasView shows Pipette for the eyedropper tool or temporary Alt picking, PaintBucket for fill, `grab` for pan, and `crosshair` otherwise. Alt updates on keydown/keyup and pointer entry/movement; window blur clears the temporary state. While Alt is held, the brush-size box is suppressed. Releasing Alt restores the selected tool's cursor without changing the persistent tool. Alt pointer-down samples color; middle-button panning retains priority.

**The Tool Cursor Rule.** Reuse the active toolbar tool's Lucide silhouette and functional hotspot; temporary Alt picking shows the pipette without a simultaneous brush box or a persistent tool change.

### Chips
Quiet output filename metadata.

Exported-file tags are noninteractive spans using Field Text, structural borders, small corners, padding (3px 6px), and group gap (6px). They have no hover, focus, or selected state. Filenames remain document/export data, not translated UI copy.

### Cards / Containers
Docked panels organize work; modal/task shells temporarily isolate it.

Panels are border-separated sections, not elevated card tiles. `Modal` uses dialog corners, the theme-aware border/surface, and the observed shadow/entrance. By default it focuses the first enabled non-close control; its stable mount effect does not refocus on field edits. It handles Tab boundary wrapping, Escape/backdrop dismissal, and prior-focus restoration.

Help passes `focusStart`: on mount it focuses the dialog container with `preventScroll: true` and sets `scrollTop = 0`. It therefore starts at the guide, not the footer action. Keyboard focus stays contained: Shift+Tab from either this initially focused container or the first enabled control moves to the last enabled control; Tab from the last moves to the first. Escape closes and restores the prior focus. This describes the current `common.tsx` backward-trap fix; screenshots establish the opening position, not keyboard containment. Static sidecar specimens show appearance and native control states, not React focus management, persistence, or command behavior.

### Help
Task instructions before shortcut lookup.

The actual animation guide contains four steps, in this order:
1. Expand the bottom Timeline and draw the first frame.
2. Click Copy frame; the new frame is selected, and its edits leave the previous frame unchanged.
3. Turn on Onion skin; keep copying and editing to build motion.
4. Start with (100 ms / 10 FPS), then click Play or press Space.

A following note distinguishes blank frames from linked copies that share pixel edits. Shortcut rows come next, followed by concise wand/Alpha explanations, creating named clips from selected frames, existing Godot export guidance, the "Open project" Godot import instructions, and .pxdoc continuation. The import note tells users to choose SpriteFrames `.tres` or a `.tscn` with one AnimatedSprite2D and retain referenced PNGs in the original project. Help is reached through the bottom-right `CircleHelp` icon; the bottom status row no longer carries default shortcut prose.

### Godot Animation Opening
Reuse the existing file workflow; import sprite animation data, not a whole scene.

The toolbar folder button, file-menu "打开项目" / "Open project", and existing shortcut lead to the same file dialog for `.pxdoc`, `.tres`, or `.tscn`; there is no separate Godot-import entry. Opening Godot resources requires the desktop app to read referenced files. Supported inputs are Godot 4 text SpriteFrames `.tres`, or a `.tscn` with one importable AnimatedSprite2D referencing SpriteFrames, using PNG textures and AtlasTexture regions. Referenced PNGs must remain available in the original project; `res://` references need its `project.godot`, and unsupported/missing references produce localized, specific opening errors.

Nonempty actions become named clips with independently editable frames/cels, even when source textures repeat. Source relative frame duration and action speed resolve to milliseconds (`1000 * duration / speed`); action loop state is preserved, including ping-pong when supplied by `loop_mode`. Different frame sizes are centered on the common transparent document canvas. This imports pixels, frame order/timing, and action playback data, not scene transforms, scripts, other nodes, or a Godot project workspace.

The loaded document has no source save path and is not marked saved. The success notice says "Godot 动画已打开，可另存为 .pxdoc 继续编辑。" / "Godot animation opened. Save a .pxdoc to keep editing." Save creates a separate `.pxdoc` and does not overwrite source Godot resources. Do not imply Godot 3, full-scene import, or binary resource support.

### Continuous Cel Grid
One shared frame/layer coordinate system.

Headers and cel rows share fixed columns and zero gap. Selected columns and selected labels/layers share fill; selected-column cels use Selected Ink. Current header keeps the complete Focus Blue border and numbered Current Frame Band/Ink, including while selected. Active frame/layer intersection keeps its own complete border and Active Ink. Empty cells use the inline circle and localized label; linked cells use an inline link icon and localized label; independent content uses pixel previews.

Header click supports range/multiselect and drag reorder. Adding/copying a frame immediately selects it. Playback advances the current frame without replacing multiselection. Appearance and locale changes do not change these semantics.

### Canvas and Preview
Pixel data stays distinct from viewing scale.

Canvas uses the theme-aware repeating checker (16px tile, 8px subtiles), boundary/grid/selection/brush variables, and disabled smoothing. The docked row carries coordinates, grid/tile toggles, zoom, and fit. Optional preview has independent (1x/2x/4x) scale and does not alter exported dimensions.

Recoloring has two-up before/after checker viewports (210px high), shared integer zoom (1x/2x/4x/8x/16x), synchronized scrolling, initial centering on nontransparent content, and explicit confirmation. It does not automatically commit or squeeze full-size inspection into a fixed thumbnail. Conversion's explicit Light/Dark preview backgrounds are separate choices from the application theme.

### Image Import
Preserve source pixels by default; conversion is an explicit alternative within the existing desktop modal.

**Original-size default:** The dialog opens in "原尺寸导入" / "Original size", targeting "新素材" / "New asset". A new asset uses the decoded source width and height and copies its exact RGBA bytes, including partial alpha and RGB in transparent pixels, without resampling, palette mapping, or alpha flattening. This is a decoded-pixel guarantee, not preservation of encoded file bytes or metadata. Supported original dimensions are integers (1-1024px) on each axis; larger sources show an alert and disable original apply, with an explicit route to conversion rather than silent resizing.

**Current-canvas layer:** Original import into "当前画板 · 新图层" / "Current canvas · New layer" places pixels at (1:1), centered on the unchanged canvas, with transparent padding for smaller images and edge clipping for larger ones. Center offsets use `Math.round((canvasDimension - sourceDimension) * 0.5)` on each axis, not resampling. When either source dimension exceeds the canvas, a visible status notice explains the clipping and directs the user to New asset for complete preservation within the supported size limit. The new layer and current-frame pixel content are one `importLayer` transaction and one undo entry; existing content is not overwritten. The new layer becomes active only after success. Transaction failure leaves the document intact and the dialog open; pending floating content must be confirmed or canceled before layer import.

**Conversion preview ownership:** "转为像素图" / "Convert to pixels" alone exposes target dimensions, aspect ratio, framing, zoom/offset, sampling, color, dithering, and alpha options. Each completed worker result is stored with the settings snapshot that produced it. Its preview canvas and dimension caption use that result's width/height, even while newer settings are pending; never pair an older pixel buffer with newer input dimensions. Changes mark conversion busy immediately, requests are delayed (150ms), and cleanup deactivates and terminates obsolete workers. Apply is enabled only when the result's settings object is the current settings object and there is no pending work or error. Converted layer import also requires target dimensions to match the current canvas; only its Extract colors mode replaces the document palette, within the same layer-import transaction. Original layer import leaves the palette unchanged.

**Replacement boundary:** Toolbar/menu/shortcut image selection and image drop open this dialog without first asking to discard the current edit. Canceling file selection, closing the dialog, or canceling import does not replace the document. Only applying New asset asks for confirmation when the current document is dirty or has floating content; the candidate document is validated before that prompt and loaded only after approval. Declining leaves the current edit and dialog intact. Replacement loads a new unsaved document and clears its editing history; the single-undo guarantee belongs to layer import, not replacement of the previous asset. Applying is guarded against repeated activation, with mode/target/footer actions disabled and close dismissal blocked until it completes. Project-file opening and `.pxdoc` drop retain their existing separate discard behavior.

### Task and Error Feedback
Compact feedback identifies operation and outcome.

Task cards use padding (24px 28px), gap (16px), dialog corners, and the observed shadow. Stage, percentage, and cancellation appear only while generation can be aborted; writing/replacing files removes cancellation. Progress height is (3px), overridden to (8px) in task cards. Chromium progress-value fill uses Focus Blue even when native `accent-color` references the legacy action variable.

Notices use `status`, errors `alert`. Non-error notices expire after (5s); errors stay until dismissed. Theme-aware error fill/border/icon differ from normal notices. Long paths/messages wrap. No notice entrance/exit animation is implemented.

## Do's and Don'ts

### Do:
- **Do** preserve the conventional desktop editor's system fonts, flat docked chrome, compact density, and precise alignment in both appearances.
- **Do** use active source variables and their documented dark/light pairs, including the legacy blue name --gold.
- **Do** preserve simultaneous palette/layer reading, initially collapsed preview, and fixed desktop rails with the existing compression rules.
- **Do** keep theme and locale independent and persisted, showing only current Moon/Sun and 中/EN click toggles, with concise delayed help and no locale dropdown.
- **Do** reuse the single delayed tooltip host for main icon controls and preserve its reduced-motion reveal suppression.
- **Do** keep wand modes and tolerance inline, honor the selection mask and holes, and preserve workspace Tab focus plus editing shortcuts after button focus.
- **Do** preserve platform-native window chrome and shortcut notation while retaining Cmd/Ctrl aliases across localized help, menus, buttons, timeline, and export guidance.
- **Do** reuse the toolbar Pipette/PaintBucket paths for canvas cursors, preserve their functional hotspots, and suppress the brush box during temporary Alt picking.
- **Do** keep the resident HSV picker above the palette, synchronize external foreground HEX, preserve alpha during HSV edits, and honor explicitly enabled palette constraints.
- **Do** open bounded Godot 4 SpriteFrames/AnimatedSprite2D resources through Open project and save imported edits separately as .pxdoc.
- **Do** accommodate English labels and long user data through the implemented flexible title, ellipsis, wrapping, and localized scrolling without shrinking the type scale.
- **Do** distinguish selected columns, current frame, and active cel with shared fills, complete borders, and tabular timing.
- **Do** preserve stable modal focus and restoration, and open help at its four-step guide using focusStart.
- **Do** show stage, percent, and cancellation only when the operation actually supports it.

### Don't:
- **Don't** restore the rejected initial blue-gray/gold identity, gold export styling, or floating zoom capsule; the authorized pale neutral theme is not that rejected identity.
- **Don't** add a catalog world, invented metaphor, decorative imagery, or novelty pixel typography to this code-led editor.
- **Don't** freeze dark literals in theme-aware specimens, invent a themes token group, or treat light-* documentation keys as runtime variables.
- **Don't** translate user-entered names, alter pixel/timing data on locale change, or promise app-locale control of OS-owned chrome and unknown external errors.
- **Don't** turn the continuous cel grid into separated rounded tiles or replace simultaneous palette/layer sections with exclusive tabs.
- **Don't** claim mobile reflow, automatic rail collapse, universal reduced-motion support, or React behaviors implemented by static specimens.
- **Don't** promote synthesized tonal ramps, artwork colors, onion-skin tints, or the one-off warm-gold slicing overlay into reusable chrome tokens.
- **Don't** treat functional hue-spectrum stops, black/white picker planes, marker outlines, or the intentional 1px thumb radius as semantic brand tokens or runtime defects.
- **Don't** require palette insertion before free color editing, silently disable a chosen palette constraint, or promise whole-scene, Godot 3, or binary Godot import.
- **Don't** enable Pixel-perfect above 1px, hide mixed timing values, commit recoloring without confirmation, or conflate preview scale with exported dimensions.
- **Don't** restore duplicate theme labels, the locale select, lower-left color block, default bottom shortcut prose, native titles on main icon buttons, or Space-as-pan instructions.
