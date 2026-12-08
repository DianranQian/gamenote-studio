/* ------------------------------------------------------------------ */
/* 思维导图式层级编号                                                   */
/*                                                                     */
/* 编号：1、1.1、1.2、2……                                              */
/* 分组框本身是一个编号实体；组内节点归分组所有，不单独占主序号。       */
/* 从组内连出去的线，目标节点继承分组的主序号（1.1），位置不参与竞争。 */
/* ------------------------------------------------------------------ */

import type { Edge } from '@xyflow/react';
import type { AppNode } from '../types';

/** 节点的绝对坐标：分组内节点的坐标是相对父级的。 */
export function absolutePosition(
  node: AppNode,
  byId: Map<string, AppNode>,
): { x: number; y: number } {
  let x = node.position.x;
  let y = node.position.y;
  let parent = node.parentId ? byId.get(node.parentId) : undefined;
  let guard = 0;
  while (parent && guard < 12) {
    x += parent.position.x;
    y += parent.position.y;
    parent = parent.parentId ? byId.get(parent.parentId) : undefined;
    guard += 1;
  }
  return { x, y };
}

export function computeNodeNumbers(
  visibleNodes: AppNode[],
  visibleEdges: Edge[],
): Map<string, string> {
  const byId = new Map(visibleNodes.map((node) => [node.id, node]));
  const idSet = new Set(byId.keys());

  /**
   * 编号实体：分组框本身，或不在分组里的节点。
   * 组内节点不是实体，它的一切都归所属分组。
   */
  const entityOf = (id: string): string => {
    const node = byId.get(id);
    if (!node) return id;
    if (node.type === 'group') return id;
    const parentId = node.parentId;
    if (
      parentId &&
      parentId !== id &&
      byId.get(parentId)?.type === 'group'
    ) {
      return parentId;
    }
    return id;
  };

  const entities = visibleNodes.filter((node) => entityOf(node.id) === node.id);

  /*
   * 先建立父子关系（只看连线），再分配数字。
   *
   * 关键：子节点不参与主序号排序。
   * GDD 虽然位置靠上，但只要它是从分组里连出来的，就一定是 1.1。
   */
  const owner = new Map<string, string>();
  for (const edge of visibleEdges) {
    if (!idSet.has(edge.source) || !idSet.has(edge.target)) continue;
    if (edge.source === edge.target) continue;
    const source = entityOf(edge.source);
    const target = entityOf(edge.target);
    // 同一个分组内部的连线不影响编号。
    if (source === target) continue;
    if (owner.has(target)) continue;
    owner.set(target, source);
  }

  // 断环：A→B→A 时保留一条，否则整圈都没法编号。
  for (const start of owner.keys()) {
    let current = owner.get(start);
    let steps = 0;
    while (current && steps <= owner.size) {
      if (current === start) {
        owner.delete(start);
        break;
      }
      current = owner.get(current);
      steps += 1;
    }
  }

  const children = new Map<string, string[]>();
  for (const [child, parent] of owner) {
    const list = children.get(parent) ?? [];
    list.push(child);
    children.set(parent, list);
  }

  const sortByPosition = (a: AppNode, b: AppNode) => {
    const ax = absolutePosition(a, byId);
    const bx = absolutePosition(b, byId);
    return ax.y - bx.y || ax.x - bx.x;
  };
  for (const list of children.values()) {
    list.sort((a, b) => {
      const nodeA = byId.get(a);
      const nodeB = byId.get(b);
      return nodeA && nodeB ? sortByPosition(nodeA, nodeB) : 0;
    });
  }

  const roots = entities
    .filter((node) => !owner.has(node.id))
    .sort(sortByPosition);
  const numbers = new Map<string, string>();
  const visit = (id: string, prefix: string) => {
    if (!idSet.has(id) || numbers.has(id)) return;
    numbers.set(id, prefix);
    const list = (children.get(id) ?? []).filter(
      (child) => !numbers.has(child),
    );
    list.forEach((child, index) =>
      visit(child, `${prefix}.${index + 1}`),
    );
  };
  roots.forEach((root, index) => visit(root.id, String(index + 1)));

  // 环里剩下的实体也要有编号，避免出现空白序号。
  let extra = roots.length;
  for (const node of entities) {
    if (numbers.has(node.id)) continue;
    extra += 1;
    visit(node.id, String(extra));
  }
  return numbers;
}
