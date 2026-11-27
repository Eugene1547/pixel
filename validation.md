# 实现与验证记录

本次验证日期：2026-11-27。当前交付为 macOS arm64 与 Windows x64 的本地 Electron 应用；Godot 兼容实测版本为 4.3。

## 工具光标与 Windows x64 交付

吸管和填充使用与工具栏 Lucide 0.468 相同的 Pipette／PaintBucket 路径。光标为 28×28px SVG，白色 4px 外描边和深色 2px 内描边；热点分别为 (4,24) 吸管尖端与 (21,13) 桶嘴。Alt 临时取色时显示吸管，松开或窗口失焦恢复；临时取色时不显示画笔范围方框。

preload 暴露实际 `process.platform`，按钮、文件菜单、时间轴、帮助和导出提示在 Windows 显示 Ctrl／Ctrl+Shift，Mac 保留 ⌘／⌘⇧。原生按键处理与 DOM 路径同时识别 Command／Ctrl。Windows 保留系统标题栏，不预留 Mac 交通灯空间；安装器关联 `.pxdoc`，主进程支持启动参数和再次打开文件的 `second-instance` 路径。真实 Windows 安装、文件关联及系统按键行为尚未在 Windows 主机实测。

| 验证 | 结果 | 证据 |
| --- | --- | --- |
| TypeScript 与生产构建 | 通过，最终类型检查再次通过 | `/tmp/pixel-cursors-build.log`、`/tmp/pixel-cursors-final-typecheck.log` |
| 单元测试 | 33 项通过；新增 2 项涵盖中英文平台快捷键格式 | `/tmp/pixel-cursors-unit.log`、`tests/core/shortcuts.test.ts` |
| 真实 macOS 应用包工作流 | 19 项全部通过，运行命令明确指定 `release/mac-arm64/像素工坊.app/Contents/MacOS/像素工坊`；其中 1 项是独立 renderer 的 Windows 平台模拟 | `/tmp/pixel-cursors-packaged-workflows.log`、`tests/electron/workflow.spec.ts` |
| 工具光标与 Ctrl 操作 | I 取色、F 填充、Alt 临时取色及恢复；检查 SVG 与热点，并保存／核对像素；Ctrl+Z 后清空单笔、Ctrl+Shift+Z 恢复，按钮焦点下只执行一次 | `tests/electron/workflow.spec.ts` |
| 界面证据 | 14 张：Mac 桌面与最小窗口，4 张深浅背景光标预览，8 张中英文／深浅主题 Windows 提示模拟 | `.impeccable/review/cursors-windows/` |
| Windows 构建 | electron-builder 生成 NSIS 安装器与 ZIP；应用为 PE32+ x86-64，NSIS 的 32 位启动外壳携带 `app-64.7z` | `/tmp/pixel-windows-package.log`、`/tmp/pixel-windows-installer-list.log` |
| 安装器完整性 | NSIS 与嵌入的 73 文件 x64 载荷校验通过；安装器内 `app.asar` 与解压应用相同 | `/tmp/pixel-windows-installer-verify.log`、`/tmp/pixel-windows-payload-verify.log` |
| ZIP 与源码一致性 | Mac／Windows ZIP 的 CRC 通过；两平台应用、两份 ZIP 与安装器中 `app.asar` SHA256 均为 `2b86c2219167f16ffdc45f922bf1a2153aef917f471b00e13e8efc5b957bd1ad`；7 个 out 文件逐一与两平台应用核对一致 | `/tmp/pixel-cursors-zip-parity.json`、`/tmp/pixel-cursors-source-parity.json` |
| 设计检测 | 无新增主要项；7 项建议来自既有色相光谱的六色与滑块 1px 圆角 | `/tmp/pixel-cursors-design-detect.json` |

Windows 交付为 `release/像素工坊-1.0.0-win-x64-setup.exe` 与 `release/像素工坊-1.0.0-win-x64.zip`。当前更新后的 Mac 交付为 `.app` 与 `release/像素工坊-1.0.0-arm64-mac.zip`；本轮 DMG 创建两次返回“资源忙”，未生成新的 DMG，不把下方历史轮次的 DMG 校验算作本轮证据。

光标截图中的指针是从当前计算样式取出的同一 SVG，按实际尺寸和热点放置的预览，不是系统鼠标照片；系统指针本来不进入 Playwright 截图。Windows 截图明确标为 `windows-simulated-*`，来自隔离 renderer 的平台桥接模拟，不能替代真实 Windows 主机验证。14 张图的接触表与4种光标局部图已人工打开检查。Godot 引擎和核心导入／导出代码本轮未改；19 项工作流保留 Godot 文件打开和导出测试，下方的 Godot 4.3 引擎实测为此前记录。

独立默认代理按命名 Impeccable 审查器的完整契约执行替代复核，结论 `ship`，范围仅为本次工具光标、临时取色、平台快捷键提示和窗口布局配置；无须修正。报告在 `.impeccable/review/cursors-windows/finish-review.md`，逐张核对了 14 张证据图。结论不认证 Windows 原生运行；Windows 安装、系统光标、Alt／菜单交互、原生窗口与系统按键分发仍需 Windows 主机实测。

独立规范代理按既有“重新生成规范”授权做限定刷新，更新 `DESIGN.md` 与 schema 2 `.impeccable/design.json`，加入平台窗口／快捷键规则和工具光标规则；44 对主题颜色、88 个主题值、字阶、布局、原有规则和 10 个组件样本保留。父任务已核对新增条目、sidecar schema 和组件数量。报告为 `.impeccable/review/cursors-windows/documenter.md`；未修复或扩展认证其他历史问题。命名审查器和规范代理不可用，均由两个独立默认代理按完整契约替代完成。

以下各节保留之前轮次的实现与验证历史。

## 快捷键、魔法选取与延迟提示

本轮按最新要求更新主题和语言：当前月亮／太阳图标直接切换深浅色，语言按钮为当前“中／EN”，点击切换，没有下拉框。移除左下色块及底部默认快捷键文字，帮助图标改为问号；α 保留透明像素锁定，并提供简短提示和帮助解释。主要图标、色板、选取模式与容差提示采用单个 portal，停留 500ms 后出现，离开、点击、Esc、滚动和失焦时关闭，减弱动态偏好关闭 90ms 显现动画。

Space 播放／暂停，忽略长按重复；⌘Z 撤销、⌘⇧Z 重做，R 矩形、L 直线、W 魔法选取，H 或鼠标中键拖动画布。Tab 不进入独立“聚焦模式”；原问题是全局按键把有焦点的按钮一律排除。现在只避开文字／数字编辑、下拉框、弹窗和已处理事件；色相滑块及饱和度／明度的方向键保留局部操作。原生 `before-input-event` 接管编辑 Command 按键并阻止菜单／DOM重复处理，直接窗口按键也能执行。

魔法选取默认当前图层、容差 0、四邻连通；颜色范围模式选取全部匹配像素，可关闭当前图层采样使用可见合成。距离取预乘 RGB 与 Alpha 差的最大值（0–255），均与点击种子比较，不沿颜色渐变累积；隐藏的透明 RGB 不拆分区域。切换模式、采样或容差会更新最近点击的选区。紧包围框内保留逐像素掩码，画布显示内外真实边界；绘制、填充、复制、剪切、删除、位移、回绕、翻转、浮动移动与确认均使用该掩码。

| 验证 | 结果 | 证据 |
| --- | --- | --- |
| TypeScript 与生产构建 | 通过 | 临时目录中的 `keyboard-wand-build.log` |
| 核心算法与状态操作 | 31 项通过；新增 8 项涵盖连通、空洞、容差、透明色、无效点击、复制／填充、位移／回绕／翻转和剪切／浮动恢复 | 临时目录中的 `keyboard-wand-unit.log`、`tests/core/selection.test.ts` |
| 真实 macOS 应用包 | 全部 17 项通过，保留原 14 项并新增快捷键、延迟提示、魔法选取工作流 | 临时目录中的 `keyboard-wand-packaged.log` |
| Command 快捷键 | 直接窗口与 Electron 系统输入均核对两笔图形只撤销一步、重做恢复；按钮／Tab 后 R、L、Space 生效，重复 Space 不连续切换 | `tests/electron/workflow.spec.ts` |
| 魔法选取编辑 | 连通 16 px、全局 17 px、容差 5 为 18 px；系统剪贴板空洞透明，剪切／删除保留蓝色中心和孤立红色，画笔受掩码约束，浮动移动保留源空洞 | `tests/electron/workflow.spec.ts` |
| 主题、语言与界面状态 | 17 张新版应用截图：深浅色×中英文×1360／1024、3 种英文弹窗、2 种提示与4种选区状态，全部逐张打开核对；最小窗口选取属性无横向溢出 | `.impeccable/review/keyboard-wand/` |
| Godot 4.3 | 3 项真实引擎实测通过，既有动画导入／导出兼容保持 | 临时目录中的 `keyboard-wand-godot.log` |
| 设计检测 | 一次检测返回空数组，无检测项；不扩展为全量无障碍认证 | 临时目录中的 `keyboard-wand-design-detect.json` |
| 安装文件 | APP、ZIP、DMG 已更新；DMG CRC与ZIP压缩检验通过，三个 app.asar SHA256 相同，全部 out 文件逐一与APP比对一致 | 临时目录中的 `keyboard-wand-dmg-verify.log`、`keyboard-wand-zip-verify.log`、`keyboard-wand-source-parity.json` |

本轮第一次完整源码工作流 15 通过、2 失败，定位到 Command 按键依赖系统菜单及测试误用旧 Electron 剪贴板接口；补齐两种按键路径并通过实际像素核对，剪贴板测试使用当前异步 API。首次 DMG 创建返回“资源忙”；从已生成的同一应用目录直接重建成功，随后完整性和内容一致性均通过。截图为 Retina 像素，1360 宽窗口内容高度 886px、最小1024×680；不宣称移动端支持。

独立初审列出两项焦点边界修复：非文本输入（勾选框／滑块）上的撤销／重做误走文字编辑，以及 Space 抢占勾选框原生操作。修复后按输入类型区分文本编辑与画布操作，保留勾选框／单选框的 Space 激活；新增实际断言确认色相滑块焦点下撤销、勾选框焦点下重做、Space 只切换勾选而不播放，以及色相方向键仍有效。专项通过后重新打包，完整 17 项再次全部通过，同组 17 张截图重新捕获。最终 APP、ZIP、DMG 与 out 内容再次核对一致。初审报告在 `.impeccable/review/keyboard-wand/finish-review.md`。

设计规范沿用既有“重新生成规范”授权做限定刷新，并在最后两处焦点修复后再次同步。父任务核对了 `DESIGN.md` 的 8 个章节、schema 2 `.impeccable/design.json` 的 10 个组件样本及两份规范中的焦点例外；44 对深浅色、字体、布局与既有规则保留，新增控件和 500ms 提示均按已构建行为记录。

最终独立逐项复核将两项焦点修复均评为 `resolved`，结论 `ship`，只覆盖这两项修复及其引入的回归，不是重新认证整个应用。报告为 `.impeccable/review/keyboard-wand/finish-verdict.md`；审查直接核对了最终 app.asar 中的实现，未重跑测试，单凭测试 stdout 无法独立确定启动二进制。父任务执行的最终测试命令显式使用 `PIXEL_APP_BINARY='/Users/bytedance/Documents/pixel/release/mac-arm64/像素工坊.app/Contents/MacOS/像素工坊' npm run test:electron`，完成通知退出码为 0，日志记录 17 项通过。

命名 Impeccable 代理不可用，由独立默认代理执行相同契约；一次最终复核／规范同步线程未产出报告，已分别由新的独立代理替代完成。验证日志、调试脚本及缓存已移到 `/tmp/pixel-keyboard-wand-final.Ep5vhK/`；复核报告提及的原 `.test-data/keyboard-wand-*` 日志在该目录中保留同名文件。所需界面证据、规范与安装包保留在工作区。

## 当前状态标签、常驻调色器与 Godot 动画打开

主题按钮显示当前月亮 `Dark` / 太阳 `Light`，语言选择只显示当前「中文／EN」，去掉额外语言图标。调色板上方加入常驻 104px 饱和度／明度区域和色相条，支持拖动、方向键与 Shift 加速；外部 HEX 颜色在绘制前同步到选择标记，黑色／灰色时保留色相，保留当前颜色的透明度。选择色板外颜色不会自动改变色板；用户主动开启的色板约束继续生效。

「打开项目」可读取 Godot 4 文本 SpriteFrames `.tres`，或含单个 AnimatedSprite2D 的 `.tscn`，包括外部和内嵌 SpriteFrames、PNG 与嵌套 AtlasTexture 区域／边距。导入恢复非空动作名、帧时长、循环和独立可编辑像素，保存另建 `.pxdoc`；不会写回源资源。缺失文件等导入失败保留当前文档。资源以数据解析，不执行 Godot 脚本；主进程读取限制在原项目目录内，校验实际路径、引用深度与文件组大小。

| 验证 | 结果 | 证据 |
| --- | --- | --- |
| TypeScript 与生产构建 | 通过 | `/tmp/pixel-color-godot-build.log` |
| 核心算法、语言与 Godot 导入 | 23 项通过：原核心 13 项、语言 4 项、Godot 导入 6 项 | `/tmp/pixel-color-godot-unit.log`、`tests/core/godot-import.test.ts` |
| 实际 Godot 4.3 引擎 | 3 项通过，包括引擎 ResourceSaver 保存的 `.tres` 与外部／内嵌场景导入 | `/tmp/pixel-color-godot-engine.log`、`tests/godot/import-roundtrip.test.ts` |
| 实际 macOS 应用包 | 14 项全部通过：原 11 项与新增调色器、颜色回切同步、Godot 打开工作流 | `/tmp/pixel-color-godot-packaged.log`、`tests/electron/workflow.spec.ts` |
| 主题、语言与桌面尺寸 | 深浅色 × 中英文 × 1360×900／1024×680；另含英文导出、转换、帮助与 Godot 导入，共 12 张新包截图，全部已打开核对 | `.impeccable/review/color-godot/` |
| 自由颜色绘制 | 拖动、键盘、黑色保留色相，实际保存像素与 HEX 一致且色板不变 | `tests/electron/workflow.spec.ts` |
| 先前颜色回切同步 | 调色器生成 A → 色板 B → HEX A，色相与标记回到 A，下一次方向键调整及实际绘制像素正确；修复前旧包复现失败、修复后通过 | `/tmp/pixel-color-godot-sync-before.log`、`/tmp/pixel-color-godot-sync-after.log`、`tests/electron/workflow.spec.ts` |
| Godot 打开、编辑与保存 | TRES／TSCN 可打开；非均匀时长、名称、循环与像素恢复，编辑一帧不影响另一帧，源 TRES 未改变，缺少 PNG 时旧文档仍可保存 | `tests/electron/workflow.spec.ts` |
| 静态界面检测 | 变更 TSX 与样式无主要问题；7 项建议为色相光谱的六个功能色及色相滑块 1px 圆角 | `/tmp/pixel-color-godot-detector.log`、`/tmp/pixel-color-godot-detector-styles.log` |
| APP、ZIP 与 DMG | 已重新生成；DMG 校验有效、ZIP 无压缩错误、ZIP 与 APP 的 app.asar SHA256 一致 | `/tmp/pixel-color-godot-package.log`、`/tmp/pixel-color-godot-dmg-verify.log`、`/tmp/pixel-color-godot-zip-verify.log`、`/tmp/pixel-color-godot-source-parity.log` |

安装包工作流使用 `PIXEL_APP_BINARY` 启动更新后的真实 `.app`。原生选择对话框仍替换为确定的文件路径，随后实际执行 IPC、导入、绘制、文件保存和重启。截图为 Retina 像素；1360×900 窗口的网页内容高度为 886px，1024×680 窗口为 680px，不据此宣称手机适配。

第一次完整源码工作流为 11 通过、2 失败：调色器测试未等待外部 HEX 的 HSV 同步，错误测试将警告查询为状态消息。调色器同步改为 `useLayoutEffect`，测试等待标记同步，错误验证改为警告并检查无 IPC 包装文案；两个新增流程复测通过，该轮安装包全套 13 项通过。

独立扩展复核发现 1 项 P2：历史 `emitted.current` 会让 A → B → A 的外部颜色更新被误判为自身输出。新增回归在旧包中复现：HEX 已回到红色，色相仍为 224°，预期 0°。在接收外部颜色时清除历史输出标记后，两条调色器流程通过；重新打包后完整 14 项全部通过，同一组 12 张截图已重新捕获并逐张核对。

设计文档按既有「重新生成规范」授权做本轮限定更新，并在颜色同步修复后再次同步。`DESIGN.md` 与 schemaVersion 2 `.impeccable/design.json` 保留 8 个规范章节、44 对／88 个主题颜色值和 10 个完整组件样本；记录当前状态标签、无语言图标、常驻调色器、功能光谱与标记几何、A → B → A 同步行为及 Godot 导入边界。最终文档代理确认其余内容未改变；父任务核对了实际同步说明与 JSON 结构。

最终独立逐项复核将唯一 P2 评为 `resolved`，结论 `ship`；未发现该修复引入的回归。初审报告为 `.impeccable/review/color-godot/finish-review.md`，逐项结论为 `finish-verdict.md`。该结论只覆盖颜色同步修复及其回归范围，不等同于重新审核整个应用。命名 Impeccable 审查代理不可用，使用独立默认代理执行相同契约；初审代理已结束，逐项复核由新的独立代理完成。最终文档已在该代码修复后同步并核对。

当前 Godot 支持范围为 Godot 4 文本动画资源、PNG 及 AtlasTexture；不包含场景布局、脚本、碰撞、TileMap、Godot 3、二进制 `.res` 或非 PNG 纹理。尺寸不同的帧按中心对齐；空动作不导入；帧时长限制 1–60000 ms，最多 4096 帧、1024px 画板及 256 MiB 文档像素。实际引擎验证版本为 4.3，未扩大为所有 Godot 4 次版本认证。本轮临时日志和新测试输入位于系统临时目录。

## 浅色／深色与中文／英文切换

右上角新增直接切换主题和界面语言的控件。偏好先即时应用，再按顺序写入本地；重启时在界面挂载前读取。应用自定义系统菜单、工具提示、弹窗、进度和错误文案随语言切换；已有素材、图层与动作名称保持原文，新建默认名称使用当前语言。画布棋盘、网格和选区边界读取当前主题颜色。帮助首先显示多帧绘制步骤，并在打开时从顶部显示。

| 验证 | 结果 | 证据 |
| --- | --- | --- |
| TypeScript 与生产构建 | 通过 | `.test-data/preferences-build.log` |
| 核心算法与语言逻辑 | 17 项通过，其中语言逻辑 4 项 | `.test-data/preferences-unit.log` |
| 实际 macOS 应用包工作流 | 11 项全部通过，包括原有 9 项与新增 2 项 | `.test-data/preferences-packaged.log` |
| 两种主题 × 两种语言 × 两种桌面尺寸 | 1360×900、1024×680 均通过；检查工具、面板和底部时间轴的边界 | `.impeccable/review/preferences/` |
| 英文弹窗与帮助 | 导出、转换、动作、洋葱皮及帮助已检查；帮助从顶部打开 | `tests/electron/workflow.spec.ts` 与该目录截图 |
| 偏好持久化与文档保留 | 切换后重启保留设置、自定义原生菜单同步更新；名称、帧、图层与像素保持不变 | `tests/electron/workflow.spec.ts` |
| 工作线程中的语言 | 英文导入图集默认图层名称为 `Layer 1` | `tests/electron/workflow.spec.ts` |
| 帮助键盘焦点 | 两种语言下初始正反向 Tab、首尾循环、Esc 关闭与焦点返回均通过，重新打开从顶部显示 | `tests/electron/workflow.spec.ts` |
| APP、ZIP 与 DMG | 已更新；DMG 校验有效、ZIP 无压缩错误，ZIP 与 APP 中的 app.asar 一致 | `.test-data/preferences-dmg-verify.log`、`.test-data/preferences-zip-verify.log`、`.test-data/preferences-source-parity.log` |

本次安装包验证使用 `PIXEL_APP_BINARY` 启动 `release/mac-arm64/像素工坊.app/Contents/MacOS/像素工坊`。原生文件选择仍采用确定的测试响应，其后实际执行 IPC、文件写入、剪贴板和重启。支持范围仍为桌面窗口，不扩张为移动端或全量无障碍认证。

修复帮助焦点后，默认文件系统的 DMG 生成两次返回“资源忙”。应用包已完成且 11 项测试通过；将 DMG 文件系统明确设为 HFS+ 后生成成功，打包脚本已保存这一参数。失败日志保留在 `.test-data/preferences-package.log` 与 `.test-data/preferences-dmg-create.log`，成功记录在 `.test-data/preferences-dmg-create-hfs.log`。

本轮独立扩展复核仅列出 1 项 P2：帮助窗口初始 Shift+Tab 可离开弹窗。修复并重建、重新截图后，独立逐项复核将该项评为 resolved，结论 `ship`。完整扩展报告在 `.impeccable/review/preferences/finish-review.md`，逐项结果在 `finish-verdict.md`；`ship` 只覆盖该项修复，不是新的全界面或安装包认证。命名审查代理不可用，使用独立默认代理执行同一契约；初审代理完成后无法继续，因此逐项复核由新的独立代理完成。

`DESIGN.md` 与 schemaVersion 2 `.impeccable/design.json` 已按用户既有“重新生成规范”授权更新，保存 44 组深浅色变量、原有系统字体与紧凑布局、偏好及帮助键盘行为。文档代理验证了 8 个规范章节、10 个自包含组件样本及颜色变量与代码的一致性；文档范围不包含额外运行时代码修复。

## 深色工作区重做

用户否定初次界面后，明确选择“常规深色编辑器”，并选择重新生成设计规范。已替换主工作区、右侧面板、帧格和弹窗的视觉系统。调色板与图层同时可用，预览和额外调色板设置可收起，画布缩放改为固定底栏。

| 验证 | 结果 | 证据 |
| --- | --- | --- |
| TypeScript 与生产构建 | 通过 | `.test-data/redesign-review-build.log`、`.test-data/redesign-review-package.log` |
| Electron 源码工作流 | 9 项全部通过 | `.test-data/redesign-review-electron.log` |
| 实际 macOS 应用包工作流 | 9 项全部通过 | `.test-data/redesign-review-packaged.log` |
| 桌面窗口与编辑状态 | 1440×900、1360×900、1024×680、960×632；动画、转换、导出和设置已检查 | `.impeccable/review/redesign/sizes/`、`.impeccable/review/redesign/minimum-animation.png` 与 Electron 状态截图 |
| APP、ZIP 与 DMG | 已重新生成，DMG 校验有效、ZIP 无压缩错误；ZIP 内 app.asar 与 APP 一致 | `.test-data/redesign-review-package.log`、`.test-data/redesign-dmg-verify.log`、`.test-data/redesign-zip-verify.log`、`.test-data/redesign-source-parity.log` |
| 图标来源 | 11 个 PNG 均有来源记录 | `.test-data/redesign-provenance.log` |

取消测试曾因 512px 素材在点击前已经完成而超时，固定素材增至 1024×1024 后单项及安装包全套验证通过。新加入的最小窗口验证覆盖工具可见性、画布可用高度、FPS 时长标签、预览倍率、设置展开和新建图层。

本轮独立完整复核列出 4 项修复：精确小数时长的呈现与输入、重映射预览的同步缩放/滚动与透明度背景、选中状态文字对比度、文件菜单的键盘操作。修复后新增验证完整精确值提示、小数存储不被显示取整、双侧预览同步、菜单方向键/Home/End/Enter/Esc/外部关闭及焦点恢复。复核报告在 `.impeccable/review/redesign/finish-review.md`。最终规范为重新生成的 `DESIGN.md` 与 schema v2 `.impeccable/design.json`，包含 10 个独立组件样本。

最终逐项结论为 `ship`：4 项均为 resolved。第一轮逐项复核确认其中 3 项，指出当前/选中帧号的复合状态仍有 4.02:1 对比度问题；修正选择器优先级后，第二轮确认达到 4.95:1，并保留其余 3 项既有结论。该结果仅覆盖列出的修复及本次单条样式改动的回归检查，不扩张为新的全界面或全量无障碍认证。报告在 `.impeccable/review/redesign/finish-verdict.md`，第一轮保存在 `finish-verdict-round1.md`。命名代理未在当前工具中提供，使用独立默认代理执行同一审查契约；已结束代理无法继续，逐项评分改由新的独立代理完成。最终文档已同步当前帧状态的优先级与组件样本。

本产品交付为桌面应用。Impeccable 默认 390px 手机首屏检查提示导出按钮超出视口；这不在桌面产品的支持范围内，不宣称移动端可用。原生文件对话框仍使用确定的自动化响应，实际 IPC、文件写入和剪贴板均执行。

## 初次交付的验证记录

| 验证 | 结果 | 证据 |
| --- | --- | --- |
| TypeScript 与生产构建 | 通过 | `.test-data/build-fixes.log` |
| 像素算法与文档/导出数据 | 13 项通过 | `.test-data/core-fixes.log`、`tests/core/editor.test.ts` |
| Electron 工作流 | 7 项通过 | `.test-data/electron-fixes.log`、`tests/electron/workflow.spec.ts` |
| macOS 应用包工作流 | 同样 7 项通过 | `.test-data/packaged-fixes.log`，使用 `PIXEL_APP_BINARY` 启动实际 `.app` 二进制 |
| Godot 原生资源 | 2 项通过 | `.test-data/godot-fixes.log`、`tests/godot/interop.test.ts` |
| 视觉检查 | 三种窗口及关键编辑状态已渲染检查 | `.impeccable/review/` |
| 安装包生成与完整性 | APP、ZIP、DMG 已生成；DMG 校验有效、ZIP 无压缩错误 | `.test-data/package-final.log`、`.test-data/dmg-final.log`、`.test-data/zip-final.log`、`release/` |
| 图标来源 | 原创图标及各尺寸 PNG 已嵌入来源 | `.test-data/provenance-fixes.log`、`scripts/create-icon.mjs` |

Electron 流程覆盖：绘制与选区、浮动取消、图层、撤销、保存重开；转换参数更新、原色/限色和系统剪贴板；动画、原生导出 IPC、记住目录、关闭前恢复与重启；按钮 Tab/Enter/Space、设置框持续编辑；非均匀/混合帧时长；实际画笔颜色与 HEX 同步；双图层空白/链接帧格；调色板重映射的预览、取消、单帧部分链接保护、整文档和一次撤销；512px 素材 4× 导出取消后原输出文件不变。

Godot 实测覆盖中文和空格目录、项目内 `res://` 路径、项目外相对文件组搬移、原生 TRES/场景加载、非均匀时长、速度倍率、方向和循环、透明空帧、2× 与间距、覆盖后重新导入的新像素。另一个示例播放验证使用真实 AnimatedSprite2D 播放信号，600ms 动作实测约 608ms。

浏览器窗口截图为 1360×900、1024×680、960×632；Electron 截图为 Retina 像素，文件实际尺寸 2720×1772，图片查看器可能缩小显示。

原生文件选择和确认框在自动化中替换响应，以获得确定的测试路径；随后实际执行 preload、主进程 IPC、文件写入、剪贴板、应用包和 Godot。这些测试不等同于逐个人工检查 macOS 选择对话框。未执行屏幕阅读器全程测试、最大 4096 帧/128 图层的压力测试或系统写入故障注入；不宣称这些测试已经通过。

本地应用未签名或公证，Intel Mac 与 Windows 未生成和验证安装包。所有运行能力本地执行；正式工作建议使用 Electron 应用。浏览器预览采用下载方式处理文件。

独立 Impeccable 检查使用替代审查代理：当前工具没有该 skill 的命名代理类型，且初次审查代理结束后无法继续，故最终逐项复核由新独立代理依照相同 Verdict Pass 执行。初次报告见 `.impeccable/review/finish-review.md`；最终逐项结论见 `.impeccable/review/finish-verdict.md`。

最终复核结论为 `ship`，仅针对初次报告列出的 8 项修复，全部为 resolved；此结论不扩张为未列项目或全量无障碍/性能认证。
