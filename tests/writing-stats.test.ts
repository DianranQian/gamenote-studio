import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  addTodayWords,
  dayKey,
  loadTodayWords,
} from '../src/lib/writing-stats.ts';

/** 内存版 localStorage，够测纯逻辑。 */
function memoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => map.delete(key),
    setItem: (key, value) => map.set(key, value),
  } as Storage;
}

describe('写作统计', () => {
  it('按本地日历日期分组', () => {
    assert.equal(dayKey(new Date(2026, 11, 7, 23, 50)), '2026-12-07');
    assert.equal(dayKey(new Date(2027, 0, 1, 0, 10)), '2027-01-01');
  });

  it('累加正数增量，删除不扣', () => {
    const storage = memoryStorage();
    const now = new Date(2026, 11, 7, 10, 0);
    assert.equal(loadTodayWords(now, storage), 0);
    assert.equal(addTodayWords(12, now, storage), 12);
    assert.equal(addTodayWords(-5, now, storage), 12);
    assert.equal(addTodayWords(3, now, storage), 15);
    assert.equal(loadTodayWords(now, storage), 15);
  });

  it('跨天后自动归零，不把昨天的算进今天', () => {
    const storage = memoryStorage();
    addTodayWords(40, new Date(2026, 11, 6, 23, 0), storage);
    assert.equal(loadTodayWords(new Date(2026, 11, 7, 1, 0), storage), 0);
    assert.equal(addTodayWords(2, new Date(2026, 11, 7, 1, 0), storage), 2);
  });

  it('存储损坏时当作 0，不崩溃', () => {
    const storage = memoryStorage({ 'gamenote-studio.words': '{oops' });
    assert.equal(loadTodayWords(new Date(2026, 11, 7), storage), 0);
  });
});
