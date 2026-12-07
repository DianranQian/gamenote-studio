/* ------------------------------------------------------------------ */
/* 节点引用与反向引用                                                   */
/*                                                                     */
/* 正文里写 [[角色卡标题]] 就能引用项目里任意一个节点：                  */
/* 显示的是标题，解析用的是节点 id——标题改了，引用跟着走。               */
/* ------------------------------------------------------------------ */

import type { AppNode } from '../types';

/** `[[名字]]` 或 `[[名字|显示文字]]`。 */
const WIKI_LINK = /\[\[([^\]\n]{1,120})\]\]/g;

export type WikiLink = {
  /** 原始写法里的目标名，去掉首尾空白。 */
  target: string;
  /** 可选的显示文字；没有时用目标名。 */
  alias?: string;
  /** 在正文里的字符位置，方便以后做行内替换。 */
  index: number;
};

export function extractWikiLinks(text: string): WikiLink[] {
  const links: WikiLink[] = [];
  if (!text.includes('[[')) return links;
  for (const match of text.matchAll(WIKI_LINK)) {
    const raw = match[1] ?? '';
    const [targetPart, aliasPart] = raw.split('|');
    const target = targetPart.trim();
    if (!target) continue;
    const alias = aliasPart?.trim();
    links.push({
      target,
      ...(alias ? { alias } : {}),
      index: match.index ?? 0,
    });
  }
  return links;
}

/** 一条已经解析到节点的引用。 */
export type ResolvedLink = {
  nodeId: string;
  label: string;
  alias?: string;
};

export type LinkIndex = {
  /** 规范化标题 → 节点 id；标题重复时保留第一个，避免抖动。 */
  byTitle: Map<string, string>;
  /** 节点 id → 正文里引用的其它节点 id。 */
  outgoing: Map<string, string[]>;
  /** 节点 id → 引用它的节点 id。 */
  incoming: Map<string, string[]>;
  /** 解析不到目标的写法，例如 [[还没建的节点]]。 */
  unresolved: Map<string, string[]>;
};

export function normalizeTitle(title: string): string {
  return title.trim().replace(/\s+/g, ' ').toLowerCase();
}

type Bag = Record<string, unknown>;

/**
 * 递归取出节点里所有字符串。只读，限深 6 层、最多 4000 段，
 * 这样表格、分区、步骤等结构化字段里的引用也能被找到。
 */
function collectStrings(value: unknown, depth = 0, out: string[] = []): string[] {
  if (out.length >= 4000) return out;
  if (typeof value === 'string') {
    if (value.includes('[[')) out.push(value);
    return out;
  }
  if (depth >= 6 || !value || typeof value !== 'object') return out;
  if (Array.isArray(value)) {
    for (const item of value) collectStrings(item, depth + 1, out);
    return out;
  }
  for (const [key, item] of Object.entries(value)) {
    if (key === '__content' || key === '__missing') continue;
    collectStrings(item, depth + 1, out);
  }
  return out;
}

/** 节点显示名；和 node-text 的规则保持一致，这里只用最常用的几个字段。 */
export function nodeTitle(node: AppNode): string {
  const data = node.data as Bag;
  const candidate = data.title ?? data.label ?? data.name ?? data.alt;
  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate.trim();
  }
  if (typeof data.text === 'string' && data.text.trim()) {
    return data.text.trim().slice(0, 20);
  }
  if (typeof data.source === 'string') {
    const heading = data.source.match(/^\s*#{1,6}\s+(.+)$/m);
    if (heading?.[1]?.trim()) return heading[1].trim().slice(0, 40);
  }
  return node.type ?? '';
}

/**
 * 用来建索引的文字：标题 + 正文 + 所有结构化字段里的字符串。
 * 去重是因为 note 的标题本身就取自 text，直接拼会算两遍。
 */
function linkableText(node: AppNode): string {
  const parts = [nodeTitle(node), ...collectStrings(node.data)];
  return [...new Set(parts)].join('\n');
}

export function buildLinkIndex(nodes: AppNode[]): LinkIndex {
  const byTitle = new Map<string, string>();
  for (const node of nodes) {
    const title = normalizeTitle(nodeTitle(node));
    if (!title) continue;
    if (!byTitle.has(title)) byTitle.set(title, node.id);
  }

  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();
  const unresolved = new Map<string, string[]>();

  for (const node of nodes) {
    const targets: string[] = [];
    const missing: string[] = [];
    for (const link of extractWikiLinks(linkableText(node))) {
      const id = byTitle.get(normalizeTitle(link.target));
      if (!id) {
        if (!missing.includes(link.target)) missing.push(link.target);
        continue;
      }
      if (id === node.id) continue;
      if (targets.includes(id)) continue;
      targets.push(id);
      const back = incoming.get(id) ?? [];
      if (!back.includes(node.id)) back.push(node.id);
      incoming.set(id, back);
    }
    if (targets.length) outgoing.set(node.id, targets);
    if (missing.length) unresolved.set(node.id, missing);
  }

  return { byTitle, outgoing, incoming, unresolved };
}

/** 解析一条 `[[名字]]`；找不到时返回 null，不猜。 */
export function resolveWikiLink(
  target: string,
  index: LinkIndex,
): string | null {
  return index.byTitle.get(normalizeTitle(target)) ?? null;
}

/**
 * 节点自己写的引用，解析成可点击的条目。
 * 目标已被删除的引用会带上 `missing`，界面可以显示成灰色。
 */
export function outgoingLinks(
  node: AppNode,
  index: LinkIndex,
  nodes: AppNode[],
): { label: string; nodeId: string | null; alias?: string }[] {
  const byId = new Map(nodes.map((entry) => [entry.id, entry]));
  return extractWikiLinks(linkableText(node)).map((link) => {
    const nodeId = resolveWikiLink(link.target, index);
    return {
      label: nodeId ? nodeTitle(byId.get(nodeId) ?? node) : link.target,
      nodeId,
      ...(link.alias ? { alias: link.alias } : {}),
    };
  });
}

/** 谁引用了我。 */
export function incomingLinks(
  nodeId: string,
  index: LinkIndex,
  nodes: AppNode[],
): { nodeId: string; label: string }[] {
  const byId = new Map(nodes.map((entry) => [entry.id, entry]));
  return (index.incoming.get(nodeId) ?? [])
    .map((id) => {
      const source = byId.get(id);
      return source ? { nodeId: id, label: nodeTitle(source) } : null;
    })
    .filter((entry): entry is { nodeId: string; label: string } =>
      Boolean(entry),
    );
}

/* ------------------------------------------------------------------ */
/* 改名同步                                                             */
/* ------------------------------------------------------------------ */

export type Rename = { from: string; to: string };

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * 把一个字符串里的 `[[旧标题]]` / `[[旧标题|别名]]` 换成新标题。
 * 只认完全相同的标题，不做模糊匹配——引用错了比断掉更难查。
 */
export function rewriteWikiLinks(text: string, from: string, to: string): string {
  if (!text.includes('[[') || from === to) return text;
  const pattern = new RegExp(
    `\\[\\[\\s*${escapeRegExp(from)}\\s*(\\|[^\\]]*)?\\]\\]`,
    'g',
  );
  return text.replace(pattern, (_match, alias: string | undefined) => {
    return `[[${to}${alias ?? ''}]]`;
  });
}

type Rewritten = { value: unknown; changed: boolean };

/**
 * 只在真的改到东西时才建新对象：没变就返回原引用，
 * 这样调用方能用 `!==` 判断是否需要写盘，也不会白白打乱 React 的 memo。
 */
function rewriteValue(
  value: unknown,
  from: string,
  to: string,
  depth = 0,
): Rewritten {
  if (typeof value === 'string') {
    const next = rewriteWikiLinks(value, from, to);
    return { value: next, changed: next !== value };
  }
  if (depth >= 6 || !value || typeof value !== 'object') {
    return { value, changed: false };
  }
  if (Array.isArray(value)) {
    let changed = false;
    const out = value.map((item) => {
      const result = rewriteValue(item, from, to, depth + 1);
      if (result.changed) changed = true;
      return result.value;
    });
    return { value: changed ? out : value, changed };
  }
  let changed = false;
  const out: Record<string, unknown> = {};
  for (const [key, item] of Object.entries(value)) {
    if (key === '__content' || key === '__missing') {
      out[key] = item;
      continue;
    }
    const result = rewriteValue(item, from, to, depth + 1);
    if (result.changed) changed = true;
    out[key] = result.value;
  }
  return { value: changed ? out : value, changed };
}

/**
 * 节点改名后，把其它节点正文里指向旧标题的引用改成新标题。
 *
 * 只返回真正被改过的节点，调用方可以据此判断要不要写盘。
 * 改名节点自己不动（它可能引用了自己，但那属于用户写的错误，不该被悄悄改掉）。
 */
export function rewriteReferences(
  nodes: AppNode[],
  renames: Rename[],
): { nodes: AppNode[]; changed: number } {
  const usable = renames.filter(
    (rename) => rename.from.trim() && rename.to.trim() && rename.from !== rename.to,
  );
  if (!usable.length) return { nodes, changed: 0 };

  let changed = 0;
  const next = nodes.map((node) => {
    let data = node.data as unknown;
    let nodeChanged = false;
    for (const rename of usable) {
      const result = rewriteValue(data, rename.from, rename.to);
      data = result.value;
      if (result.changed) nodeChanged = true;
    }
    if (!nodeChanged) return node;
    changed += 1;
    return { ...node, data: data as AppNode['data'] } as AppNode;
  });
  return { nodes: changed ? next : nodes, changed };
}
