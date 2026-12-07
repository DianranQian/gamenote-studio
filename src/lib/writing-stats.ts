/* ------------------------------------------------------------------ */
/* 写作统计                                                            */
/*                                                                     */
/* 只记本机、按自然日累计的「今日码字」。存 localStorage，               */
/* 不进项目文件，也不上传。                                             */
/* ------------------------------------------------------------------ */

const KEY = 'gamenote-studio.words';

type Stored = { date: string; count: number };

/** 本地日历日期，例如 2026-12-07。 */
export function dayKey(now = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
}

function read(storage: Storage | undefined): Stored | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Stored>;
    if (
      typeof parsed.date !== 'string' ||
      typeof parsed.count !== 'number' ||
      !Number.isFinite(parsed.count)
    ) {
      return null;
    }
    return { date: parsed.date, count: Math.max(0, Math.floor(parsed.count)) };
  } catch {
    return null;
  }
}

/** 今天已经写了多少字；跨天自动归零。 */
export function loadTodayWords(
  now = new Date(),
  storage: Storage | undefined = globalThis.localStorage,
): number {
  const stored = read(storage);
  return stored && stored.date === dayKey(now) ? stored.count : 0;
}

/** 累加正数增量，返回今天的新总数。删除文字不会减少统计。 */
export function addTodayWords(
  delta: number,
  now = new Date(),
  storage: Storage | undefined = globalThis.localStorage,
): number {
  const current = loadTodayWords(now, storage);
  const next = current + Math.max(0, Math.floor(delta));
  if (storage) {
    try {
      storage.setItem(KEY, JSON.stringify({ date: dayKey(now), count: next }));
    } catch {
      // 隐私模式下写不进就算了，统计不影响写作。
    }
  }
  return next;
}
