import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Edge } from '@xyflow/react';
import type { AppNode } from '../src/types.ts';
import { reattachGroupEdges } from '../src/lib/group-edges.ts';

const node = (
  id: string,
  extra: Record<string, unknown> = {},
): AppNode =>
  ({
    id,
    type: 'text',
    position: { x: 0, y: 0 },
    data: {},
    ...extra,
  }) as unknown as AppNode;

const edge = (id: string, source: string, target: string): Edge =>
  ({ id, source, target }) as Edge;

describe('解组时连线回到子节点', () => {
  const nodes = [
    node('g', { type: 'group', position: { x: 100, y: 100 } }),
    node('near', { parentId: 'g', position: { x: 10, y: 10 } }),
    node('far', { parentId: 'g', position: { x: 600, y: 400 } }),
    node('r', { position: { x: 620, y: 410 } }),
  ];

  it('接到离对端最近的子节点', () => {
    const [next] = reattachGroupEdges(nodes, [edge('e', 'g', 'r')], new Set(['g']));
    assert.equal(next.source, 'far');
    assert.equal(next.target, 'r');
  });

  it('反方向也一样', () => {
    const [next] = reattachGroupEdges(nodes, [edge('e', 'r', 'g')], new Set(['g']));
    assert.equal(next.target, 'far');
  });

  it('分组自环在解组后丢弃', () => {
    assert.deepEqual(
      reattachGroupEdges(nodes, [edge('e', 'g', 'g')], new Set(['g'])),
      [],
    );
  });
});
