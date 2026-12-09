/* ------------------------------------------------------------------ */
/* 节点落盘布局（纯逻辑）                                                */
/*                                                                     */
/* 节点按类型分文件夹，正文按内容形态选文件类型：                        */
/*   nodes/heading/<标题>.txt        标题文字，短文本，不套 Markdown      */
/*   nodes/text/<标题>.md            文本、便签、Markdown 的正文         */
/*   nodes/level2d/<标题>.json       设计节点的完整数据                  */
/*                                                                     */
/* 这一层不碰 React、不读磁盘，只回答「这个节点该写到哪个路径」。         */
/* ------------------------------------------------------------------ */

import type { AppNode, NodeKind } from '../types';
import {
  JSON_CONTENT_KINDS,
  MARKDOWN_BODY_KEY,
  NODE_LABELS,
} from './node-defaults.ts';
import { safeFileBase } from './file-names.ts';

export { JSON_CONTENT_KINDS, MARKDOWN_BODY_KEY };

export type NodeContentFormat = 'md' | 'txt' | 'json';

export type NodeContentMarker = {
  path: string;
  format: NodeContentFormat;
};

export type NodeContentFile = {
  path: string;
  text: string;
};

/**
 * 用短文本文件（.txt）保存的节点类型。
 *
 * 标题文字本身就是一句标题，不该被当成 Markdown 正文：
 * 外部编辑器打开时不会给它套 Markdown 语义，文件名也一眼能认出来。
 */
const SHORT_TEXT_KINDS = new Set<NodeKind>(['heading']);

/** 节点在 nodes/ 下的分类目录，用稳定的类型 id，不用本地化名字。 */
export function nodeKindFolder(node: AppNode): string {
  const type = (node.type ?? 'text') as string;
  return safeFileBase(type, 'node');
}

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
  if (SHORT_TEXT_KINDS.has(type)) return 'txt';
  if (type in MARKDOWN_BODY_KEY) return 'md';
  if (JSON_CONTENT_KINDS.has(type)) return 'json';
  return null;
}

/** 这个类型的节点是否支持内容文件化。媒体、画布和分组不支持。 */
export function isFileCapableNode(node: AppNode): boolean {
  const type = (node.type ?? 'text') as NodeKind;
  return type in MARKDOWN_BODY_KEY || JSON_CONTENT_KINDS.has(type);
}

/** 节点引用的项目文件路径（拖入 / 关联的项目文件）。 */
export function refPathFor(node: AppNode): string | null {
  const ref = (node.data as { ref?: { path?: unknown } }).ref;
  return ref && typeof ref.path === 'string' ? ref.path : null;
}

/**
 * 单个节点最终是否写入独立文件。
 *
 * 已经指向项目文件的节点（`data.ref`）永远不写内容副本：原文件才是权威数据源，
 * 再抄一份只会制造重复文件和「改了画布原文不更新」的假象。
 * 节点自己明确设置过 fileBacked 时优先；否则跟随全局开关。
 */
export function isFileBackedNode(
  node: AppNode,
  globalEnabled = true,
): boolean {
  if (!isFileCapableNode(node)) return false;
  if (refPathFor(node)) return false;
  if (node.fileBacked === true) return true;
  if (node.fileBacked === false) return false;
  return globalEnabled;
}

/**
 * 内容文件路径。
 *
 * 已经写过盘的节点沿用画布里记下的路径（改标题不会让文件漂移），
 * 其余按标题生成可读文件名；重名时追加 -2、-3，而不是哈希。
 *
 * `taken` 是本次写盘已经占用的路径集合。两个同名节点（两个「物品卡」）
 * 必须落到不同文件，否则后写的会把先写的覆盖掉。
 */
export function contentPathFor(
  node: AppNode,
  format: NodeContentFormat,
  taken?: Set<string>,
): string {
  const marker = readContentMarker(node);
  if (marker && marker.format === format && !taken?.has(marker.path)) {
    return marker.path;
  }

  const base = safeFileBase(titleForNode(node));
  const folder = `nodes/${nodeKindFolder(node)}`;
  let candidate = `${folder}/${base}.${format}`;
  if (!taken) return candidate;

  let index = 2;
  while (taken.has(candidate)) {
    candidate = `${folder}/${base}-${index}.${format}`;
    index += 1;
  }
  return candidate;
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
  return safeFileBase(raw, NODE_LABELS[type] || 'node');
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
  /*
   * 本次写盘已占用的路径。同名节点（两个「物品卡」）必须分开存，
   * 否则后写的文件会把先写的覆盖，前一个节点就静默丢数据。
   */
  const taken = new Set<string>();
  const canvasNodes = nodes.map((node) => {
    if (!globalEnabled) return node;
    if (!isFileBackedNode(node, globalEnabled)) return node;

    const type = (node.type ?? 'text') as NodeKind;
    const data = node.data as Record<string, unknown>;

    if (JSON_CONTENT_KINDS.has(type)) {
      const path = contentPathFor(node, 'json', taken);
      taken.add(path);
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

    const bodyKey = MARKDOWN_BODY_KEY[type];
    const format = contentFormatForNode(node);
    if (!bodyKey || !format) return node;

    const body = typeof data[bodyKey] === 'string' ? data[bodyKey] : '';
    const path = contentPathFor(node, format, taken);
    taken.add(path);
    files.push({ path, text: ensureTrailingNewline(body) });

    const metadata = { ...data };
    delete metadata[bodyKey];
    return {
      ...node,
      data: {
        ...metadata,
        __content: { path, format } satisfies NodeContentMarker,
      },
    } as unknown as AppNode;
  });

  return { nodes: canvasNodes, files };
}

export function readContentMarker(node: AppNode): NodeContentMarker | null {
  const data = node.data as Record<string, unknown>;
  const marker = data.__content as Partial<NodeContentMarker> | undefined;
  if (!marker || typeof marker.path !== 'string') return null;
  if (
    marker.format !== 'md' &&
    marker.format !== 'txt' &&
    marker.format !== 'json'
  ) {
    return null;
  }
  return { path: marker.path, format: marker.format };
}
