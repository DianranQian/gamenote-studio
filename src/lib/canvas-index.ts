/* ------------------------------------------------------------------ */
/* 项目画布索引                                                         */
/*                                                                     */
/* 一个项目不只有一张主画布：canvas.gnote.json 是入口，canvases/ 下可以有 */
/* 平级画布，也可以用同名文件夹继续往下放子画布。这里只做文件层面的收集   */
/* 和树状整理，不读写画布内容本身。                                      */
/* ------------------------------------------------------------------ */

import { CANVAS_FILE } from './canvas-file';
import {
  readProjectText,
  type ProjectEntry,
  type ProjectFile,
} from './project';

export type CanvasMeta = {
  path: string;
  title: string;
  nodeCount: number;
  edgeCount: number;
  updatedAt: string;
};

export type CanvasTreeItem = {
  key: string;
  title: string;
  /** 画布文件路径；纯文件夹分组为 null。 */
  path: string | null;
  isEntry: boolean;
  nodeCount: number;
  edgeCount: number;
  children: CanvasTreeItem[];
};

/** 文件名兜底标题：去掉 .gnote.json / .json，保留用户能看懂的名字。 */
export function fileNameToTitle(name: string): string {
  return name.replace(/\.gnote\.json$/i, '').replace(/\.json$/i, '');
}

export function collectCanvasFiles(entries: ProjectEntry[]): ProjectFile[] {
  const files: ProjectFile[] = [];
  const walk = (list: ProjectEntry[]) => {
    for (const entry of list) {
      if (entry.kind === 'file') {
        if (entry.assetKind === 'canvas') files.push(entry);
      } else {
        walk(entry.children);
      }
    }
  };
  walk(entries);
  return files;
}

/** 只读画布头部的统计信息；解析失败时返回 null，交给文件名兜底。 */
export async function readCanvasMeta(
  entry: ProjectFile,
): Promise<CanvasMeta | null> {
  try {
    const parsed = JSON.parse(await readProjectText(entry)) as {
      title?: unknown;
      updatedAt?: unknown;
      nodes?: unknown;
      edges?: unknown;
    };
    if (!parsed || typeof parsed !== 'object') return null;
    /*
     * 画布名以磁盘上的文件名为准：在资源库里改了文件名，
     * 左侧画布列表必须立刻跟着变，不能再显示文件里的旧标题。
     * 只有入口画布 canvas.gnote.json 的文件名是固定的，才用文件里的标题。
     */
    const embedded =
      typeof parsed.title === 'string' ? parsed.title.trim() : '';
    return {
      path: entry.path,
      title:
        entry.path === CANVAS_FILE ? embedded : fileNameToTitle(entry.name),
      nodeCount: Array.isArray(parsed.nodes) ? parsed.nodes.length : 0,
      edgeCount: Array.isArray(parsed.edges) ? parsed.edges.length : 0,
      updatedAt:
        typeof parsed.updatedAt === 'string' ? parsed.updatedAt : '',
    };
  } catch {
    return null;
  }
}

function sortItems(items: CanvasTreeItem[]): CanvasTreeItem[] {
  return [...items]
    .sort((a, b) => {
      if (a.isEntry !== b.isEntry) return a.isEntry ? -1 : 1;
      return a.title.localeCompare(b.title, 'zh-CN', { numeric: true });
    })
    .map((item) => ({ ...item, children: sortItems(item.children) }));
}

/**
 * 把画布和同名文件夹合并：canvases/关卡.gnote.json 和 canvases/关卡/森林.gnote.json
 * 会显示成「关卡 → 森林」，而不是两个都叫「关卡」的条目。
 */
function mergeFoldersIntoCanvases(
  items: CanvasTreeItem[],
): CanvasTreeItem[] {
  const result: CanvasTreeItem[] = [];
  const byTitle = new Map<string, CanvasTreeItem>();

  for (const item of items) {
    const existing = byTitle.get(item.title);
    if (existing && Boolean(existing.path) !== Boolean(item.path)) {
      if (existing.path) {
        existing.children.push(...item.children);
      } else {
        item.children.push(...existing.children);
        const index = result.indexOf(existing);
        if (index >= 0) result[index] = item;
        byTitle.set(item.title, item);
      }
      continue;
    }
    result.push(item);
    byTitle.set(item.title, item);
  }

  return result.map((item) => ({
    ...item,
    children: mergeFoldersIntoCanvases(item.children),
  }));
}

export function buildCanvasTree(
  files: ProjectFile[],
  metaByPath: Map<string, CanvasMeta>,
  entryTitle: string,
): CanvasTreeItem[] {
  const root: CanvasTreeItem[] = [];
  const groups = new Map<string, CanvasTreeItem>();

  const groupFor = (segments: string[]): CanvasTreeItem[] => {
    let current = root;
    let prefix = '';
    for (const segment of segments) {
      prefix = prefix ? `${prefix}/${segment}` : segment;
      let group = groups.get(prefix);
      if (!group) {
        group = {
          key: `group:${prefix}`,
          title: segment,
          path: null,
          isEntry: false,
          nodeCount: 0,
          edgeCount: 0,
          children: [],
        };
        groups.set(prefix, group);
        current.push(group);
      }
      current = group.children;
    }
    return current;
  };

  for (const file of files) {
    const meta = metaByPath.get(file.path) ?? null;
    const title =
      meta?.title?.trim() || fileNameToTitle(file.name);
    const item: CanvasTreeItem = {
      key: `canvas:${file.path}`,
      title: file.path === CANVAS_FILE ? meta?.title || entryTitle : title,
      path: file.path,
      isEntry: file.path === CANVAS_FILE,
      nodeCount: meta?.nodeCount ?? 0,
      edgeCount: meta?.edgeCount ?? 0,
      children: [],
    };

    if (file.path === CANVAS_FILE) {
      root.push(item);
      continue;
    }

    // 只把 canvases/ 当成容器，不显示成一级分组；其它目录保留为分组。
    const display = file.path.replace(/^canvases\//, '');
    const segments = display.split('/').filter(Boolean);
    const folders = segments.slice(0, -1);
    groupFor(folders).push(item);
  }

  return sortItems(mergeFoldersIntoCanvases(root));
}

export function countCanvases(items: CanvasTreeItem[]): number {
  let count = 0;
  for (const item of items) {
    if (item.path) count += 1;
    count += countCanvases(item.children);
  }
  return count;
}

export function findCanvasItem(
  items: CanvasTreeItem[],
  path: string,
): CanvasTreeItem | null {
  for (const item of items) {
    if (item.path === path) return item;
    const found = findCanvasItem(item.children, path);
    if (found) return found;
  }
  return null;
}

export function filterCanvasTree(
  items: CanvasTreeItem[],
  query: string,
): CanvasTreeItem[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) return items;
  const result: CanvasTreeItem[] = [];
  for (const item of items) {
    const children = filterCanvasTree(item.children, normalized);
    const matches =
      item.title.toLowerCase().includes(normalized) ||
      (item.path?.toLowerCase().includes(normalized) ?? false);
    if (matches || children.length) {
      result.push({ ...item, children });
    }
  }
  return result;
}

/** 缩进路径，给标题栏做 tooltip 用。 */
export function canvasPathLabel(path: string): string {
  return path === CANVAS_FILE ? CANVAS_FILE : path;
}
