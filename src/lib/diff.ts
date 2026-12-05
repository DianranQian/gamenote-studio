/* 行级 diff：够用即可，不引入额外依赖。 */

export type DiffKind = 'same' | 'add' | 'remove';

export type DiffLine = {
  kind: DiffKind;
  text: string;
  oldLine?: number;
  newLine?: number;
};

const MAX_LINES = 600;

/**
 * 用最长公共子序列做逐行比较。
 * 超过 MAX_LINES 时退化为「旧内容整体删除 + 新内容整体新增」，
 * 避免在超大文档上卡住界面。
 */
export function diffLines(before: string, after: string): DiffLine[] {
  const a = before.split('\n');
  const b = after.split('\n');

  if (a.length > MAX_LINES || b.length > MAX_LINES) {
    return [
      ...a.map((text, index) => ({
        kind: 'remove' as const,
        text,
        oldLine: index + 1,
      })),
      ...b.map((text, index) => ({
        kind: 'add' as const,
        text,
        newLine: index + 1,
      })),
    ];
  }

  const n = a.length;
  const m = b.length;
  const dp: Uint32Array[] = Array.from(
    { length: n + 1 },
    () => new Uint32Array(m + 1),
  );
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] =
        a[i] === b[j]
          ? dp[i + 1][j + 1] + 1
          : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      out.push({
        kind: 'same',
        text: a[i],
        oldLine: i + 1,
        newLine: j + 1,
      });
      i += 1;
      j += 1;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push({ kind: 'remove', text: a[i], oldLine: i + 1 });
      i += 1;
    } else {
      out.push({ kind: 'add', text: b[j], newLine: j + 1 });
      j += 1;
    }
  }
  while (i < n) {
    out.push({ kind: 'remove', text: a[i], oldLine: i + 1 });
    i += 1;
  }
  while (j < m) {
    out.push({ kind: 'add', text: b[j], newLine: j + 1 });
    j += 1;
  }
  return out;
}

export function diffStats(lines: DiffLine[]): {
  added: number;
  removed: number;
} {
  let added = 0;
  let removed = 0;
  for (const line of lines) {
    if (line.kind === 'add') added += 1;
    else if (line.kind === 'remove') removed += 1;
  }
  return { added, removed };
}
