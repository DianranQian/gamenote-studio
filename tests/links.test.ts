import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildLinkIndex,
  extractWikiLinks,
  incomingLinks,
  outgoingLinks,
  resolveWikiLink,
  rewriteReferences,
  rewriteWikiLinks,
} from '../src/lib/links.ts';
import type { AppNode } from '../src/types.ts';

function node(
  id: string,
  type: string,
  data: Record<string, unknown>,
): AppNode {
  return {
    id,
    type,
    position: { x: 0, y: 0 },
    data,
  } as unknown as AppNode;
}

const nodes: AppNode[] = [
  node('a', 'text', { title: '星辰法杖', body: '由 [[陨铁矿]] 打造的武器。' }),
  node('b', 'text', { title: '陨铁矿', body: '掉落自 [[灰烬矿洞|矿洞]]。' }),
  node('c', 'text', { title: '灰烬矿洞', body: '北境深处的副本。' }),
  node('d', 'note', { text: '[[还没建的节点]] 和 [[陨铁矿]]' }),
];

describe('节点引用', () => {
  it('解析 [[名字]] 与 [[名字|别名]]', () => {
    const links = extractWikiLinks('看 [[甲]]、[[乙|别名乙]]，还有 [[]]');
    assert.equal(links.length, 2);
    assert.equal(links[0].target, '甲');
    assert.equal(links[1].target, '乙');
    assert.equal(links[1].alias, '别名乙');
  });

  it('标题大小写和多余空格不影响解析', () => {
    const index = buildLinkIndex(nodes);
    assert.equal(resolveWikiLink('  陨铁矿 ', index), 'b');
    assert.equal(resolveWikiLink('不存在', index), null);
  });

  it('反向引用能反过来找到来源节点', () => {
    const index = buildLinkIndex(nodes);
    assert.deepEqual(index.outgoing.get('a'), ['b']);
    assert.deepEqual(index.incoming.get('b'), ['a', 'd']);

    const back = incomingLinks('b', index, nodes).map((entry) => entry.nodeId);
    assert.deepEqual(back.sort(), ['a', 'd']);
  });

  it('引用不存在的节点不会被猜成别的节点', () => {
    const index = buildLinkIndex(nodes);
    assert.deepEqual(index.unresolved.get('d'), ['还没建的节点']);
    const out = outgoingLinks(nodes[3], index, nodes);
    const missing = out.filter((entry) => entry.nodeId === null);
    assert.equal(missing.length, 1);
    assert.equal(missing[0].label, '还没建的节点');
  });

  it('节点引用自己和自己重复引用都会被忽略', () => {
    const self = [node('x', 'text', { title: '自述', body: '[[自述]]' })];
    const index = buildLinkIndex(self);
    assert.equal(index.outgoing.get('x'), undefined);
  });

  it('改名后仍按节点 id 解析，标题变化只是重新建索引', () => {
    const renamed = [
      { ...nodes[0] },
      node('b', 'text', { title: '星辰铁矿', body: '改过名字了。' }),
    ];
    const index = buildLinkIndex(renamed);
    // 旧标题不再命中，说明索引是即时派生的，不存旧字符串。
    assert.equal(resolveWikiLink('陨铁矿', index), null);
    assert.equal(resolveWikiLink('星辰铁矿', index), 'b');
  });
});

describe('改名同步引用', () => {
  it('把 [[旧标题]] 改成新标题，保留别名', () => {
    assert.equal(
      rewriteWikiLinks('见 [[星辉法杖]] 与 [[星辉法杖|法杖]]', '星辉法杖', '月影法杖'),
      '见 [[月影法杖]] 与 [[月影法杖|法杖]]',
    );
  });

  it('不做模糊匹配，别的标题不会被改', () => {
    assert.equal(
      rewriteWikiLinks('[[星辉法杖的碎片]]', '星辉法杖', '月影法杖'),
      '[[星辉法杖的碎片]]',
    );
  });

  it('递归改写结构化字段，跳过 __content', () => {
    const list = [
      node('a', 'text', { title: '任务', body: '奖励 [[星辉法杖]]' }),
      node('b', 'text', { title: '星辉法杖', body: '' }),
    ];
    const { nodes: next, changed } = rewriteReferences(list, [
      { from: '星辉法杖', to: '月影法杖' },
    ]);
    assert.equal(changed, 1);
    assert.equal((next[0].data as { body: string }).body, '奖励 [[月影法杖]]');
    assert.equal(next[1], list[1]);
  });
});
