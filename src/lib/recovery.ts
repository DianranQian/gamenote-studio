/* ------------------------------------------------------------------ */
/* 崩溃恢复标记：只记录「本机缓存里还有没写进项目的改动」。               */
/* 标记本身就是快照的时间戳，画布内容仍然在 workspace 缓存里。           */
/* ------------------------------------------------------------------ */

const PREFIX = 'gamenote-studio.recovery.';
const SCRATCH = '__scratch';

export type RecoveryInfo = {
  /** 最后一次把改动写进本机缓存的时间。 */
  updatedAt: number;
  canvasPath: string;
  canvasTitle: string;
};

function recoveryKey(projectId: string | null): string {
  return `${PREFIX}${projectId || SCRATCH}`;
}

function normalize(raw: unknown): RecoveryInfo | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  if (typeof value.updatedAt !== 'number' || !Number.isFinite(value.updatedAt)) {
    return null;
  }
  return {
    updatedAt: value.updatedAt,
    canvasPath:
      typeof value.canvasPath === 'string' ? value.canvasPath : 'canvas.gnote.json',
    canvasTitle: typeof value.canvasTitle === 'string' ? value.canvasTitle : '',
  };
}

export function readRecovery(projectId: string | null): RecoveryInfo | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(recoveryKey(projectId));
    return raw ? normalize(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

export function markRecovery(
  projectId: string | null,
  info: RecoveryInfo,
): void {
  if (typeof localStorage === 'undefined' || !projectId) return;
  try {
    localStorage.setItem(recoveryKey(projectId), JSON.stringify(info));
  } catch {
    // 缓存写不进去时，崩溃恢复自然也不可用，但不影响正常保存。
  }
}

export function clearRecovery(projectId: string | null): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(recoveryKey(projectId));
  } catch {
    // 忽略隐私模式等无法清理的情况。
  }
}
