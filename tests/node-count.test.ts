import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  BUILTIN_NODE_TYPES,
  DESIGNABLE_NODE_KINDS,
  NODE_COUNT,
} from '../src/lib/node-types.ts';
import { NODE_LABELS } from '../src/lib/node-defaults.ts';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('节点数量口径', () => {
  it('N 从 BUILTIN_NODE_TYPES 派生，且每个可设计节点都有标签', () => {
    assert.equal(NODE_COUNT, DESIGNABLE_NODE_KINDS.length);
    assert.ok(NODE_COUNT > 0);
    assert.ok(
      NODE_COUNT < BUILTIN_NODE_TYPES.length,
      '分组 / 节点包容器不应计入 N',
    );
    for (const kind of DESIGNABLE_NODE_KINDS) {
      assert.ok(kind in NODE_LABELS, `${kind} 缺少 NODE_LABELS`);
    }
  });

  it('文档里不再写死节点数量', () => {
    for (const file of [
      'README.md',
      'README.zh-CN.md',
      'mcp/README.md',
      'package.json',
    ]) {
      const text = read(file);
      assert.doesNotMatch(text, /\b\d+\s*(种节点|node types)/i, file);
    }
    assert.match(read('README.md'), /\*\*N node types\*\*/);
    assert.match(read('README.zh-CN.md'), /\*\*N 种节点\*\*/);
  });
});
