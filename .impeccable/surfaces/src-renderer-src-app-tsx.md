---
version: 1
slug: "src-renderer-src-app-tsx"
primary_target: "src/renderer/src/App.tsx"
related_targets: []
---

# 编辑工作区

Mode: Operate。目标是完成静态与动画像素素材，主要动作是绘制、添加帧、预览和导出。

## Direction contract

颜色平滑／色板库扩展（用户已确认）：右侧调色板标题行放置「颜色平滑」，色块上方为紧凑名称／颜色预览选择器、保存和更多操作。平滑窗口并排显示原图与结果，下方呈现精确颜色数量，强度滑杆与数值共用一行、范围可选当前／选中／全部帧，后台计算反馈即时可见；可取消、应用后一次撤销，动画共用映射。色板列表显示真实名称、色数和色块，提供保存／另存／重命名／删除／JSON 导入导出，跨工程持久化，切换本身不改像素。延续既有密度、主题、字体和圆角，不改 DESIGN.md 或 design.json。本轮 signature interaction 为双侧同步预览与强度调整取消旧任务；code-led、seed: none (pinned)，遵循已确认的紧凑桌面编辑器方案。FINISH：以深／浅色、中／英文和最小 1024×680 渲染及独立 finish review 复核为准，既有 setup drift 仅报告。

颜色扩展交付复核：四组桌面渲染（1024×680／1440×900、深浅色与中英文）、核心与后台交互验证通过；专用 reviewer 不可用，使用独立代理替代。初审唯一实质问题是深色高亮色数对比度，沿用 `--selected-text` 修正后，鼠标／键盘高亮为深色 5.84:1、浅色 8.12:1，独立 verdict 将该问题判为 resolved，disposition: ship。DESIGN.md 与 design.json 均保留，detector 仅报告已有色相条色值／圆角 advisory；既有 setup drift 不属于本次修复。Mac／Windows 产物已更新，包内 7 个构建文件与 out 一致、ZIP CRC／DMG 校验通过；Windows 尚未真机运行。

THESIS：用户选择“常规深色编辑器”。以成熟桌面编辑器的密度和可读性完成工作台；画布优先，静态文档收起时间轴。

本次扩展：用户要求浅色/深色及中文/英文切换。深色保留上述方向；浅色用同样的密度、边框与低饱和蓝选中态。顶栏直接操作并持久化偏好，所有界面文案、工具提示及自定义系统菜单随语言切换；用户输入的素材名、图层名与动作名保持原文。帮助窗口首先显示多帧绘制步骤，默认从顶部打开。

本轮具体调整：主题切换仅保留当前状态的月亮/太阳图标；语言按钮显示当前“中 / EN”，点击切换，无下拉框。画布上按住 Space 临时拖动，时间轴区域按 Space 播放/暂停，⌘Z 撤销、⌘⇧Z 重做，R 矩形、L 直线；Tab 仍可导航，按钮焦点不屏蔽编辑快捷键。新增 W 魔法选取：连续同色、颜色范围、0–255 容差和当前图层采样，选区按真实轮廓参与编辑。提示在停留 500ms 后出现，右下帮助改为问号，移除底部快捷键文字和左下色块；α 保留透明像素锁定并用短提示解释。调色板常驻调色器、Godot 导入和紧凑中性结构延续上一轮。

OWN-WORLD：中性炭灰画布、深灰面板、较亮灰控件、低饱和蓝选中态。系统 UI 字体与等宽数字；2–3px 控件圆角，统一描边图标，明确边界，无金色导出按钮或浮动缩放胶囊。

取色／填充与 Windows 扩展：吸管和油漆桶鼠标直接沿用工具栏 Lucide 图形，28px 黑白双描边，热点分别位于吸管尖端与桶嘴。Alt 临时取色时显示吸管，松开恢复原工具。Windows x64 使用 Ctrl 替代 ⌘，提示与帮助随平台显示，保留原生标题栏和窗口按钮；Mac 的交通灯留白保持原样。新增安装包和解压版，Windows 原生安装／运行仍需实际 Windows 机器验证。

STORY：新建或导入图片，精确修整，复制动作帧，用洋葱皮检查，命名动作并一键导出。错误指向具体环节，长任务显示进度。

图片导入扩展：导入窗口默认「原尺寸导入」，新素材按原图尺寸建立，颜色和透明度原样保留；当前画板的新图层按 1:1 居中放入，超出时明确提示裁切及完整保留的入口。转换模式单独呈现宽高、取景、采样与颜色选项，预览数据保留自身尺寸，更新完成后才允许应用。选择图片与取消导入保持当前编辑，仅在确认建立新素材时处理未保存修改。窗口延续中性双栏与紧凑按钮；短窗口滚动内容区域，保留模式选择、关闭与底部操作。

FIRST VIEWPORT：38px 文件栏、34px 属性栏、44px 左工具栏；中央画布与底部平面缩放状态行；右侧 232px 调色板和图层同时显示，预览默认收起。动画帧格使用 56px 列宽与 26px 图层行。导出在右上，画笔大小与 Pixel-perfect 同行。

FORM：seed:ca4379c3a961ea38。用户选择本轮 standing exit，原话“常规深色编辑器”；产品约束优先于赋值方向。联网重试后仍无挑战者及质量参考板。Aseprite 与 macOS 桌面控件作为已知工艺参照。

SIGNATURE：时间轴以连续帧格共享列选中态，当前帧与活动图层交点有明确完整边框。属性、调色板、图层和帧格统一密度。弹窗仅在聚焦任务时短暂显现，其他操作即时反馈。

FINISH：unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## 参考图扩展

THESIS：用户确认“可以”，批准在画布背后添加多张参考图，任意调整展示位置、大小和透明度。参考独立于像素图层。

OWN-WORLD：继承常规桌面编辑器的中性深浅主题、232px 侧栏、系统字体和紧凑控件。只在调整模式显示矩形边界与四角手柄。

STORY：展开右侧参考，添加 PNG/JPG/WebP，拖动位置、四角缩放或输入坐标尺寸；透明度默认 50%，可隐藏、替换和删除。完成调整恢复绘制。参考原图随 .pxdoc 保存，所有动画帧共用，不进入 PNG 或 Godot 导出。

FIRST VIEWPORT：参考位于图层与预览之间，默认收起；展开后直接显示添加、文件行和选中项设置。工作区允许参考超出画板，缩放和平移保持对齐。

FORM：seed: none (pinned)。用户要求“添加参考在画布背后，参考的展示大小和位置可以随意调整，以及透明度”，已批准沿用现有工作区和上述入口。

SIGNATURE：显示变换保留原图；默认锁定比例，可关闭后拉伸。拖动/透明度实时预览，一次手势一次撤销；中心、适应画布、原始尺寸直接恢复定位。

FINISH：unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## 画布尺寸、笔触透明度与空格扩展

THESIS：继续沿用紧凑编辑器，直接调整画布、笔触和查看位置。

OWN-WORLD：继承中性深浅主题、34px 属性栏和系统字体，数值使用等宽数字。

STORY：点击画布尺寸或菜单「画布尺寸」调整宽高，默认透明扩边或裁切并保留 1:1 像素；可选最近邻缩放。画笔与橡皮各记住不透明度，绘制工具共用绘制值。所有帧、图层、基准点与参考同步定位，可撤销。

FIRST VIEWPORT：左上画布尺寸成为小型按钮；属性栏在笔触大小后显示紧凑滑杆、百分比。尺寸窗口保留宽高、原内容定位、裁切提示和应用按钮。

FORM：seed: none (pinned)。用户要求“在上面画布 按住空格 是切换到拖动到手 在下面动画帧里面才是播放和暂停”。

SIGNATURE：空格临时显示手掌，拖动时显示抓握，松开恢复所选工具。时间轴空格只切换一次播放状态；输入框保留自身键盘操作。低透明度在同一笔内不重复叠加，不同笔正常叠加。

FINISH：unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

用户已批准完整计划并要求直接编码，随后在方向确认中选择常规深色编辑器。采用 code-led 路径；替换旧视觉系统并保留编辑功能。

## 动画导入与基准点扩展

THESIS：在现有编辑工作区补全外部动画素材的导入与定位。用户已批准“按照你的优先级 开始补”：图集选格和按行建动作、PNG 序列批量导入、角色基准点；继承现有布局。

OWN-WORLD：沿用已有深浅主题、系统字体、紧凑控件及低饱和选中边框；图集以可点击的网格覆盖真实像素，不引入装饰性图例。

STORY：选择图集帧或多张 PNG，确认排序、动作和时长，按原尺寸建立可编辑动画；选择中心、脚底中心或自定义基准点，保存至项目并用于 Godot 场景定位。

FIRST VIEWPORT：导入窗保留左预览、右设置和底部主操作。图集上方显示全选、清空及选中数，行名只在按行建动作时出现。序列显示文件列表、当前帧预览和公共画板尺寸。基准点在独立小窗口中显示十字定位及坐标。

FORM：seed: none (pinned)。用户要求“按照你的优先级 开始补”，本轮是现有 Operate 表面的局部扩展。

SIGNATURE：点选图集立即更新选中边框及帧数；序列保留 RGBA，大小不同时透明补齐；基准点与裁边、倍率和文档变换同步。检查在后台执行，避免反复打开关闭应用。

FINISH：unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
