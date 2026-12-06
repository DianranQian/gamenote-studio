/* ------------------------------------------------------------------ */
/* UI 布局：元素模型、默认值、规范化与旧模板转换                          */
/* ------------------------------------------------------------------ */

import type {
  UiData,
  UiElement,
  UiElementKind,
  UiElementStyle,
  UiTemplate,
} from '../types';

export const UI_STAGE: Record<'desktop' | 'mobile', { width: number; height: number }> = {
  desktop: { width: 1200, height: 720 },
  mobile: { width: 390, height: 780 },
};

export const UI_TEMPLATES: { id: UiTemplate; label: string; hint: string }[] = [
  { id: 'workspace', label: '工作台', hint: '侧栏 + 卡片 + 图表' },
  { id: 'dashboard', label: '仪表盘', hint: '指标卡与数据列表' },
  { id: 'list', label: '列表页', hint: '搜索、筛选、列表' },
  { id: 'auth', label: '登录页', hint: '居中的登录卡片' },
  { id: 'settings', label: '设置页', hint: '分组设置与开关' },
];

export const UI_ACCENTS = ['#cf755e', '#e2a94a', '#7d9d62', '#7fa9b8', '#a27f9b'];

export const UI_ELEMENT_KINDS: {
  kind: UiElementKind;
  label: string;
  glyph: string;
}[] = [
  { kind: 'frame', label: '容器', glyph: '▭' },
  { kind: 'text', label: '文本', glyph: 'T' },
  { kind: 'button', label: '按钮', glyph: '▢' },
  { kind: 'input', label: '输入框', glyph: '▤' },
  { kind: 'image', label: '图片', glyph: '▨' },
  { kind: 'icon', label: '图标', glyph: '★' },
  { kind: 'toggle', label: '开关', glyph: '◐' },
  { kind: 'chart', label: '图表', glyph: '▥' },
  { kind: 'list', label: '列表', glyph: '☰' },
  { kind: 'divider', label: '分隔线', glyph: '―' },
];

const KIND_LABELS = new Map(
  UI_ELEMENT_KINDS.map((entry) => [entry.kind, entry.label]),
);

const DEFAULT_SIZE: Record<UiElementKind, { width: number; height: number }> = {
  frame: { width: 420, height: 260 },
  text: { width: 220, height: 32 },
  button: { width: 140, height: 40 },
  input: { width: 240, height: 40 },
  image: { width: 220, height: 140 },
  icon: { width: 36, height: 36 },
  toggle: { width: 48, height: 26 },
  chart: { width: 280, height: 160 },
  list: { width: 280, height: 120 },
  divider: { width: 280, height: 2 },
};

export const DEFAULT_UI_STYLE: UiElementStyle = {
  background: 'rgba(255, 255, 255, 0.85)',
  color: '#4a3728',
  borderColor: 'rgba(90, 66, 42, 0.28)',
  borderWidth: 1,
  radius: 10,
  opacity: 1,
  fontSize: 14,
  fontWeight: 400,
  align: 'left',
  padding: 12,
  gap: 10,
};

function number(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function text(value: unknown, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[], fallback: T): T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

export function normalizeUiStyle(raw: unknown): UiElementStyle {
  const source = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    background: text(source.background, DEFAULT_UI_STYLE.background),
    color: text(source.color, DEFAULT_UI_STYLE.color),
    borderColor: text(source.borderColor, DEFAULT_UI_STYLE.borderColor),
    borderWidth: Math.max(0, Math.min(12, number(source.borderWidth, DEFAULT_UI_STYLE.borderWidth))),
    radius: Math.max(0, Math.min(80, number(source.radius, DEFAULT_UI_STYLE.radius))),
    opacity: Math.max(0.05, Math.min(1, number(source.opacity, DEFAULT_UI_STYLE.opacity))),
    fontSize: Math.max(6, Math.min(96, number(source.fontSize, DEFAULT_UI_STYLE.fontSize))),
    fontWeight: Math.max(100, Math.min(900, number(source.fontWeight, DEFAULT_UI_STYLE.fontWeight))),
    align: oneOf(source.align, ['left', 'center', 'right'] as const, DEFAULT_UI_STYLE.align),
    padding: Math.max(0, Math.min(120, number(source.padding, DEFAULT_UI_STYLE.padding))),
    gap: Math.max(0, Math.min(120, number(source.gap, DEFAULT_UI_STYLE.gap))),
  };
}

/**
 * 元素树做一次彻底清洗：
 * - 丢掉没有 id / 未知类型的条目；
 * - 合并重复 id；
 * - 断开指向不存在父级的引用和环，保证渲染不会无限递归。
 */
export function normalizeUiElements(raw: unknown): UiElement[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const list: UiElement[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const source = item as Record<string, unknown>;
    const id = typeof source.id === 'string' ? source.id : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const kind = oneOf(
      source.kind,
      UI_ELEMENT_KINDS.map((entry) => entry.kind),
      'frame',
    );
    const size = DEFAULT_SIZE[kind];
    const layout = oneOf(source.layout, ['free', 'row', 'column'] as const, 'free');
    list.push({
      id,
      kind,
      name: text(source.name, KIND_LABELS.get(kind) ?? kind),
      text: text(source.text, ''),
      parentId:
        typeof source.parentId === 'string' && source.parentId !== id
          ? source.parentId
          : undefined,
      x: number(source.x, 0),
      y: number(source.y, 0),
      width: Math.max(8, number(source.width, size.width)),
      height: Math.max(4, number(source.height, size.height)),
      layout,
      style: normalizeUiStyle(source.style),
    });
  }

  // 父级必须存在，而且不能形成环。
  const byId = new Map(list.map((element) => [element.id, element]));
  for (const element of list) {
    if (!element.parentId || !byId.has(element.parentId)) {
      element.parentId = undefined;
      continue;
    }
    let parent = byId.get(element.parentId);
    let guard = 0;
    while (parent?.parentId && guard < list.length + 1) {
      if (parent.parentId === element.id) {
        element.parentId = undefined;
        break;
      }
      parent = byId.get(parent.parentId);
      guard += 1;
    }
  }
  return list;
}

export function uiChildren(elements: UiElement[], parentId: string | null): UiElement[] {
  const key = parentId ?? null;
  return elements.filter((element) => (element.parentId ?? null) === key);
}

export function uiDescendantIds(elements: UiElement[], id: string): Set<string> {
  const found = new Set<string>();
  const walk = (parent: string) => {
    for (const element of elements) {
      if (element.parentId !== parent || found.has(element.id)) continue;
      found.add(element.id);
      walk(element.id);
    }
  };
  walk(id);
  return found;
}

/** 树形显示顺序：父元素后面紧跟它的子元素，深度用于缩进。 */
export function uiTreeOrder(
  elements: UiElement[],
): { element: UiElement; depth: number }[] {
  const result: { element: UiElement; depth: number }[] = [];
  const walk = (parentId: string | null, depth: number) => {
    for (const element of elements) {
      if ((element.parentId ?? null) !== parentId) continue;
      result.push({ element, depth });
      walk(element.id, depth + 1);
    }
  };
  walk(null, 0);
  return result;
}

/** 元素树在舞台上的真实包围盒，包含嵌套、内边距和自动布局间距。 */
export function measureUiElements(
  elements: UiElement[],
): { x: number; y: number; width: number; height: number } | null {
  if (!elements.length) return null;
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;

  const visit = (parentId: string | null, originX: number, originY: number) => {
    const parent = parentId
      ? elements.find((element) => element.id === parentId)
      : undefined;
    const layout = parent?.layout ?? 'free';
    const padding = parent?.style.padding ?? 0;
    const gap = parent?.style.gap ?? 0;
    let cursor = 0;
    for (const child of elements) {
      if ((child.parentId ?? null) !== parentId) continue;
      let x: number;
      let y: number;
      if (!parentId || layout === 'free') {
        x = originX + padding + child.x;
        y = originY + padding + child.y;
      } else if (layout === 'row') {
        x = originX + padding + cursor;
        y = originY + padding;
        cursor += child.width + gap;
      } else {
        x = originX + padding;
        y = originY + padding + cursor;
        cursor += child.height + gap;
      }
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x + child.width);
      maxY = Math.max(maxY, y + child.height);
      visit(child.id, x, y);
    }
  };
  visit(null, 0, 0);
  if (!Number.isFinite(minX)) return null;
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

let elementSequence = 0;

export function createUiElement(
  kind: UiElementKind,
  overrides: Partial<UiElement> = {},
): UiElement {
  const size = DEFAULT_SIZE[kind];
  elementSequence += 1;
  return {
    id: overrides.id ?? `ui-${crypto.randomUUID()}`,
    text: '',
    x: 0,
    y: 0,
    width: size.width,
    height: size.height,
    layout: 'free',
    ...overrides,
    kind,
    name:
      overrides.name ??
      `${KIND_LABELS.get(kind) ?? kind} ${elementSequence}`,
    style: { ...DEFAULT_UI_STYLE, ...(overrides.style ?? {}) },
  };
}

/* ------------------------------------------------------------------ */
/* 旧模板 → 可编辑元素                                                  */
/* ------------------------------------------------------------------ */

function frame(
  x: number,
  y: number,
  width: number,
  height: number,
  extra: Omit<Partial<UiElement>, 'style'> & {
    style?: Partial<UiElementStyle>;
  } = {},
): UiElement {
  const { style: extraStyle, ...rest } = extra;
  return createUiElement('frame', {
    x,
    y,
    width,
    height,
    ...rest,
    style: {
      ...DEFAULT_UI_STYLE,
      background: '#f3e8d5',
      borderColor: 'rgba(90, 66, 42, 0.12)',
      radius: 0,
      ...(extraStyle ?? {}),
    },
  });
}

/** 把旧版固定线框转成一棵可编辑的元素树，保留大致结构。 */
export function templateElements(
  template: UiTemplate,
  device: 'desktop' | 'mobile',
): UiElement[] {
  const stage = UI_STAGE[device];
  const list: UiElement[] = [];
  const sidebarWidth = device === 'mobile' ? 0 : Math.round(stage.width * 0.2);
  const top = 56;

  if (sidebarWidth > 0) {
    const sidebar = frame(0, 0, sidebarWidth, stage.height, {
      name: '侧栏',
      style: { background: '#f3e8d5', borderWidth: 0 },
    });
    list.push(sidebar);
    for (let index = 0; index < 5; index += 1) {
      list.push(
        createUiElement('text', {
          parentId: sidebar.id,
          x: 16,
          y: 70 + index * 38,
          width: sidebarWidth - 32,
          height: 24,
          text: index === 0 ? '总览' : `菜单 ${index}`,
          style: {
            ...DEFAULT_UI_STYLE,
            background: index === 0 ? 'rgba(207, 117, 94, 0.18)' : 'transparent',
            borderWidth: 0,
            radius: 6,
            fontSize: 12,
          },
        }),
      );
    }
  }

  if (template !== 'auth') {
    const contentX = sidebarWidth;
    list.push(
      createUiElement('text', {
        x: contentX + 24,
        y: 18,
        width: 220,
        height: 24,
        text: '页面标题',
        style: {
          ...DEFAULT_UI_STYLE,
          background: 'transparent',
          borderWidth: 0,
          fontSize: 16,
          fontWeight: 600,
        },
      }),
    );
  }

  const contentX = sidebarWidth + 24;
  const contentWidth = stage.width - contentX - 24;

  if (template === 'auth') {
    const cardWidth = Math.min(420, stage.width - 48);
    const card = frame((stage.width - cardWidth) / 2, 140, cardWidth, 320, {
      name: '登录卡片',
      layout: 'column',
      style: {
        ...DEFAULT_UI_STYLE,
        background: '#fffaf1',
        radius: 18,
        padding: 28,
        gap: 14,
      },
    });
    list.push(card);
    list.push(
      createUiElement('text', {
        parentId: card.id,
        x: 0,
        y: 0,
        width: cardWidth - 56,
        height: 30,
        text: '登录',
        style: { ...DEFAULT_UI_STYLE, background: 'transparent', borderWidth: 0, fontSize: 22, fontWeight: 700 },
      }),
      createUiElement('input', {
        parentId: card.id,
        x: 0,
        y: 0,
        width: cardWidth - 56,
        height: 40,
        text: '邮箱',
      }),
      createUiElement('input', {
        parentId: card.id,
        x: 0,
        y: 0,
        width: cardWidth - 56,
        height: 40,
        text: '密码',
      }),
      createUiElement('button', {
        parentId: card.id,
        x: 0,
        y: 0,
        width: cardWidth - 56,
        height: 42,
        text: '登录',
        style: { ...DEFAULT_UI_STYLE, background: '#cf755e', color: '#fffaf1', borderWidth: 0, radius: 12, fontWeight: 600 },
      }),
    );
    return list;
  }

  if (template === 'settings') {
    const panel = frame(contentX, top + 40, contentWidth, 300, {
      name: '设置面板',
      layout: 'column',
      style: { ...DEFAULT_UI_STYLE, background: '#fffaf1', radius: 14, padding: 20, gap: 14 },
    });
    list.push(panel);
    for (let index = 0; index < 4; index += 1) {
      list.push(
        createUiElement('text', {
          parentId: panel.id,
          x: 0,
          y: 0,
          width: contentWidth - 40,
          height: 30,
          text: `设置项 ${index + 1}`,
          style: { ...DEFAULT_UI_STYLE, background: 'transparent', borderWidth: 0, fontSize: 13 },
        }),
        createUiElement('toggle', {
          parentId: panel.id,
          x: 0,
          y: 0,
          width: 48,
          height: 26,
          style: { ...DEFAULT_UI_STYLE, background: index % 2 ? 'rgba(90, 66, 42, 0.2)' : '#cf755e', borderWidth: 0 },
        }),
      );
    }
    return list;
  }

  const columns = template === 'dashboard' ? 4 : template === 'list' ? 1 : 3;
  const cardWidth = (contentWidth - (columns - 1) * 14) / columns;
  for (let index = 0; index < columns; index += 1) {
    list.push(
      createUiElement('frame', {
        x: contentX + index * (cardWidth + 14),
        y: top + 20,
        width: cardWidth,
        height: template === 'list' ? 56 : 92,
        name: `卡片 ${index + 1}`,
        layout: 'column',
        style: { ...DEFAULT_UI_STYLE, background: '#fffaf1', radius: 12, padding: 14, gap: 8 },
      }),
    );
  }

  const panel = frame(contentX, top + 130, template === 'list' ? contentWidth : contentWidth * 0.62, 260, {
    name: template === 'list' ? '列表' : '图表',
    layout: 'column',
    style: { ...DEFAULT_UI_STYLE, background: '#fffaf1', radius: 14, padding: 16, gap: 10 },
  });
  list.push(panel);
  if (template === 'list') {
    for (let index = 0; index < 5; index += 1) {
      list.push(
        createUiElement('list', {
          parentId: panel.id,
          x: 0,
          y: 0,
          width: contentWidth - 32,
          height: 34,
          style: { ...DEFAULT_UI_STYLE, background: 'transparent', borderWidth: 0 },
        }),
      );
    }
  } else {
    list.push(
      createUiElement('chart', {
        parentId: panel.id,
        x: 0,
        y: 0,
        width: Math.max(120, panel.width - 32),
        height: 200,
        style: { ...DEFAULT_UI_STYLE, background: 'transparent', borderWidth: 0 },
      }),
    );
  }

  if (template === 'workspace' || template === 'dashboard') {
    list.push(
      createUiElement('frame', {
        x: contentX + contentWidth * 0.66,
        y: top + 130,
        width: contentWidth * 0.34,
        height: 260,
        name: '详情',
        layout: 'column',
        style: { ...DEFAULT_UI_STYLE, background: '#fffaf1', radius: 14, padding: 16, gap: 10 },
      }),
    );
  }

  return list;
}

/** 旧模板是否需要先转成元素树才能自由编辑。 */
export function isLegacyUi(data: UiData): boolean {
  return !Array.isArray(data.elements) || data.elements.length === 0;
}
