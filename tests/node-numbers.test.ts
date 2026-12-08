import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Edge } from '@xyflow/react';
import type { AppNode } from '../src/types.ts';
import { computeNodeNumbers } from '../src/lib/node-numbers.ts';

const node = (
  id: string,
  position: { x: number; y: number },
  extra: Record<string, unknown> = {},
): AppNode =>
  ({
    id,
    type: 'text',
    position,
    data: {},
    ...extra,
  }) as unknown as AppNode;

const edge = (id: string, source: string, target: string): Edge =>
  ({ id, source, target }) as Edge;

describe('画布层级编号', () => {
  it('普通思维导图仍然层层编号 1 / 1.1 / 1.1.1', () => {
    const nodes = [
      node('a', { x: 0, y: 0 }),
      node('b', { x: 0, y: 100 }),
      node('c', { x: 0, y: 200 }),
    ];
    const numbers = computeNodeNumbers(nodes, [
      edge('ab', 'a', 'b'),
      edge('bc', 'b', 'c'),
    ]);
    assert.equal(numbers.get('a'), '1');
    assert.equal(numbers.get('b'), '1.1');
    assert.equal(numbers.get('c'), '1.1.1');
  });

  it('分组框占主序号，从组内连出去的节点是 1.1（位置再好也抢不走 1）', () => {
    const nodes = [
      // GDD 在分组上方：只按坐标它会是 1。
      node('gdd', { x: 900, y: 0 }),
      node('g', { x: 0, y: 100 }, { type: 'group' }),
      node('social', { x: 10, y: 120 }, { parentId: 'g' }),
      node('define', { x: 10, y: 220 }, { parentId: 'g' }),
    ];
    const numbers = computeNodeNumbers(nodes, [
      edge('e', 'social', 'gdd'),
    ]);
    assert.equal(numbers.get('g'), '1');
    assert.equal(numbers.get('gdd'), '1.1');
    // 组内成员不占全局主序号。
    assert.equal(numbers.has('social'), false);
    assert.equal(numbers.has('define'), false);
  });

  it('没有连线时，分组和独立节点按位置排 1、2', () => {
    const nodes = [
      node('g', { x: 0, y: 0 }, { type: 'group' }),
      node('member', { x: 10, y: 20 }, { parentId: 'g' }),
      node('r', { x: 0, y: 400 }),
    ];
    const numbers = computeNodeNumbers(nodes, []);
    assert.equal(numbers.get('g'), '1');
    assert.equal(numbers.get('r'), '2');
    assert.equal(numbers.has('member'), false);
  });

  it('直接连在分组框上的线也产生子级', () => {
    const nodes = [
      node('g', { x: 0, y: 0 }, { type: 'group' }),
      node('out', { x: 500, y: 0 }),
    ];
    const numbers = computeNodeNumbers(nodes, [edge('e', 'g', 'out')]);
    assert.equal(numbers.get('g'), '1');
    assert.equal(numbers.get('out'), '1.1');
  });

  it('两个分组之间的连线：目标分组成为子级', () => {
    const nodes = [
      node('g1', { x: 0, y: 0 }, { type: 'group' }),
      node('a', { x: 10, y: 20 }, { parentId: 'g1' }),
      node('g2', { x: 0, y: 500 }, { type: 'group' }),
      node('b', { x: 10, y: 520 }, { parentId: 'g2' }),
    ];
    const numbers = computeNodeNumbers(nodes, [edge('e', 'a', 'b')]);
    assert.equal(numbers.get('g1'), '1');
    assert.equal(numbers.get('g2'), '1.1');
  });

  it('组内连线不影响编号', () => {
    const nodes = [
      node('g', { x: 0, y: 0 }, { type: 'group' }),
      node('a', { x: 10, y: 20 }, { parentId: 'g' }),
      node('b', { x: 10, y: 120 }, { parentId: 'g' }),
    ];
    const numbers = computeNodeNumbers(nodes, [edge('e', 'a', 'b')]);
    assert.equal(numbers.get('g'), '1');
    assert.equal(numbers.has('a'), false);
    assert.equal(numbers.has('b'), false);
  });
});
