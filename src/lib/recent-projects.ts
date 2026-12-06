/* ------------------------------------------------------------------ */
/* 最近项目：只记本机打开顺序，不写进项目文件夹。                          */
/* 文件夹句柄本身在 IndexedDB 里，这里只保存 id 和打开时间。              */
/* ------------------------------------------------------------------ */

const STORAGE_KEY = 'gamenote-studio.recent-projects.v1';
const LIMIT = 20;

export type RecentProject = {
  id: string;
  openedAt: number;
};

function normalize(raw: unknown): RecentProject[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: RecentProject[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const id = (item as { id?: unknown }).id;
    const openedAt = (item as { openedAt?: unknown }).openedAt;
    if (typeof id !== 'string' || !id || seen.has(id)) continue;
    if (typeof openedAt !== 'number' || !Number.isFinite(openedAt)) continue;
    seen.add(id);
    result.push({ id, openedAt });
    if (result.length >= LIMIT) break;
  }
  return result;
}

export function readRecentProjects(): RecentProject[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? normalize(JSON.parse(raw)) : [];
  } catch {
    return [];
  }
}

function writeRecentProjects(list: RecentProject[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // 隐私模式等无法写 localStorage 时，最近项目只活在当前会话里。
  }
}

export function markProjectOpened(
  id: string,
  openedAt = Date.now(),
): RecentProject[] {
  if (!id) return readRecentProjects();
  const next = [
    { id, openedAt },
    ...readRecentProjects().filter((item) => item.id !== id),
  ].slice(0, LIMIT);
  writeRecentProjects(next);
  return next;
}

export function forgetRecentProject(id: string): RecentProject[] {
  const next = readRecentProjects().filter((item) => item.id !== id);
  writeRecentProjects(next);
  return next;
}

export function recentProjectMap(list: RecentProject[]): Record<string, number> {
  return Object.fromEntries(list.map((item) => [item.id, item.openedAt]));
}
