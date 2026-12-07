# 截图索引

README 和文档里用到的截图都在 `docs/screenshots/`。这张表保证每张图都有出处，也方便发布前统一重拍。

重新生成：

- 静态截图：`bash scripts/readme-shots.sh`（需要先把 `scripts/readme-shots.spec.ts` 复制到 `e2e/`，脚本里有说明）
- 首屏动图：`bash scripts/readme-demo.sh`

| 文件 | 内容 |
| --- | --- |
| `demo.gif` | 首屏操作循环：平移画布、选中节点、从节点库放节点、打开关系图谱 |
| `hero.jpg` | 画布总览（纸张主题） |
| `theme-dark.jpg` | 深色主题 |
| `theme-light.jpg` | 素白主题 |
| `graph-panel.jpg` | 关系图谱：节点、引用边、按模块筛选 |
| `domain-modules.jpg` | 设置里的领域模块开关 |
| `settings-themes.jpg` | 设置里的主题与密度 |
| `structured-editor.jpg` | 结构化节点编辑器（状态机画布） |
| `editor-window.jpg` | 全屏编辑器窗口 |
| `level-editor.jpg` | 2D 关卡编辑器 |
| `scene-editor.jpg` | 3D 关卡编辑器 |
| `sprite-editor.jpg` | 精灵动画编辑器 |
| `sprite-level3d.jpg` | 精灵 / 3D 模型节点特写 |
| `project-manager.jpg` | 项目管理面板 |

规则：新增或改名截图时同步更新这张表和引用它的文档；`npm run test:meta` 会检查没有无人引用的孤儿图片，GIF 也不能超过 4MB。
