import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DESIGNABLE_NODE_KINDS } from '../src/lib/node-types.ts';
import { NODE_CATALOG } from '../src/node-catalog.ts';
import {
  ALL_MODULE_IDS,
  DOMAIN_MODULES,
  MODULE_KINDS,
  NODE_MODULE,
  PLANNED_MODULES,
  countDisabledNodes,
  enabledKinds,
  isKindEnabled,
  moduleOfKind,
} from '../src/lib/domain-modules.ts';

describe('领域模块（MOD）', () => {
  it('每个可设计节点都登记了所属模块，且不重复', () => {
    for (const kind of DESIGNABLE_NODE_KINDS) {
      assert.ok(kind in NODE_MODULE, `${kind} 没有归属模块`);
    }
    const seen = new Set<string>();
    for (const [kind, moduleId] of Object.entries(NODE_MODULE)) {
      assert.ok(
        ALL_MODULE_IDS.includes(moduleId),
        `${kind} 指向未知模块 ${moduleId}`,
      );
      assert.ok(!seen.has(kind), `${kind} 被登记了多次`);
      seen.add(kind);
    }
  });

  it('模块节点清单与 node-types 的可设计节点完全一致', () => {
    const fromModules = ALL_MODULE_IDS.flatMap((id) => MODULE_KINDS[id]).sort();
    const fromTypes = [...DESIGNABLE_NODE_KINDS].sort();
    assert.deepEqual(fromModules, fromTypes);
  });

  it('节点库里的每种节点都能被某个模块启用', () => {
    const all = enabledKinds(ALL_MODULE_IDS);
    for (const item of NODE_CATALOG) {
      assert.ok(all.has(item.kind), `${item.kind} 不在任何模块里`);
    }
  });

  it('模块清单没有空壳，规划中的模块不提供节点', () => {
    for (const module of DOMAIN_MODULES) {
      assert.ok(module.name.trim());
      assert.ok(module.summary.trim());
      if (module.status === 'builtin') {
        assert.ok(
          MODULE_KINDS[module.id].length > 0,
          `${module.name} 没有任何节点`,
        );
      }
    }
    for (const planned of PLANNED_MODULES) {
      assert.ok(
        !ALL_MODULE_IDS.includes(planned.id as never),
        `规划模块 ${planned.id} 不应该出现在已启用清单里`,
      );
    }
  });

  it('禁用模块不会影响已有节点，只影响节点库', () => {
    const enabled = ALL_MODULE_IDS.filter((id) => id !== 'game');
    const canvas = [
      { type: 'character' },
      { type: 'item' },
      { type: 'text' },
      { type: 'link' },
    ];
    assert.equal(isKindEnabled('character', enabled), false);
    assert.equal(isKindEnabled('text', enabled), true);
    const counts = countDisabledNodes(canvas, enabled);
    assert.equal(counts.game, 2);
    assert.equal(counts.core, 0);
    // 关闭模块只统计，不删除；节点仍在画布数组里。
    assert.equal(canvas.length, 4);
  });

  it('没有归属的未知类型默认可见，不会被模块开关误伤', () => {
    assert.equal(moduleOfKind('some-future-node'), null);
    assert.equal(isKindEnabled('some-future-node', []), true);
  });

  it('关闭自定义模组后，其它内置节点仍然可用', () => {
    const enabled = ALL_MODULE_IDS.filter((id) => id !== 'custom');
    assert.equal(enabledKinds(enabled).has('custom'), false);
    assert.equal(enabledKinds(enabled).has('text'), true);
  });
});
