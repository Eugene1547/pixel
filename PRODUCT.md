# 像素素材编辑器

<!-- impeccable:product-schema 1 -->

## Platform

web

界面由 Electron 内嵌的 Chromium 渲染，交付为 macOS arm64 与 Windows x64 桌面应用；使用原生文件对话框、菜单和剪贴板。

## Stack

用户已批准 `pixel-tool-plan.md` 的 Electron、React、TypeScript、electron-vite、Canvas 2D、Zustand 与 electron-builder 方案。

## Users

制作 Godot 2D 素材的创作者，既需要把图片转换成像素底稿，也需要直接绘制、修整和制作逐帧动画。

## Product Purpose

在一个本地工作区完成图片转换、精确像素绘制、动画编辑、项目保存和 Godot 原生素材导出。一次交付包含完整闭环。

## Operating Context

离线使用；中文／英文和深浅主题；macOS arm64 与 Windows x64 分别提供应用包。Windows 的 Ctrl 对应 macOS Command，其他工具键保持一致。游戏素材默认原生像素尺寸和透明背景，Godot 4.3 是原生资源验证基准。

## Capabilities and Constraints

- 1px Pixel-perfect 画笔、橡皮、填充、吸管、形状、矩形选区与精确 1/2px 位移。
- 自选分辨率；原色采样、画板调色板限制、原图提色；转换后可继续编辑。
- 帧、图层与帧格；独立复制、链接、洋葱皮、动作标签、非均匀时长和播放方向。
- PNG、逐帧 PNG、图集/JSON，以及 Godot SpriteFrames `.tres` 和 AnimatedSprite2D `.tscn`。
- 独立项目保存、撤销重做、自动恢复、快速再次导出。
- 不包括云同步、AI 重绘、关卡/地形编辑、复杂笔刷、GIF 和 `.aseprite` 二进制编解码。

## Brand Commitments

偏好简洁、轻量、精确对齐和即时交互。界面使用 impeccable skill；较长任务显示明确进度和可定位的错误。

用户否定最初的蓝灰工作区，并明确选择“常规深色编辑器”。沿成熟桌面像素编辑器的惯例，以紧凑控件、平面深灰、可同时读取的调色板与图层建立界面；Aseprite 是已提及的功能与工艺参照。

## Evidence on Hand

`pixel-tool-plan.md` 是已批准的完整计划；`aseprite-research.md` 包含 Aseprite/Godot 的文档和源码依据。当前未提供品牌、图像或既有界面资产。应用暂用“像素工坊”作为工作名称。

## Product Principles

1. 画布与素材居于工作区中心，单帧编辑保持轻量。
2. 精确像素数据与毫秒时长是唯一来源，缩放与预览不改变导出。
3. 常用路径自动化；记住设置，避免手动重复配置引擎资源。
4. 所有编辑可撤销，保存与导出失败保留成果。
5. 安装包与真实 Godot 使用流程决定是否完成。
