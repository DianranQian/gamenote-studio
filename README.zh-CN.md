# 游戏手记 · GameNote Studio

[中文](README.zh-CN.md) · [English](README.md)

> ⚠️ **项目状态：早期高强度开发中（Early Alpha）**
>
> 底层正在重构（画布交互、数据安全、文件管理），**暂不提供官方预编译安装包**，GitHub Releases 已清空。
>
> 想体验或参与测试，请克隆源码后本地构建（需要 Node.js 22+）：
>
> ```bash
> git clone https://github.com/DianranQian/gamenote-studio.git
> cd gamenote-studio
> npm install
> npm run dev          # 浏览器里跑
> npm run desktop:dev  # 桌面版（Electron）
> ```
>
> 目前版本仍有已知问题，可能损坏项目文件，请先备份自己的项目文件夹。

本地优先的游戏 / 软件设计工作台。用一张无限画布把角色、任务、流程、数值、架构、界面和参考素材放在一起，所有资源都留在你自己的项目文件夹里。

**GameNote Studio** turns a game or software project folder into an explorable design canvas. Characters, quests, systems, levels, UI, docs and real assets sit on one infinite canvas, wired together and previewed in place. It is local-first: files are read where they are, never copied into a database. Open source under MIT, with Windows and Linux desktop builds. The interface switches between Chinese and English from Settings.

界面是童话手账风：奶油纸张、暖色墨水、蜂蜜 / 珊瑚 / 叶子三种强调色、虚线接缝和不规则卡片。设置里另有深色和素白两套主题，以及会收窄侧栏的紧凑密度。

![游戏手记实际操作](docs/screenshots/demo.gif)

_一小段循环：平移画布、选中节点、从节点库放一个新节点，再打开关系图谱。_

![游戏手记主界面](docs/screenshots/hero.jpg)

| 纸墨 | 深色 | 素白 |
| --- | --- | --- |
| ![纸墨主题](docs/screenshots/hero.jpg) | ![深色主题](docs/screenshots/theme-dark.jpg) | ![素白主题](docs/screenshots/theme-light.jpg) |

## 功能

- **无限画布**：自由拖动、缩放、框选、打组、对齐吸附、图层前后顺序。
- **多项目隔离**：每个接入的文件夹就是一个独立项目，各自拥有自己的画布，切换项目不会串图；项目之间在资源面板里有明确分界。
- **新建项目**：顶栏「新建项目」选一个父文件夹，自动创建同名子文件夹、空白 `canvas.gnote.json` 和 `README.md`；已有工程仍然可以原地接入，不会被复制。
- **多画布**：`canvas.gnote.json` 是项目总览，`canvases/*.gnote.json` 是平级画布，`canvases/<name>/` 放子画布；顶栏切换器和左侧独立的画布面板同步，切换前先保存，写盘失败或冲突就不切走，撤销历史按画布隔离。
- **中英双语**：在设置里切换中文 / English，立即生效并记住选择；节点库、检查器、编辑器与操作提示都会跟随。
- **三套主题与界面密度**：纸墨、深色、素白三套色调；舒适 / 紧凑两档密度，紧凑模式会收窄顶栏、工具栏和侧栏，给画布留出更多空间。
- **N 种节点**（N 以节点库实际数量为准）：文本、便签、标题文字、评论、网址链接、文件附件、待办清单、日期倒计时、Markdown、图片、精灵动画、3D 模型、2D 关卡、3D 关卡、音频、视频、画布，以及角色、任务、物品、场地、建筑、流程、对话、技能树（无限层级画布，可平移缩放、拖拽换层、拖出前置连线）、地图、数据表、时间线、用户故事、架构、状态机、API、ERD、用户流程、组件树、测试用例、UI 布局和自定义模组。
- **领域模块**：节点库按通用创作、媒体预览、游戏研发、产品设计、小说创作、视频分镜、知识管理、TRPG 与互动叙事、自定义分组，不做的方向可以直接关掉。关掉只是节点库不再列出，画布上已有的节点照常显示、编辑、保存。开关只存在本机偏好里，不写进画布文件。
- **节点引用**：正文里写 `[[节点标题]]`（或 `[[标题|别名]]`）就能连到另一个节点。检查器显示「引用了 / 被引用」，节点改名时会自动改写指向它的引用，别名保留；解析不到的目标标成缺失，不会猜成别的节点。
- **关系图谱**：一个面板画出当前画布所有节点的引用和连线，按模块着色和筛选，并统计孤立节点；点节点直接跳回画布。
- **把项目文件拖到节点上**可以设成只读参考来源（记 `ref` 路径），不会修改或复制源文件。
- **手动编辑每个节点**：2D 关卡是无限地图，左侧是绘制工具和调色板，右侧是图层与地图信息（Tab 可收起两侧），支持平移缩放、多图层、画笔 / 橡皮 / 填充 / 矩形 / 吸管和逐层透明度；3D 关卡能环绕、平移、缩放，点地面放置体块，导入 GLB 道具并导出 `.glb`；图片编辑器可以裁剪、旋转、翻转和调亮度对比度，默认另存为新资源；Markdown 用 CodeMirror 做语法高亮、工具栏和编辑 / 分栏 / 预览；精灵图有全屏时间轴；音频和视频有波形 / 剪辑器，能设入点出点、循环和调速；数据表可以筛选、排序、复制行并导入导出 CSV / TSV / JSON；数值曲线用 mathjs 求值生成采样点；结构化节点支持 YAML 导入导出，角色卡等表格式节点可以导出 Markdown 表格，关系图能按 dagre 自动排布并导出 Mermaid；流程图和状态机是可交互画布，节点可拖动、端口可拉线、连线带箭头；评论节点是可直接双击编辑的对话气泡；UI 布局设计器可以编辑真正的元素树，支持拖动、缩放、嵌套、横竖自动布局、多选对齐和可复用组件预设。3D 模型节点只做 GLB / glTF 预览，和可编辑的 3D 关卡分开。AI 只是加速器，不是前置条件。
- **画布式编辑器**：技能树、流程图、状态机 / 关系图、时间线、UI 布局、世界地图、数值曲线和测试用例都直接在交互画布上编辑：平移缩放、拖动节点或条形、端口连线、对齐吸附、自动整理和就地编辑。世界地图还可以导入自定义底图；数据表支持列类型、公式列和 Excel 粘贴；角色卡、任务卡、物品卡都可以直接在卡片上双击改字段，并支持头像 / 图标、目标进度条、奖励与合成槽、任务前置 / NPC 关联和状态快速切换。关系图会按关系类型分色并错开双向连线，节点也可以直接从节点库拖入。
- **双向连线**：支持两条独立方向的线，各自写方向文字，中间再写共享关系名。
- **全屏编辑器窗口**：画布只负责预览和摆位；点「编辑」进入全屏编辑器，顶部窗口条可以在画布和已打开的编辑器之间切换，切回画布不会丢草稿。
- **检查器**：节点、分组、连线、线段的属性都可以单独编辑。
- **内容文件化**：开启后节点正文写入 `nodes/<节点标题>.md` / `.json`，文件名直接用节点标题（非法字符自动替换，重名追加 `-2` / `-3`，不再用哈希），改名时同步重命名并删除旧文件；画布文件只保留布局、连线和引用。画布原子写入，覆盖前保留最近 5 份版本在 `.gamenote/history/`，可在「设置 → 版本历史」恢复上一版。删除节点不会悄悄删除正文文件（改名仍会同步移动），资源库顶部的橡皮按钮会把 `nodes/` 和所有画布比对，把未引用文件标为「未使用」并让你确认后清理。可以全局开关，也可以单节点覆盖。
- **分组**：分组框本身占主序号（1、2……），组内成员不抢全局主序号；从组内连出去的节点继承分组的主序号（1.1），位置再靠上也不会抢走 1。跨分组边界的连线在分组边框处截断显示；「整理成思维导图」可以直接处理包含分组的画布，确认后自动解组并保留内部连线。
- **外部修改保护**：打开编辑器前比对来源文件时间戳；有变化时让你选择「重新载入 / 保留当前内容 / 导出为新文件」，检查器里也能随时重新读取。保存状态会区分「已保存到画布」「已写入内容文件」「仅存在本机缓存」，不会静默覆盖外部修改。
- **崩溃恢复**：改动先写本机缓存并留下恢复标记；刷新或异常退出后，下次打开会提示「已恢复上次未保存的画布改动」，可以保存到项目、保留在本机或丢弃后重新读取磁盘。每分钟额外保留一份上一版缓存。
- **导出与分享**：顶栏「导出」（`Ctrl/Cmd + Shift + E`）可以把整张画布或选中的一部分导出成 PNG / PDF / SVG / Markdown / 画布 JSON / ZIP；「节点原生格式」会按节点各自的样子落盘（文本 `.md`、2D 关卡 `.glevel.json`、3D 关卡 `.g3d.json`、其余 `.json`）并附一份清单。导出只在本机生成文件，不上传、不改项目；桌面版走原生保存对话框并记住上次目录。
- **本地优先**：接入项目文件夹后原地读取，不复制、不改动工程；工作区自动保存到本机。
- **桌面版**：Electron 打包，支持 Linux AppImage / deb 与 Windows 安装版 / 免安装版；原生文件 / 编辑 / 视图菜单、最近项目、系统传入 `*.gnote.json`（可直接打开对应画布）和更新偏好都已接入。

## 快速上手

这是一份最短使用说明。界面上的「设置」是滑杆图标，不是项目管理。

1. **新建 / 打开项目**：顶栏「新建项目」选父文件夹，会创建同名子文件夹和空白画布；或者顶栏「项目」→「添加已有文件夹」，接入现成的游戏工程或素材文件夹。应用只读取原文件，不复制资源。
2. **切换语言**：顶栏「设置」→「界面语言」→ 点「中文」或「English」。切换会立即生效，并保存在本机 `localStorage`，不会写进项目文件。
3. **切换主题 / 密度**：同一个设置面板里，「界面主题」可选纸墨、深色、素白；「界面密度」可选舒适 / 紧凑。紧凑模式会收窄顶栏、工具栏和侧栏，给画布更多空间。
4. **放置节点**：在画布空白处点右键，会就地弹出新建节点面板，点选后直接放在右键位置；也可以从左侧「节点库」选节点再到画布上点击。快捷键：`2` 2D 关卡、`3` 3D 模型、`O` 3D 关卡、`S` 精灵动画。
5. **编辑节点**：双击节点正文，或点节点头部的「编辑」，进入全屏编辑器；顶部窗口条可以切回画布，再点编辑器标签继续编辑，草稿会保留。选中后也可以在右侧检查器里改属性。拖节点边缘可以改尺寸。
6. **保存**：`Ctrl/Cmd + S` 保存到项目文件夹；画布写在 `canvas.gnote.json`，文件化节点写在 `nodes/`。右下角会显示「已保存到画布」「已写入内容文件」或「仅存在本机缓存」。保存采用原子写入，覆盖前会把最近 5 份画布留在 `.gamenote/history/`；空画布不会静默覆盖非空文件；如果来源文件被外部改过，重新打开节点时会先让你决定怎么处理。
7. **导出**：顶栏「导出」或 `Ctrl/Cmd + Shift + E`。先选范围（整张画布 / 选中部分），再选格式：PNG（1×–3×）、PDF（单页 A4 宽度）、SVG、Markdown、画布 JSON、ZIP，或「节点原生格式」。导出配色（纸墨 / 深色 / 素白）独立于界面主题，左侧能直接看到预览。
8. **标题文字**：`Shift + H` 或节点库里的「标题文字」，放一块压在节点和图片上的分区标题。它没有卡片边框，只有一层半透明底色，默认浅色底配深色大字，也可以在检查器里切回深色底。双击直接在画布上改字（`Enter` 换行，`Esc` 取消，点空白提交），不弹编辑器；字号、底色和对齐在右侧检查器里调。双击它不会顺手新建便签。
9. **AI 是可选加速器**：设置 → AI 助手，可以接本地 Ollama 或 OpenAI 兼容接口。AI 只把提案放进编辑器草稿，点保存才写回节点；不配置 AI 也能完整手动编辑。

语言、主题、密度、AI Key 都是本机偏好；项目文件里只保存画布和节点内容。

## 开发

```bash
npm install
npm run dev            # http://127.0.0.1:5173
npm run build          # 类型检查 + 生产构建
npm run test:mcp       # MCP 服务读写测试（13 条）
npm run test:meta      # 节点口径、领域模块、引用、倒计时、Electron 安全
npm run test:e2e       # Playwright 全量测试
npm run desktop        # 构建后直接用 Electron 打开
npm run desktop:dev    # 先运行 npm run dev，再打开桌面壳
```

要求 Node 22+。浏览器端建议用 Chrome / Edge，因为项目文件夹读写依赖 File System Access API。

更多文档：[参与开发](CONTRIBUTING.md) · [更新日志](CHANGELOG.md) · [画布文件格式](docs/canvas-format.md) · [截图索引](docs/screenshots.md)

### 端到端测试怎么跑起来的

无头浏览器没有系统文件夹选择器，`e2e/fixtures.ts` 会把 `examples/gamenote-design` 里的真实文件写进 OPFS，再把 `window.showDirectoryPicker` 换成直接返回这个目录。应用代码零改动，测试走的还是真实的文件句柄。

- 第一次跑需要 `npx playwright install chromium`；本机已有缓存时会自动回退到缓存里的 Chromium（可用 `PLAYWRIGHT_CHROMIUM_PATH` 覆盖）。
- 默认端口 5199，避免和正在跑的 dev server 抢 5173。
- MCP 测试不依赖 SDK，直接 `node mcp/server.ts <临时项目>` 用 JSON-RPC 走 stdio，和真实客户端一致。
- `e2e/performance.spec.ts` 会造一张 100 节点（90 便签 + 10 精灵）的画布：验证能打开、平移到空白处后不再渲染节点、保存后数据没被截断；一条验证精灵动画滚出视口后停止绘制、滚回来继续；还有一条确认 100 节点时打开导出面板不卡死、Markdown 导出包含全部便签。
- `e2e/level3d.spec.ts` 覆盖 3D 关卡的点击放置、保存写盘、刷新恢复、`.g3d.json` / `.glb` 导出，以及预览滚出视口后停止绘制（数 `drawElements`）。
- `e2e/level2d.spec.ts` 覆盖无限地图的图层、绘制、缩放平移和保存；`e2e/comment.spec.ts` 与 `e2e/image-editor.spec.ts` 分别覆盖评论气泡和图片裁剪导出。
- `e2e/export.spec.ts` 真的把七种格式下载下来再读：PNG 看文件头、PDF 看 `%PDF-`、ZIP 看 `PK`，Markdown 检查标题 / 来源 / 连线，JSON 再写回画布确认能原样打开；节点原生格式还验了清单和每个文件对得上。

## 打包桌面版

```bash
npm run desktop:build
```

国内网络如果卡在 Electron 下载，可以走镜像：

```bash
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
npm run desktop:build
```

Linux 产物在 `release/`：

- `GameNote-Studio-0.1.6-x86_64.AppImage`：单文件，直接运行。
- `GameNote-Studio-0.1.6-amd64.deb`：Debian / Ubuntu 安装包。
- `linux-unpacked/gamenote-studio`：免安装的目录版，适合快速排查。

AppImage 第一次运行前需要加执行权限：

```bash
chmod +x release/GameNote-Studio-0.1.6-x86_64.AppImage
./release/GameNote-Studio-0.1.6-x86_64.AppImage
```

如果系统没有 FUSE，可以用：

```bash
./release/GameNote-Studio-0.1.6-x86_64.AppImage --appimage-extract-and-run
```

### Windows

在 Linux 上交叉打包 Windows（需要 Wine），或者在 Windows 上直接运行：

```bash
npm run desktop:build:win
```

镜像下载：

```bash
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ \
ELECTRON_BUILDER_BINARIES_MIRROR=https://npmmirror.com/mirrors/electron-builder-binaries/ \
npm run desktop:build:win
```

产物：

- `GameNote-Studio-Setup-0.1.6-x64.exe`：安装版，可以改安装目录，创建桌面和开始菜单快捷方式。
- `GameNote-Studio-0.1.6-x64.zip`：免安装版，解压后运行 `GameNoteStudio.exe`。

安装包目前没有代码签名，Windows 第一次运行可能提示“Windows 已保护你的电脑”。点“更多信息”→“仍要运行”即可。

桌面版内部用 `127.0.0.1:47831` 加载本地资源，端口固定是为了让 IndexedDB 里记住的文件夹句柄在下次启动时还能恢复。只监听本机，不对外网开放。

## 手动编辑节点

双击节点正文、点节点头部的「编辑」，或在检查器里点对应入口，就能直接编辑。手动编辑和 AI 提案走同一条保存管线，最终都写回节点数据。

**全屏窗口**

![全屏编辑器窗口](docs/screenshots/editor-window.jpg)

- 画布和编辑器是两种窗口：画布用节点预览快速浏览，真正编辑时进入全屏。
- 顶部窗口条显示「画布」和所有已打开的编辑器；切换窗口不会丢掉编辑器里的草稿。
- 关闭编辑器窗口会回到上一个窗口或画布。

**2D 关卡**

![2D 关卡编辑器](docs/screenshots/level-editor.jpg)

- 瓦片网格：拖动涂格子，Alt + 点击吸取角色。
- 调色板：地面、平台、水域 / 信息、墙体、植被、重点 / 出生点、事件 / 记忆。
- 工具：画笔、橡皮、填充、内部撤销 / 重做、清空。
- 地图尺寸可改宽高；可以导出 `.glevel.json`，也可以直接写回 `level2d` 节点。
- 节点数据保持 `{ label, rows, legend, ref }`，旧地图不需要迁移。

**3D 关卡**

![3D 关卡编辑器](docs/screenshots/scene-editor.jpg)

- 和「3D 模型」是两个节点：3D 模型只预览 GLB / glTF；3D 关卡是可编辑的体块场景。
- 在设计阶段摆体块：方块、圆柱、圆锥、球体。
- 拖拽轴移动 / 旋转 / 缩放，也可以在选中对象面板里直接输入位置、旋转、缩放数值。
- 可以导入 `.glb` / `.gltf` 作为道具，对象列表支持选中和重命名。
- 支持 0.5 格吸附、顶视 / 前视 / 45° 相机和聚焦；选中、复制、删除、换颜色和清空都可用。
- 场景默认保存在节点里的 `scene` 数组；`.g3d.json` 只用于显式导入 / 导出。
- 没有体块的空关卡也可以先创建，再双击进入编辑。
- 旧版存在 `model3d.scene` 里的体块，打开时会自动迁移成 3D 关卡节点。
- 这是 blockout（体块草图），不是建模、地形或物理系统。

**2D 精灵动画**

![精灵动画编辑器](docs/screenshots/sprite-editor.jpg)

- 节点上保留播放 / 暂停和换图，真正切帧、拆动作时点「编辑」进入全屏精灵编辑器。
- 从「资源库」把项目里的 PNG 拖到精灵节点上，默认只存 `ref` 引用，不把 base64 复制进画布；节点和编辑器按需读取原文件。
- 图集按「列数 × 行数」切分；导入图片后会按列数和当前行数自动算单帧宽高。引用方式和切帧参数见 [`docs/sprite-assets.md`](docs/sprite-assets.md)。
- 一个动作取图集同一行的一段连续帧，可以建多个动作；多方向按行拆，例如「行走 · 下 / 左 / 右 / 上」。
- 时间轴可以拖动、逐帧点选和前后切帧；空格播放 / 暂停，← → 切帧。
- 每个动作单独设置起始帧、帧数、FPS 和循环；检查器里可以快速切换节点当前播放的动作。
- 旧节点只有 `frames / fps / loop` 时，会自动折算成一个「默认动作」，不需要手动迁移。
- 像素图用最近邻缩放，不会糊；动画在画布节点和编辑器里保持同一套动作数据。

![精灵动画与 3D 关卡节点](docs/screenshots/sprite-level3d.jpg)

**结构化节点**

![结构化节点编辑器](docs/screenshots/structured-editor.jpg)

- 流程、对话、技能树、世界地图、时间线、循环 / 关系 / 架构 / 状态机 / ERD / 用户流程 / 组件树、角色卡、任务卡、物品卡、用户故事、API、测试用例和自定义模组，共用同一套三栏编辑器。
- 左侧是条目列表：可以搜索、拖拽排序、用 `Alt + ↑↓` 调整顺序、`Delete` 删除；中间的预览会随修改实时更新，右侧只显示当前条目的字段。
- 新增、删除和排序都进入编辑器草稿；`Ctrl/Cmd + Z` / `Ctrl/Cmd + Y` 只撤销编辑器里的修改，保存后才写回画布。
- 保存前会校验必填、数值范围和引用关系；出错时点错误项会跳到具体条目和字段，不会只弹一个笼统的“保存失败”。
- 数据表仍是专用表格编辑器，数值曲线仍是曲线编辑器；其余结构化节点都不再各写一套弹窗。
- 旧画布缺字段时会在读取时补空数组，打开不会白屏。

## 字体

界面手写体使用 [ZCOOL KuaiLe](https://github.com/googlefonts/zcool-kuaile)，通过 `@fontsource/zcool-kuaile` 随应用本地分发，许可证是 SIL Open Font License 1.1。许可证全文在 [`public/licenses/OFL-ZCOOL-KuaiLe.txt`](public/licenses/OFL-ZCOOL-KuaiLe.txt)。

`Noto Serif SC` 只作为系统字体回退名写在 CSS 里，仓库和安装包里都不包含这份字体文件；如果系统没有，就继续用宋体 / 系统衬线字体。应用没有引用任何需要额外授权的商业字体。

## 项目文件夹与内容存储

顶栏「新建项目」会先问项目名，再让你选一个父文件夹；应用在里面创建同名子文件夹，写入空白 `canvas.gnote.json` 和一份 `README.md`，然后直接打开。想接入现成工程时，用顶栏「管理」→「接入文件夹」选择一个游戏工程、代码仓库或素材文件夹；应用只读取文件夹内容，不复制资源。

每个文件夹会被当成一个独立项目：有自己的画布、子画布和本地快照。再接入第二个文件夹不会把两个项目的节点合并到一起，资源面板顶部会用分界线分开它们。

![项目管理：新建设计项目与接入已有文件夹](docs/screenshots/project-manager.jpg)

顶栏「设置」里可以统一管理：

- 节点内容文件化开关
- 布局锁、思维导图序号和默认形式
- 连线默认样式
- 后续 AI 助手入口

文件化开启时：

```
项目文件夹/
├── canvas.gnote.json     # 画布：布局、连线、节点引用
├── canvases/*.gnote.json # 多画布
├── .gamenote/history/    # 最近 5 份画布快照
└── nodes/
    ├── <节点标题>.md    # 文本 / 便签 / Markdown
    └── <节点标题>.json  # 设计节点的结构化数据
```

单个节点可以在右侧检查器「存储」里选择「内容存为独立文件」，或点「跟随全局」。媒体节点始终引用项目里的原文件。

资源面板里的画布文件可以直接删除（当前正在查看的画布要先切走，并会二次确认）。新建项目还会自动生成 `.gitignore`，只忽略 `.gamenote/history/` 历史快照，画布和节点内容仍可正常提交。

## 示例项目

仓库里的 `examples/` 放着两个可以直接打开的示例：

- `examples/gamenote-design/`：游戏手记自己的设计工程，首次接入会自动生成「自举设计」总览；里面带一张 168×24 的精灵图集（`assets/images/sprite-walk.png`，CC0「Generic RPG Pack」，第 0 格待机、1–6 格跑步）和一份 3D 体块草图（`levels/体块草图.g3d.json`）作为新节点示例。
- 下一阶段 P2-4 桌面版、P2-5 专门编辑器与 P3 节点包的路线写在 [`examples/gamenote-design/docs/开发路线.md`](examples/gamenote-design/docs/开发路线.md)；节点包的产品设计见 [`examples/gamenote-design/docs/节点包.md`](examples/gamenote-design/docs/节点包.md)。这两份文档也会作为节点出现在自举画布上。
- `examples/game-design-sample/`：对象层、结构层、软件设计层三张子画布，覆盖游戏和软件设计节点。

两个文件夹都可以直接用「接入文件夹」打开，也可以双击里面的 `canvas.gnote.json`。
示例只读取、不复制，里面的文件就是普通文件，可以直接用编辑器改。

## MCP：让其他 AI 软件直接读写项目

仓库里带一个本地 MCP 服务，Claude Desktop、Cursor、VS Code 等 MCP 客户端可以直接读取和修改项目文件，而不需要打开游戏手记。

```bash
npm run mcp -- /path/to/project
```

它只操作 `canvas.gnote.json`、`canvases/*.gnote.json` 和 `nodes/*.md|json`，支持列出画布、读写节点、创建 / 更新 / 删除节点、连线、搜索，以及查看每种节点的示例数据。完整配置见 [`mcp/README.md`](mcp/README.md)。

## 支持 / Support

如果游戏手记对你的设计工作有帮助，可以在爱发电支持这个项目：

<https://ifdian.net/a/2594dianran>

赞助会用于签名证书、素材授权、文档和示例的持续维护。项目会一直保持开源，MIT 许可不会改变。

If GameNote Studio helps your work, you can support it on 爱发电 (Afdian):

<https://ifdian.net/a/2594dianran>

Sponsorship covers code-signing certificates, licensed assets, and ongoing docs and examples. The project stays open source under MIT.

## 技术栈

React 19 · TypeScript 7 · Vite 8 · React Flow (`@xyflow/react`) · Three.js · lucide-react · Electron · electron-builder

## 许可证

[MIT License](LICENSE) © 2026 GameNote Studio
