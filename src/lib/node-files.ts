/* ------------------------------------------------------------------ */
/* 节点内容文件化                                                       */
/*                                                                     */
/* 落盘布局见 node-file-paths.ts；这里只负责「把文件读回画布」。         */
/* 关闭文件化时全部内联在画布 JSON，读取时两种格式都兼容。               */
/* ------------------------------------------------------------------ */

import type { AppNode, NodeKind } from '../types';
import { MARKDOWN_BODY_KEY } from './node-defaults.ts';
import { readContentMarker } from './node-file-paths.ts';

export {
  JSON_CONTENT_KINDS,
  MARKDOWN_BODY_KEY,
  buildNodeContentFiles,
  contentFormatForNode,
  contentPathFor,
  isFileBackedNode,
  isFileCapableNode,
  markdownBodyKeyFor,
  nodeKindFolder,
  readContentMarker,
  refPathFor,
} from './node-file-paths.ts';
export type {
  NodeContentFile,
  NodeContentFormat,
  NodeContentMarker,
} from './node-file-paths.ts';

/**
 * 把画布里的内容文件引用重新读回节点数据。
 * 文件缺失或解析失败时退回该类型的默认数据，保证画布还能打开。
 */
export async function hydrateNodeContents(
  nodes: AppNode[],
  read: (path: string) => Promise<string | null>,
  /**
   * 内容文件缺失时用来补齐必需字段。默认不改动原数据，
   * 调用方可以传入按类型生成的默认值。
   */
  fallbackFor: (
    type: NodeKind,
    node: AppNode,
  ) => Record<string, unknown> = () => ({}),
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
      const fallback = fallbackFor(type, node);
      hydrated.push({ ...node, data: { ...fallback, ...data } } as AppNode);
      continue;
    }

    if (marker.format === 'md' || marker.format === 'txt') {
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
      const fallback = fallbackFor(type, node);
      hydrated.push({ ...node, data: { ...fallback, ...data } } as AppNode);
    }
  }

  return hydrated;
}
