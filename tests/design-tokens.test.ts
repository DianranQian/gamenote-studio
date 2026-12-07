import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  PACK_ACCENT,
  SERIES_COLORS,
  SHEET_ACCENTS,
  TONE_COLORS,
} from '../src/lib/design-tokens.ts';

const HEX = /^#[0-9a-f]{6}$/i;

describe('设计令牌', () => {
  it('所有颜色都是合法的六位十六进制', () => {
    const all = [...SERIES_COLORS, ...SHEET_ACCENTS, ...TONE_COLORS, PACK_ACCENT];
    for (const color of all) assert.match(color, HEX);
  });

  it('同一组内不重复，避免两条曲线同色', () => {
    for (const group of [SERIES_COLORS, SHEET_ACCENTS, TONE_COLORS]) {
      assert.equal(new Set(group).size, group.length);
    }
  });

  it('顺序有语义的配色只追加不重排', () => {
    // 旧画布按索引取色；改顺序会让它们换色。
    assert.deepEqual(SERIES_COLORS.slice(0, 5), [
      '#cf755e',
      '#7d9d62',
      '#7fa9b8',
      '#a27f9b',
      '#e2a94a',
    ]);
  });
});
