/* ------------------------------------------------------------------ */
/* 节点文字                                                             */
/*                                                                     */
/* 导出、清单、搜索结果都要回答同一个问题：这个节点叫什么、正文是什么。  */
/* 这里只做纯文本提取，不碰 DOM，浏览器和 Node 都能用。                  */
/* ------------------------------------------------------------------ */

import type { AppNode, NodeKind } from '../types';
import { NODE_LABELS } from './node-defaults';
import { translate } from './i18n';

type Bag = Record<string, unknown>;

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function rowsOf(value: unknown): Bag[] {
  if (!Array.isArray(value)) return [];
  return value.filter(
    (item): item is Bag => Boolean(item) && typeof item === 'object',
  );
}

function stringsOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

/** 去掉 Markdown 记号，只留能读的正文。 */
export function stripMarkdown(source: string): string {
  return source
    .replace(/```[^\n]*\n?([\s\S]*?)```/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^>\s?/gm, '')
    .replace(/^[-*+]\s+/gm, '· ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function nodeTypeLabel(node: AppNode): string {
  const type = (node.type ?? 'text') as NodeKind | 'group';
  return translate(NODE_LABELS[type] ?? '节点');
}

/** 节点显示名：标题、名称、正文首句、Markdown 一级标题，最后退回类型名。 */
export function nodeDisplayName(node: AppNode): string {
  const data = node.data as Bag;
  const candidate = data.title ?? data.label ?? data.name ?? data.alt;
  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate.trim();
  }
  if (typeof data.text === 'string' && data.text.trim()) {
    return data.text.trim().slice(0, 20);
  }
  // Markdown 节点没有 title 字段，正文第一行通常就是它的标题。
  if (node.type === 'markdown' && typeof data.source === 'string') {
    const heading = data.source.match(/^\s*#{1,6}\s+(.+)$/m);
    if (heading?.[1]?.trim()) return heading[1].trim().slice(0, 40);
    const first = stripMarkdown(data.source)
      .split('\n')
      .map((line) => line.trim())
      .find(Boolean);
    if (first) return first.slice(0, 20);
  }
  // 媒体节点退回文件名，比「图片」「音频」有用得多。
  const path = nodeSourcePath(node);
  if (path) {
    const file = path.split('/').pop();
    if (file) return file.replace(/\.[^.]+$/, '');
  }
  return nodeTypeLabel(node);
}

/** 节点引用的项目文件路径；没有来源时返回空串。 */
export function nodeSourcePath(node: AppNode): string {
  const data = node.data as Bag;
  const ref = data.ref;
  if (!ref || typeof ref !== 'object') return '';
  const path = (ref as Bag).path;
  return typeof path === 'string' ? path : '';
}

function levelSummary(data: Bag): string {
  const rows = stringsOf(data.rows);
  if (!rows.length) return translate('空关卡');
  const width = rows[0]?.length ?? 0;
  const legend = data.legend && typeof data.legend === 'object' ? data.legend : {};
  const roles = [
    ...new Set(
      Object.values(legend as Bag).filter(
        (value): value is string => typeof value === 'string',
      ),
    ),
  ];
  const head = translate('{width} × {height} 格', {
    width,
    height: rows.length,
  });
  return roles.length ? `${head}\n${translate('角色')}：${roles.join('、')}` : head;
}

function sceneSummary(data: Bag): string {
  const objects = rowsOf(data.scene);
  if (!objects.length) return translate('空关卡');
  const lines = objects
    .slice(0, 8)
    .map((object) => {
      const name = str(object.name) || str(object.kind);
      const position = Array.isArray(object.position)
        ? object.position
            .map((value) => (typeof value === 'number' ? value.toFixed(1) : '0'))
            .join(', ')
        : '';
      return `· ${name}${position ? ` (${position})` : ''}`;
    });
  if (objects.length > lines.length) {
    lines.push(`· …${translate('共 {count} 个对象', { count: objects.length })}`);
  }
  return lines.join('\n');
}

function sheetSummary(data: Bag): string {
  const lines: string[] = [];
  const subtitle = str(data.subtitle);
  if (subtitle) lines.push(subtitle);
  const tags = stringsOf(data.tags);
  if (tags.length) lines.push(tags.join(' · '));
  for (const section of rowsOf(data.sections).slice(0, 4)) {
    const label = str(section.label);
    if (label) lines.push(`【${label}】`);
    for (const row of rowsOf(section.rows).slice(0, 6)) {
      lines.push(`${str(row.label)}：${str(row.value) || '—'}`);
    }
    const body = str(section.body);
    if (body) lines.push(body);
  }
  return lines.join('\n');
}

function diagramSummary(data: Bag): string {
  const items = rowsOf(data.items);
  const links = rowsOf(data.links);
  const byId = new Map(items.map((item) => [str(item.id), str(item.label)]));
  const lines = items.slice(0, 10).map((item) => `· ${str(item.label)}`);
  if (items.length > lines.length) {
    lines.push(`· …${translate('共 {count} 项', { count: items.length })}`);
  }
  if (links.length) {
    lines.push(translate('连线'));
    for (const link of links.slice(0, 8)) {
      const from = byId.get(str(link.from)) || str(link.from);
      const to = byId.get(str(link.to)) || str(link.to);
      const label = str(link.label);
      lines.push(`  ${from} → ${to}${label ? `（${label}）` : ''}`);
    }
  }
  return lines.join('\n');
}

function tableSummary(data: Bag): string {
  const columns = stringsOf(data.columns);
  const rows = Array.isArray(data.rows) ? data.rows : [];
  if (!columns.length) return '';
  const lines = [columns.join(' | ')];
  for (const row of rows.slice(0, 6)) {
    if (!Array.isArray(row)) continue;
    lines.push(
      columns
        .map((_unused, index) => {
          const cell = row[index];
          return typeof cell === 'string' ? cell : '';
        })
        .join(' | '),
    );
  }
  return lines.join('\n');
}

function spriteSummary(data: Bag): string {
  const columns = num(data.columns) || 1;
  const frames = num(data.frames) || columns;
  const fps = num(data.fps) || 8;
  const clips = rowsOf(data.clips);
  const lines = [
    translate('{columns} 列 · {frames} 帧 · {fps} fps', { columns, frames, fps }),
  ];
  for (const clip of clips.slice(0, 6)) {
    lines.push(`· ${str(clip.name) || str(clip.id)}`);
  }
  return lines.join('\n');
}

function timelineSummary(data: Bag): string {
  const lines: string[] = [];
  const unit = str(data.unit);
  if (unit) lines.push(translate('单位：{unit}', { unit }));
  for (const phase of rowsOf(data.phases).slice(0, 8)) {
    lines.push(
      `· ${str(phase.name)} ${num(phase.start)}–${num(phase.end)}（${Math.round(
        num(phase.progress),
      )}%）`,
    );
  }
  return lines.join('\n');
}

function formulaSummary(data: Bag): string {
  const values = Array.isArray(data.values)
    ? data.values.filter((value): value is number => typeof value === 'number')
    : [];
  const formula = str(data.formula);
  const lines = formula ? [formula] : [];
  if (values.length) {
    lines.push(
      `${str(data.xLabel) || 'x'} / ${str(data.yLabel) || 'y'}：${values
        .slice(0, 12)
        .map((value) => value.toFixed(1))
        .join(', ')}`,
    );
  }
  return lines.join('\n');
}

function worldSummary(data: Bag): string {
  const lines: string[] = [];
  for (const region of rowsOf(data.regions).slice(0, 10)) {
    const note = str(region.note);
    lines.push(`· ${str(region.name)}${note ? ` — ${note}` : ''}`);
  }
  return lines.join('\n');
}

/** 节点的完整正文（纯文本）。媒体节点没有正文时返回空串。 */
export function nodeBodyText(node: AppNode): string {
  const data = node.data as Bag;
  switch (node.type) {
    case 'text':
    case 'chapter':
    case 'script':
    case 'knowledge':
    case 'session':
      return str(data.body);
    case 'note':
    case 'heading':
    case 'comment':
      return str(data.text);
    case 'markdown':
      return stripMarkdown(str(data.source));
    case 'image':
      return '';
    case 'sprite2d':
      return spriteSummary(data);
    case 'model3d':
      return str(data.name) || str(data.label);
    case 'level2d':
      return levelSummary(data);
    case 'level3d':
      return sceneSummary(data);
    case 'audio':
    case 'video':
      return str(data.name);
    case 'link': {
      const title = str(data.title);
      const url = str(data.url);
      return [title, url].filter(Boolean).join('\n');
    }
    case 'file': {
      const name = str(data.name);
      const path = nodeSourcePath(node);
      return [name, path].filter(Boolean).join('\n');
    }
    case 'checklist': {
      const items = rowsOf(data.items);
      return items
        .map((item) => `${item.done ? '[x]' : '[ ]'} ${str(item.text)}`)
        .join('\n');
    }
    case 'deadline': {
      const title = str(data.title);
      const date = str(data.date);
      const collected = [title, date].filter(Boolean).join(' · ');
      return data.done
        ? `${collected}\n${translate('已完成')}`
        : collected;
    }
    case 'canvas':
      return translate('{nodes} 个节点 · {edges} 条连线', {
        nodes: num(data.nodeCount),
        edges: num(data.edgeCount),
      });
    case 'ui': {
      const elements = Array.isArray(data.elements) ? data.elements : [];
      const base = [str(data.device), str(data.template)]
        .filter(Boolean)
        .join(' · ');
      return elements.length
        ? `${base} · ${translate('{count} 个元素', { count: elements.length })}`
        : base;
    }
    case 'flow': {
      const steps = rowsOf(data.steps);
      return steps
        .slice(0, 10)
        .map((step, index) => `${index + 1}. ${str(step.label)}`)
        .join('\n');
    }
    case 'dialogue': {
      const lines = rowsOf(data.lines)
        .slice(0, 10)
        .map((line) => `${str(line.speaker)}：${str(line.text)}`);
      const choices = stringsOf(data.choices);
      if (choices.length) {
        lines.push(translate('选项'));
        for (const choice of choices.slice(0, 6)) lines.push(`· ${choice}`);
      }
      return lines.join('\n');
    }
    case 'skilltree':
      return rowsOf(data.skills)
        .slice(0, 10)
        .map(
          (skill) =>
            `· T${num(skill.tier)} ${str(skill.name)}${
              str(skill.cost) ? `（${str(skill.cost)}）` : ''
            }`,
        )
        .join('\n');
    case 'worldmap':
      return worldSummary(data);
    case 'datatable':
      return tableSummary(data);
    case 'timeline':
      return timelineSummary(data);
    case 'formula':
      return formulaSummary(data);
    case 'character':
    case 'quest':
    case 'item':
    case 'userstory':
    case 'api':
    case 'testcase':
    case 'custom':
    case 'terrain':
    case 'building':
      return sheetSummary(data);
    case 'glossary': {
      const terms = Array.isArray(data.terms) ? data.terms : [];
      if (!terms.length && Array.isArray(data.sections)) return sheetSummary(data);
      return terms
        .map((term) => {
          const bag = term as Bag;
          const abbr = str(bag.abbr);
          const definition = str(bag.definition);
          return `${str(bag.term)}${abbr ? ` (${abbr})` : ''}${
            definition ? `：${definition}` : ''
          }`;
        })
        .join('\n');
    }
    case 'storyboard': {
      const frames = Array.isArray(data.frames) ? data.frames : [];
      if (!frames.length && Array.isArray(data.items)) {
        return diagramSummary(data);
      }
      return frames
        .map((frame, index) => {
          const bag = frame as Bag;
          const extra = [str(bag.dialogue), str(bag.sound)]
            .filter(Boolean)
            .join(' · ');
          const head = `${index + 1}. ${str(bag.title)}`;
          return extra ? `${head} — ${extra}` : head;
        })
        .join('\n');
    }
    default:
      // 结构化图（循环 / 关系 / 架构 / 状态机 / ERD / 用户流程 / 组件树）。
      if (Array.isArray(data.items)) return diagramSummary(data);
      if (Array.isArray(data.sections)) return sheetSummary(data);
      return '';
  }
}

/** 卡片里显示的正文行：去掉空行，限制行数。 */
export function nodeSummaryLines(node: AppNode, limit = 6): string[] {
  const text = nodeBodyText(node);
  if (!text) return [];
  const lines = text
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.trim().length > 0);
  if (lines.length <= limit) return lines;
  return [...lines.slice(0, limit - 1), '…'];
}
