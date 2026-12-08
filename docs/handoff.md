# 开发交接 · 长期记忆

> 这是给下一次会话（或下一位开发者 / AI）的长期记忆：先读这里，再动手。
> 短期记忆是当前画布和对话；长期记忆就是这个文件加仓库里的其它文档。

最后更新：2026-12-08

## 现在是什么状态

- 版本：`package.json` 是 **0.1.7**，只在本机打了 AppImage 做测试，**没有发布**。
- GitHub 上的 Release 和 Tag 已全部清空，README 改为「Early Alpha，自行构建」。
- 已提交并推送：`6fd8f7d feat: rework asset library, canvas naming, grouping and top bar`。
- 本机安装：`~/.local/opt/gamenote-studio/GameNote-Studio-0.1.7-x86_64.AppImage`，
  入口 `~/.local/bin/gamenote-studio`，桌面菜单项在 `~/.local/share/applications/gamenote-studio.desktop`。
  改完代码要重新打包安装，**重启应用**才生效。

## 本轮已完成（按主题）

- **资源库**：刷新按钮（外部新建文件可见）、拖拽移动（虚线高亮）、应用内改名弹窗 + 双击就地改名、新建文件夹、空文件夹可见。
- **内容文件**：可读名 `nodes/<标题>.md|json`，重名 `-2`/`-3`；同名节点不再互相覆盖；指向项目文件的节点保存时**写回原文件**，不生成副本；媒体 / 子画布 / 关卡文件不写回。
- **画布命名**：以磁盘文件名为唯一准则（入口画布除外）；资源库隐藏 `.gnote.json` 后缀，改名自动保留后缀；左侧画布列表随文件名同步。
- **分组与编号**：分组框占主序号，组内成员不抢主序号，跨组连线继承分组前缀（`1.1`），位置不参与主序号竞争；分组标题做成醒目的可改名标签。
- **顶栏**：Windows / Linux 去掉原生菜单栏，改为应用内 `≡` 菜单；画布路径移到底部状态栏。
- **画布交互**：双击连线就地编辑标签（Enter / Esc / 失焦）；拖拽节点出现对齐辅助线并磁吸；**双击空白不再新建便签**。
- **示例项目**：改为仓库内的静态 `examples/gamenote-design/canvas.gnote.json`；「生成画布」功能已彻底删除。
- **清理脚本**：`scripts/cleanup-node-duplicates.mjs`（默认预演，`--apply` 才备份并执行）。

## 重要决策（不要再走回头路）

- 序号规则经过三轮讨论，最终规则由 `tests/node-numbers.test.ts` 钉死：**连线优先、分组框占主序号、组内成员不编号、子节点不参与主序号竞争**。
- 分组是视觉容器，**不改写连线数据**；跨组连线只在渲染时裁剪到分组边框。解组 / 思维导图整理时，挂在分组上的线接回最近子节点。
- 画布名以文件名为准；文件内部的 `title` 只给 MCP / 外部工具，界面不读它（入口画布例外）。
- 内容文件命名不用哈希；同名用 `-2`/`-3`，绝不覆盖。
- 引用项目文件的节点：原文件是权威数据源，写回时必须按文件格式序列化，且只对 `isFileCapableNode` 为真的节点生效。

## 验证状态

- `npx tsc -b`：0 错误。
- `npx oxlint`：28 条 warning（既有基线，不要增加）。
- `npm test`：71 条单元测试全过（新增 `group-edges` / `node-numbers` / `alignment`）。
- 全量 E2E（117 条）：116 通过；唯一失败的资源库拖拽用例在满载下写盘超时，单独复跑通过，超时已放宽到 30 秒。
- 关键 E2E：`group.spec.ts`（分组编号 / 连线裁剪）、`smoke.spec.ts`（连线标签编辑、拖拽吸附、画布保存）、`asset-actions.spec.ts`（资源库改名 / 移动 / 刷新）。

## 待办（v0.2.0 之前）

- [ ] 用户验收画布交互（双击不新建、连线标签编辑、拖拽吸附）。
- [ ] 真实项目 `/home/dianran/Documents/我的设计项目` 还留着旧的重复哈希文件：先预演
      `node scripts/cleanup-node-duplicates.mjs <项目>`，确认后再 `--apply`（会整目录备份）。
- [ ] 全平台安装包：Linux 可出；Windows 未签名（SmartScreen 提示可接受）；macOS 需要一台 Mac。
- [ ] AI 接入按「短期 / 长期记忆」架构留接口（见 `docs/product-direction.md`），下个版本实现。
- [ ] 验收通过后：升 `0.2.0`、写 Release Notes、重新打 Tag 发布。

## 常用命令

```bash
npm run dev            # 浏览器开发
npm run desktop:dev    # 桌面开发
npm run build          # 前端构建（dist/）
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ npx electron-builder --linux AppImage
npm test               # 单元 / 元数据测试
npx playwright test    # 全量 E2E（单 worker，约 20 分钟）
```

国内网络拉 Electron 必须设 `ELECTRON_MIRROR`；`git push` 需要本机代理运行。
