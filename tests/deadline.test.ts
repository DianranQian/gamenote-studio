import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { daysUntil, deadlineTone } from '../src/lib/deadline.ts';

const at = (iso: string) => new Date(`${iso}T09:30:00Z`);

describe('倒计时日期', () => {
  it('按日历天计算，今天是 0', () => {
    assert.equal(daysUntil('2026-12-07', at('2026-12-07')), 0);
    assert.equal(daysUntil('2026-12-08', at('2026-12-07')), 1);
    assert.equal(daysUntil('2027-01-06', at('2026-12-07')), 30);
  });

  it('过期返回负数', () => {
    assert.equal(daysUntil('2026-12-01', at('2026-12-07')), -6);
  });

  it('一次跨月、跨年都算对', () => {
    assert.equal(daysUntil('2027-01-01', at('2026-12-31')), 1);
    assert.equal(daysUntil('2026-03-01', at('2026-02-28')), 1);
    // 2028 是闰年，2 月有 29 天。
    assert.equal(daysUntil('2028-03-01', at('2028-02-28')), 2);
  });

  it('深夜与凌晨都按本地日历日期算', () => {
    // 本地时间 23:50 仍然是 12-07，明天就是 1 天。
    assert.equal(daysUntil('2026-12-08', new Date(2026, 11, 7, 23, 50)), 1);
    assert.equal(daysUntil('2026-12-08', new Date(2026, 11, 8, 0, 10)), 0);
  });

  it('坏日期返回 null，而不是悄悄算成 1970', () => {
    assert.equal(daysUntil(''), null);
    assert.equal(daysUntil('2027/03/01'), null);
    assert.equal(daysUntil('2027-13-01'), null);
    assert.equal(daysUntil('2027-02-31'), null);
  });

  it('三档提醒：过期 / 三天内 / 正常 / 已完成', () => {
    assert.equal(deadlineTone(null, false), 'none');
    assert.equal(deadlineTone(-1, false), 'overdue');
    assert.equal(deadlineTone(0, false), 'soon');
    assert.equal(deadlineTone(3, false), 'soon');
    assert.equal(deadlineTone(4, false), 'normal');
    assert.equal(deadlineTone(-9, true), 'done');
  });
});
