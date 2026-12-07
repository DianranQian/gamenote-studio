import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  classifyScriptLines,
  scriptBlocks,
  scriptEnterPrefix,
} from '../src/lib/screenplay.ts';

const SCRIPT = [
  '内景 · 旧码头仓库 · 夜',
  '雨点砸在铁皮屋顶上。',
  '',
  '老周',
  '　　　　你们来晚了。',
  '　　（压低声音）',
  '　　　　货单不在我这儿。',
  '切至：',
].join('\n');

describe('剧本格式', () => {
  it('识别场景标题、动作、角色名、对白、括号说明和转场', () => {
    const kinds = classifyScriptLines(SCRIPT.split('\n'));
    assert.deepEqual(kinds, [
      'scene',
      'action',
      'blank',
      'character',
      'dialogue',
      'parenthetical',
      'dialogue',
      'transition',
    ]);
  });

  it('英文场景标题和 Fountain 写法也能认', () => {
    const kinds = classifyScriptLines(['INT. WAREHOUSE - NIGHT', 'CUT TO:']);
    assert.deepEqual(kinds, ['scene', 'transition']);
  });

  it('短句后面不是对白时仍算动作，不会误判成角色名', () => {
    const kinds = classifyScriptLines(['门开了', '他回头看了一眼。']);
    assert.deepEqual(kinds, ['action', 'action']);
  });

  it('回车后的缩进跟当前元素走', () => {
    // 场景标题后空一行。
    assert.equal(scriptEnterPrefix('内景 · 码头 · 夜'), '\n\n');
    // 角色名后进入对白缩进。
    assert.equal(scriptEnterPrefix('老周'), '\n　　　　');
    // 对白后回到动作。
    assert.equal(scriptEnterPrefix('　　　　你们来晚了。'), '\n');
    // 括号说明后继续对白。
    assert.equal(scriptEnterPrefix('（压低声音）'), '\n　　　　');
    // 长动作句正常换行。
    assert.equal(
      scriptEnterPrefix('雨点砸在铁皮屋顶上，声音越来越密。'),
      '\n',
    );
  });

  it('预览按行输出，空行保留节奏', () => {
    const blocks = scriptBlocks('老周\n　　　　你好。\n\n切至：');
    assert.equal(blocks[0].kind, 'character');
    assert.equal(blocks[1].kind, 'dialogue');
    assert.equal(blocks[2].kind, 'blank');
    assert.equal(blocks[3].kind, 'transition');
  });
});
