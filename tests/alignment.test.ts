import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { findAlignment } from '../src/lib/alignment.ts';

const rect = (x: number, y: number, w = 100, h = 60) => ({ x, y, w, h });

describe('拖动对齐', () => {
  it('左边缘对齐：吸附偏移和辅助线都对', () => {
    const result = findAlignment(rect(103, 300), [rect(100, 0)]);
    assert.ok(result);
    assert.equal(result.dx, -3);
    assert.equal(result.dy, 0);
    assert.equal(result.vertical?.x, 100);
    // 辅助线覆盖两个矩形的高度范围。
    assert.equal(result.vertical?.from, 0);
    assert.equal(result.vertical?.to, 360);
    assert.equal(result.horizontal, null);
  });

  it('中心对齐也算对齐', () => {
    // 自己中心 = 100 + 50 = 150；对方左边缘在 148。
    const result = findAlignment(rect(100, 300), [rect(148, 0)]);
    assert.ok(result);
    assert.equal(result.dx, -2);
  });

  it('同时命中 X 和 Y 时两条辅助线都返回', () => {
    const result = findAlignment(rect(102, 198), [rect(100, 200)]);
    assert.ok(result);
    assert.equal(result.dx, -2);
    assert.equal(result.dy, 2);
    assert.ok(result.vertical);
    assert.ok(result.horizontal);
  });

  it('超出阈值就不吸附', () => {
    assert.equal(findAlignment(rect(140, 300), [rect(100, 0)]), null);
  });

  it('多个候选时取最近的那个', () => {
    const result = findAlignment(rect(104, 300), [
      rect(90, 0),
      rect(100, 0),
    ]);
    assert.ok(result);
    assert.equal(result.dx, -4);
    assert.equal(result.vertical?.x, 100);
  });
});
