/* ------------------------------------------------------------------ */
/* 分组与连线                                                          */
/*                                                                     */
/* 分组只是视觉便签，编号和连线逻辑都以真实连线为准，不因打组而改写。   */
/* 这一个函数只在解组 / 整理思维导图时用：分组外框上原本连着的线，       */
/* 要接回离对端最近的子节点，不能悬空。                                 */
/* ------------------------------------------------------------------ */

import type { Edge } from '@xyflow/react';
import type { AppNode } from '../types';

/** 节点左上角的绝对坐标（分组内节点的坐标是相对父级的）。 */
function absoluteTopLeft(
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

/**
 * 解组 / 整理思维导图之前，把挂在分组上的连线接回子节点。
 *
 * 分组消失后，原来连在分组外框上的线总得有个落点；
 * 选离对端最近的那个子节点，尽量保留用户原本的连法。
 */
export function reattachGroupEdges(
  nodes: AppNode[],
  edges: Edge[],
  groupIds: Set<string>,
): Edge[] {
  if (!groupIds.size) return edges;
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const childrenOf = new Map<string, string[]>();
  for (const node of nodes) {
    const parentId = node.parentId;
    if (!parentId || !groupIds.has(parentId)) continue;
    const list = childrenOf.get(parentId) ?? [];
    list.push(node.id);
    childrenOf.set(parentId, list);
  }

  const pointOf = (id: string) => {
    const node = byId.get(id);
    if (!node) return null;
    return absoluteTopLeft(node, byId);
  };

  const nearest = (groupId: string, otherId: string): string | null => {
    const children = childrenOf.get(groupId) ?? [];
    if (!children.length) return null;
    const other = pointOf(otherId);
    if (!other) return children[0];
    let best = children[0];
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const child of children) {
      const point = pointOf(child);
      if (!point) continue;
      const distance =
        (point.x - other.x) ** 2 + (point.y - other.y) ** 2;
      if (distance < bestDistance) {
        bestDistance = distance;
        best = child;
      }
    }
    return best;
  };

  const result: Edge[] = [];
  for (const edge of edges) {
    let source = edge.source;
    let target = edge.target;
    if (groupIds.has(source)) source = nearest(source, target) ?? source;
    if (groupIds.has(target)) target = nearest(target, source) ?? target;
    if (source === target) continue;
    result.push(
      source === edge.source && target === edge.target
        ? edge
        : { ...edge, source, target },
    );
  }
  return result;
}
