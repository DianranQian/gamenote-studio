/* ------------------------------------------------------------------ */
/* 节点内容文件化                                                       */
/*                                                                     */
/* 开启后，画布文件只保留节点的布局和内容文件引用：                      */
/*   nodes/<node-id>.md    文本、便签、Markdown 的正文                   */
/*   nodes/<node-id>.json  设计节点的完整数据                            */
/*                                                                     */
/* 关闭时仍然全部内联在画布 JSON 里；读取时两种格式都兼容。              */
/* ------------------------------------------------------------------ */

import type { AppNode, NodeKind } from '../types';
import { createNode } from '../types';
import {
  JSON_CONTENT_KINDS,
  MARKDOWN_BODY_KEY,
  NODE_LABELS,
} from './node-defaults';

export { JSON_CONTENT_KINDS, MARKDOWN_BODY_KEY };

export type NodeContentFormat = 'md' | 'json';

export type NodeContentMarker = {
  path: string;
  format: NodeContentFormat;
};

export type NodeContentFile = {
  path: string;
  text: string;
};

/** 节点正文所在的 data 字段；只有文本类节点返回。 */
export function markdownBodyKeyFor(node: AppNode): string | null {
  const type = (node.type ?? 'text') as NodeKind;
  return MARKDOWN_BODY_KEY[type] ?? null;
}

/** 内容文件格式；不支持内容文件化的节点返回 null。 */
export function contentFormatForNode(
  node: AppNode,
): NodeContentFormat | null {
  const type = (node.type ?? 'text') as NodeKind;
  if (type in MARKDOWN_BODY_KEY) return 'md';
  if (JSON_CONTENT_KINDS.has(type)) return 'json';
  return null;
}

/** 这个类型的节点是否支持内容文件化。媒体、画布和分组不支持。 */
export function isFileCapableNode(node: AppNode): boolean {
  const type = (node.type ?? 'text') as NodeKind;
  return type in MARKDOWN_BODY_KEY || JSON_CONTENT_KINDS.has(type);
}

/**
 * 单个节点最终是否写入独立文件。
 * 节点自己明确设置过 fileBacked 时优先；否则跟随全局开关。
 */
export function isFileBackedNode(
  node: AppNode,
  globalEnabled = true,
): boolean {
  if (!isFileCapableNode(node)) return false;
  if (node.fileBacked === true) return true;
  if (node.fileBacked === false) return false;
  return globalEnabled;
}

export function contentPathFor(
  node: AppNode,
  format: NodeContentFormat,
): string {
  const title = fileSafeTitle(titleForNode(node));
  const short = shortNodeId(node.id);
  return `nodes/${title}_${short}.${format}`;
}

const RESERVED_FILE_NAMES = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  'com1',
  'com2',
  'com3',
  'com4',
  'com5',
  'com6',
  'com7',
  'com8',
  'com9',
  'lpt1',
  'lpt2',
  'lpt3',
  'lpt4',
  'lpt5',
  'lpt6',
  'lpt7',
  'lpt8',
  'lpt9',
]);

/** 文件名里的标题：把各系统不接受的字符换成空格，并限制长度。 */
function fileSafeTitle(raw: string): string {
  let title = Array.from(raw, (char) => {
    const code = char.codePointAt(0) ?? 0;
    return code < 32 || code === 127 ? ' ' : char;
  })
    .join('')
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // Windows 不允许文件名以点或空格结尾。
    .replace(/[. ]+$/g, '');
  if (!title) return '';
  if (title.length > 60) title = title.slice(0, 60).trim();
  if (RESERVED_FILE_NAMES.has(title.toLowerCase())) title = `_${title}`;
  return title;
}

function firstLine(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.split(/\r?\n/)[0]?.trim() ?? '';
}

function firstMarkdownHeading(value: unknown): string {
  if (typeof value !== 'string') return '';
  const match = value.match(/^\s{0,3}#{1,6}\s+(.+)$/m);
  return match ? match[1].trim() : '';
}

/** 节点的展示名，用作内容文件名；没有标题时退回类型名。 */
function titleForNode(node: AppNode): string {
  const type = (node.type ?? 'text') as NodeKind;
  const data = node.data as Record<string, unknown>;
  let raw = '';
  if (type === 'note' || type === 'comment') {
    raw = firstLine(data.text);
  } else if (type === 'markdown') {
    raw = firstMarkdownHeading(data.source);
  } else if (type === 'heading') {
    raw = typeof data.text === 'string' ? data.text : '';
  } else if (typeof data.title === 'string') {
    raw = data.title;
  } else if (typeof data.label === 'string') {
    raw = data.label;
  } else if (typeof data.name === 'string') {
    raw = data.name;
  }
  return fileSafeTitle(raw) || NODE_LABELS[type] || 'node';
}

/** 稳定短 ID：同一个节点每次保存都得到同一段后缀，重名也不互相覆盖。 */
function shortNodeId(id: string): string {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index += 1) {
    hash ^= id.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).padStart(6, '0').slice(0, 6);
}

function ensureTrailingNewline(text: string): string {
  return text.endsWith('\n') ? text : `${text}\n`;
}

/**
 * 把运行时节点拆成「画布节点 + 内容文件」。
 * 关闭文件化时直接返回原节点，由调用方决定是否使用。
 */
export function buildNodeContentFiles(
  nodes: AppNode[],
  globalEnabled = true,
): {
  nodes: AppNode[];
  files: NodeContentFile[];
} {
  const files: NodeContentFile[] = [];
  const canvasNodes = nodes.map((node) => {
    if (!isFileBackedNode(node, globalEnabled)) return node;
    const type = (node.type ?? 'text') as NodeKind;
    const data = node.data as Record<string, unknown>;

    const bodyKey = MARKDOWN_BODY_KEY[type];
    if (bodyKey) {
      const body = typeof data[bodyKey] === 'string' ? data[bodyKey] : '';
      const path = contentPathFor(node, 'md');
      files.push({ path, text: ensureTrailingNewline(body) });
      const metadata: Record<string, unknown> = { ...data };
      delete metadata[bodyKey];
      return {
        ...node,
        data: {
          ...metadata,
          __content: { path, format: 'md' } satisfies NodeContentMarker,
        },
      } as unknown as AppNode;
    }

    if (JSON_CONTENT_KINDS.has(type)) {
      const path = contentPathFor(node, 'json');
      files.push({
        path,
        text: `${JSON.stringify(data, null, 2)}\n`,
      });
      return {
        ...node,
        data: {
          __content: { path, format: 'json' } satisfies NodeContentMarker,
        },
      } as unknown as AppNode;
    }

    return node;
  });

  return { nodes: canvasNodes, files };
}

export function readContentMarker(node: AppNode): NodeContentMarker | null {
  const data = node.data as Record<string, unknown>;
  const marker = data.__content as Partial<NodeContentMarker> | undefined;
  if (!marker || typeof marker.path !== 'string') return null;
  if (marker.format !== 'md' && marker.format !== 'json') return null;
  return { path: marker.path, format: marker.format };
}

/**
 * 把画布里的内容文件引用重新读回节点数据。
 * 文件缺失或解析失败时退回该类型的默认数据，保证画布还能打开。
 */
export async function hydrateNodeContents(
  nodes: AppNode[],
  read: (path: string) => Promise<string | null>,
): Promise<AppNode[]> {
  const hydrated: AppNode[] = [];

  for (const node of nodes) {
    const marker = readContentMarker(node);
    if (!marker) {
      hydrated.push(node);
      continue;
    }

    const type = (node.type ?? 'text') as NodeKind;
    const data = { ...(node.data as Record<string, unknown>) };
    delete data.__content;
    const text = await read(marker.path);

    if (text === null) {
      const fallback = createNode(type, node.position).data as Record<
        string,
        unknown
      >;
      hydrated.push({ ...node, data: { ...fallback, ...data } } as AppNode);
      continue;
    }

    if (marker.format === 'md') {
      const bodyKey = MARKDOWN_BODY_KEY[type] ?? 'body';
      hydrated.push({
        ...node,
        data: { ...data, [bodyKey]: text.replace(/\n$/, '') },
      } as AppNode);
      continue;
    }

    try {
      const parsed = JSON.parse(text) as Record<string, unknown>;
      hydrated.push({ ...node, data: parsed } as AppNode);
    } catch {
      const fallback = createNode(type, node.position).data as Record<
        string,
        unknown
      >;
      hydrated.push({ ...node, data: { ...fallback, ...data } } as AppNode);
    }
  }

  return hydrated;
}
