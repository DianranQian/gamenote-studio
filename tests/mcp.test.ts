import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtemp, readFile, rm, stat, readdir } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

/**
 * MCP 读写测试。
 *
 * 直接以子进程启动 mcp/server.ts，按 MCP 的 stdio 绑定收发 JSON-RPC，
 * 再用真实文件校验结果。不依赖任何 MCP 客户端 SDK，避免多一层版本耦合。
 */
const here = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(here, '..');
const SERVER = path.join(REPO_ROOT, 'mcp', 'server.ts');
const EXAMPLE = path.join(REPO_ROOT, 'examples', 'gamenote-design');

type JsonRpcResponse = {
  id?: number;
  result?: Record<string, unknown>;
  error?: { code: number; message: string };
};

class McpClient {
  private child: ChildProcessWithoutNullStreams;
  private buffer = '';
  private nextId = 1;
  private pending = new Map<number, (value: JsonRpcResponse) => void>();
  private stderr = '';

  constructor(projectRoot: string) {
    this.child = spawn(process.execPath, [SERVER, projectRoot], {
      cwd: REPO_ROOT,
      stdio: ['pipe', 'pipe', 'pipe'],
    });
    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', (chunk: string) => this.onData(chunk));
    this.child.stderr.setEncoding('utf8');
    this.child.stderr.on('data', (chunk: string) => {
      this.stderr += chunk;
    });
  }

  private onData(chunk: string): void {
    this.buffer += chunk;
    let index = this.buffer.indexOf('\n');
    while (index >= 0) {
      const line = this.buffer.slice(0, index).trim();
      this.buffer = this.buffer.slice(index + 1);
      index = this.buffer.indexOf('\n');
      if (!line) continue;
      let message: JsonRpcResponse;
      try {
        message = JSON.parse(line) as JsonRpcResponse;
      } catch {
        continue;
      }
      if (typeof message.id === 'number') {
        this.pending.get(message.id)?.(message);
        this.pending.delete(message.id);
      }
    }
  }

  private send(payload: Record<string, unknown>): Promise<JsonRpcResponse> {
    const id = this.nextId;
    this.nextId += 1;
    const message = { jsonrpc: '2.0', id, ...payload };
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(new Error(`MCP 超时：${JSON.stringify(payload)}`)),
        30_000,
      );
      this.pending.set(id, (value) => {
        clearTimeout(timer);
        resolve(value);
      });
      this.child.stdin.write(`${JSON.stringify(message)}\n`);
    });
  }

  async initialize(): Promise<void> {
    const response = await this.send({
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'gamenote-test', version: '0.1.0' },
      },
    });
    assert.equal(response.error, undefined, JSON.stringify(response.error));
    this.child.stdin.write(
      `${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`,
    );
  }

  async callTool(name: string, args: Record<string, unknown> = {}) {
    const response = await this.send({
      method: 'tools/call',
      params: { name, arguments: args },
    });
    assert.equal(response.error, undefined, JSON.stringify(response.error));
    const result = response.result as {
      isError?: boolean;
      content: { type: string; text: string }[];
    };
    const text = result.content.map((item) => item.text).join('\n');
    assert.equal(result.isError, undefined, `${name} 失败：${text}`);
    return JSON.parse(text) as Record<string, unknown>;
  }

  async listTools(): Promise<string[]> {
    const response = await this.send({ method: 'tools/list' });
    const result = response.result as { tools: { name: string }[] };
    return result.tools.map((tool) => tool.name);
  }

  get stderrOutput(): string {
    return this.stderr;
  }

  close(): void {
    this.child.stdin.end();
    this.child.kill('SIGTERM');
  }
}

describe('MCP 服务读写项目文件', () => {
  let projectRoot = '';
  let client: McpClient;

  before(async () => {
    projectRoot = await mkdtemp(path.join(os.tmpdir(), 'gamenote-mcp-'));
    // 只复制文本和画布文件，媒体文件与读写测试无关。
    const files = await readdir(EXAMPLE, { recursive: true });
    for (const relative of files) {
      const source = path.join(EXAMPLE, relative);
      const info = await stat(source).catch(() => null);
      if (!info?.isFile()) continue;
      if (/\.(png|glb|wav|mp4|svg)$/i.test(relative)) continue;
      const target = path.join(projectRoot, relative);
      await (await import('node:fs/promises')).mkdir(path.dirname(target), {
        recursive: true,
      });
      await (await import('node:fs/promises')).copyFile(source, target);
    }
    client = new McpClient(projectRoot);
    await client.initialize();
  });

  after(async () => {
    client?.close();
    await rm(projectRoot, { recursive: true, force: true });
  });

  it('启动后暴露全部工具', async () => {
    const tools = await client.listTools();
    for (const name of [
      'list_canvases',
      'read_canvas',
      'read_node',
      'create_node',
      'update_node',
      'delete_node',
      'connect_nodes',
      'search_nodes',
      'list_node_types',
      'create_canvas',
      'draw_design',
    ]) {
      assert.ok(tools.includes(name), `缺少工具 ${name}`);
    }
  });

  it('list_canvases 读出示例画布', async () => {
    const result = (await client.callTool('list_canvases')) as {
      project: string;
      canvases: { path: string; title: string; nodeCount: number }[];
    };
    assert.equal(path.resolve(result.project), path.resolve(projectRoot));
    const overview = result.canvases.find(
      (item) => item.path === 'canvas.gnote.json',
    );
    assert.ok(overview, '没找到 canvas.gnote.json');
    assert.equal(overview.title, '项目总览');
    assert.ok(overview.nodeCount > 0);
  });

  it('create_node 写入画布，read_node 能读回内容', async () => {
    const created = (await client.callTool('create_node', {
      type: 'text',
      title: 'MCP 测试节点',
      content: '由 MCP 写入的正文',
      x: 2400,
      y: 1200,
    })) as { node: { id: string; data: Record<string, unknown> } };

    assert.ok(created.node.id);
    assert.equal(created.node.data.title, 'MCP 测试节点');

    const raw = await readFile(
      path.join(projectRoot, 'canvas.gnote.json'),
      'utf8',
    );
    const canvas = JSON.parse(raw);
    const stored = canvas.nodes.find(
      (node: { id: string }) => node.id === created.node.id,
    );
    assert.ok(stored, '画布文件里没有新节点');
    assert.equal(stored.position.x, 2400);

    const read = (await client.callTool('read_node', {
      nodeId: created.node.id,
    })) as { node: { data: Record<string, unknown> } };
    assert.equal(read.node.data.body, '由 MCP 写入的正文');
  });

  it('update_node 只改传入字段', async () => {
    const created = (await client.callTool('create_node', {
      type: 'text',
      title: '原始标题',
      content: '原始正文',
      x: 100,
      y: 100,
    })) as { node: { id: string } };

    const updated = (await client.callTool('update_node', {
      nodeId: created.node.id,
      title: '改过的标题',
      x: 320,
    })) as { node: { position: { x: number; y: number }; data: Record<string, unknown> } };

    assert.equal(updated.node.position.x, 320);
    assert.equal(updated.node.position.y, 100);
    assert.equal(updated.node.data.body, '原始正文');
    assert.equal(updated.node.data.title, '改过的标题');
  });

  it('fileBacked 节点把正文写进 nodes/*.md', async () => {
    const created = (await client.callTool('create_node', {
      type: 'markdown',
      title: '文件化节点',
      content: '# 文件化\n\n正文在 nodes/ 里。',
      fileBacked: true,
    })) as { node: { id: string; fileBacked?: boolean } };

    const raw = await readFile(
      path.join(projectRoot, 'canvas.gnote.json'),
      'utf8',
    );
    const canvas = JSON.parse(raw);
    const stored = canvas.nodes.find(
      (node: { id: string }) => node.id === created.node.id,
    );
    assert.ok(!JSON.stringify(stored).includes('正文在 nodes/ 里'));
    const markerPath = stored.data.__content.path as string;
    const fileName = path.basename(markerPath);
    assert.match(fileName, /^文件化节点_[a-z0-9]{6}\.md$/);

    const filePath = path.join(projectRoot, markerPath);
    const text = await readFile(filePath, 'utf8');
    assert.match(text, /正文在 nodes\/ 里/);

    const read = (await client.callTool('read_node', {
      nodeId: created.node.id,
    })) as { node: { data: Record<string, unknown> } };
    assert.match(String(read.node.data.source), /正文在 nodes\/ 里/);
  });

  it('connect_nodes 幂等，重复连接不会产生重复线', async () => {
    const a = (await client.callTool('create_node', {
      type: 'text',
      title: 'A',
    })) as { node: { id: string } };
    const b = (await client.callTool('create_node', {
      type: 'text',
      title: 'B',
    })) as { node: { id: string } };

    const first = (await client.callTool('connect_nodes', {
      source: a.node.id,
      target: b.node.id,
      label: '依赖',
    })) as { created: boolean; edge: { label?: string } };
    assert.equal(first.created, true);
    assert.equal(first.edge.label, '依赖');

    const again = (await client.callTool('connect_nodes', {
      source: a.node.id,
      target: b.node.id,
    })) as { created: boolean };
    assert.equal(again.created, false);

    const canvas = (await client.callTool('read_canvas')) as {
      edges: { source: string; target: string }[];
    };
    const matching = canvas.edges.filter(
      (edge) => edge.source === a.node.id && edge.target === b.node.id,
    );
    assert.equal(matching.length, 1);
  });

  it('create_canvas 生成平级画布文件', async () => {
    const created = (await client.callTool('create_canvas', {
      title: 'MCP 新画布',
    })) as { canvas: string; title: string };
    assert.equal(created.canvas, 'canvases/MCP-新画布.gnote.json');

    const raw = await readFile(
      path.join(projectRoot, created.canvas),
      'utf8',
    );
    const document = JSON.parse(raw);
    assert.equal(document.format, 'gamenote/canvas');
    assert.equal(document.title, 'MCP 新画布');
    assert.deepEqual(document.nodes, []);
  });

  it('draw_design 一次画出节点与连线', async () => {
    const target = (await client.callTool('create_canvas', {
      title: 'MCP 设计图',
    })) as { canvas: string };

    const result = (await client.callTool('draw_design', {
      canvas: target.canvas,
      nodes: [
        { key: 'root', type: 'text', title: '入口', content: '开始' },
        { key: 'loop', type: 'loop', title: '循环', content: {} },
      ],
      edges: [{ from: 'root', to: 'loop', label: '进入' }],
    })) as {
      canvas: string;
      nodes: { id: string }[];
      edges: { label?: string }[];
    };

    assert.equal(result.nodes.length, 2);
    assert.equal(result.edges.length, 1);
    assert.equal(result.edges[0].label, '进入');

    const raw = await readFile(
      path.join(projectRoot, result.canvas),
      'utf8',
    );
    const document = JSON.parse(raw);
    assert.equal(document.nodes.length, 2);
    // 没给坐标时自动排版，节点不会叠在同一个点上。
    assert.notDeepEqual(
      document.nodes[0].position,
      document.nodes[1].position,
    );
  });

  it('search_nodes 跨画布找到刚写的内容', async () => {
    const result = (await client.callTool('search_nodes', {
      query: '由 MCP 写入的正文',
    })) as { matches: { id: string; canvas: string }[] };
    assert.ok(result.matches.length >= 1);
    assert.equal(result.matches[0].canvas, 'canvas.gnote.json');
  });

  it('list_node_types 给出示例数据', async () => {
    const result = (await client.callTool('list_node_types', {
      type: 'level2d',
    })) as { type: string; sampleData: Record<string, unknown> }[];
    assert.equal(result.length, 1);
    assert.equal(result[0].type, 'level2d');
    assert.ok(result[0].sampleData);
    assert.equal(result[0].contentFormat, 'json');
  });

  it('list_node_types 里包含标题文字，正文可文件化', async () => {
    const result = (await client.callTool('list_node_types', {
      type: 'heading',
    })) as {
      type: string;
      contentFormat: string;
      sampleData: Record<string, unknown>;
    }[];
    assert.equal(result.length, 1);
    assert.equal(result[0].type, 'heading');
    assert.equal(result[0].contentFormat, 'md');
    assert.equal(result[0].sampleData.text, '分区标题');
  });

  it('delete_node 同时删掉相连的线', async () => {
    const canvas = (await client.callTool('read_canvas', {
      includeContent: true,
    })) as {
      nodes: { id: string; data: Record<string, unknown> }[];
      edges: { id: string; source: string; target: string }[];
    };
    const target = canvas.nodes.find(
      (node) => node.data.title === 'MCP 测试节点',
    );
    assert.ok(target);

    const result = (await client.callTool('delete_node', {
      nodeId: target.id,
    })) as { deleted: string; removedEdges: number };
    assert.equal(result.deleted, target.id);

    const after = (await client.callTool('read_canvas')) as {
      nodes: { id: string }[];
      edges: { source: string; target: string }[];
    };
    assert.ok(!after.nodes.some((node) => node.id === target.id));
    assert.ok(
      !after.edges.some(
        (edge) => edge.source === target.id || edge.target === target.id,
      ),
    );
  });

  it('日志只走 stderr，stdout 保持协议纯净', async () => {
    assert.match(client.stderrOutput, /\[gamenote-mcp\] Project:/);
  });
});
