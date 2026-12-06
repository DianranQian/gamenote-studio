#!/usr/bin/env node
/* ------------------------------------------------------------------ */
/* GameNote Studio MCP server                                          */
/*                                                                     */
/* 让 Claude Desktop / Cursor / VS Code 等 MCP 客户端直接读写项目里的   */
/* canvas.gnote.json 与 nodes/*.md、nodes/*.json。                       */
/*                                                                     */
/* 启动：                                                              */
/*   node mcp/server.ts /path/to/project                               */
/*   GAMENOTE_PROJECT=/path/to/project node mcp/server.ts              */
/*                                                                     */
/* stdout 是 MCP 协议通道，任何日志都必须走 stderr。                     */
/* ------------------------------------------------------------------ */

import { McpServer } from '@modelcontextprotocol/server';
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { mkdir, readFile, readdir, rename, stat, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  JSON_CONTENT_KINDS,
  MARKDOWN_BODY_KEY,
  NODE_LABELS,
  NODE_SIZE,
  createNodeWith,
  type Translate,
} from '../src/lib/node-defaults.ts';

const SERVER_NAME = 'gamenote-studio';
const SERVER_VERSION = '0.1.5';
const CANVAS_SUFFIX = '.gnote.json';
const CANVAS_FORMAT = 'gamenote/canvas';
const DEFAULT_CANVAS = 'canvas.gnote.json';
const SKIP_DIRS = new Set([
  'node_modules',
  'dist',
  'release',
  '.git',
  '.cache',
  '.next',
  'build',
]);
const MAX_SCAN_DEPTH = 8;
const MAX_CANVAS_FILES = 200;

type JsonObject = Record<string, unknown>;

type CanvasNode = {
  id: string;
  type: string;
  position: { x: number; y: number };
  style?: JsonObject;
  data: JsonObject;
  fileBacked?: boolean;
  [key: string]: unknown;
};

type CanvasEdge = {
  id: string;
  source: string;
  target: string;
  type?: string;
  label?: string;
  [key: string]: unknown;
};

type CanvasDocument = {
  format: string;
  version: number;
  title: string;
  updatedAt: string;
  nodes: CanvasNode[];
  edges: CanvasEdge[];
  [key: string]: unknown;
};

type ContentMarker = { path: string; format: 'md' | 'json' };

const identity: Translate = (text) => text;

/* ----------------------------- 路径与文件 ----------------------------- */

function fail(message: string): never {
  throw new Error(message);
}

function isInside(root: string, target: string): boolean {
  return target === root || target.startsWith(root + path.sep);
}

function resolveProjectPath(root: string, relative: string): string {
  const absolute = path.resolve(root, relative);
  if (!isInside(root, absolute)) {
    fail(`Path escapes the project folder: ${relative}`);
  }
  return absolute;
}

function toPosix(value: string): string {
  return value.split(path.sep).join('/');
}

function relativePath(root: string, absolute: string): string {
  return toPosix(path.relative(root, absolute));
}

async function atomicWrite(absolute: string, text: string): Promise<void> {
  await mkdir(path.dirname(absolute), { recursive: true });
  const temporary = `${absolute}.tmp-${process.pid}-${Date.now()}`;
  await writeFile(temporary, text, 'utf8');
  try {
    await rename(temporary, absolute);
  } catch {
    // Windows 上目标文件被占用时 rename 可能失败，退回直接写入。
    await writeFile(absolute, text, 'utf8');
    await unlink(temporary).catch(() => undefined);
  }
}

async function fileExists(absolute: string): Promise<boolean> {
  try {
    const info = await stat(absolute);
    return info.isFile();
  } catch {
    return false;
  }
}

function stripTrailingNewline(text: string): string {
  return text.endsWith('\n') ? text.slice(0, -1) : text;
}

function ensureTrailingNewline(text: string): string {
  return text.endsWith('\n') ? text : `${text}\n`;
}

/* ----------------------------- 画布扫描 ----------------------------- */

async function scanCanvases(root: string): Promise<string[]> {
  const found: string[] = [];

  async function walk(directory: string, depth: number): Promise<void> {
    if (depth > MAX_SCAN_DEPTH || found.length >= MAX_CANVAS_FILES) return;
    let entries;
    try {
      entries = await readdir(directory, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (found.length >= MAX_CANVAS_FILES) return;
      if (entry.name.startsWith('.') || SKIP_DIRS.has(entry.name)) continue;
      const absolute = path.join(directory, entry.name);
      if (entry.isDirectory()) {
        await walk(absolute, depth + 1);
      } else if (entry.isFile() && entry.name.endsWith(CANVAS_SUFFIX)) {
        found.push(relativePath(root, absolute));
      }
    }
  }

  await walk(root, 0);
  found.sort((a, b) => {
    if (a === DEFAULT_CANVAS) return -1;
    if (b === DEFAULT_CANVAS) return 1;
    return a.localeCompare(b);
  });
  return found;
}

function defaultCanvasPath(canvases: string[]): string {
  return canvases.find((item) => item === DEFAULT_CANVAS) ?? canvases[0] ?? DEFAULT_CANVAS;
}

function normalizeNode(raw: unknown): CanvasNode | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as JsonObject;
  if (typeof record.id !== 'string' || typeof record.type !== 'string') {
    return null;
  }
  const position =
    record.position && typeof record.position === 'object'
      ? {
          x: Number((record.position as JsonObject).x) || 0,
          y: Number((record.position as JsonObject).y) || 0,
        }
      : { x: 0, y: 0 };
  const data =
    record.data && typeof record.data === 'object' && !Array.isArray(record.data)
      ? ({ ...(record.data as JsonObject) } as JsonObject)
      : {};
  return {
    ...record,
    id: record.id,
    type: record.type,
    position,
    data,
  } as CanvasNode;
}

function normalizeDocument(raw: unknown): CanvasDocument | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as JsonObject;
  if (!Array.isArray(record.nodes) || !Array.isArray(record.edges)) {
    return null;
  }
  return {
    ...record,
    format: typeof record.format === 'string' ? record.format : CANVAS_FORMAT,
    version: typeof record.version === 'number' ? record.version : 1,
    title: typeof record.title === 'string' ? record.title : '画布',
    updatedAt:
      typeof record.updatedAt === 'string'
        ? record.updatedAt
        : new Date().toISOString(),
    nodes: record.nodes
      .map(normalizeNode)
      .filter((node): node is CanvasNode => Boolean(node)),
    edges: record.edges.filter(
      (edge): edge is CanvasEdge =>
        Boolean(
          edge &&
            typeof edge === 'object' &&
            typeof (edge as JsonObject).id === 'string' &&
            typeof (edge as JsonObject).source === 'string' &&
            typeof (edge as JsonObject).target === 'string',
        ),
    ),
  } as CanvasDocument;
}

async function readCanvasDocument(
  root: string,
  canvasPath?: string,
): Promise<{ root: string; path: string; absolute: string; document: CanvasDocument }> {
  const canvases = await scanCanvases(root);
  if (canvases.length === 0) {
    fail(
      `No ${CANVAS_SUFFIX} file found in ${root}. Open this folder in GameNote Studio and save a canvas first, or use create_canvas.`,
    );
  }
  const chosen = canvasPath?.trim() || defaultCanvasPath(canvases);
  const normalized = chosen.replace(/^\.\//, '');
  if (!normalized.endsWith(CANVAS_SUFFIX)) {
    fail(`Canvas path must end with ${CANVAS_SUFFIX}: ${chosen}`);
  }
  if (!canvases.includes(normalized)) {
    fail(
      `Canvas not found: ${normalized}. Available: ${canvases.join(', ')}`,
    );
  }
  const absolute = resolveProjectPath(root, normalized);
  let parsed: unknown;
  try {
    parsed = JSON.parse(await readFile(absolute, 'utf8'));
  } catch (error) {
    fail(
      `Cannot read ${normalized}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  const document = normalizeDocument(parsed);
  if (!document) {
    fail(`${normalized} is not a valid GameNote canvas document.`);
  }
  return { root, path: normalized, absolute, document };
}

async function saveCanvasDocument(
  root: string,
  canvasPath: string,
  document: CanvasDocument,
): Promise<void> {
  const absolute = resolveProjectPath(root, canvasPath);
  document.updatedAt = new Date().toISOString();
  const text = `${JSON.stringify(document, null, 2)}\n`;
  await atomicWrite(absolute, text);
}

/* ----------------------------- 节点内容 ----------------------------- */

function readMarker(node: CanvasNode): ContentMarker | null {
  const marker = node.data.__content as JsonObject | undefined;
  if (!marker || typeof marker.path !== 'string') return null;
  if (marker.format !== 'md' && marker.format !== 'json') return null;
  return { path: marker.path, format: marker.format };
}

function contentFormat(type: string): 'md' | 'json' | null {
  if (type in MARKDOWN_BODY_KEY) return 'md';
  if (JSON_CONTENT_KINDS.has(type as never)) return 'json';
  return null;
}

function bodyKeyFor(type: string): string {
  return MARKDOWN_BODY_KEY[type as keyof typeof MARKDOWN_BODY_KEY] ?? 'body';
}

const RESERVED_FILE_NAMES = new Set([
  'con','prn','aux','nul','com1','com2','com3','com4','com5','com6','com7','com8','com9',
  'lpt1','lpt2','lpt3','lpt4','lpt5','lpt6','lpt7','lpt8','lpt9',
]);

/** 与桌面端一致：标题里不能做文件名的字符换成空格，限制长度。 */
function fileSafeTitle(raw: string): string {
  let title = Array.from(raw, (char) => {
    const code = char.codePointAt(0) ?? 0;
    return code < 32 || code === 127 ? ' ' : char;
  })
    .join('')
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[. ]+$/g, '');
  if (!title) return '';
  if (title.length > 60) title = title.slice(0, 60).trim();
  if (RESERVED_FILE_NAMES.has(title.toLowerCase())) title = `_${title}`;
  return title;
}

/** 与桌面端一致的稳定短 ID，保证同名节点不互相覆盖。 */
function shortNodeId(id: string): string {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(6, '0').slice(0, 6);
}

function contentFilePath(
  node: CanvasNode,
  data: JsonObject,
  format: 'md' | 'json',
): string {
  const title = fileSafeTitle(nodeTitle(node, data)) || 'node';
  return `nodes/${title}_${shortNodeId(node.id)}.${format}`;
}

function assertWritableContentPath(root: string, relative: string): string {
  if (!relative.startsWith('nodes/') && !relative.startsWith('nodes\\')) {
    fail(
      `Refusing to write ${relative}: GameNote only rewrites content inside nodes/. Source documents stay read-only.`,
    );
  }
  return resolveProjectPath(root, relative);
}

async function readContentText(root: string, relative: string): Promise<string | null> {
  try {
    const absolute = resolveProjectPath(root, relative);
    return await readFile(absolute, 'utf8');
  } catch {
    return null;
  }
}

async function hydrateData(root: string, node: CanvasNode): Promise<JsonObject> {
  const data = { ...node.data };
  const marker = readMarker(node);
  if (!marker) return data;
  delete data.__content;

  const text = await readContentText(root, marker.path);
  if (text === null) return data;

  if (marker.format === 'md') {
    data[bodyKeyFor(node.type)] = stripTrailingNewline(text);
    return data;
  }

  try {
    const parsed = JSON.parse(text) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return { ...(parsed as JsonObject), ...retainNonContentKeys(data) };
    }
  } catch {
    // 内容文件损坏时保留画布里的元数据，让读取仍然可用。
  }
  return data;
}

/** JSON 内容文件保存完整 data，画布节点通常只留 __content；这里保留其它元数据。 */
function retainNonContentKeys(data: JsonObject): JsonObject {
  const copy = { ...data };
  delete copy.__content;
  return copy;
}

function nodeTitle(node: CanvasNode, data?: JsonObject): string {
  const source = data ?? node.data;
  const candidate = source.title ?? source.label ?? source.name ?? source.alt;
  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate.trim().slice(0, 120);
  }
  if (typeof source.text === 'string' && source.text.trim()) {
    return source.text.trim().split('\n')[0].slice(0, 120);
  }
  if (typeof source.source === 'string' && source.source.trim()) {
    const firstLine = source.source
      .split('\n')
      .map((line) => line.replace(/^#+\s*/, '').trim())
      .find(Boolean);
    if (firstLine) return firstLine.slice(0, 120);
  }
  return NODE_LABELS[node.type as keyof typeof NODE_LABELS] ?? node.type;
}

function nodeSize(node: CanvasNode): { width: number; height: number } {
  const fallback = NODE_SIZE[node.type as keyof typeof NODE_SIZE] ?? {
    width: 320,
    height: 220,
  };
  return {
    width: Number(node.style?.width) || fallback.width,
    height: Number(node.style?.height) || fallback.height,
  };
}

async function fullNode(root: string, node: CanvasNode): Promise<JsonObject> {
  const marker = readMarker(node);
  const data = await hydrateData(root, node);
  return {
    id: node.id,
    type: node.type,
    title: nodeTitle(node, data),
    position: node.position,
    size: nodeSize(node),
    fileBacked: Boolean(marker),
    contentFile: marker?.path ?? null,
    contentFormat: contentFormat(node.type),
    data,
  };
}

async function summarizeNode(
  root: string,
  node: CanvasNode,
  includeContent: boolean,
): Promise<JsonObject> {
  const marker = readMarker(node);
  const summary: JsonObject = {
    id: node.id,
    type: node.type,
    title: marker ? nodeTitle(node, await hydrateData(root, node)) : nodeTitle(node),
    position: node.position,
    size: nodeSize(node),
    fileBacked: Boolean(marker),
    contentFile: marker?.path ?? null,
  };
  if (includeContent) {
    const data = await hydrateData(root, node);
    summary.data = data;
  }
  return summary;
}

/**
 * 把编辑后的 data 写回节点。
 * 文件化节点写 nodes/*.md|json，画布节点只保留 __content 引用。
 */
async function storeNodeData(
  root: string,
  node: CanvasNode,
  data: JsonObject,
): Promise<CanvasNode> {
  const marker = readMarker(node);
  const format = marker?.format ?? contentFormat(node.type);

  if (!format) {
    return { ...node, data };
  }

  if (marker) {
    if (marker.format === 'md') {
      const body = typeof data[bodyKeyFor(node.type)] === 'string'
        ? String(data[bodyKeyFor(node.type)])
        : '';
      const absolute = assertWritableContentPath(root, marker.path);
      await atomicWrite(absolute, ensureTrailingNewline(body));
      const metadata = { ...data };
      delete metadata[bodyKeyFor(node.type)];
      delete metadata.__content;
      return { ...node, data: { ...metadata, __content: marker } };
    }

    const absolute = assertWritableContentPath(root, marker.path);
    await atomicWrite(absolute, `${JSON.stringify(retainNonContentKeys(data), null, 2)}\n`);
    return { ...node, data: { __content: marker } };
  }

  // 内联节点，内容仍然留在画布里。
  return { ...node, data: { ...data, ...(data.__content ? {} : {}) } };
}

/** 把节点切换为文件化，或切回内联。 */
async function setFileBacked(
  root: string,
  node: CanvasNode,
  enabled: boolean,
): Promise<CanvasNode> {
  const marker = readMarker(node);
  if (enabled) {
    const format = contentFormat(node.type);
    if (!format) {
      fail(`Node type "${node.type}" cannot be file-backed.`);
    }
    const data = await hydrateData(root, node);
    const target = marker ?? {
      path: contentFilePath(node, data, format),
      format,
    };
    if (target.format !== format) {
      target.path = contentFilePath(node, data, format);
      target.format = format;
    }
    if (target.format === 'md') {
      const body = typeof data[bodyKeyFor(node.type)] === 'string'
        ? String(data[bodyKeyFor(node.type)])
        : '';
      await atomicWrite(
        assertWritableContentPath(root, target.path),
        ensureTrailingNewline(body),
      );
      const metadata = { ...data };
      delete metadata[bodyKeyFor(node.type)];
      delete metadata.__content;
      return { ...node, fileBacked: true, data: { ...metadata, __content: target } };
    }
    await atomicWrite(
      assertWritableContentPath(root, target.path),
      `${JSON.stringify(retainNonContentKeys(data), null, 2)}\n`,
    );
    return { ...node, fileBacked: true, data: { __content: target } };
  }

  if (!marker) return node;
  const data = await hydrateData(root, node);
  delete data.__content;
  return { ...node, fileBacked: false, data };
}

/* ----------------------------- 编辑辅助 ----------------------------- */

type CreateNodeSpec = {
  type: string;
  title?: string;
  content?: string | JsonObject;
  data?: JsonObject;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fileBacked?: boolean;
};

async function addNodeToDocument(
  root: string,
  document: CanvasDocument,
  spec: CreateNodeSpec,
): Promise<CanvasNode> {
  if (!(spec.type in NODE_SIZE)) {
    fail(
      `Unknown node type "${spec.type}". Call list_node_types to see valid types.`,
    );
  }

  const position =
    typeof spec.x === 'number' && typeof spec.y === 'number'
      ? { x: spec.x, y: spec.y }
      : autoPosition(document);
  const node = createNodeWith(spec.type as never, position, identity);
  const working = { ...node.data } as JsonObject;

  if (spec.content !== undefined) applyContent(node, working, spec.content);
  if (spec.title) applyTitle(node, working, spec.title);
  if (spec.data) Object.assign(working, spec.data);
  if (typeof spec.width === 'number') {
    node.style = { ...node.style, width: spec.width };
  }
  if (typeof spec.height === 'number') {
    node.style = { ...node.style, height: spec.height };
  }

  let stored: CanvasNode = { ...node, data: working } as CanvasNode;
  if (spec.fileBacked) {
    stored = await setFileBacked(root, stored, true);
  }

  document.nodes.push(stored);
  return stored;
}

function applyTitle(node: CanvasNode, data: JsonObject, title: string): void {
  switch (node.type) {
    case 'note':
      // 便签没有标题字段：只在没有正文时把它当成正文。
      if (typeof data.text !== 'string' || !data.text.trim()) {
        data.text = title;
      }
      break;
    case 'heading':
    case 'comment':
      data.text = title;
      break;
    case 'image':
      data.alt = title;
      break;
    case 'audio':
    case 'video':
      data.name = title;
      break;
    case 'model3d':
    case 'level3d':
    case 'level2d':
    case 'canvas':
    case 'group':
      data.label = title;
      break;
    case 'sprite2d':
      data.label = title;
      data.name = title;
      break;
    case 'markdown': {
      const source = typeof data.source === 'string' ? data.source : '';
      data.source = source.replace(/^#\s+.*(?:\n+|$)/, `# ${title}\n\n`);
      if (!data.source.trim().startsWith('#')) {
        data.source = `# ${title}\n\n${data.source}`;
      }
      break;
    }
    default:
      data.title = title;
  }
}

function mergeStructuredContent(
  node: CanvasNode,
  data: JsonObject,
  content: string | JsonObject,
): void {
  let parsed: JsonObject;
  if (typeof content === 'string') {
    try {
      const value = JSON.parse(content) as unknown;
      if (!value || typeof value !== 'object' || Array.isArray(value)) {
        fail('Structured content must be a JSON object.');
      }
      parsed = value as JsonObject;
    } catch (error) {
      fail(
        `Invalid JSON content: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  } else {
    parsed = content;
  }
  Object.assign(data, parsed);
}

function applyContent(
  node: CanvasNode,
  data: JsonObject,
  content: string | JsonObject,
): void {
  const format = contentFormat(node.type);
  if (format === 'md') {
    if (typeof content !== 'string') {
      fail(`Node type "${node.type}" expects text content, not a JSON object.`);
    }
    data[bodyKeyFor(node.type)] = content;
    return;
  }
  if (format === 'json') {
    mergeStructuredContent(node, data, content);
    return;
  }
  // 媒体 / 分组节点不接受 content；请改用 data。
  fail(
    `Node type "${node.type}" does not have editable text content. Use the data field.`,
  );
}

function autoPosition(document: CanvasDocument): { x: number; y: number } {
  if (document.nodes.length === 0) return { x: 80, y: 80 };
  let right = -Infinity;
  let top = Infinity;
  for (const node of document.nodes) {
    const size = nodeSize(node);
    right = Math.max(right, node.position.x + size.width);
    top = Math.min(top, node.position.y);
  }
  return { x: Math.round(right + 80), y: Number.isFinite(top) ? Math.round(top) : 80 };
}

function slugify(title: string): string {
  const cleaned = title
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  return cleaned || 'canvas';
}

function touch(document: CanvasDocument): void {
  document.updatedAt = new Date().toISOString();
}

/* ----------------------------- 工具返回 ----------------------------- */

type ToolResult = {
  content: { type: 'text'; text: string }[];
  isError?: boolean;
  structuredContent?: JsonObject;
};

function textResult(value: unknown): ToolResult {
  const text = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
  return { content: [{ type: 'text', text }] };
}

function errorResult(error: unknown): ToolResult {
  const message = error instanceof Error ? error.message : String(error);
  return {
    content: [{ type: 'text', text: `Error: ${message}` }],
    isError: true,
  };
}

async function run(action: () => Promise<unknown>): Promise<ToolResult> {
  try {
    return textResult(await action());
  } catch (error) {
    return errorResult(error);
  }
}

/* ----------------------------- 启动参数 ----------------------------- */

function parseProjectRoot(): string {
  const args = process.argv.slice(2);
  const flagIndex = args.indexOf('--project');
  const fromFlag = flagIndex >= 0 ? args[flagIndex + 1] : undefined;
  const positional = args.find((arg) => !arg.startsWith('-'));
  const raw = process.env.GAMENOTE_PROJECT || fromFlag || positional || process.cwd();
  const absolute = path.resolve(raw);
  return absolute;
}

const projectRoot = parseProjectRoot();

/* ----------------------------- MCP 服务 ----------------------------- */

const server = new McpServer({
  name: SERVER_NAME,
  version: SERVER_VERSION,
});

const noteField = z
  .string()
  .optional()
  .describe('Optional context for the model; ignored by the server.');

server.registerTool(
  'list_canvases',
  {
    description:
      'List every .gnote.json canvas in the GameNote project, with title, node/edge counts, and last update time.',
    inputSchema: z.object({}),
  },
  async () =>
    run(async () => {
      const canvases = await scanCanvases(projectRoot);
      const rows = [];
      for (const canvas of canvases) {
        try {
          const absolute = resolveProjectPath(projectRoot, canvas);
          const info = await stat(absolute);
          const document = normalizeDocument(
            JSON.parse(await readFile(absolute, 'utf8')),
          );
          rows.push({
            path: canvas,
            title: document?.title ?? '(invalid)',
            nodeCount: document?.nodes.length ?? 0,
            edgeCount: document?.edges.length ?? 0,
            updatedAt: document?.updatedAt ?? null,
            bytes: info.size,
          });
        } catch (error) {
          rows.push({
            path: canvas,
            title: '(unreadable)',
            error: error instanceof Error ? error.message : String(error),
          });
        }
      }
      return { project: projectRoot, canvases: rows };
    }),
);

server.registerTool(
  'read_canvas',
  {
    description:
      'Read a canvas: node summaries, positions, sizes, file-backed markers, and edges. Use read_node for full content.',
    inputSchema: z.object({
      canvas: z
        .string()
        .optional()
        .describe('Canvas path relative to the project. Defaults to canvas.gnote.json.'),
      includeContent: z
        .boolean()
        .optional()
        .describe('Include each node’s full data/content. Can be large.'),
    }),
  },
  async ({ canvas, includeContent }) =>
    run(async () => {
      const { path: canvasPath, document } = await readCanvasDocument(projectRoot, canvas);
      const nodes = [];
      for (const node of document.nodes) {
        nodes.push(await summarizeNode(projectRoot, node, Boolean(includeContent)));
      }
      return {
        project: projectRoot,
        canvas: canvasPath,
        title: document.title,
        updatedAt: document.updatedAt,
        nodes,
        edges: document.edges,
      };
    }),
);

server.registerTool(
  'read_node',
  {
    description:
      'Read one node with its full content, resolving nodes/*.md and nodes/*.json references.',
    inputSchema: z.object({
      nodeId: z.string().describe('Node id from read_canvas or search_nodes.'),
      canvas: z.string().optional().describe('Canvas path relative to the project.'),
    }),
  },
  async ({ nodeId, canvas }) =>
    run(async () => {
      const { path: canvasPath, document } = await readCanvasDocument(projectRoot, canvas);
      const node = document.nodes.find((item) => item.id === nodeId);
      if (!node) fail(`Node not found: ${nodeId}`);
      return { canvas: canvasPath, node: await fullNode(projectRoot, node) };
    }),
);

server.registerTool(
  'create_node',
  {
    description:
      'Create a node on a canvas. Text-like nodes use content as body text; structured nodes accept a full JSON object. Style, size, and node data can be overridden.',
    inputSchema: z.object({
      type: z
        .string()
        .describe('Node type, e.g. text, note, markdown, character, quest, api, flow, ui.'),
      title: z.string().optional().describe('Title shown on the node.'),
      content: z
        .union([z.string(), z.record(z.string(), z.unknown())])
        .optional()
        .describe('Body text for text/note/markdown; full data object for structured nodes.'),
      data: z
        .record(z.string(), z.unknown())
        .optional()
        .describe('Extra node data merged after the defaults and content.'),
      x: z.number().optional(),
      y: z.number().optional(),
      width: z.number().optional(),
      height: z.number().optional(),
      canvas: z.string().optional(),
      fileBacked: z
        .boolean()
        .optional()
        .describe('Store content in nodes/<id>.md or nodes/<id>.json instead of the canvas file.'),
      note: noteField,
    }),
  },
  async ({ type, title, content, data, x, y, width, height, canvas, fileBacked }) =>
    run(async () => {
      const { path: canvasPath, document } = await readCanvasDocument(projectRoot, canvas);
      const stored = await addNodeToDocument(projectRoot, document, {
        type,
        title,
        content,
        data,
        x,
        y,
        width,
        height,
        fileBacked,
      });
      touch(document);
      await saveCanvasDocument(projectRoot, canvasPath, document);

      return {
        canvas: canvasPath,
        node: await fullNode(projectRoot, stored),
      };
    }),
);

server.registerTool(
  'draw_design',
  {
    description:
      'Draw a whole design in one call: create many nodes and connect them. Prefer this over calling create_node repeatedly. Nodes may carry a temporary key that edges can reference. Missing x/y fall back to an automatic grid, so an agent can hand over a design and let GameNote lay it out.',
    inputSchema: z.object({
      canvas: z.string().optional(),
      canvasTitle: z
        .string()
        .optional()
        .describe('Optional new title for the canvas.'),
      nodes: z
        .array(
          z.object({
            key: z
              .string()
              .optional()
              .describe('Temporary key used by edges in this same call.'),
            type: z.string(),
            title: z.string().optional(),
            content: z
              .union([z.string(), z.record(z.string(), z.unknown())])
              .optional(),
            data: z.record(z.string(), z.unknown()).optional(),
            x: z.number().optional(),
            y: z.number().optional(),
            width: z.number().optional(),
            height: z.number().optional(),
            fileBacked: z.boolean().optional(),
          }),
        )
        .min(1),
      edges: z
        .array(
          z.object({
            from: z.string().describe('Temporary key or existing node id.'),
            to: z.string().describe('Temporary key or existing node id.'),
            label: z.string().optional(),
            type: z.string().optional(),
          }),
        )
        .optional(),
    }),
  },
  async ({ canvas, canvasTitle, nodes: specs, edges: edgeSpecs }) =>
    run(async () => {
      const { path: canvasPath, document } = await readCanvasDocument(projectRoot, canvas);
      if (canvasTitle) document.title = canvasTitle;

      const explicitPositions = specs.filter(
        (spec) => typeof spec.x === 'number' && typeof spec.y === 'number',
      ).length;
      const useGrid = explicitPositions === 0 && specs.length > 1;
      const columns = Math.min(4, Math.max(1, Math.ceil(Math.sqrt(specs.length))));
      let column = 0;
      let row = 0;

      const mapping = new Map<string, string>();
      const created: JsonObject[] = [];

      for (const spec of specs) {
        let { x, y } = spec;
        if (useGrid && (typeof x !== 'number' || typeof y !== 'number')) {
          x = 80 + column * 340;
          y = 80 + row * 300;
          column += 1;
          if (column >= columns) {
            column = 0;
            row += 1;
          }
        }
        const stored = await addNodeToDocument(projectRoot, document, {
          ...spec,
          x,
          y,
        });
        if (spec.key) {
          if (mapping.has(spec.key)) {
            fail(`Duplicate node key: ${spec.key}`);
          }
          mapping.set(spec.key, stored.id);
        }
        mapping.set(stored.id, stored.id);
        created.push({
          key: spec.key ?? stored.id,
          id: stored.id,
          type: stored.type,
          title: spec.title ?? null,
          x: stored.position.x,
          y: stored.position.y,
        });
      }

      const createdEdges: CanvasEdge[] = [];
      const byId = new Set(document.nodes.map((node) => node.id));
      for (const spec of edgeSpecs ?? []) {
        const source = mapping.get(spec.from) ?? spec.from;
        const target = mapping.get(spec.to) ?? spec.to;
        if (!byId.has(source)) fail(`Edge source not found: ${spec.from}`);
        if (!byId.has(target)) fail(`Edge target not found: ${spec.to}`);
        if (source === target) fail('Cannot connect a node to itself.');

        const existing = document.edges.find(
          (edge) => edge.source === source && edge.target === target,
        );
        if (existing) {
          createdEdges.push(existing);
          continue;
        }

        const baseId = `e-${source}-${target}`;
        let edgeId = baseId;
        let index = 2;
        while (document.edges.some((edge) => edge.id === edgeId)) {
          edgeId = `${baseId}-${index}`;
          index += 1;
        }
        const edge: CanvasEdge = {
          id: edgeId,
          source,
          target,
          type: spec.type || 'smoothstep',
          selected: false,
        };
        if (spec.label) edge.label = spec.label;
        document.edges.push(edge);
        createdEdges.push(edge);
      }

      touch(document);
      await saveCanvasDocument(projectRoot, canvasPath, document);

      return {
        canvas: canvasPath,
        title: document.title,
        nodes: created,
        edges: createdEdges,
        keys: Object.fromEntries(mapping),
      };
    }),
);

server.registerTool(
  'update_node',
  {
    description:
      'Update a node: title, text content, structured data, position, size, or storage mode. Only provided fields change.',
    inputSchema: z.object({
      nodeId: z.string(),
      title: z.string().optional(),
      content: z
        .union([z.string(), z.record(z.string(), z.unknown())])
        .optional()
        .describe('Replacement body text, or a JSON object merged into structured data.'),
      data: z
        .record(z.string(), z.unknown())
        .optional()
        .describe('Shallow data patch applied after content.'),
      x: z.number().optional(),
      y: z.number().optional(),
      width: z.number().optional(),
      height: z.number().optional(),
      fileBacked: z.boolean().optional(),
      canvas: z.string().optional(),
      note: noteField,
    }),
  },
  async ({ nodeId, title, content, data, x, y, width, height, fileBacked, canvas }) =>
    run(async () => {
      const { path: canvasPath, document } = await readCanvasDocument(projectRoot, canvas);
      const node = document.nodes.find((item) => item.id === nodeId);
      if (!node) fail(`Node not found: ${nodeId}`);

      const working = await hydrateData(projectRoot, node);
      if (content !== undefined) applyContent(node, working, content);
      if (title) applyTitle(node, working, title);
      if (data) Object.assign(working, data);
      if (typeof x === 'number') node.position = { ...node.position, x };
      if (typeof y === 'number') node.position = { ...node.position, y };
      if (typeof width === 'number') node.style = { ...node.style, width };
      if (typeof height === 'number') node.style = { ...node.style, height };

      let stored = await storeNodeData(projectRoot, node, working);
      if (fileBacked !== undefined) {
        stored = await setFileBacked(projectRoot, stored, fileBacked);
      }

      document.nodes = document.nodes.map((item) =>
        item.id === nodeId ? stored : item,
      );
      touch(document);
      await saveCanvasDocument(projectRoot, canvasPath, document);

      return {
        canvas: canvasPath,
        node: await fullNode(projectRoot, stored),
      };
    }),
);

server.registerTool(
  'delete_node',
  {
    description:
      'Delete a node and every edge connected to it. Content files under nodes/ are kept.',
    inputSchema: z.object({
      nodeId: z.string(),
      canvas: z.string().optional(),
    }),
  },
  async ({ nodeId, canvas }) =>
    run(async () => {
      const { path: canvasPath, document } = await readCanvasDocument(projectRoot, canvas);
      const exists = document.nodes.some((item) => item.id === nodeId);
      if (!exists) fail(`Node not found: ${nodeId}`);
      const beforeEdges = document.edges.length;
      document.nodes = document.nodes.filter((item) => item.id !== nodeId);
      document.edges = document.edges.filter(
        (edge) => edge.source !== nodeId && edge.target !== nodeId,
      );
      touch(document);
      await saveCanvasDocument(projectRoot, canvasPath, document);
      return {
        canvas: canvasPath,
        deleted: nodeId,
        removedEdges: beforeEdges - document.edges.length,
      };
    }),
);

server.registerTool(
  'connect_nodes',
  {
    description:
      'Connect two nodes on the same canvas with a labeled edge. Repeating the same connection is ignored.',
    inputSchema: z.object({
      source: z.string().describe('Source node id.'),
      target: z.string().describe('Target node id.'),
      label: z.string().optional(),
      type: z
        .string()
        .optional()
        .describe('React Flow edge type. Defaults to smoothstep.'),
      canvas: z.string().optional(),
    }),
  },
  async ({ source, target, label, type, canvas }) =>
    run(async () => {
      const { path: canvasPath, document } = await readCanvasDocument(projectRoot, canvas);
      const ids = new Set(document.nodes.map((node) => node.id));
      if (!ids.has(source)) fail(`Source node not found: ${source}`);
      if (!ids.has(target)) fail(`Target node not found: ${target}`);
      if (source === target) fail('Cannot connect a node to itself.');

      const existing = document.edges.find(
        (edge) => edge.source === source && edge.target === target,
      );
      if (existing) {
        return { canvas: canvasPath, edge: existing, created: false };
      }

      const baseId = `e-${source}-${target}`;
      let edgeId = baseId;
      let index = 2;
      while (document.edges.some((edge) => edge.id === edgeId)) {
        edgeId = `${baseId}-${index}`;
        index += 1;
      }
      const edge: CanvasEdge = {
        id: edgeId,
        source,
        target,
        type: type || 'smoothstep',
        selected: false,
      };
      if (label) edge.label = label;
      document.edges.push(edge);
      touch(document);
      await saveCanvasDocument(projectRoot, canvasPath, document);
      return { canvas: canvasPath, edge, created: true };
    }),
);

server.registerTool(
  'search_nodes',
  {
    description:
      'Search nodes across canvases by text and/or node type. Reads inline and file-backed content.',
    inputSchema: z.object({
      query: z.string().optional().describe('Case-insensitive text to find.'),
      type: z.string().optional().describe('Only match this node type.'),
      canvas: z
        .string()
        .optional()
        .describe('Limit the search to one canvas instead of the whole project.'),
      limit: z.number().int().min(1).max(200).optional(),
    }),
  },
  async ({ query, type, canvas, limit = 50 }) =>
    run(async () => {
      const canvases = canvas
        ? [canvas]
        : await scanCanvases(projectRoot);
      const needle = query?.trim().toLowerCase();
      const matches = [];

      for (const canvasPath of canvases) {
        let loaded;
        try {
          loaded = await readCanvasDocument(projectRoot, canvasPath);
        } catch {
          continue;
        }
        for (const node of loaded.document.nodes) {
          if (type && node.type !== type) continue;
          const data = await hydrateData(projectRoot, node);
          const title = nodeTitle(node, data);
          const haystack = [
            title,
            node.type,
            JSON.stringify(data),
          ]
            .join('\n')
            .toLowerCase();
          if (needle && !haystack.includes(needle)) continue;
          matches.push({
            canvas: loaded.path,
            id: node.id,
            type: node.type,
            title,
            snippet: typeof data[bodyKeyFor(node.type)] === 'string'
              ? String(data[bodyKeyFor(node.type)]).slice(0, 240)
              : undefined,
          });
          if (matches.length >= limit) {
            return { query: query ?? null, matches, truncated: true };
          }
        }
      }
      return { query: query ?? null, matches, truncated: false };
    }),
);

server.registerTool(
  'list_node_types',
  {
    description:
      'List node types with labels, sizes, content format, and a complete sample data object. Use a sample as the shape for structured nodes.',
    inputSchema: z.object({
      type: z
        .string()
        .optional()
        .describe('Return only this node type.'),
    }),
  },
  async ({ type }) =>
    run(async () => {
      const kinds = Object.keys(NODE_SIZE);
      if (type && !kinds.includes(type)) {
        fail(`Unknown node type "${type}".`);
      }
      return kinds
        .filter((kind) => !type || kind === type)
        .map((kind) => {
          const sample = createNodeWith(kind as never, { x: 0, y: 0 }, identity);
          return {
            type: kind,
            label: NODE_LABELS[kind as keyof typeof NODE_LABELS] ?? kind,
            contentFormat: contentFormat(kind),
            size: NODE_SIZE[kind as keyof typeof NODE_SIZE],
            sampleData: sample.data,
          };
        });
    }),
);

server.registerTool(
  'create_canvas',
  {
    description:
      'Create a new empty .gnote.json canvas inside the project. Defaults to canvases/<title>.gnote.json.',
    inputSchema: z.object({
      title: z.string().describe('Canvas title, also used for the file name.'),
      path: z
        .string()
        .optional()
        .describe('Optional path relative to the project, ending in .gnote.json.'),
      overwrite: z.boolean().optional(),
    }),
  },
  async ({ title, path: requestedPath, overwrite }) =>
    run(async () => {
      let canvasPath = requestedPath?.replace(/^\.\//, '');
      if (canvasPath && !canvasPath.endsWith(CANVAS_SUFFIX)) {
        fail(`Canvas path must end with ${CANVAS_SUFFIX}.`);
      }
      if (!canvasPath) {
        const base = `canvases/${slugify(title)}${CANVAS_SUFFIX}`;
        canvasPath = base;
        let index = 2;
        while (await fileExists(resolveProjectPath(projectRoot, canvasPath))) {
          canvasPath = `canvases/${slugify(title)}-${index}${CANVAS_SUFFIX}`;
          index += 1;
        }
      }

      const absolute = resolveProjectPath(projectRoot, canvasPath);
      if (!overwrite && (await fileExists(absolute))) {
        fail(`Canvas already exists: ${canvasPath}. Pass overwrite: true to replace it.`);
      }

      const document: CanvasDocument = {
        format: CANVAS_FORMAT,
        version: 1,
        title: title.trim() || '画布',
        updatedAt: new Date().toISOString(),
        nodes: [],
        edges: [],
      };
      await saveCanvasDocument(projectRoot, canvasPath, document);
      return { canvas: canvasPath, title: document.title };
    }),
);

async function main(): Promise<void> {
  const info = await stat(projectRoot).catch(() => null);
  if (!info || !info.isDirectory()) {
    console.error(`[gamenote-mcp] Project folder not found: ${projectRoot}`);
    process.exit(1);
  }
  console.error(`[gamenote-mcp] Project: ${projectRoot}`);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('[gamenote-mcp] Ready on stdio');
}

void main();
