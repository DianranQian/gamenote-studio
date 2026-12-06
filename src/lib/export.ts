/* ------------------------------------------------------------------ */
/* 画布与节点导出                                                       */
/*                                                                     */
/* 本地优先：导出只是一次性的下载，不产生云端链接，也不改动项目文件。    */
/* PNG / SVG / PDF / Markdown / JSON / ZIP 全部在浏览器里生成，          */
/* 不引入额外依赖。                                                     */
/* ------------------------------------------------------------------ */

import type { Edge } from '@xyflow/react';
import type { AppNode } from '../types';
import { MINIMAP_COLORS } from '../node-catalog';
import { flattenLayers, ROLE_COLORS, roleForChar } from './level';
import { translate } from './i18n';
import {
  packText,
  renderPackMarkdown,
  type PackLanguage,
  type PackNodeDefinition,
} from './node-packs';
import { desktopSaveExport } from './desktop';
import {
  nodeBodyText,
  nodeDisplayName,
  nodeSourcePath,
  nodeTypeLabel,
} from './node-text';

/* ------------------------------------------------------------------ */
/* 文件名与下载                                                         */
/* ------------------------------------------------------------------ */

// 控制字符单独过滤，不写进正则（正则里的控制字符会被 lint 拦下）。
const ILLEGAL = /[\\/:*?"<>|]+/g;
function isControl(char: string): boolean {
  const code = char.codePointAt(0) ?? 0;
  return code < 0x20 || code === 0x7f;
}

/** 名字被截断时留下的标点很难看，统一收个尾。 */
const TRAILING_PUNCT = /[\s,，、;；:：\-—·.]+$/;

function trimName(name: string, limit: number): string {
  if (name.length <= limit) return name.replace(TRAILING_PUNCT, '');
  return name.slice(0, limit).replace(TRAILING_PUNCT, '');
}

export function sanitizeFileName(name: string, fallback = '画布'): string {
  const cleaned = (name || '')
    .split('')
    .filter((char) => !isControl(char))
    .join('')
    .replace(ILLEGAL, '-')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+/, '');
  const trimmed = trimName(cleaned, 60);
  return trimmed || fallback;
}

export function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // 立刻 revoke 会让部分浏览器拿不到内容，给一次事件循环的时间。
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadText(
  fileName: string,
  text: string,
  mime = 'text/plain;charset=utf-8',
): void {
  downloadBlob(fileName, new Blob([text], { type: mime }));
}

/**
 * 保存导出文件。
 *
 * 桌面端走原生保存对话框，并记住上次目录；Web 端退回浏览器下载。
 * 返回 false 表示用户在对话框里取消了，调用方不要提示“已导出”。
 */
export async function saveBlob(
  fileName: string,
  blob: Blob,
): Promise<boolean> {
  const result = await desktopSaveExport(fileName, blob);
  if (result) {
    if (result.error) throw new Error(result.error);
    return !result.canceled;
  }
  downloadBlob(fileName, blob);
  return true;
}

export async function saveText(
  fileName: string,
  text: string,
  mime = 'text/plain;charset=utf-8',
): Promise<boolean> {
  return saveBlob(fileName, new Blob([text], { type: mime }));
}

/* ------------------------------------------------------------------ */
/* 画布范围                                                             */
/* ------------------------------------------------------------------ */

export type Bounds = { x: number; y: number; width: number; height: number };

const FALLBACK_SIZE = { width: 240, height: 150 };

function nodeSize(node: AppNode): { width: number; height: number } {
  return {
    width: Number(node.style?.width) || node.measured?.width || FALLBACK_SIZE.width,
    height:
      Number(node.style?.height) || node.measured?.height || FALLBACK_SIZE.height,
  };
}

/** 节点的绝对坐标；分组里的节点要加上父级偏移。 */
function absolutePosition(
  node: AppNode,
  byId: Map<string, AppNode>,
): { x: number; y: number } {
  let x = node.position.x;
  let y = node.position.y;
  let parent = node.parentId ? byId.get(node.parentId) : undefined;
  let guard = 0;
  while (parent && guard < 12) {
    x += parent.position.x;
    y += parent.position.y;
    parent = parent.parentId ? byId.get(parent.parentId) : undefined;
    guard += 1;
  }
  return { x, y };
}

export type LayoutNode = {
  node: AppNode;
  x: number;
  y: number;
  width: number;
  height: number;
};

/** 把节点排成带绝对坐标的列表，供导出渲染使用。 */
export function layoutNodes(nodes: AppNode[]): LayoutNode[] {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  return nodes.map((node) => {
    const { x, y } = absolutePosition(node, byId);
    const size = nodeSize(node);
    return { node, x, y, width: size.width, height: size.height };
  });
}

export function boundsOf(layout: LayoutNode[], padding = 0): Bounds {
  if (!layout.length) {
    return { x: -padding, y: -padding, width: 640 + padding * 2, height: 360 + padding * 2 };
  }
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const item of layout) {
    minX = Math.min(minX, item.x);
    minY = Math.min(minY, item.y);
    maxX = Math.max(maxX, item.x + item.width);
    maxY = Math.max(maxY, item.y + item.height);
  }
  return {
    x: minX - padding,
    y: minY - padding,
    width: maxX - minX + padding * 2,
    height: maxY - minY + padding * 2,
  };
}

/* ------------------------------------------------------------------ */
/* SVG                                                                 */
/* ------------------------------------------------------------------ */

export type ExportPalette = {
  background: string;
  card: string;
  cardHead: string;
  line: string;
  ink: string;
  inkSoft: string;
  accent: string;
};

export const EXPORT_PALETTES: Record<'paper' | 'dark' | 'light', ExportPalette> = {
  paper: {
    background: '#f7efdf',
    card: '#fffaf0',
    cardHead: '#f5ebd9',
    line: '#d3b992',
    ink: '#4a3728',
    inkSoft: '#7b6450',
    accent: '#cf755e',
  },
  dark: {
    background: '#15161a',
    card: '#2a2c35',
    cardHead: '#383b46',
    line: '#5b5f6c',
    ink: '#e8e6e1',
    inkSoft: '#a8a6a1',
    accent: '#e08a72',
  },
  light: {
    background: '#f3f4f7',
    card: '#ffffff',
    cardHead: '#eef0f4',
    line: '#c8ccd4',
    ink: '#22242a',
    inkSoft: '#5d626c',
    accent: '#c96a55',
  },
};

function escapeXml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => {
    switch (char) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&apos;';
    }
  });
}

/** 粗略估算字符宽度：中日韩全角按 1em，其余按 0.55em。 */
function charWidth(char: string, fontSize: number): number {
  return /[\u1100-\u11ff\u2e80-\ua4cf\ua960-\ua97f\uac00-\ud7ff\uf900-\ufaff\ufe30-\ufe4f\uff00-\uffef]/.test(
    char,
  )
    ? fontSize
    : fontSize * 0.55;
}

function wrapText(text: string, maxWidth: number, fontSize: number): string[] {
  const lines: string[] = [];
  for (const rawLine of text.split('\n')) {
    if (!rawLine.trim()) {
      lines.push('');
      continue;
    }
    let current = '';
    let width = 0;
    for (const char of rawLine) {
      const next = charWidth(char, fontSize);
      if (width + next > maxWidth && current) {
        lines.push(current);
        current = char;
        width = next;
      } else {
        current += char;
        width += next;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

export type SvgOptions = {
  title: string;
  subtitle?: string;
  nodes: AppNode[];
  edges: Edge[];
  palette: ExportPalette;
  padding?: number;
  /** 节点 id → 图片 data URL；有值时图片 / 精灵卡片会把图嵌进 SVG。 */
  media?: Record<string, string>;
};

const HEAD_HEIGHT = 30;
const PAD = 12;

function nodeAccent(node: AppNode): string {
  return MINIMAP_COLORS[node.type ?? 'text'] ?? '#d3b992';
}

/** 2D 关卡的小地图：按角色配色铺一格一格，导出的图能看出关卡长什么样。 */
function renderLevelMap(
  node: AppNode,
  box: { x: number; y: number; width: number; height: number },
): string {
  const data = node.data as Record<string, unknown>;
  const layers = Array.isArray(data.layers) ? data.layers : null;
  const flat = layers
    ? flattenLayers(layers as Parameters<typeof flattenLayers>[0])
    : null;
  const rows = flat
    ? flat.rows
    : Array.isArray(data.rows)
      ? data.rows.filter((row): row is string => typeof row === 'string')
      : [];
  if (!rows.length || box.width < 12 || box.height < 12) return '';
  const legend = flat
    ? flat.legend
    : data.legend && typeof data.legend === 'object'
      ? (data.legend as Record<string, string>)
      : {};
  const cols = Math.max(...rows.map((row) => row.length), 1);
  const cell = Math.min(box.width / cols, box.height / rows.length);
  const parts: string[] = [];
  rows.forEach((row, rowIndex) => {
    for (let col = 0; col < row.length; col += 1) {
      const char = row[col];
      if (!char || char === ' ') continue;
      const role = roleForChar(char, legend);
      const color = ROLE_COLORS[role];
      if (!color) continue;
      parts.push(
        `<rect x="${(box.x + col * cell).toFixed(2)}" y="${(box.y + rowIndex * cell).toFixed(2)}" width="${cell.toFixed(2)}" height="${cell.toFixed(2)}" fill="${color}"/>`,
      );
    }
  });
  if (!parts.length) return '';
  return `<g shape-rendering="crispEdges">${parts.join('')}</g>`;
}

/**
 * 精灵图集里裁出当前动作的第一帧。
 *
 * 用嵌套 `<svg>` 的 viewBox 以「格」为单位框住一格：图集本身按
 * columns × rows 格铺开，viewBox 只露出其中一格，等比缩放交给外层。
 */
function spriteThumb(
  node: AppNode,
  box: { x: number; y: number; width: number; height: number },
  href: string,
): string {
  const data = node.data as Record<string, unknown>;
  const columns = Math.max(1, Math.round(Number(data.columns) || 1));
  const frames = Math.max(columns, Math.round(Number(data.frames) || columns));
  const rows = Math.max(1, Math.ceil(frames / columns));
  const clips = Array.isArray(data.clips) ? data.clips : [];
  const activeId = typeof data.activeClipId === 'string' ? data.activeClipId : '';
  const found =
    clips.find(
      (item) =>
        item &&
        typeof item === 'object' &&
        (item as Record<string, unknown>).id === activeId,
    ) ?? clips[0];
  const clip =
    found && typeof found === 'object'
      ? (found as Record<string, unknown>)
      : null;
  const row = Math.min(
    rows - 1,
    Math.max(0, Math.round(Number(clip?.row) || 0)),
  );
  const from = Math.max(0, Math.round(Number(clip?.from) || 0));
  const col = from % columns;
  const side = Math.min(box.width, box.height);
  if (side < 8) return '';
  const x = box.x + (box.width - side) / 2;
  const y = box.y + (box.height - side) / 2;
  return [
    `<svg x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${side.toFixed(2)}" height="${side.toFixed(2)}" viewBox="${col} ${row} 1 1" preserveAspectRatio="xMidYMid meet">`,
    `<image href="${escapeXml(href)}" x="0" y="0" width="${columns}" height="${rows}" preserveAspectRatio="none"/>`,
    '</svg>',
  ].join('');
}

function renderNode(
  item: LayoutNode,
  palette: ExportPalette,
  media?: Record<string, string>,
): string {
  const { node, x, y, width, height } = item;
  const type = node.type ?? 'text';
  const accent = nodeAccent(node);
  const name = nodeDisplayName(node);
  const parts: string[] = [];

  if (type === 'heading') {
    const text = nodeBodyText(node) || name;
    const fontSize = Math.max(18, Math.min(42, height * 0.42));
    const lines = wrapText(text, width - 32, fontSize);
    const boxHeight = Math.min(height, lines.length * fontSize * 1.3 + 20);
    parts.push(
      `<g transform="translate(${x} ${y})">`,
      `<rect width="${width}" height="${boxHeight}" rx="12" fill="${palette.cardHead}" fill-opacity="0.92" stroke="${palette.line}"/>`,
    );
    lines.slice(0, 4).forEach((line, index) => {
      parts.push(
        `<text x="${width / 2}" y="${20 + fontSize + index * fontSize * 1.28}" text-anchor="middle" font-size="${fontSize}" font-weight="600" fill="${palette.ink}">${escapeXml(line)}</text>`,
      );
    });
    parts.push('</g>');
    return parts.join('');
  }

  if (type === 'group') {
    parts.push(
      `<g transform="translate(${x} ${y})">`,
      `<rect width="${width}" height="${height}" rx="16" fill="${palette.card}" fill-opacity="0.35" stroke="${palette.line}" stroke-dasharray="6 5"/>`,
      `<text x="14" y="26" font-size="13" fill="${palette.inkSoft}">${escapeXml(name)}</text>`,
      '</g>',
    );
    return parts.join('');
  }

  const headHeight = Math.min(HEAD_HEIGHT, height);
  const bodyTop = headHeight + 12;
  const fontSize = 12.5;
  const lineHeight = fontSize * 1.55;
  const body = nodeBodyText(node);
  const lines = wrapText(body, width - PAD * 2, fontSize).slice(
    0,
    Math.max(0, Math.floor((height - bodyTop - PAD) / lineHeight)),
  );
  const source = nodeSourcePath(node);

  parts.push(
    `<g transform="translate(${x} ${y})">`,
    `<rect width="${width}" height="${height}" rx="14" fill="${palette.card}" stroke="${palette.line}"/>`,
    `<path d="M0 14 A14 14 0 0 1 14 0 H${width - 14} A14 14 0 0 1 ${width} 14 V${headHeight} H0 Z" fill="${palette.cardHead}"/>`,
    `<rect x="0" y="${headHeight - 1}" width="${width}" height="1" fill="${palette.line}" fill-opacity="0.6"/>`,
    `<circle cx="16" cy="${headHeight / 2}" r="4" fill="${accent}"/>`,
    `<text x="27" y="${headHeight / 2 + 4}" font-size="12" fill="${palette.inkSoft}">${escapeXml(
      name.length > 24 ? `${name.slice(0, 23)}…` : name,
    )}</text>`,
    `<text x="${width - 12}" y="${headHeight / 2 + 4}" text-anchor="end" font-size="10" fill="${palette.inkSoft}" fill-opacity="0.75">${escapeXml(
      nodeTypeLabel(node),
    )}</text>`,
  );

  // 图片 / 精灵：把真实图像嵌进卡片，否则导出的图里只剩一个空框。
  const image = media?.[node.id];
  const bottomReserve = source ? 26 : PAD;
  if (image && (type === 'image' || type === 'sprite2d')) {
    // 精灵卡片上还有「4 列 · 4 帧」这类摘要，图像只占摘要以上的空间。
    const overlay = Math.min(lines.length, 2) * lineHeight;
    const boxTop = bodyTop - 4;
    const boxHeight = Math.max(0, height - boxTop - bottomReserve - overlay);
    if (boxHeight > 16) {
      const clipId = `clip-${escapeXml(node.id).replace(/[^\w-]/g, '')}`;
      parts.push(
        `<clipPath id="${clipId}"><rect x="${PAD}" y="${boxTop}" width="${width - PAD * 2}" height="${boxHeight}" rx="8"/></clipPath>`,
      );
      if (type === 'sprite2d') {
        // 图集只画当前动作的第一帧，和画布上的观感接近。
        const sheet = spriteThumb(node, {
          x: PAD,
          y: boxTop,
          width: width - PAD * 2,
          height: boxHeight,
        }, image);
        if (sheet) parts.push(sheet);
      } else {
        parts.push(
          `<image href="${escapeXml(image)}" x="${PAD}" y="${boxTop}" width="${width - PAD * 2}" height="${boxHeight}" preserveAspectRatio="xMidYMid meet" clip-path="url(#${clipId})"/>`,
        );
      }
    }
  }

  if (type === 'level2d' && !image) {
    // 地图占上方，下面留两行给尺寸和角色说明。
    const summary = Math.min(lines.length, 2) * lineHeight;
    parts.push(
      renderLevelMap(node, {
        x: PAD,
        y: bodyTop - 2,
        width: width - PAD * 2,
        height: Math.max(0, height - bodyTop - bottomReserve - summary + 6),
      }),
    );
  }

  // 有图 / 有地图时正文让位，摘要压到卡片底部。
  const visual =
    (Boolean(image) && (type === 'image' || type === 'sprite2d')) ||
    type === 'level2d';
  const shown = visual ? lines.slice(0, 2) : lines;
  const textTop = visual
    ? height - bottomReserve - (shown.length - 1) * lineHeight - 4
    : bodyTop;
  shown.forEach((line, index) => {
    // 空行只是排版留白，不写进 SVG，省体积也少一堆空元素。
    if (!line) return;
    parts.push(
      `<text x="${PAD}" y="${textTop + index * lineHeight}" font-size="${fontSize}" fill="${palette.ink}">${escapeXml(line)}</text>`,
    );
  });

  if (source) {
    parts.push(
      `<text x="${PAD}" y="${height - 8}" font-size="9.5" fill="${palette.inkSoft}" fill-opacity="0.7">${escapeXml(
        source.length > 42 ? `…${source.slice(-41)}` : source,
      )}</text>`,
    );
  }

  parts.push('</g>');
  return parts.join('');
}

function renderEdge(
  edge: Edge,
  byId: Map<string, LayoutNode>,
  palette: ExportPalette,
): string {
  const source = byId.get(edge.source);
  const target = byId.get(edge.target);
  if (!source || !target) return '';
  const sx = source.x + source.width / 2;
  const sy = source.y + source.height / 2;
  const tx = target.x + target.width / 2;
  const ty = target.y + target.height / 2;
  const dx = Math.max(40, Math.abs(tx - sx) * 0.4);
  const label = typeof edge.label === 'string' ? edge.label : '';
  const parts = [
    `<path d="M${sx} ${sy} C ${sx + dx} ${sy}, ${tx - dx} ${ty}, ${tx} ${ty}" fill="none" stroke="${palette.line}" stroke-width="2" marker-end="url(#arrow)"/>`,
  ];
  if (label) {
    parts.push(
      `<text x="${(sx + tx) / 2}" y="${(sy + ty) / 2 - 6}" text-anchor="middle" font-size="11" fill="${palette.inkSoft}">${escapeXml(label)}</text>`,
    );
  }
  return parts.join('');
}

/** 生成一张可独立打开的 SVG：连线、卡片、标题、来源都在里面。 */
export function buildCanvasSvg(options: SvgOptions): string {
  const { title, subtitle, nodes, edges, palette } = options;
  const layout = layoutNodes(nodes);
  const bounds = boundsOf(layout, options.padding ?? 48);
  const footerHeight = 34;
  const width = Math.max(320, Math.ceil(bounds.width));
  const height = Math.max(200, Math.ceil(bounds.height) + footerHeight);
  const byId = new Map(layout.map((item) => [item.node.id, item]));

  const body = [
    ...edges.map((edge) => renderEdge(edge, byId, palette)),
    ...layout.map((item) => renderNode(item, palette, options.media)),
  ].join('');

  // 页脚在根坐标系里，右边缘要按 SVG 宽度算，不能用 bounds.width。
  const footer = [
    `<text x="${width - 24}" y="${height - 12}" text-anchor="end" font-size="10.5" fill="${palette.inkSoft}">${escapeXml(
      [title, subtitle].filter(Boolean).join(' · '),
    )}</text>`,
  ].join('');

  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" font-family="'Noto Sans CJK SC','Noto Sans SC','PingFang SC','Microsoft YaHei',system-ui,sans-serif">`,
    `<defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0 L10 5 L0 10 z" fill="${palette.line}"/></marker></defs>`,
    `<rect width="${width}" height="${height}" fill="${palette.background}"/>`,
    `<g transform="translate(${-bounds.x} ${-bounds.y})">${body}</g>`,
    footer,
    `</svg>`,
  ].join('\n');
}

/**
 * SVG 转 data URL。
 *
 * 预览缩略图不用 blob URL：React 严格模式下 effect 会先跑一次清理，
 * blob 被提前 revoke 就变成裂图。data URL 没有生命周期，最省心。
 */
export function svgToDataUrl(svg: string): string {
  const bytes = new TextEncoder().encode(svg);
  let binary = '';
  const chunk = 0x8000;
  for (let index = 0; index < bytes.length; index += chunk) {
    binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
  }
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

/* ------------------------------------------------------------------ */
/* PNG / PDF                                                            */
/* ------------------------------------------------------------------ */

/** 把 SVG 交给浏览器栅格化；scale > 1 用于导出高清图。 */
export async function svgToPngBlob(svg: string, scale = 2): Promise<Blob> {
  const image = new Image();
  image.decoding = 'async';
  const url = URL.createObjectURL(
    new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }),
  );
  try {
    image.src = url;
    await image.decode();
    const width = Math.max(1, Math.round(image.naturalWidth || 1200));
    const height = Math.max(1, Math.round(image.naturalHeight || 800));
    // 限制总像素，避免超大画布把内存打满。
    const maxPixels = 40_000_000;
    const safeScale = Math.min(
      scale,
      Math.sqrt(maxPixels / (width * height)),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width * safeScale));
    canvas.height = Math.max(1, Math.round(height * safeScale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('无法创建导出画布');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('PNG 生成失败'))),
        'image/png',
      );
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 明确用 ArrayBuffer 支撑，BlobPart 只接受这种。 */
type Bytes = Uint8Array<ArrayBuffer>;

function latin1(text: string): Bytes {
  const bytes = new Uint8Array(text.length);
  for (let index = 0; index < text.length; index += 1) {
    bytes[index] = text.charCodeAt(index) & 0xff;
  }
  return bytes;
}

function base64ToBytes(base64: string): Bytes {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

/**
 * 单页 PDF：整张画布作为一张 JPEG 铺满页面。
 *
 * 手写 PDF 是为了不引入 pdf-lib 之类的依赖；结构足够小，
 * 用 DCTDecode 直接内嵌 JPEG，任何阅读器都能打开。
 */
/** A4 宽度：单页长图超过它就没法打印，按比例缩回去。 */
const PDF_MAX_WIDTH_PT = 595;

export function jpegToPdf(jpeg: Bytes, width: number, height: number): Blob {
  const pxToPt = 0.75; // 96dpi → 72dpi
  const rawWidth = Math.max(1, width * pxToPt);
  const rawHeight = Math.max(1, height * pxToPt);
  const shrink = rawWidth > PDF_MAX_WIDTH_PT ? PDF_MAX_WIDTH_PT / rawWidth : 1;
  const pageWidth = rawWidth * shrink;
  const pageHeight = rawHeight * shrink;
  const fmt = (value: number) => value.toFixed(2);

  const chunks: Bytes[] = [];
  let total = 0;
  const offsets: number[] = [];
  const push = (part: string | Bytes) => {
    const bytes = typeof part === 'string' ? latin1(part) : part;
    chunks.push(bytes);
    total += bytes.length;
  };
  const object = (id: number, head: string, stream?: Bytes) => {
    offsets[id] = total;
    if (stream) {
      push(`${id} 0 obj\n${head}\nstream\n`);
      push(stream);
      push('\nendstream\nendobj\n');
    } else {
      push(`${id} 0 obj\n${head}\nendobj\n`);
    }
  };

  push('%PDF-1.4\n%\u00e2\u00e3\u00cf\u00d3\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, '<< /Type /Pages /Kids [3 0 R] /Count 1 >>');
  object(
    3,
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(pageWidth)} ${fmt(
      pageHeight,
    )}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
  );
  object(
    4,
    `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpeg.length} >>`,
    jpeg,
  );
  const content = `q\n${fmt(pageWidth)} 0 0 ${fmt(pageHeight)} 0 0 cm\n/Im0 Do\nQ\n`;
  object(5, `<< /Length ${content.length} >>`, latin1(content));

  const xrefOffset = total;
  const count = 6;
  let xref = `xref\n0 ${count}\n0000000000 65535 f \n`;
  for (let id = 1; id < count; id += 1) {
    xref += `${String(offsets[id] ?? 0).padStart(10, '0')} 00000 n \n`;
  }
  push(xref);
  push(
    `trailer\n<< /Size ${count} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  );

  const merged: Bytes = new Uint8Array(total);
  let cursor = 0;
  for (const chunk of chunks) {
    merged.set(chunk, cursor);
    cursor += chunk.length;
  }
  return new Blob([merged], { type: 'application/pdf' });
}

/** SVG → JPEG → PDF。JPEG 比 PNG 小得多，PDF 里也更好内嵌。 */
export async function svgToPdfBlob(svg: string): Promise<Blob> {
  const png = await svgToPngBlob(svg, 2);
  const bitmap = await createImageBitmap(png);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('无法创建导出画布');
  // PDF 没有透明通道，先铺一层白底，避免深色主题导出成黑块。
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0);
  bitmap.close();
  const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  return jpegToPdf(base64ToBytes(base64), canvas.width, canvas.height);
}

/* ------------------------------------------------------------------ */
/* Markdown / JSON                                                      */
/* ------------------------------------------------------------------ */

function edgeLabelOf(edge: Edge, byId: Map<string, AppNode>): string {
  const source = byId.get(edge.source);
  const target = byId.get(edge.target);
  const from = source ? nodeDisplayName(source) : edge.source;
  const to = target ? nodeDisplayName(target) : edge.target;
  const label = typeof edge.label === 'string' && edge.label.trim();
  return label ? `${from} → ${to}（${label}）` : `${from} → ${to}`;
}

/** 一张画布的 Markdown：标题、节点正文、连线关系、来源说明。 */
export function buildCanvasMarkdown(
  title: string,
  nodes: AppNode[],
  edges: Edge[],
  meta?: { project?: string; canvasPath?: string },
): string {
  const byId = new Map(nodes.map((node) => [node.id, node]));
  const lines: string[] = [`# ${title}`, ''];

  if (meta?.project) lines.push(`- 项目：${meta.project}`);
  if (meta?.canvasPath) lines.push(`- 画布：${meta.canvasPath}`);
  lines.push(`- 节点：${nodes.length}`);
  if (edges.length) lines.push(`- 连线：${edges.length}`);
  lines.push('');

  for (const node of nodes) {
    lines.push(`## ${nodeDisplayName(node)}`);
    lines.push('');
    const facts = [`类型：${nodeTypeLabel(node)}`];
    const source = nodeSourcePath(node);
    if (source) facts.push(`来源：\`${source}\``);
    lines.push(facts.join(' · '));
    lines.push('');
    const body = nodeBodyText(node);
    if (body) {
      lines.push(body);
      lines.push('');
    }
  }

  if (edges.length) {
    lines.push(`## ${translate('连线关系')}`);
    lines.push('');
    for (const edge of edges) lines.push(`- ${edgeLabelOf(edge, byId)}`);
    lines.push('');
  }

  return `${lines.join('\n').trimEnd()}\n`;
}

/** 单个节点的 Markdown 文件。 */
export function buildNodeMarkdown(node: AppNode): string {
  const lines = [`# ${nodeDisplayName(node)}`, ''];
  lines.push(`类型：${nodeTypeLabel(node)}`);
  const source = nodeSourcePath(node);
  if (source) lines.push(`来源：\`${source}\``);
  lines.push('');
  const body = nodeBodyText(node);
  if (body) lines.push(body, '');
  return `${lines.join('\n').trimEnd()}\n`;
}

/** 批量导出用的文件名：序号 + 名称，避免同名覆盖。 */
export function nodeFileBase(node: AppNode, index: number): string {
  const order = String(index + 1).padStart(2, '0');
  return `${order}-${sanitizeFileName(nodeDisplayName(node), node.type ?? 'node')}`;
}

/* ------------------------------------------------------------------ */
/* 单节点原生格式                                                       */
/* ------------------------------------------------------------------ */

export type NodeExport = {
  /** 不带序号的基名，调用方自己补前缀。 */
  base: string;
  ext: string;
  text: string;
  mime: string;
};

function bag(node: AppNode): Record<string, unknown> {
  return node.data as Record<string, unknown>;
}

function stringsOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === 'string');
}

/**
 * 导出 JSON 前清掉内嵌的 base64。
 *
 * 媒体节点的 `src` 在运行时是 data URL，直接写出去会把整个 GLB / 视频
 * 再塞进导出文件，既违反「不内嵌 base64」，也让文件大到不可用。
 * 这里只保留 `ref.path`，和项目文件夹里的真实文件对应。
 */
function withoutInlineMedia(data: Record<string, unknown>): Record<string, unknown> {
  const clone: Record<string, unknown> = { ...data };
  const src = clone.src;
  if (typeof src === 'string' && src.startsWith('data:')) {
    delete clone.src;
    const ref = clone.ref;
    if (ref && typeof ref === 'object') {
      const path = (ref as Record<string, unknown>).path;
      if (typeof path === 'string') clone.srcPath = path;
    }
  }
  return clone;
}

/**
 * 一个节点按它自己的原生格式导出。
 *
 * - 文本类 → `.md`（保留标题、类型、来源）
 * - 2D 关卡 → `.glevel.json`（和关卡编辑器导出的完全同构，能直接导入）
 * - 3D 关卡 → `.g3d.json`（同上）
 * - 其他结构化节点 → `.json`（完整 data，可被再次读取）
 * - 媒体 / 画布 / 分组 → `.md`，只写引用路径和说明
 */
export type PackLookup = (
  packId: string,
  kind: string,
) => PackNodeDefinition | null;

export function buildNodeExport(
  node: AppNode,
  lookupPack?: PackLookup,
  lang: PackLanguage = 'zh',
): NodeExport {
  const data = bag(node);
  const base = sanitizeFileName(nodeDisplayName(node), node.type ?? 'node');
  const type = node.type ?? 'text';

  if (type === 'packnode') {
    const packId = typeof data.packId === 'string' ? data.packId : '';
    const kind = typeof data.kind === 'string' ? data.kind : '';
    const definition =
      packId && kind ? (lookupPack?.(packId, kind) ?? null) : null;
    const markdown = definition
      ? renderPackMarkdown(
          definition,
          nodeDisplayName(node),
          (data.fields && typeof data.fields === 'object'
            ? data.fields
            : {}) as Record<string, unknown>,
          lang,
        )
      : null;
    if (markdown) {
      return {
        base,
        ext: 'md',
        text: `${markdown.trimEnd()}\n`,
        mime: 'text/markdown;charset=utf-8',
      };
    }
    const payload = {
      format: 'gamenote/pack-node',
      version: 1,
      packId,
      kind,
      schemaVersion: data.schemaVersion,
      name: nodeDisplayName(node),
      fields: data.fields ?? {},
      definition: definition
        ? {
            name: packText(definition.name, lang),
            schemaVersion: definition.schemaVersion,
          }
        : undefined,
    };
    return {
      base,
      ext: 'json',
      text: `${JSON.stringify(payload, null, 2)}\n`,
      mime: 'application/json',
    };
  }

  if (type === 'level2d') {
    const layers = Array.isArray(data.layers) ? data.layers : null;
    const flat = layers
      ? flattenLayers(layers as Parameters<typeof flattenLayers>[0])
      : null;
    const rows = flat ? flat.rows : stringsOf(data.rows);
    const legend = flat
      ? flat.legend
      : data.legend && typeof data.legend === 'object'
        ? data.legend
        : {};
    const payload = {
      name: nodeDisplayName(node),
      width: rows[0]?.length ?? 0,
      height: rows.length,
      legend,
      rows,
      ...(layers ? { format: 'gamenote/level2d', version: 2, layers } : {}),
    };
    return {
      base,
      ext: 'glevel.json',
      text: `${JSON.stringify(payload, null, 2)}\n`,
      mime: 'application/json',
    };
  }

  if (type === 'level3d') {
    const objects = Array.isArray(data.scene) ? data.scene : [];
    const payload = {
      format: 'gamenote/level3d',
      version: 1,
      name: nodeDisplayName(node),
      objects,
    };
    return {
      base,
      ext: 'g3d.json',
      text: `${JSON.stringify(payload, null, 2)}\n`,
      mime: 'application/json',
    };
  }

  if (
    type === 'text' ||
    type === 'note' ||
    type === 'comment' ||
    type === 'markdown' ||
    type === 'heading'
  ) {
    return {
      base,
      ext: 'md',
      text: buildNodeMarkdown(node),
      mime: 'text/markdown;charset=utf-8',
    };
  }

  // 媒体 / 画布 / 分组没有可编辑正文，写一份说明比丢一堆二进制更实用。
  const hasBody = Boolean(nodeBodyText(node));
  if (!hasBody) {
    const lines = [`# ${nodeDisplayName(node)}`, ''];
    lines.push(`类型：${nodeTypeLabel(node)}`);
    const source = nodeSourcePath(node);
    if (source) {
      lines.push(`来源：\`${source}\``);
      lines.push('');
      lines.push(translate('这个节点引用项目里的文件，导出只记录路径，不拷贝文件本身。'));
    } else {
      lines.push('');
      lines.push(translate('这个节点没有可导出的正文。'));
    }
    return {
      base,
      ext: 'md',
      text: `${lines.join('\n').trimEnd()}\n`,
      mime: 'text/markdown;charset=utf-8',
    };
  }

  const payload = {
    format: 'gamenote/node',
    version: 1,
    type,
    name: nodeDisplayName(node),
    source: nodeSourcePath(node) || undefined,
    data: withoutInlineMedia(data),
  };
  return {
    base,
    ext: 'json',
    text: `${JSON.stringify(payload, null, 2)}\n`,
    mime: 'application/json',
  };
}

export type NodeManifestEntry = {
  file: string;
  id: string;
  type: string;
  name: string;
  source?: string;
};

/** 批量导出的清单：谁来自哪个文件，一眼能对上。 */
export function buildManifest(
  title: string,
  entries: NodeManifestEntry[],
  meta?: { project?: string; canvasPath?: string },
): string {
  const payload = {
    format: 'gamenote/manifest',
    version: 1,
    title,
    exportedAt: new Date().toISOString(),
    project: meta?.project,
    canvasPath: meta?.canvasPath,
    nodes: entries,
  };
  return `${JSON.stringify(payload, null, 2)}\n`;
}

/* ------------------------------------------------------------------ */
/* ZIP（仅存储，不压缩）                                                 */
/* ------------------------------------------------------------------ */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let index = 0; index < 256; index += 1) {
    let value = index;
    for (let bit = 0; bit < 8; bit += 1) {
      value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
    }
    table[index] = value >>> 0;
  }
  return table;
})();

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let index = 0; index < bytes.length; index += 1) {
    crc = CRC_TABLE[(crc ^ bytes[index]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export type ZipEntry = { path: string; text?: string; bytes?: Bytes };

function dosDateTime(date: Date): { time: number; day: number } {
  const time =
    ((date.getHours() & 0x1f) << 11) |
    ((date.getMinutes() & 0x3f) << 5) |
    ((date.getSeconds() >> 1) & 0x1f);
  const day =
    (((date.getFullYear() - 1980) & 0x7f) << 9) |
    (((date.getMonth() + 1) & 0x0f) << 5) |
    (date.getDate() & 0x1f);
  return { time, day };
}

/** 最小可用 ZIP：只存不压，够把导出的 Markdown / JSON 打包带走。 */
export function buildZip(entries: ZipEntry[]): Blob {
  const encoder = new TextEncoder();
  const { time, day } = dosDateTime(new Date());
  const parts: Bytes[] = [];
  const central: Bytes[] = [];
  let offset = 0;

  const write16 = (view: DataView, at: number, value: number) =>
    view.setUint16(at, value, true);
  const write32 = (view: DataView, at: number, value: number) =>
    view.setUint32(at, value, true);

  for (const entry of entries) {
    const data = entry.bytes ?? encoder.encode(entry.text ?? '');
    const nameBytes = encoder.encode(entry.path.replace(/\\/g, '/'));
    const crc = crc32(data);

    const local = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(local.buffer);
    write32(localView, 0, 0x04034b50);
    write16(localView, 4, 20);
    write16(localView, 6, 0x0800); // UTF-8 文件名
    write16(localView, 8, 0); // 存储，不压缩
    write16(localView, 10, time);
    write16(localView, 12, day);
    write32(localView, 14, crc);
    write32(localView, 18, data.length);
    write32(localView, 22, data.length);
    write16(localView, 26, nameBytes.length);
    write16(localView, 28, 0);
    local.set(nameBytes, 30);

    const header = new Uint8Array(46 + nameBytes.length);
    const headerView = new DataView(header.buffer);
    write32(headerView, 0, 0x02014b50);
    write16(headerView, 4, 20);
    write16(headerView, 6, 20);
    write16(headerView, 8, 0x0800);
    write16(headerView, 10, 0);
    write16(headerView, 12, time);
    write16(headerView, 14, day);
    write32(headerView, 16, crc);
    write32(headerView, 20, data.length);
    write32(headerView, 24, data.length);
    write16(headerView, 28, nameBytes.length);
    write16(headerView, 30, 0);
    write16(headerView, 32, 0);
    write16(headerView, 34, 0);
    write16(headerView, 36, 0);
    write32(headerView, 38, 0);
    write32(headerView, 42, offset);
    header.set(nameBytes, 46);

    parts.push(local, data);
    central.push(header);
    offset += local.length + data.length;
  }

  const centralSize = central.reduce((sum, part) => sum + part.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  write32(endView, 0, 0x06054b50);
  write16(endView, 8, entries.length);
  write16(endView, 10, entries.length);
  write32(endView, 12, centralSize);
  write32(endView, 16, offset);

  return new Blob([...parts, ...central, end], { type: 'application/zip' });
}
