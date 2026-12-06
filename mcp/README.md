# GameNote Studio MCP server

让 Claude Desktop、Cursor、VS Code 等 MCP 客户端直接读写游戏手记项目。

MCP 服务只操作项目文件夹里的普通文件：

- `canvas.gnote.json`、`canvases/*.gnote.json`
- `nodes/*.md`、`nodes/*.json`（内容文件化节点）

它不启动浏览器、不改源文档、不把 API Key 写进项目。

## 环境

- Node.js 22+（Node 26 推荐；直接运行 `.ts` 需要原生类型剥离）
- 一个已经保存过画布的游戏手记项目文件夹

## 启动

```bash
node mcp/server.ts /path/to/project
```

或者在本仓库里：

```bash
npm run mcp -- /path/to/project
```

也可以用环境变量：

```bash
GAMENOTE_PROJECT=/path/to/project node mcp/server.ts
```

stdout 是 MCP 协议通道；日志只写 stderr。

## 客户端配置

### Claude Desktop

编辑 `claude_desktop_config.json`：

```json
{
  "mcpServers": {
    "gamenote": {
      "command": "node",
      "args": [
        "/absolute/path/to/gamenote-studio/mcp/server.ts",
        "/absolute/path/to/your-project"
      ]
    }
  }
}
```

### Cursor

`.cursor/mcp.json`：

```json
{
  "mcpServers": {
    "gamenote": {
      "command": "node",
      "args": [
        "/absolute/path/to/gamenote-studio/mcp/server.ts",
        "/absolute/path/to/your-project"
      ]
    }
  }
}
```

### VS Code

`.vscode/mcp.json`：

```json
{
  "servers": {
    "gamenote": {
      "type": "stdio",
      "command": "node",
      "args": [
        "/absolute/path/to/gamenote-studio/mcp/server.ts",
        "/absolute/path/to/your-project"
      ]
    }
  }
}
```

## 工具

| 工具 | 用途 |
| --- | --- |
| `list_canvases` | 列出项目里的所有画布 |
| `read_canvas` | 读取画布、节点摘要与连线 |
| `read_node` | 读取单个节点的完整内容 |
| `create_node` | 创建任意类型的节点 |
| `update_node` | 修改标题、正文、结构化数据、位置、尺寸、存储方式 |
| `delete_node` | 删除节点与相连的线 |
| `connect_nodes` | 连接两个节点 |
| `search_nodes` | 跨画布搜索文字与类型 |
| `list_node_types` | 列出 35 种节点、默认尺寸和完整示例数据 |
| `create_canvas` | 新建一张画布 |

结构化节点先调用 `list_node_types` 拿 `sampleData`，再把它改成需要的内容传给 `create_node`。

## 和正在运行的应用一起用

MCP 写的是磁盘文件，应用里的画布缓存在 localStorage。两边同时改会产生冲突。

推荐流程：

1. 在游戏手记里保存画布，关闭应用（或至少不要继续编辑）。
2. 让 MCP 客户端生成或修改内容。
3. 重新打开项目 / 画布，确认改动。
4. 再在应用里继续手动编辑。

后续会加“从磁盘重新读取”和文件监听，减少这步摩擦。

## 安全边界

- 只写项目内的 `.gnote.json` 和 `nodes/` 下的内容文件。
- `nodes/` 之外的 `__content` 引用只读，不会改源文档。
- 写入使用临时文件 + rename，尽量避免半截文件。
- 不读取或上传任何网络内容；所有操作都在本地。
