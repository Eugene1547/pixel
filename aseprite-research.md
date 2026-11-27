# Aseprite 深度研究与像素工具设计依据

研究日期：2026-11-26  
适用场景：本地 Electron 像素素材工具，兼顾图片转换、手绘和 Godot 角色动画。

## 1. 核心结论

Aseprite 的核心是**按像素精确绘制、按帧制作动画、按游戏引擎要求导出素材**。官方直接将其定义为 animated sprite creator，图层和帧是两个独立维度。借鉴它时，最有价值的是这种数据结构和创作流程，而不是照搬所有菜单。[1][2][3]

“同一张图，切分区域作为动画播放”的理解正确：这张图通常叫 **Sprite Sheet（精灵图集）**。例如四张 32×32 的动作帧可以排成一张 128×32 PNG，播放时依次显示其中的四个矩形。它也可以排成多行，或输出四张独立 PNG。**创作时仍然编辑各个帧；图集是保存给引擎的表示方式。**[5][15]

对本项目，建议一次完成以下闭环：图片转像素或新建画布 → 绘制与修整 → 复制帧制作动作 → 洋葱皮与播放预览 → 按 `idle`、`walk`、`attack` 等命名动作 → 一次导出 Godot 可用资源。默认导出为 **PNG 图集 + SpriteFrames `.tres` + AnimatedSprite2D `.tscn`**，同时提供静态 PNG、逐帧 PNG 和图集 JSON。动画、图集和 Godot 资源生成均属于这次交付。

这一建议来自 Aseprite 的帧与图集格式、Godot 的原生动画 API，以及独立维护的 Aseprite Wizard 导入器三方面的核对。当前结论属于文档及源码验证；本轮没有在实际 Godot 编辑器中加载生成资源。[8][16][20][21]

## 2. Aseprite 的产品结构

### 2.1 时间轴不是一排图片那么简单

| 概念 | 在 Aseprite 中的作用 | 对本工具的意义 |
| --- | --- | --- |
| Sprite / 文档 | 画布尺寸、颜色模式、图层和全部帧的容器 | 静态图是只有一帧的文档，动画不用另建一种编辑器 |
| Layer / 图层 | 横跨时间轴，拆开轮廓、底色、阴影、背景等内容 | 图层的显隐、锁定和顺序独立于帧 |
| Frame / 帧 | 某个时间点的画面，带有播放时长 | 播放的是该帧所有可见图层合成后的结果 |
| Cel / 帧格 | 一个图层在一个帧中的图像及位置 | 时间轴的行是图层、列是帧，交叉格存放 cel |
| Linked cel / 链接帧格 | 多个 cel 共享图像和位置，编辑会传播 | 固定背景能只改一次；独立复制与链接复制必须明确区分 |
| Tag / 动作标签 | 给一段帧命名，并指定播放方向 | 导出后映射为 Godot 中的命名动画 |
| Slice / 切片 | 带边界、九宫格中心或枢轴信息的区域元数据 | 适合 UI 切片和定位，不等同于动画帧 |
| Tileset / Tilemap | 可复用地块及其排列 | 属于地块编辑系统，不能与普通动画时间轴混为一谈 |

上述结构由官方时间轴、链接帧格、文件格式及切片资料支持。[3][6][8][9][25][26]


例如“角色 + 固定影子”有两个图层、六个动作帧：角色层有六个可独立修改的 cel，影子层可以使用链接 cel。第二帧的角色手臂改变，不影响第一帧；修改链接的影子则影响其全部关联帧。这比保存六张已合成 PNG 更适合继续创作。[6]

本工具应默认**独立复制帧**，链接复制作为明确操作，并在时间轴显示链接标记。底层为节省内存而使用写时复制，不应让用户误以为普通复制会联动。

### 2.2 为什么不能只存一张大图集

图集存储方便引擎取图，但不便表达图层、帧时长、多个动作、空白帧和共享内容。直接把编辑模型做成大图，还容易让框选和填充跨越帧边界。

合适的文档模型是：

```text
文档
├─ 画布尺寸、调色板
├─ 图层列表
├─ 帧列表：每帧 durationMs
├─ 帧格：frameId × layerId → 图像内容
└─ 动作：名称、成员帧、方向、循环、速度

导出时：合成各帧 → 排列图集 → 写出引擎资源
```

这是对 Aseprite 数据结构的产品取舍，不意味着必须实现其 `.aseprite` 二进制格式。[8]

## 3. 用 Aseprite 制作动画的实际路径

1. **建立统一画布。** 例如角色各帧均使用 32×32，脚底位置保持一致。把轮廓、底色、影子分层。
2. **完成关键姿势。** 先画站立或走路的主要姿势；图片转换可以提供底稿，但姿势和轮廓仍需编辑。
3. **复制帧再修改。** 增加下一帧，移动脚、手臂或身体；普通复制形成独立内容。
4. **打开洋葱皮。** 半透明显示前后帧，用于对齐身体和观察动作轨迹；官方支持前后帧数量等设置。[11]
5. **设置时长并预览。** Aseprite 为帧保存毫秒时长，帧不必等速。预览速度调整与修改素材时长是不同操作。[8][10]
6. **标记动作范围。** 给若干帧设置 `idle`、`walk`、`attack` 标签；支持正向、反向、往返等方向。[4][8]
7. **导出。** 选择图集布局或逐帧 PNG，并附带元数据；将动作名称和时长转换到目标引擎。[5][12][27]

示例：四帧走路使用 `100、100、150、100ms`，完整周期是 450ms。第三帧停留更久是动作设计的一部分，不能导出时统一改成四帧等时长。这个例子用于说明时长规则，不是测量数据。

洋葱皮只帮助绘制，不应出现在导出 PNG 中；网格、选区、光标和透明棋盘格也属于界面覆盖层。

## 4. 绘制与色彩：哪些能力值得借鉴

### 4.1 Pixel-perfect 的准确含义

Pixel-perfect 针对自由画笔路径清理多余角点。连续路径形成 L 形转折时，多余的中间点可能造成阶梯局部变厚；Aseprite 的实现会回看路径、移除冗余点，并恢复该位置原有的内容。[14]

它不等于“所有画笔都保证艺术效果”，也不等于自动抗锯齿。实现重点是整数坐标、快速移动时的路径补齐，以及修正笔画时不能误擦旧图。

本工具应首先可靠实现 **1px 自由画笔**：默认开启 Pixel-perfect；较大画笔使用普通像素笔刷。验收包括八方向曲线、急转弯、回头、自相交、画布边缘和已有图案上的笔画。对于颜色覆盖，应根据原始内容和仍然有效的路径重新合成，不能把被删除的角点简单清成透明。

### 4.2 RGBA、索引色和“限制到调色板”

Aseprite 支持 RGBA、灰度和索引色。索引色把像素关联到调色板条目，官方说明最多 256 色；修改条目能改变对应像素的颜色。[1][7]

“使用画板调色板”不要求本工具实现索引色文件。统一 RGBA 存储可以满足需求，配合两个独立动作：

- **限制绘制颜色**：新画的像素只使用当前色板。
- **重新映射已有内容**：将现有图像映射到新色板，预览后提交，可撤销。

只更换色板时，不应静默重染已经画好的动画。改色板条目时，应明确“仅改色板”或“替换文档中的对应颜色”。这是本工具的建议交互，与 Aseprite 的索引色语义需要区分。

### 4.3 功能取舍矩阵

| Aseprite 能力 | 解决的问题 | 本次交付决定 |
| --- | --- | --- |
| Pixel-perfect、整数画笔 | 单像素线条清理与落点精确 | 纳入，先保证 1px |
| 填充、吸管、形状、选区 | 基本绘制与修整 | 纳入 |
| 多帧、多图层、帧格 | 可编辑动画结构 | 纳入，从数据模型开始支持 |
| 洋葱皮、播放、帧时长、动作标签 | 快速制作和检查动画 | 纳入 |
| 链接帧格 | 共用背景或重复内容 | 纳入明确的链接/解除链接操作 |
| 多帧变换 | 保持整个动作的位置一致 | 纳入选中帧/当前动作的整数移动和翻转 |
| 图集与逐帧 PNG | 引擎取图与互通 | 纳入，增加原生 Godot 资源导出 |
| Tiled mode | 检查地块接缝 | 纳入轻量 3×3 重复预览 |
| Alpha lock / Shading ink | 不越出已有轮廓、沿色阶明暗绘制 | Alpha lock 纳入；专用 Shading ink 不作为验收条件 |
| 对称、复杂自定义笔刷、压力感应 | 更广泛的绘画习惯 | 不纳入本工具范围 |
| RotSprite 任意角旋转 | 降低像素画任意角旋转的失真 | 不纳入；提供 90° 整数旋转和翻转 |
| Slice 九宫格、Tilemap/地形编辑 | UI 元数据与关卡工具链 | 不纳入；普通地块图片仍可制作 |
| Lua、CLI、非线性历史、插件系统 | 大规模自动化与扩展 | 不纳入；保留普通撤销、恢复和快捷导出 |
| `.aseprite` 文件读写 | 与原软件直接往返 | 不纳入；通过 PNG、图集和 JSON 互通 |

能力存在性由官方 README、ink、shading、rotation、tilemap 和 slice 文档支持；“纳入/不纳入”属于针对本项目的设计判断。[1][22][23][24][25][26]

### 4.4 图片转换与 Aseprite 的关系

Aseprite 的优势是精确编辑和动画组织。缩小、限色、抖动可以形成像素化结果，但并不能证明照片已被自动概括为适合游戏的像素角色。

本工具应把图片转换当成更顺手的入口：保留原图、取景、目标分辨率、原色或限色、即时预览，然后直接进入同一编辑文档。最近邻采样保留被采到的实际颜色；色板映射输出色板中的颜色；两种模式不要混淆。转换得到的帧可以继续画，也能作为动画第一帧。

## 5. 动画导出格式比较

| 输出 | 包含内容 | Godot 使用方式 | 适合本项目的默认程度 |
| --- | --- | --- | --- |
| 单张 PNG | 当前帧像素与透明度 | Sprite2D / 普通纹理 | 静态素材默认 |
| 逐帧 PNG | 多张独立画面 | 添加到 SpriteFrames | 支持；没有附带资源时仍需配置 |
| 规则 Sprite Sheet PNG | 多帧排列在同一纹理 | 从图集中选择帧，或 AtlasTexture 区域 | 动画图像默认 |
| PNG + JSON | 图像、区域、时长、标签等 | 由导入器或转换工具解析 | 通用互通选项 |
| PNG + `.tres` | 图像和原生 SpriteFrames 动画 | 赋给 AnimatedSprite2D 的 `sprite_frames` | Godot 资源默认 |
| PNG + `.tres` + `.tscn` | 增加已配置的 AnimatedSprite2D 节点 | 将场景拖入项目场景树 | 最便捷的 Godot 导出 |
| GIF | 压缩后的动画预览 | 不作为本工具的 Godot 精灵动画交付格式 | 本次不纳入 |
| `.aseprite` | 原软件的图层、帧和编辑数据 | 需要专用导入工具或导出转换 | 本次不纳入 |

Aseprite 支持横排、竖排、按行/列和紧凑打包等图集布局。JSON 可包含 `frame` 区域、`duration`、`sourceSize`、`spriteSourceSize`、`trimmed`、`rotated` 和 `frameTags`；官方 CLI 还提供 JSON array/hash、裁边、间距与合并重复图像等选项。[5][12][13]

**JSON 是说明书，PNG 是画面，Godot 的 SpriteFrames 是可播放的动画资源。** Godot 官方的手动工作流是从图片或图集选帧；不能把“导出了 Aseprite JSON”直接等同于“已经生成 Godot 动画”。Aseprite Wizard 的源码正是在这些表示之间完成转换。[15][20][21]

Godot 原生还有两种常见组织方式：**AnimatedSprite2D + SpriteFrames** 管理命名动作和各帧时长，适合本工具的默认输出；**Sprite2D 的 hframes/vframes + AnimationPlayer** 按规则网格选择 `frame`，适合将帧切换与其他节点属性动画一起编排。本工具不需要为了前一种方式生成每帧独立文件，同一 PNG 的 AtlasTexture 区域即可。[15][16][17]

本工具优先使用等尺寸规则图集，不做逐帧旋转打包。小型角色动画通常更需要对齐稳定、结果透明，而不是最大化压缩纹理面积。这是工程取舍，不是对打包格式的功能限制判断。

## 6. Godot 对接的具体规则

### 6.1 推荐导出文件与使用步骤

假设 Godot 项目内选择的目录是 `assets/player/`：

```text
assets/player/
├─ player.png       # 全部动画帧的等尺寸图集
├─ player.tres      # SpriteFrames：动作名、区域、时长、循环
└─ player.tscn      # AnimatedSprite2D：引用 player.tres，设置 Nearest
```

首次选择输出目录后，工具通过祖先目录中的 `project.godot` 确认项目根，生成 `res://assets/player/...` 引用并记住位置。修改动画后快速导出更新同一组文件。

使用时，等待 Godot 导入 PNG，拖入 `player.tscn`；在 Godot 选择或通过脚本播放 `idle`、`walk` 等动作。已有角色节点时，只使用 `.tres` 赋给其 AnimatedSprite2D 也可以。这里的自动资源生成是本工具计划实现的能力，不是 Aseprite 原生自带的输出。

### 6.2 毫秒不能直接写成 FPS

Godot 4.3 的 SpriteFrames 每个动画有 FPS，每个帧另有**相对时长**。官方公式为：[16]

```text
实际秒数 = 帧相对时长 / (动画 FPS × abs(播放速度))
```

正常播放速度为 1，选择任意正的基准 FPS `F`，转换为：

```text
帧相对时长 = durationMs × F / 1000
```

例如使用 `F=10`，`100、100、150、100ms` 对应 `1、1、1.5、1`。这能保留非均匀时长；把所有相对时长写成 1 会丢失第三帧的停留。

若本工具为动作保存速度倍率 `S`，则实际导出时长是 `durationMs / S`，相对时长再按上述公式转换。预览和导出必须使用同一时序计算，不能让界面播放正确、文件输出错误。

### 6.3 正向、反向和往返

Aseprite 标签有方向；文件格式还描述了反向往返及重复次数等字段。[4][8] 为减少 Godot 4.x 版本差异，本工具以 4.3 已有的 `SpriteFrames` 能力为基准：**把方向展开成帧引用顺序，使用普通 loop 布尔值**，不依赖较新分支的循环模式字段。[16]

以四帧为例：

| 设置 | 导出的帧引用顺序 |
| --- | --- |
| 正向循环 | `0, 1, 2, 3`，随后回到 `0` |
| 反向循环 | `3, 2, 1, 0`，随后回到 `3` |
| 往返循环 | `0, 1, 2, 3, 2, 1`，随后回到 `0` |
| 正向一次 | `0, 1, 2, 3`，结束后停在最后帧 |
| 往返一次 | 本工具约定为 `0, 1, 2, 3, 2, 1, 0`，结束 |

往返循环不要额外重复端点，否则转向处会无意多停一次。一帧和两帧动作要单独处理。相同图片可以共用图集区域，但**重复停留和空白帧不能从时间轴中删除**。本工具的一次播放语义应明确，并不声称完全复制 Aseprite 所有 repeat 组合。

### 6.4 防止素材在播放时抖动

默认每帧保留同一画布宽高，角色脚底或中心位置由绘制阶段保持。每帧独立透明裁边会改变尺寸与中心，直接切图后容易产生位置跳动。

Godot AtlasTexture 有 `region` 和用于恢复逻辑边界的 `margin`；Aseprite JSON 也能保存原尺寸和裁切偏移。[13][17] 若以后选择采用复杂裁切，需要正确恢复这些信息。**本次 Godot 动画默认完整帧边界，提供的紧缩选项仅使用所有导出帧共同的裁切框**，并明确显示裁切后中心变化；不做逐帧独立裁边。

图集单元之间的透明间距不属于角色画布；导出元数据中的区域要避开间距。1× 是游戏素材默认，整数放大用于明确选定的输出场景。

### 6.5 清晰度与文件路径

Godot 4 的纹理过滤由 CanvasItem 或项目配置控制。PNG 本身不能保存“关闭过滤”。`.tscn` 可以给 AnimatedSprite2D 设置 `texture_filter = 1`，即 Nearest；只导出 `.tres` 时，使用它的节点仍需使用合适过滤设置。普通 2D 像素画适合 Lossless 导入。[18][19]

导出器还需要做到：

- Godot 项目内使用有效的 `res://` 路径；不写开发机器的绝对路径。
- 项目外导出使用相对资源路径的可搬运文件组，整组复制后仍可解析；需要实际引擎验证。
- 正确转义空格、中文和引号；文件名与动画名分别处理。
- 先生成到临时目录，再替换输出；失败时保留上次可用结果，并指出具体失败文件。
- 不依靠用户安装 Aseprite 或 Godot 插件完成本工具自身的导出。

这些属于本工具的兼容与可靠性要求，不是已完成的实测结果。

## 7. Aseprite Wizard 提供了什么证据

Aseprite Wizard 是第三方维护的 Godot 编辑器导入插件，可将 Aseprite 导出结果转换为 SpriteFrames 等资源。它依赖创作/导入时的流程；README 说明导入后的运行不需要该插件继续参与。[20]

其 SpriteFrames creator 实际读取图集元数据，创建 AtlasTexture、按标签构建动画，并换算帧时长。这为“图集 + 元数据 → Godot 原生动画资源”的路线提供了独立实现证据。[21]

对本工具的启示是直接生成最终资源：自己的文档已经拥有帧和动作数据，不需要先调用 Aseprite CLI，再让用户安装插件转换。只有导入外部 Aseprite 图集时，才需要解析其 JSON。不能把插件支持的所有功能都当成本工具已经具备的能力。

## 8. 完整交付的边界

本次应交付可安装的 macOS Electron 应用，以及以下可实际走通的任务：

| 任务 | 完成条件 |
| --- | --- |
| 图片做成像素底稿 | 导入 → 取景 → 分辨率/色板 → 应用 → 可继续手绘 |
| 绘制静态素材 | 精确画笔、填充、形状、选区、1/2px 位移 → PNG |
| 制作角色动画 | 帧/图层、复制、洋葱皮、时长、动作、播放 → 保存可编辑项目 |
| 使用现有图集 | 指定帧尺寸和间距，或读取受支持 JSON → 得到可编辑帧 |
| 给 Godot 使用 | 一次生成 PNG/`.tres`/`.tscn` → 原生加载、播放和再次导出 |
| 持续修改 | 保存重开、撤销重做、异常恢复、记住导出位置 |

开发内部仍需先建立数据模型和像素核心，再接界面、导出和验证；这些是实现依赖，不是让用户等待不同产品版本。高级 Tilemap、Lua、复杂笔刷、GIF 和 `.aseprite` 编解码不作为此次产品范围，避免为了仿制整套 Aseprite 拖长交付。

## 9. 证据强度、未决项与验证要求

| 结论类别 | 证据与可信度 | 实用边界 |
| --- | --- | --- |
| Aseprite 的帧、图层、颜色、工具能力 | 官方文档、仓库和格式说明，可信度高 | 多篇官方材料属于同一来源体系，不算多个独立产品验证 |
| Godot 的时长和纹理区域机制 | 固定在 Godot 4.3 的类定义，可信度高 | 不据此声称所有历史 4.x 小版本均已测试 |
| 动作与图集可以转换为 Godot 资源 | 两套官方规范与独立 Wizard 实现相互印证，可信度高 | 本工具的具体序列化文件仍需实际加载验证 |
| 等尺寸图集、完整帧边界和一次导出更适合本需求 | 工程判断 | 需通过实际创作流程验证交互是否足够快 |
| 安装包、绘制延迟、内存上限、导出耗时 | 本轮没有实测 | 不给未经测量的耗时、兼容率或完成日期 |

验证样例应包含非均匀帧时长、反向与往返、单帧动作、透明空白帧、重复图像、多个动作、图集间距、中文路径和整个文件组搬移。最终需在真实 Electron 安装包和至少 Godot 4.3 的编辑器/运行环境中完成闭环。

Aseprite 的仓库公开源码，但主程序和官方二进制由 EULA 管理，部分子库才采用 MIT；不能将整个项目当成宽松许可证代码库。[1] 本工具采用行为与格式参考、独立实现算法。本轮未核实当日销售价格或最新发行版本，因此不提供购买价格和“最新版”结论。

## 10. 来源

以下均为本轮实际读取的材料。官方文档正文优先引用 `aseprite/docs` 仓库；部分补充页面通过 `aseprite.app` 文档站读取，相关核心结构另由官方仓库或格式说明核对。Godot 动画教程用于流程说明，关键 API 固定使用 4.3 定义。

1. [Aseprite 官方 README：定位、功能、维护者与许可证](https://raw.githubusercontent.com/aseprite/aseprite/main/README.md)
2. [Aseprite 官方文档：Animation](https://raw.githubusercontent.com/aseprite/docs/main/animation.md)
3. [Aseprite 官方文档：Timeline](https://raw.githubusercontent.com/aseprite/docs/main/timeline.md)
4. [Aseprite 官方文档：Tags](https://raw.githubusercontent.com/aseprite/docs/main/tags.md)
5. [Aseprite 官方文档：Sprite Sheet](https://raw.githubusercontent.com/aseprite/docs/main/sprite-sheet.md)
6. [Aseprite 官方文档：Linked Cels](https://raw.githubusercontent.com/aseprite/docs/main/linked-cels.md)
7. [Aseprite 官方文档：Color Mode](https://raw.githubusercontent.com/aseprite/docs/main/color-mode.md)
8. [Aseprite 官方文件格式说明](https://raw.githubusercontent.com/aseprite/aseprite/main/docs/ase-file-specs.md)
9. [Cel 文档](https://aseprite.app/docs/cel/)
10. [Frame Duration 文档](https://aseprite.app/docs/frame-duration/)
11. [Onion Skinning 文档](https://aseprite.app/docs/onion-skinning/)
12. [CLI 文档：图集、JSON、裁边和批处理选项](https://aseprite.app/docs/cli/)
13. [Aseprite 作者的实际 JSON array 导出示例](https://gist.github.com/dacap/a32adb9248320326733a)
14. [Aseprite 官方 Pixel-perfect 实现：IntertwineAsPixelPerfect](https://raw.githubusercontent.com/aseprite/aseprite/main/src/app/tools/intertwiners.h)
15. [Godot 官方 2D 精灵动画教程](https://raw.githubusercontent.com/godotengine/godot-docs/master/tutorials/2d/2d_sprite_animation.rst)
16. [Godot 4.3 SpriteFrames 类定义：FPS 和相对帧时长](https://raw.githubusercontent.com/godotengine/godot/4.3/doc/classes/SpriteFrames.xml)
17. [Godot 4.3 AtlasTexture 类定义：region、margin、filter_clip](https://raw.githubusercontent.com/godotengine/godot/4.3/doc/classes/AtlasTexture.xml)
18. [Godot 4.3 CanvasItem 类定义：Nearest 过滤](https://raw.githubusercontent.com/godotengine/godot/4.3/doc/classes/CanvasItem.xml)
19. [Godot 4.3 图片导入文档](https://raw.githubusercontent.com/godotengine/godot-docs/4.3/tutorials/assets_pipeline/importing_images.rst)
20. [Aseprite Wizard：Godot 导入插件与使用说明](https://github.com/viniciusgerevini/godot-aseprite-wizard)
21. [Aseprite Wizard 的 SpriteFrames creator 实现](https://raw.githubusercontent.com/viniciusgerevini/godot-aseprite-wizard/godot_4/addons/AsepriteWizard/creators/sprite_frames/sprite_frames_creator.gd)
22. [Rotate 文档：Fast、RotSprite 和旋转中心](https://aseprite.app/docs/rotate/)
23. [Ink 文档：Alpha lock、合成和着色](https://aseprite.app/docs/ink/)
24. [Shading 文档](https://aseprite.app/docs/shading/)
25. [Slices 文档：区域、九宫格和 pivot](https://aseprite.app/docs/slices/)
26. [Tilemap 文档](https://aseprite.app/docs/tilemap/)
27. [Exporting 文档](https://aseprite.app/docs/exporting/)
28. [Impeccable 官方仓库：本项目界面 skill 的安装来源](https://github.com/pbakaus/impeccable)

配套产品与实现方案见 [pixel-tool-plan.md](./pixel-tool-plan.md)。Impeccable 4.11.1 已安装；本轮仍处于研究与规划，未开始应用实现。
