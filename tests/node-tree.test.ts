import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildNodeTree,
  descendantIds,
  nodeBox,
  reparentNode,
} from '../src/lib/node-tree.ts';
import type { AppNode } from '../src/types.ts';

const node = (
  id: string,
  extra: Partial<AppNode> = {},
): AppNode =>
  ({
    id,
    type: 'text',
    position: { x: 0, y: 0 },
    data: { title: id, body: '' },
    ...extra,
  }) as AppNode;

const group = (id: string, x = 0, y = 0, w = 400, h = 300): AppNode =>
  node(id, {
    type: 'group',
    position: { x, y },
    style: { width: w, height: h },
    data: { label: '分组' },
  } as Partial<AppNode>);

describe('节点树', () => {
  it('没有 parentId 的节点都是根，排序按先上下再左右', () => {
    const nodes = [
      node('b', { position: { x: 10, y: 200 } }),
      node('a', { position: { x: 300, y: 20 } }),
      node('c', { position: { x: 20, y: 30 } }),
    ];
    const tree = buildNodeTree(nodes);
    assert.deepEqual(
      tree.map((item) => item.node.id),
      ['a', 'c', 'b'],
    );
  });

  it('分组按 parentId 收拢子节点，嵌套分组也进树', () => {
    const nodes = [
      group('g1', 100, 100),
      node('c1', { parentId: 'g1', position: { x: 20, y: 60 } }),
      group('g2', 40, 120, 200, 160),
      node('c2', { parentId: 'g2', position: { x: 10, y: 50 } }),
    ];
    // g2 是 g1 的子分组。
    nodes[2] = { ...nodes[2], parentId: 'g1' } as AppNode;

    const tree = buildNodeTree(nodes);
    assert.equal(tree.length, 1);
    assert.equal(tree[0].node.id, 'g1');
    const childIds = tree[0].children.map((item) => item.node.id).sort();
    assert.deepEqual(childIds, ['c1', 'g2']);
  });

  it('断掉的 parentId 不会让节点消失，会当根节点显示', () => {
    const nodes = [node('a', { parentId: 'not-exist' })];
    const tree = buildNodeTree(nodes);
    assert.deepEqual(
      tree.map((item) => item.node.id),
      ['a'],
    );
  });

  it('descendantIds 拿到全部后代，包括嵌套分组里的', () => {
    const nodes = [
      group('g1'),
      group('g2', 20, 40),
      node('a', { parentId: 'g1' }),
      node('b', { parentId: 'g2' }),
    ];
    nodes[1] = { ...nodes[1], parentId: 'g1' } as AppNode;
    const ids = descendantIds(nodes, 'g1');
    assert.deepEqual([...ids].sort(), ['a', 'b', 'g2']);
  });

  it('拖进分组：parentId 改掉、坐标转成相对、不越出边框', () => {
    const nodes = [
      group('g1', 100, 100, 300, 200),
      node('a', { position: { x: 150, y: 120 }, style: { width: 100, height: 80 } }),
    ];
    const next = reparentNode(nodes, 'a', 'g1');
    assert.ok(next);
    const moved = next!.find((item) => item.id === 'a')!;
    assert.equal(moved.parentId, 'g1');
    assert.equal(moved.extent, 'parent');
    // 绝对 x=150，分组 x=100 → 相对 50；y=120-100=20，但标题栏要求 ≥40。
    assert.equal(moved.position.x, 50);
    assert.ok(moved.position.y >= 34);
  });

  it('拖出分组：坐标还原成绝对位置', () => {
    const nodes = [
      group('g1', 100, 100),
      node('a', { parentId: 'g1', position: { x: 30, y: 50 } }),
    ];
    const next = reparentNode(nodes, 'a', null);
    assert.ok(next);
    const moved = next!.find((item) => item.id === 'a')!;
    assert.equal(moved.parentId, undefined);
    assert.deepEqual(moved.position, { x: 130, y: 150 });
  });

  it('非法操作返回 null：自己拖给自己、拖进后代、拖进非分组', () => {
    const nodes = [
      group('g1'),
      group('g2', 20, 40),
      node('a', { parentId: 'g1' }),
    ];
    nodes[1] = { ...nodes[1], parentId: 'g1' } as AppNode;
    assert.equal(reparentNode(nodes, 'g1', 'g1'), null);
    // g2 在 g1 里面，再把 g1 拖进 g2 就成环。
    assert.equal(reparentNode(nodes, 'g1', 'g2'), null);
    assert.equal(reparentNode(nodes, 'a', 'not-a-group'), null);
    // 已经在顶层，再拖到顶层是空操作。
    assert.equal(reparentNode(nodes, 'g1', null), null);
  });

  it('拖进分组时会被夹进边框内，不会把分组撑成一大片', () => {
    const nodes = [
      group('g1', 0, 0, 200, 160),
      node('far', { position: { x: 420, y: 400 }, style: { width: 120, height: 90 } }),
    ];
    const next = reparentNode(nodes, 'far', 'g1');
    assert.ok(next);
    const grown = next!.find((item) => item.id === 'g1')!;
    const moved = next!.find((item) => item.id === 'far')!;
    // 分组维持原尺寸，节点被夹到右下角的留白内。
    assert.equal(Number(grown.style?.width), 200);
    assert.equal(Number(grown.style?.height), 160);
    assert.ok(moved.position.x + 120 <= 200);
    assert.ok(moved.position.y + 90 <= 160);
  });

  it('分组比节点还小时才长大，保证节点放得进去', () => {
    const nodes = [
      group('tiny', 0, 0, 100, 80),
      node('big', { position: { x: 0, y: 0 }, style: { width: 200, height: 150 } }),
    ];
    const next = reparentNode(nodes, 'big', 'tiny');
    assert.ok(next);
    const grown = next!.find((item) => item.id === 'tiny')!;
    assert.ok(Number(grown.style?.width) > 200);
    assert.ok(Number(grown.style?.height) > 150);
  });

  it('nodeBox 优先用 style，其次实测，最后回退预设', () => {
    assert.deepEqual(nodeBox(node('a', { style: { width: 111, height: 77 } })), {
      width: 111,
      height: 77,
    });
    assert.ok(nodeBox(node('b')).width > 0);
  });
});
