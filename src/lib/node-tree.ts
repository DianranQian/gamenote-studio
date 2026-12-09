/* ------------------------------------------------------------------ */
/* 节点树                                                               */
/*                                                                     */
/* 画布里的节点层级只由 parentId 决定（分组是容器，子节点是成员），       */
/* 和连线无关：连线表达「关系」，层级表达「归属」，两者不能混为一谈。     */
/*                                                                     */
/* 这一层是纯函数：构建树、排序、把节点拖进 / 拖出分组，都不碰 React。    */
/* ------------------------------------------------------------------ */

import type { AppNode } from '../types';
// 带 .ts 后缀：这个文件要被 node --test 直接加载，Node 的 ESM 解析不补后缀。
import { NODE_SIZE } from './node-defaults.ts';
import { absolutePosition } from './node-numbers.ts';

/** 分组标题栏的高度，和画布上 drag 节点的留白保持一致。 */
export const GROUP_HEADER = 34;
/** 分组内容四周的呼吸空间。 */
export const GROUP_PADDING = 18;

const FALLBACK_SIZE = { width: 240, height: 150 };

export function nodeBox(node: AppNode): { width: number; height: number } {
  const styleWidth = Number(node.style?.width) || 0;
  const styleHeight = Number(node.style?.height) || 0;
  if (styleWidth && styleHeight) {
    return { width: styleWidth, height: styleHeight };
  }
  const kind = (node.type ?? 'text') as keyof typeof NODE_SIZE;
  const preset = NODE_SIZE[kind] ?? FALLBACK_SIZE;
  return {
    width: styleWidth || node.measured?.width || preset.width,
    height: styleHeight || node.measured?.height || preset.height,
  };
}

export type NodeTreeItem = {
  node: AppNode;
  isGroup: boolean;
  children: NodeTreeItem[];
};

/**
 * 建树。只认 parentId，找不到父级的节点当作根节点，
 * 这样即使画布数据里有断掉的 parentId，也不会整棵树丢节点。
 */
export function buildNodeTree(nodes: AppNode[]): NodeTreeItem[] {
  const byId = new Map<string, AppNode>();
  for (const node of nodes) byId.set(node.id, node);

  const items = new Map<string, NodeTreeItem>();
  for (const node of nodes) {
    items.set(node.id, {
      node,
      isGroup: node.type === 'group',
      children: [],
    });
  }

  const roots: NodeTreeItem[] = [];
  for (const node of nodes) {
    const item = items.get(node.id)!;
    const parentId = node.parentId;
    const parent = parentId ? items.get(parentId) : undefined;
    if (parent && parent.node.id !== node.id) {
      parent.children.push(item);
    } else {
      roots.push(item);
    }
  }

  const compare = (a: NodeTreeItem, b: NodeTreeItem) => {
    const posA = a.node.position;
    const posB = b.node.position;
    // 画布是二维的，树只能一维：先按上下、再按左右，读者能对上位置。
    if (Math.abs(posA.y - posB.y) > 4) return posA.y - posB.y;
    if (Math.abs(posA.x - posB.x) > 4) return posA.x - posB.x;
    return a.node.id.localeCompare(b.node.id);
  };
  const sortItems = (list: NodeTreeItem[]): NodeTreeItem[] =>
    [...list].sort(compare).map((item) => ({
      ...item,
      children: sortItems(item.children),
    }));

  return sortItems(roots);
}

/** 一个节点的所有后代（含嵌套分组里的节点）。 */
export function descendantIds(nodes: AppNode[], id: string): Set<string> {
  const result = new Set<string>();
  const walk = (parentId: string) => {
    for (const node of nodes) {
      if (node.parentId !== parentId) continue;
      if (result.has(node.id)) continue;
      result.add(node.id);
      walk(node.id);
    }
  };
  walk(id);
  return result;
}

/**
 * 把节点拖进分组（parentId）或拖回根层（null）。
 *
 * 返回新的节点数组；不允许的操作返回 null，由调用方决定是否提示：
 * - 自己拖给自己
 * - 把分组拖进自己的后代（会造成环）
 * - 目标不是分组
 */
export function reparentNode(
  nodes: AppNode[],
  nodeId: string,
  groupId: string | null,
): AppNode[] | null {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const node = byId.get(nodeId);
  if (!node) return null;
  const currentParent = node.parentId ?? null;
  if ((currentParent ?? null) === (groupId ?? null)) return null;

  const absolute = absolutePosition(node, byId);
  const box = nodeBox(node);

  if (!groupId) {
    if (!currentParent) return null;
    return nodes.map((item) =>
      item.id === nodeId
        ? ({
            ...item,
            parentId: undefined,
            extent: undefined,
            position: { x: absolute.x, y: absolute.y },
          } as AppNode)
        : item,
    );
  }

  const group = byId.get(groupId);
  if (!group || group.type !== 'group') return null;
  if (groupId === nodeId) return null;
  if (descendantIds(nodes, nodeId).has(groupId)) return null;

  const groupPos = absolutePosition(group, byId);
  const groupBox = nodeBox(group);

  // 相对坐标不能把节点留在标题栏里，也不能让它探出分组边框。
  const maxX = Math.max(GROUP_PADDING, groupBox.width - box.width - GROUP_PADDING);
  const maxY = Math.max(
    GROUP_HEADER + 6,
    groupBox.height - box.height - GROUP_PADDING,
  );
  const relativeX = Math.min(
    Math.max(absolute.x - groupPos.x, GROUP_PADDING),
    maxX,
  );
  const relativeY = Math.min(
    Math.max(absolute.y - groupPos.y, GROUP_HEADER + 6),
    maxY,
  );

  /*
   * 只有「分组本身装不下这个节点」时才长大。
   * 正常情况用钳制：拖进树里就是把节点放进框内，不会把分组撑成一大片。
   */
  const neededWidth = relativeX + box.width + GROUP_PADDING;
  const neededHeight = relativeY + box.height + GROUP_PADDING;
  const grown = {
    ...group,
    style: {
      ...group.style,
      width: Math.max(groupBox.width, neededWidth),
      height: Math.max(groupBox.height, neededHeight),
    },
  } as AppNode;

  return nodes.map((item) => {
    if (item.id === groupId) return grown;
    if (item.id !== nodeId) return item;
    return {
      ...item,
      parentId: groupId,
      extent: 'parent' as const,
      position: { x: relativeX, y: relativeY },
    } as AppNode;
  });
}
