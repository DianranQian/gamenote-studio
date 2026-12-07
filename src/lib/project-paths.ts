/* ------------------------------------------------------------------ */
/* 项目内路径                                                           */
/*                                                                     */
/* 资源库的改名 / 移动要回答两个问题：                                   */
/* 1. 用户输入的新路径是否安全（不能跳出项目目录）；                     */
/* 2. 文件改名后，画布里指向它的引用怎么跟着改。                          */
/* 这两件事都是纯函数，单独放这里方便测试。                               */
/* ------------------------------------------------------------------ */

import type { AppNode } from '../types';

/**
 * 规范化用户输入的相对路径。
 * 去掉首尾斜杠和空白段；含 `.` / `..` 时返回 null，避免跳出项目目录。
 */
export function normalizeProjectPath(path: string): string | null {
  const parts = path
    .trim()
    .split('/')
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return null;
  if (parts.some((part) => part === '.' || part === '..')) return null;
  return parts.join('/');
}

/** path 是否就是 parent，或者位于 parent 目录之下。 */
export function isPathInside(path: string, parent: string): boolean {
  if (!path || !parent) return false;
  return path === parent || path.startsWith(`${parent}/`);
}

/**
 * 文件从 from 搬到 to 之后，一条旧路径应该变成什么。
 * 不在移动范围内的路径原样返回。
 */
export function remapProjectPath(
  path: string,
  from: string,
  to: string,
): string {
  if (!path) return path;
  if (path === from) return to;
  if (path.startsWith(`${from}/`)) return `${to}${path.slice(from.length)}`;
  return path;
}

/**
 * 同步节点里的来源引用：`data.ref.path`（关联的项目文件）和
 * `data.__content.path`（内容文件化后的正文文件）。
 *
 * 只改路径，不动其它字段；没有任何变化时返回原来的数组，
 * 这样调用方可以用 `!==` 判断要不要写盘或触发渲染。
 */
export function remapNodeReferences(
  nodes: AppNode[],
  from: string,
  to: string,
): { nodes: AppNode[]; changed: number } {
  let changed = 0;
  const next = nodes.map((node) => {
    const data = node.data as Record<string, unknown>;
    const ref = data.ref as { path?: string } | undefined;
    const content = data.__content as { path?: string } | undefined;
    const nextRefPath = ref?.path
      ? remapProjectPath(ref.path, from, to)
      : undefined;
    const nextContentPath = content?.path
      ? remapProjectPath(content.path, from, to)
      : undefined;
    const refChanged = Boolean(ref?.path) && nextRefPath !== ref?.path;
    const contentChanged =
      Boolean(content?.path) && nextContentPath !== content?.path;
    if (!refChanged && !contentChanged) return node;
    changed += 1;
    const nextData = { ...data };
    if (refChanged) nextData.ref = { ...ref, path: nextRefPath };
    if (contentChanged) nextData.__content = { ...content, path: nextContentPath };
    return { ...node, data: nextData } as AppNode;
  });
  return { nodes: changed ? next : nodes, changed };
}
