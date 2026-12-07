/* ------------------------------------------------------------------ */
/* 日期倒计时                                                           */
/*                                                                     */
/* 只按「日历天」算差：用 UTC 零点对齐，跨时区和夏令时都不会多一天。     */
/* ------------------------------------------------------------------ */

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * 距离目标日期还有几天。
 * 返回 0 表示就是今天，负数表示已过期，日期不合法时返回 null。
 */
export function daysUntil(date: string, today = new Date()): number | null {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
  if (!parts) return null;
  const year = Number(parts[1]);
  const month = Number(parts[2]);
  const day = Number(parts[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const target = Date.UTC(year, month - 1, day);
  // Date.UTC 会把 2027-02-31 悄悄进位成 3 月；用回读校验真实性。
  const check = new Date(target);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  // 用本地日历日期比较：用户看到的「今天」是自己时区的今天，
  // 不是 UTC 的今天，否则晚上 8 点后会莫名少一天。
  const now = Date.UTC(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  );
  return Math.round((target - now) / DAY_MS);
}

export type DeadlineTone = 'none' | 'done' | 'overdue' | 'soon' | 'normal';

/** 三档提醒：过期 / 三天内 / 正常。 */
export function deadlineTone(
  remaining: number | null,
  done: boolean,
): DeadlineTone {
  if (remaining === null) return 'none';
  if (done) return 'done';
  if (remaining < 0) return 'overdue';
  if (remaining <= 3) return 'soon';
  return 'normal';
}
