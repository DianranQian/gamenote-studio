/* ------------------------------------------------------------------ */
/* 2D 关卡：字符网格、角色与调色板                                      */
/* ------------------------------------------------------------------ */

export type LevelRole =
  | 'canvas'
  | 'panel'
  | 'info'
  | 'frame'
  | 'tree'
  | 'accent'
  | 'note';

export type LevelPaletteItem = {
  role: LevelRole;
  label: string;
  char: string;
  color: string;
};

/** 新建关卡时的默认地图。 */
export const LEVEL_MAP = [
  '####################',
  '#....T.....~~~~....#',
  '#..........~~~~....#',
  '#..####....~~~~..T.#',
  '#..#..#...........#.#',
  '#..#..#..=====....#.#',
  '#..####..=...=....#.#',
  '#........=...=......#',
  '#...T....=====..###.#',
  '#................#..#',
  '#....~~~~........#..#',
  '#....~~~~...........#',
  '####################',
];

/** 老地图里的字符含义；没有 legend 时用它兜底。 */
export const DEFAULT_ROLE: Record<string, string> = {
  '#': 'stone',
  '.': 'grass',
  '~': 'water',
  '=': 'path',
  T: 'tree',
};

export const ROLE_COLORS: Record<string, string> = {
  stone: '#a89377',
  frame: '#a89377',
  grass: '#a9c487',
  canvas: '#a9c487',
  water: '#8fc0cf',
  info: '#8fc0cf',
  path: '#d9b98a',
  panel: '#d9b98a',
  tree: '#a6c185',
  accent: '#e8b56a',
  spawn: '#e8b56a',
  note: '#d9695a',
  memory: '#e2a94a',
};

/** 调色板：编辑器只暴露语义角色，不要求用户记字符。 */
export const LEVEL_ROLE_META: LevelPaletteItem[] = [
  { role: 'canvas', label: '地面', char: '.', color: ROLE_COLORS.canvas },
  { role: 'panel', label: '平台', char: '=', color: ROLE_COLORS.panel },
  { role: 'info', label: '水域 / 信息', char: '~', color: ROLE_COLORS.info },
  { role: 'frame', label: '墙体', char: '#', color: ROLE_COLORS.frame },
  { role: 'tree', label: '植被', char: 'T', color: ROLE_COLORS.tree },
  { role: 'accent', label: '重点 / 出生点', char: 'o', color: ROLE_COLORS.accent },
  { role: 'note', label: '事件 / 记忆', char: 'x', color: ROLE_COLORS.note },
];

export function roleForChar(
  char: string,
  legend: Record<string, string>,
): string {
  return legend[char] ?? DEFAULT_ROLE[char] ?? '';
}

export function roleColor(role: string): string {
  return ROLE_COLORS[role] ?? '#d8c3a3';
}

export type LevelDraft = {
  rows: string[];
  legend: Record<string, string>;
};

/**
 * 读取旧关卡时把行补齐到等宽。
 * 空格代表“没有东西”，渲染器会跳过。
 */
export function normalizeLevel(
  rows: string[] | undefined,
  legend: Record<string, string> | undefined,
): LevelDraft {
  const source = rows?.length ? rows : LEVEL_MAP;
  const width = Math.max(...source.map((row) => row.length), 1);
  return {
    rows: source.map((row) => row.padEnd(width, ' ')),
    legend: { ...(legend ?? {}) },
  };
}

export function createEmptyLevel(
  width = 20,
  height = 12,
): LevelDraft {
  const safeWidth = Math.max(4, Math.min(80, Math.round(width)));
  const safeHeight = Math.max(4, Math.min(60, Math.round(height)));
  const rows = Array.from({ length: safeHeight }, (_, y) => {
    if (y === 0 || y === safeHeight - 1) return '#'.repeat(safeWidth);
    return `#${'.'.repeat(Math.max(0, safeWidth - 2))}#`;
  });
  return { rows, legend: { '#': 'frame', '.': 'canvas' } };
}

export function resizeRows(
  rows: string[],
  width: number,
  height: number,
  fill = ' ',
): string[] {
  const safeWidth = Math.max(4, Math.min(80, Math.round(width)));
  const safeHeight = Math.max(4, Math.min(60, Math.round(height)));
  return Array.from({ length: safeHeight }, (_, y) => {
    const row = rows[y] ?? '';
    return row.padEnd(safeWidth, fill).slice(0, safeWidth);
  });
}

/** 四向填充，返回新的行数组。 */
export function floodFillRows(
  rows: string[],
  startX: number,
  startY: number,
  replacement: string,
): string[] {
  const source = rows[startY]?.[startX];
  if (source === undefined || source === replacement) return rows;

  const width = rows[0]?.length ?? 0;
  const height = rows.length;
  const grid = rows.map((row) => [...row]);
  const stack: [number, number][] = [[startX, startY]];

  while (stack.length > 0) {
    const [x, y] = stack.pop() as [number, number];
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    if (grid[y][x] !== source) continue;
    grid[y][x] = replacement;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }

  return grid.map((row) => row.join(''));
}

/** 已存在的角色优先复用原字符，避免同一个角色出现两套字符。 */
export function charForRole(
  role: string,
  legend: Record<string, string>,
): string {
  const existing = Object.entries(legend).find(([, value]) => value === role);
  if (existing) return existing[0];

  const preferred =
    LEVEL_ROLE_META.find((item) => item.role === role)?.char ?? '.';
  if (!legend[preferred]) return preferred;

  const pool = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@$%&*+-?';
  return [...pool].find((char) => !legend[char]) ?? preferred;
}
