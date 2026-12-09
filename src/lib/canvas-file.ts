/* ------------------------------------------------------------------ */
/* 画布文档                                                             */
/* 画布不是 localStorage 里的隐状态，而是项目里的 canvas.gnote.json。      */
/* 媒体节点只存来源 ref，打开时再从项目文件读取，避免重复拷贝大文件。        */
/* ------------------------------------------------------------------ */

import type { Edge } from '@xyflow/react';
import type { AppNode } from '../types';
import { hydrateNodeContents } from './node-files';
import { createNode } from '../types';
import {
  MISSING_NODE_TYPE,
  isKnownNodeType,
  readMissingNodeMeta,
} from './node-types';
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
const STRUCTURED_DIAGRAM_TYPES = new Set([
  'loop',
  'relationship',
  'architecture',
  'statemachine',
  'erd',
  'userflow',
  'componenttree',
]);

const STRUCTURED_SHEET_TYPES = new Set([
  'character',
  'quest',
  'item',
  'userstory',
  'api',
  'testcase',
  'custom',
  'terrain',
  'building',
]);

/**
 * 旧版把占位提示当成正文写进了文本节点，导致字数统计和保存都带上提示语。
 * 载入时清掉它，交给编辑器原生 placeholder。
 */
const LEGACY_TEXT_PLACEHOLDERS = new Set([
  '双击这里输入内容……',
  'Double-click here to type…',
]);

/**
 * 把当前不认识的节点包成 missing 节点。
 *
 * 原始 type / data 完整放进 data.__missing，画布仍然能打开、拖动、保存；
 * 写回项目时由 restoreMissingNodes() 还原，不会因为“版本更新”丢节点。
 */
export function wrapMissingNode(node: AppNode): AppNode {
  const raw = node.data as unknown as Record<string, unknown> | null;
  return {
    ...node,
    type: MISSING_NODE_TYPE,
    data: {
      __missing: {
        type: typeof node.type === 'string' && node.type ? node.type : 'unknown',
        data: node.data,
        packId: typeof raw?.packId === 'string' ? raw.packId : undefined,
        kind: typeof raw?.kind === 'string' ? raw.kind : undefined,
        schemaVersion:
          typeof raw?.schemaVersion === 'number'
            ? raw.schemaVersion
            : undefined,
      },
    },
  } as unknown as AppNode;
}

/** 写盘前把 missing 节点还原成原始类型和数据。 */
export function restoreMissingNodes(nodes: AppNode[]): AppNode[] {
  return nodes.map((node) => {
    if ((node.type as string) !== MISSING_NODE_TYPE) return node;
    const meta = readMissingNodeMeta(node.data);
    if (!meta) return node;
    return {
      ...node,
      type: meta.type,
      data: meta.data as AppNode['data'],
    } as AppNode;
  });
}

/**
 * 旧版结构化节点可能缺字段。缺数组时补空数组，
 * 否则预览（例如 sections.slice）会在打开旧画布时直接报错。
 */
export function migrateLegacyNodes(nodes: AppNode[]): AppNode[] {
  return nodes.map((node) => {
    if (!isKnownNodeType(node.type)) return wrapMissingNode(node);
    if (node.type === 'model3d') {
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
    }

    const data = node.data as Record<string, unknown>;
    if (
      node.type === 'text' &&
      typeof data.body === 'string' &&
      LEGACY_TEXT_PLACEHOLDERS.has(data.body)
    ) {
      return { ...node, data: { ...data, body: '' } } as AppNode;
    }
    let patch: Record<string, unknown> | null = null;
    const ensureArray = (key: string) => {
      if (Array.isArray(data[key])) return;
      patch ??= {};
      patch[key] = [];
    };
    const ensureString = (key: string) => {
      if (typeof data[key] === 'string') return;
      patch ??= {};
      patch[key] = '';
    };

    switch (node.type) {
      case 'flow':
        ensureArray('steps');
        break;
      case 'dialogue':
        ensureArray('lines');
        ensureArray('choices');
        break;
      case 'skilltree':
        ensureArray('skills');
        break;
      case 'worldmap':
        ensureArray('regions');
        break;
      case 'timeline':
        ensureArray('phases');
        break;
      case 'datatable':
        ensureArray('columns');
        ensureArray('rows');
        ensureString('title');
        break;
      case 'formula':
        ensureArray('values');
        ensureString('formula');
        ensureString('xLabel');
        ensureString('yLabel');
        break;
      default:
        if (STRUCTURED_DIAGRAM_TYPES.has(node.type ?? '')) {
          ensureArray('items');
          ensureArray('links');
        } else if (STRUCTURED_SHEET_TYPES.has(node.type ?? '')) {
          ensureArray('sections');
          ensureArray('tags');
          ensureString('subtitle');
          if (typeof data.accent !== 'string') {
            patch ??= {};
            patch.accent = '#cf755e';
          }
        }
    }

    if (!patch) return node;
    return { ...node, data: { ...data, ...patch } } as AppNode;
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
    nodes: stripTransient(stripReferencedMedia(restoreMissingNodes(nodes))),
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
    ? await hydrateNodeContents(document.nodes, readContent, (type, node) => {
        // 内容文件丢了也要让节点能打开：用该类型的默认数据补齐字段。
        return createNode(type, node.position).data as Record<string, unknown>;
      })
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
