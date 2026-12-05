/* ------------------------------------------------------------------ */
/* 画布文档                                                             */
/* 画布不是 localStorage 里的隐状态，而是项目里的 canvas.gnote.json。      */
/* 媒体节点只存来源 ref，打开时再从项目文件读取，避免重复拷贝大文件。        */
/* ------------------------------------------------------------------ */

import type { Edge } from '@xyflow/react';
import type { AppNode } from '../types';
import { hydrateNodeContents } from './node-files';
import {
  readProjectText,
  type ProjectEntry,
  type ProjectFile,
} from './project';

export const CANVAS_FILE = 'canvas.gnote.json';
export const CANVAS_FORMAT = 'gamenote/canvas';

export type CanvasDocument = {
  format: string;
  version: number;
  title: string;
  updatedAt: string;
  nodes: AppNode[];
  edges: Edge[];
};

/**
 * 旧版把可编辑体块存在 model3d.scene 里。拆出 level3d 后，
 * 读取时把这些节点转成 3D 关卡；纯 GLB 预览节点保持不变。
 */
export function migrateLegacyNodes(nodes: AppNode[]): AppNode[] {
  return nodes.map((node) => {
    if (node.type !== 'model3d') return node;
    const data = node.data as {
      label?: string;
      scene?: unknown;
      src?: unknown;
      ref?: unknown;
    };
    if (!Array.isArray(data.scene)) return node;
    // 空场景 + 已有 GLB 时，旧节点实际显示的是模型预览，保持原样。
    if (!data.scene.length && typeof data.src === 'string' && data.src) {
      return node;
    }
    return {
      ...node,
      type: 'level3d',
      data: {
        label:
          typeof data.label === 'string' && data.label !== '3D 预览'
            ? data.label
            : '3D 关卡',
        scene: data.scene,
        ref: data.ref,
      },
    } as AppNode;
  });
}

export function stripTransient(nodes: AppNode[]): AppNode[] {
  return nodes.map((node) => {
    const clone = { ...node } as Record<string, unknown>;
    delete clone.measured;
    delete clone.dragging;
    delete clone.resizing;
    delete clone.positionAbsolute;
    delete clone.width;
    delete clone.height;
    clone.selected = false;
    return clone as AppNode;
  });
}

export function stripReferencedMedia(nodes: AppNode[]): AppNode[] {
  return nodes.map((node) => {
    const data = node.data as Record<string, unknown> & { ref?: unknown };
    if (!data.ref) return node;
    if (
      node.type === 'image' ||
      node.type === 'sprite2d' ||
      node.type === 'audio' ||
      node.type === 'video' ||
      node.type === 'model3d'
    ) {
      return { ...node, data: { ...data, src: '' } } as AppNode;
    }
    return node;
  });
}

export function remapNodeRefs(
  nodes: AppNode[],
  projectId: string,
): AppNode[] {
  return nodes.map((node) => {
    const data = node.data as Record<string, unknown> & {
      ref?: { projectId?: string; path?: string };
    };
    if (!data.ref || typeof data.ref.path !== 'string') return node;
    return {
      ...node,
      data: {
        ...data,
        ref: { projectId, path: data.ref.path },
      },
    } as AppNode;
  });
}

export function serializeCanvas(
  title: string,
  nodes: AppNode[],
  edges: Edge[],
): string {
  const document: CanvasDocument = {
    format: CANVAS_FORMAT,
    version: 1,
    title,
    updatedAt: new Date().toISOString(),
    nodes: stripTransient(stripReferencedMedia(nodes)),
    edges: edges.map((edge) => ({ ...edge, selected: false })),
  };
  return `${JSON.stringify(document, null, 2)}\n`;
}

export function parseCanvas(text: string): CanvasDocument | null {
  try {
    const parsed = JSON.parse(text) as Partial<CanvasDocument>;
    if (parsed.format !== CANVAS_FORMAT) return null;
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      return null;
    }
    return {
      format: CANVAS_FORMAT,
      version: typeof parsed.version === 'number' ? parsed.version : 1,
      title: typeof parsed.title === 'string' ? parsed.title : '画布',
      updatedAt:
        typeof parsed.updatedAt === 'string'
          ? parsed.updatedAt
          : new Date().toISOString(),
      nodes: parsed.nodes as AppNode[],
      edges: parsed.edges as Edge[],
    };
  } catch {
    return null;
  }
}

export function findCanvasFile(entries: ProjectEntry[]): ProjectFile | null {
  for (const entry of entries) {
    if (entry.kind === 'file') {
      if (entry.assetKind === 'canvas') return entry;
      continue;
    }
    const found = findCanvasFile(entry.children);
    if (found) return found;
  }
  return null;
}

export async function readCanvasFile(
  entry: ProjectFile,
  projectId: string,
  readContent?: (path: string) => Promise<string | null>,
): Promise<CanvasDocument | null> {
  const document = parseCanvas(await readProjectText(entry));
  if (!document) return null;
  const nodes = readContent
    ? await hydrateNodeContents(document.nodes, readContent)
    : document.nodes;
  return {
    ...document,
    nodes: remapNodeRefs(nodes, projectId).map((node) => ({
      ...node,
      selected: false,
    })),
    edges: document.edges.map((edge) => ({ ...edge, selected: false })),
  };
}
