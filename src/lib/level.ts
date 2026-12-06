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

/* ------------------------------------------------------------------ */
/* 多图层 / 无限地图                                                    */
/*                                                                     */
/* 新格式用一个稀疏的 `"x,y"` → 字符表存图块，坐标可以是负数，          */
/* 所以地图没有固定边界。旧 rows 会在打开时迁移成第 0 层。              */
/* ------------------------------------------------------------------ */

import type { LevelLayer } from '../types';

export function cellKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function parseCellKey(key: string): { x: number; y: number } | null {
  const [rawX, rawY] = key.split(',');
  const x = Number(rawX);
  const y = Number(rawY);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  return { x, y };
}

let layerCounter = 0;
function layerUid(): string {
  layerCounter += 1;
  return `layer-${Date.now().toString(36)}-${layerCounter}`;
}

export function createLayer(
  name: string,
  legend: Record<string, string> = { '.': 'canvas', '#': 'frame', '=': 'panel' },
): LevelLayer {
  return {
    id: layerUid(),
    name,
    visible: true,
    locked: false,
    opacity: 1,
    legend: { ...legend },
    tiles: {},
  };
}

/** 旧 rows/legend → 新 layers；已经是新格式时返回 null。 */
export function migrateLevelLayers(
  rows: string[] | undefined,
  legend: Record<string, string> | undefined,
): LevelLayer[] | null {
  if (!rows?.length) return null;
  const layer = createLayer('地面', { ...(legend ?? {}) });
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const char = row[x];
      if (!char || char === ' ') continue;
      layer.tiles[cellKey(x, y)] = char;
    }
  });
  return [layer];
}

export type LayerBounds = {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
};

export function layerBounds(layer: LevelLayer): LayerBounds | null {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  let found = false;
  for (const key of Object.keys(layer.tiles)) {
    const cell = parseCellKey(key);
    if (!cell) continue;
    found = true;
    if (cell.x < minX) minX = cell.x;
    if (cell.y < minY) minY = cell.y;
    if (cell.x > maxX) maxX = cell.x;
    if (cell.y > maxY) maxY = cell.y;
  }
  return found ? { minX, minY, maxX, maxY } : null;
}

export function layersBounds(layers: LevelLayer[]): LayerBounds | null {
  let result: LayerBounds | null = null;
  for (const layer of layers) {
    const bounds = layerBounds(layer);
    if (!bounds) continue;
    if (!result) {
      result = { ...bounds };
    } else {
      result.minX = Math.min(result.minX, bounds.minX);
      result.minY = Math.min(result.minY, bounds.minY);
      result.maxX = Math.max(result.maxX, bounds.maxX);
      result.maxY = Math.max(result.maxY, bounds.maxY);
    }
  }
  return result;
}

/**
 * 把所有可见图层压成一份 rows/legend，供卡片预览、节点摘要和旧导出格式使用。
 * 以所有图层的并集为边界，空白补空格。
 */
export function flattenLayers(layers: LevelLayer[]): {
  rows: string[];
  legend: Record<string, string>;
  bounds: LayerBounds | null;
} {
  const bounds = layersBounds(layers);
  const legend: Record<string, string> = {};
  if (!bounds) return { rows: [], legend, bounds };
  const width = bounds.maxX - bounds.minX + 1;
  const height = bounds.maxY - bounds.minY + 1;
  const grid = Array.from({ length: height }, () => Array<string>(width).fill(' '));
  for (const layer of layers) {
    if (!layer.visible) continue;
    Object.assign(legend, layer.legend);
    for (const [key, char] of Object.entries(layer.tiles)) {
      const cell = parseCellKey(key);
      if (!cell) continue;
      grid[cell.y - bounds.minY][cell.x - bounds.minX] = char;
    }
  }
  return {
    rows: grid.map((row) => row.join('')),
    legend,
    bounds,
  };
}

/** 判断某个坐标是否落在图层里；用于填充时限制范围。 */
export function layerHasTile(layer: LevelLayer, x: number, y: number): boolean {
  return Object.hasOwn(layer.tiles, cellKey(x, y));
}

/**
 * 有界四向填充：无限地图不能让一次填充铺满整个平面。
 * 以当前图层已有图块的包围盒（或点击位置周围的默认区域）为上限。
 */
export function floodFillLayer(
  layer: LevelLayer,
  startX: number,
  startY: number,
  replacement: string,
): Record<string, string> {
  const bounds = layerBounds(layer);
  const minX = Math.min(bounds?.minX ?? startX - 20, startX) - 12;
  const minY = Math.min(bounds?.minY ?? startY - 12, startY) - 12;
  const maxX = Math.max(bounds?.maxX ?? startX + 20, startX) + 12;
  const maxY = Math.max(bounds?.maxY ?? startY + 12, startY) + 12;

  const source = layer.tiles[cellKey(startX, startY)] ?? ' ';
  if (source === replacement) return layer.tiles;
  const next = { ...layer.tiles };
  const stack: [number, number][] = [[startX, startY]];
  let guard = 0;
  while (stack.length > 0 && guard < 40000) {
    guard += 1;
    const [x, y] = stack.pop() as [number, number];
    if (x < minX || y < minY || x > maxX || y > maxY) continue;
    const key = cellKey(x, y);
    if ((next[key] ?? ' ') !== source) continue;
    if (replacement === ' ') delete next[key];
    else next[key] = replacement;
    stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
  }
  return next;
}

/** Bresenham：画笔拖动时补齐两个采样点之间的格子，避免快速移动漏格。 */
export function lineCells(
  from: { x: number; y: number },
  to: { x: number; y: number },
): { x: number; y: number }[] {
  const cells: { x: number; y: number }[] = [];
  let x0 = from.x;
  let y0 = from.y;
  const x1 = to.x;
  const y1 = to.y;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  for (;;) {
    cells.push({ x: x0, y: y0 });
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
  return cells;
}
