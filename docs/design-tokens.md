# 设计令牌

界面配色只有一个来源：`src/styles.css` 顶部 `:root` 里的 CSS 变量。画布、SVG、Canvas 这类读不到 CSS 的代码，用 `src/lib/design-tokens.ts` 里的语义色。

## CSS 变量（界面）

| 变量 | 用途 |
| --- | --- |
| `--paper` / `--paper-2` / `--paper-3` | 页面底色与分层纸张 |
| `--panel` / `--panel-2` / `--panel-3` | 侧栏、面板、弹层 |
| `--surface-1` … `--surface-4` | 卡片、输入框、悬停态、按下态 |
| `--line` / `--line-strong` | 常规边框 / 强调边框 |
| `--ink` / `--ink-soft` / `--ink-faint` | 正文 / 次要文字 / 提示文字 |
| `--accent` / `--accent-deep` / `--accent-soft` | 珊瑚强调色三档 |
| `--honey` / `--leaf` / `--sky` / `--plum` | 四类辅助色，用于分区和状态 |
| `--danger` | 删除、冲突、危险操作 |
| `--shadow` / `--shadow-lg` | 卡片阴影 / 弹层阴影 |
| `--radius` | 卡片圆角基准 |
| `--font-hand` / `--font-body` | 手写标题字体 / 正文字体 |

深色和素白主题在各自的 `:root[data-theme='…']` 块里覆盖同名变量，组件不需要知道当前主题。

## TS 令牌（画布 / SVG / Canvas）

`src/lib/design-tokens.ts`：

| 令牌 | 用途 |
| --- | --- |
| `SERIES_COLORS` | 数值曲线的多序列配色（固定顺序，保证同一曲线换视图后颜色不变） |
| `SHEET_ACCENTS` / `TONE_COLORS` | 角色、任务、物品等卡片分区与关系语气色 |
| `PACK_ACCENT` | 声明式节点包在节点库里的强调色 |

图谱的模块配色 `MODULE_COLORS` 留在 `src/lib/graph-layout.ts`：它只服务图谱，且该文件被 Node 直接运行的单测引用，避免额外运行时依赖。

## 规则

1. 新颜色先复用现有令牌；确实需要新色，先加在 CSS 变量或 TS 令牌里，并写清用途。
2. 组件里不要再写一遍相同的十六进制色值。
3. 顺序有语义的数组（例如曲线配色）只能追加，不能重排，否则旧画布的颜色会变。
4. 节点类型各自的识别色属于数据，保持在 `src/node-catalog.ts`，不算全局令牌。
