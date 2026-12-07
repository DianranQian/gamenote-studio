import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  layoutGraph,
  moduleColor,
} from '../src/lib/graph-layout.ts';

describe('关系图谱布局', () => {
  it('空输入返回空布局，不报错', () => {
    const layout = layoutGraph([], []);
    assert.equal(layout.nodes.length, 0);
    assert.equal(layout.edges.length, 0);
    assert.equal(layout.isolated, 0);
  });

  it('同一个输入两次布局结果完全一致', () => {
    const nodes = [
      { id: 'a', label: 'A' },
      { id: 'b', label: 'B' },
      { id: 'c', label: 'C' },
    ];
    const edges = [{ source: 'a', target: 'b', kind: 'reference' as const }];
    assert.deepEqual(
      layoutGraph(nodes, edges).nodes,
      layoutGraph(nodes, edges).nodes,
    );
  });

  it('丢掉指向不存在节点的连线', () => {
    const layout = layoutGraph(
      [{ id: 'a', label: 'A' }],
      [
        { source: 'a', target: 'ghost', kind: 'canvas' },
        { source: 'ghost', target: 'a', kind: 'canvas' },
      ],
    );
    assert.equal(layout.edges.length, 0);
    assert.equal(layout.isolated, 1);
  });

  it('节点不会落在画布外', () => {
    const nodes = Array.from({ length: 40 }, (_, index) => ({
      id: `n${index}`,
      label: `节点 ${index}`,
    }));
    const layout = layoutGraph(nodes, [], { width: 1200, height: 800 });
    for (const node of layout.nodes) {
      assert.ok(node.x >= 0 && node.x <= 1200, `${node.id} x=${node.x}`);
      assert.ok(node.y >= 0 && node.y <= 800, `${node.id} y=${node.y}`);
    }
  });

  it('有连线的节点不算孤立', () => {
    const layout = layoutGraph(
      [
        { id: 'a', label: 'A' },
        { id: 'b', label: 'B' },
        { id: 'c', label: 'C' },
      ],
      [{ source: 'a', target: 'b', kind: 'reference' }],
    );
    assert.equal(layout.isolated, 1);
  });

  it('未知模块用中性色，不借用别的领域配色', () => {
    assert.equal(moduleColor('game'), '#7d9d62');
    assert.equal(moduleColor('nonsense'), '#9a948c');
    assert.equal(moduleColor(undefined), '#9a948c');
  });
});
