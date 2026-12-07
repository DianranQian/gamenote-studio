# 参与开发

游戏手记是本地优先的 Electron + React 应用。所有设计数据都留在用户自己的项目文件夹里，开发时也请保持这个原则：不要引入会把用户项目内容上传到服务器的依赖或默认行为。

## 环境

- Node.js 22+（与 `package.json` 的 `engines` 一致）
- npm（使用仓库里的 `package-lock.json`）
- Linux / Windows / macOS 都可以开发；macOS 安装包只能在 macOS 上构建

## 本地运行

```bash
npm ci
npm run dev          # 浏览器开发模式
npm run desktop:dev  # Electron 开发模式
```

## 提交前检查

```bash
npm run lint         # oxlint；当前基线是 28 条 warning
npx tsc -b           # 类型检查
npm run build        # 生产构建
npm run test:mcp     # MCP 读写测试
npm run test:meta    # 节点数量口径 / Electron 本地服务安全
npx playwright test  # 全量端到端测试（约 10–15 分钟）
```

CI 会跑同样的检查。lint 已经改为阻塞：新增 error 会让 CI 失败，warning 基线应当只降不升。

## 代码约定

- 节点类型清单以 `src/lib/node-types.ts` 为唯一事实源；文档里的数量用 N 表示，不写死。
- 画布文件格式见 [`docs/canvas-format.md`](docs/canvas-format.md)。
- 新增节点时同步：`src/types.ts`、`src/lib/node-defaults.ts`、`src/lib/node-types.ts`、`src/node-catalog.ts`、`src/nodes.tsx`，以及对应的编辑器 / 测试。
- 写入用户项目文件夹前先确认；不要在未提示的情况下覆盖磁盘上的内容。
- 中文文案直接写在 `t('…')` 里，英文翻译补在 `src/lib/i18n.tsx`。
- 提交信息用 `feat:` / `fix:` / `docs:` / `chore:` / `ci:` 前缀。

## 提交 PR

1. 从 `main` 拉分支，保持改动聚焦。
2. 附上复现步骤或截图；UI 改动请在三种主题下看过。
3. 确认没有把 `release/`、`test-results/` 或用户项目文件带进提交。
