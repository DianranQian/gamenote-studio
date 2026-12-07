import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  isPathInside,
  normalizeProjectPath,
  remapNodeReferences,
  remapProjectPath,
} from '../src/lib/project-paths.ts';
import type { AppNode } from '../src/types.ts';

function node(id: string, data: Record<string, unknown>): AppNode {
  return {
    id,
    type: 'text',
    position: { x: 0, y: 0 },
    data,
  } as unknown as AppNode;
}

describe('项目内路径', () => {
  it('规范化输入：去空白和空段', () => {
    assert.equal(normalizeProjectPath('  docs//设计.md '), 'docs/设计.md');
    assert.equal(normalizeProjectPath('/canvas.gnote.json/'), 'canvas.gnote.json');
  });

  it('拒绝可能跳出项目目录的输入', () => {
    assert.equal(normalizeProjectPath(''), null);
    assert.equal(normalizeProjectPath('   '), null);
    assert.equal(normalizeProjectPath('../secrets.txt'), null);
    assert.equal(normalizeProjectPath('docs/../../etc/passwd'), null);
    assert.equal(normalizeProjectPath('./a.md'), null);
  });

  it('判断路径是否在目录下', () => {
    assert.equal(isPathInside('nodes/a.md', 'nodes'), true);
    assert.equal(isPathInside('nodes/a.md', 'node'), false);
    assert.equal(isPathInside('nodes', 'nodes'), true);
    assert.equal(isPathInside('', 'nodes'), false);
  });

  it('改名 / 移动后重映射路径', () => {
    assert.equal(remapProjectPath('nodes/a.md', 'nodes/a.md', 'ch/a.md'), 'ch/a.md');
    assert.equal(
      remapProjectPath('nodes/sub/b.md', 'nodes', 'content'),
      'content/sub/b.md',
    );
    assert.equal(remapProjectPath('README.md', 'nodes', 'content'), 'README.md');
    assert.equal(remapProjectPath('', 'nodes', 'content'), '');
  });

  it('同步节点的 ref 与内容文件引用', () => {
    const nodes = [
      node('a', { ref: { projectId: 'p', path: 'nodes/a.md' } }),
      node('b', {
        __content: { path: 'nodes/sub/b.json', format: 'json' },
      }),
      node('c', { ref: { projectId: 'p', path: 'README.md' } }),
    ];
    const result = remapNodeReferences(nodes, 'nodes', 'content');
    assert.equal(result.changed, 2);
    assert.deepEqual(
      (result.nodes[0].data as { ref: { path: string } }).ref.path,
      'content/a.md',
    );
    assert.deepEqual(
      (result.nodes[1].data as { __content: { path: string } }).__content.path,
      'content/sub/b.json',
    );
    // 不在移动范围内的节点保持同一个对象。
    assert.equal(result.nodes[2], nodes[2]);
  });

  it('没有变化时返回原数组', () => {
    const nodes = [node('a', { ref: { projectId: 'p', path: 'README.md' } })];
    const result = remapNodeReferences(nodes, 'nodes', 'content');
    assert.equal(result.changed, 0);
    assert.equal(result.nodes, nodes);
  });
});
