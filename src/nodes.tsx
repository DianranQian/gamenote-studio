import {
  memo,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type CSSProperties,
} from 'react';
import {
  Handle,
  NodeResizer,
  Position,
  useReactFlow,
  type NodeProps,
  type NodeTypes,
} from '@xyflow/react';
import {
  Box,
  Boxes,
  CalendarClock,
  CalendarDays,
  Check,
  BookUser,
  CheckSquare,
  ChevronDown,
  Clapperboard,
  ChevronRight,
  Copy,
  ExternalLink,
  Film,
  FileText,
  Frame,
  Globe2,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LayoutTemplate,
  Maximize2,
  Music4,
  Paperclip,
  Pause,
  Pencil,
  PersonStanding,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  StickyNote,
  Type,
  X,
} from 'lucide-react';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type {
  AudioNode,
  CanvasNode,
  ChecklistNode,
  DeadlineNode,
  FileNode,
  CommentNode,
  GroupNode,
  HeadingNode,
  ImageNode,
  Level2DNode,
  Level3DNode,
  LinkNode,
  MarkdownNode,
  Model3DNode,
  NoteNode,
  PackNodeData,
  GlossaryNode,
  Sprite2DNode,
  StoryboardNode,
  TextNode,
  UiNode,
  VideoNode,
} from './types';
import { renderMarkdown } from './lib/markdown';
import { parseLevelText } from './lib/project';
import { DEFAULT_ROLE, LEVEL_MAP, ROLE_COLORS } from './lib/level';
import { buildSceneGroup } from './lib/scene3d';
import { readImageFile, readSpriteFile } from './lib/image';
import {
  spriteActiveClip,
  spriteFrameRect,
  spriteSheetRows,
} from './lib/sprite';
import { useCanvasNav } from './canvas-nav';
import { useEditor } from './editor-nav';
import { useMediaViewer } from './media-viewer-nav';
import { useUiEditor } from './ui-editor-nav';
import { UiWireframe } from './ui-wireframe';
import { useCanvasMeta } from './canvas-meta';
import { desktopOpenExternal } from './lib/desktop';
import { daysUntil, deadlineTone } from './lib/deadline';
import { readFrames } from './lib/storyboard';
import { readTerms } from './lib/glossary';
import {
  fileCategory,
  fileExtension,
  formatBytes,
  readLocalFile,
} from './lib/file-meta';
import { useProjectAsset } from './project-assets';
import { useInViewport, usePageVisible } from './lib/visibility';
import { disposeRenderer, disposeScene } from './lib/three-dispose';
import { loadDecodedImage, loadModelBytes } from './lib/media-cache';
import {
  DataTableNodeView,
  DiagramNodeView,
  DialogueNodeView,
  FlowNodeView,
  FormulaNodeView,
  SheetNodeView,
  SkillTreeNodeView,
  TimelineNodeView,
  WorldMapNodeView,
} from './game-nodes';
import { translate as t } from './lib/i18n';
import { useI18n } from './lib/i18n';
import { readMissingNodeMeta } from './lib/node-types';
import {
  packFieldDisplay,
  packNodeKey,
  packText,
} from './lib/node-packs';
import { useNodePacks } from './node-pack-store';
import { PackIcon } from './pack-icons';
import {
  formatTime,
  mediaKindOfFile,
  readBinaryFile,
} from './lib/media';

/* ------------------------------------------------------------------ */
/* 节点序号与折叠                                                        */
/* ------------------------------------------------------------------ */

function NodeMeta({ id }: { id: string }) {
  const meta = useCanvasMeta();
  if (!meta) return null;
  const number = meta.numberMap.get(id);
  const childCount = meta.childCounts.get(id) ?? 0;
  const collapsed = meta.collapsedIds.has(id);
  if (!meta.showIndex && childCount === 0) return null;

  return (
    <span className="node-meta">
      {meta.showIndex && number && (
        <span className="node-index" title={t('序号 {n}', { n: number })}>
          {number}
        </span>
      )}
      {childCount > 0 && (
        <button
          className={`node-collapse nodrag ${collapsed ? 'collapsed' : ''}`}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            meta.toggleCollapse(id);
          }}
          title={
            collapsed
              ? t('展开 {count} 个下级', { count: childCount })
              : t('折叠 {count} 个下级', { count: childCount })
          }
        >
          {collapsed ? <ChevronRight size={11} /> : <ChevronDown size={11} />}
        </button>
      )}
    </span>
  );
}

// 统一给所有节点加上序号和折叠按钮，避免每个节点各写一份。
function withNodeMeta(Component: ComponentType<NodeProps>) {
  return function NodeWithMeta(props: NodeProps) {
    return (
      <>
        <Component {...props} />
        <NodeMeta id={props.id} />
      </>
    );
  };
}

/* ------------------------------------------------------------------ */
/* 文本                                                                 */
/* ------------------------------------------------------------------ */

export const TextNodeView = memo(function TextNodeView({
  id,
  data,
  selected,
}: NodeProps<TextNode>) {
  const openEditor = useEditor();

  return (
    <div
      className={`node-card text-node ${selected ? 'is-selected' : ''}`}
    >
      <NodeResizer minWidth={220} minHeight={120} isVisible={selected} color="#cf755e" />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <Type size={14} />
        <span>{data.title || t('文本')}</span>
        <button
          className="node-action nodrag"
          onClick={() => openEditor(id)}
          title={t('打开文本编辑器')}
          aria-label={t('打开文本编辑器')}
        >
          <Pencil size={11} />
        </button>
      </div>
      <div
        className="node-read"
        onDoubleClick={(event) => {
          event.stopPropagation();
          openEditor(id);
        }}
        title={t('拖动移动 · 双击打开编辑器')}
      >
        <div className="node-read-title">{data.title || t('未命名文本')}</div>
        <div className="node-read-body">{data.body || t('双击编辑…')}</div>
      </div>
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 网址链接                                                             */
/* ------------------------------------------------------------------ */

export const LinkNodeView = memo(function LinkNodeView({
  id,
  data,
  selected,
}: NodeProps<LinkNode>) {
  const { updateNodeData } = useReactFlow();
  const [copied, setCopied] = useState(false);
  // 网址默认只读展示，双击才进入编辑，避免整张卡片都是输入框。
  const [editingUrl, setEditingUrl] = useState(false);
  const [urlDraft, setUrlDraft] = useState('');
  const rawUrl = typeof data.url === 'string' ? data.url : '';
  const normalized = (() => {
    const trimmed = rawUrl.trim();
    if (!trimmed) return '';
    return /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed)
      ? trimmed
      : `https://${trimmed}`;
  })();
  let domain = '';
  try {
    domain = normalized
      ? new URL(normalized).hostname.replace(/^www\./, '')
      : '';
  } catch {
    domain = '';
  }
  const open = () => {
    if (!normalized) return;
    void desktopOpenExternal(normalized).then((opened) => {
      if (!opened) window.open(normalized, '_blank', 'noopener');
    });
  };

  const copy = async () => {
    if (!normalized) return;
    try {
      await navigator.clipboard.writeText(normalized);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
    } catch {
      // 剪贴板不可用时仍可以从输入框手动复制。
    }
  };

  const commitUrl = () => {
    updateNodeData(id, { url: urlDraft });
    setEditingUrl(false);
  };

  return (
    <div
      className={`node-card link-node ${selected ? 'is-selected' : ''}`}
      onDoubleClick={(event) => {
        // 双击卡片直接打开；输入框和按钮上的双击留给编辑。
        const target = event.target as HTMLElement;
        if (target.closest('input, textarea, button, .link-url-text')) return;
        open();
      }}
      title={t('双击打开链接')}
    >
      <NodeResizer
        minWidth={240}
        minHeight={120}
        isVisible={selected}
        color="#7fa9b8"
      />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <Globe2 size={14} />
        <span>{t('网址链接')}</span>
        <button
          className="node-action nodrag"
          onClick={open}
          disabled={!normalized}
          title={t('打开链接')}
          aria-label={t('打开链接')}
        >
          <ExternalLink size={11} />
        </button>
      </div>
      <div className="link-body nodrag">
        <div className="link-domain">
          <span className="link-avatar">
            {(domain[0] ?? '?').toUpperCase()}
          </span>
          <div className="link-domain-copy">
            <input
              className="link-title-input"
              value={data.title ?? ''}
              placeholder={domain || t('网站标题')}
              onChange={(event) =>
                updateNodeData(id, { title: event.target.value })
              }
            />
            <span>{domain || t('粘贴网址')}</span>
          </div>
        </div>
        <div className="link-url-row">
          {editingUrl ? (
            <input
              className="link-url-input"
              autoFocus
              value={urlDraft}
              placeholder="https://…"
              onChange={(event) => setUrlDraft(event.target.value)}
              onBlur={commitUrl}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commitUrl();
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  setEditingUrl(false);
                }
              }}
            />
          ) : (
            <span
              className="link-url-text"
              title={rawUrl || t('双击编辑网址')}
              onDoubleClick={(event) => {
                event.stopPropagation();
                setUrlDraft(rawUrl);
                setEditingUrl(true);
              }}
            >
              {rawUrl || t('双击编辑网址')}
            </span>
          )}
          <button
            className="link-mini"
            onClick={() => void copy()}
            title={t('复制网址')}
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
        </div>
        {data.description && (
          <p className="link-desc">{data.description}</p>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 文件附件                                                             */
/* ------------------------------------------------------------------ */

export const FileNodeView = memo(function FileNodeView({
  id,
  data,
  selected,
}: NodeProps<FileNode>) {
  const { updateNodeData } = useReactFlow();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  // 音频 / 视频的临时地址只在这次打开期间有效，不写进画布。
  const [mediaUrl, setMediaUrl] = useState<string | null>(null);

  useEffect(
    () => () => {
      if (mediaUrl) URL.revokeObjectURL(mediaUrl);
    },
    [mediaUrl],
  );

  const ref = data.ref;
  const name = data.name || '';
  const extension = fileExtension(name);
  const category = fileCategory(data.mime, name);
  const size = formatBytes(data.size);
  const Icon =
    category === 'image'
      ? ImageIcon
      : category === 'audio'
        ? Music4
        : category === 'video'
          ? Film
          : category === 'doc'
            ? FileText
            : Paperclip;

  const applyFile = async (file: File) => {
    const meta = await readLocalFile(file);
    if (file.type.startsWith('audio/') || file.type.startsWith('video/')) {
      setMediaUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return URL.createObjectURL(file);
      });
    } else {
      setMediaUrl((old) => {
        if (old) URL.revokeObjectURL(old);
        return null;
      });
    }
    // 本地文件拿不到项目路径，ref 要清掉，免得指向别的文件。
    // preview 显式赋值：换成非图片时要把旧缩略图清掉。
    updateNodeData(id, { ...meta, preview: meta.preview, ref: undefined });
  };

  const pick = () => inputRef.current?.click();

  return (
    <div
      className={`node-card file-node ${selected ? 'is-selected' : ''} ${
        dragOver ? 'is-drop-target' : ''
      }`}
    >
      <NodeResizer
        minWidth={220}
        minHeight={110}
        isVisible={selected}
        color="#9aa7b8"
      />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <Paperclip size={14} />
        <span>{t('文件附件')}</span>
        {ref ? (
          <em className="node-head-hint">{t('项目文件')}</em>
        ) : name ? (
          <button
            className="node-action nodrag"
            onClick={pick}
            title={t('替换文件')}
            aria-label={t('替换文件')}
          >
            <RefreshCw size={11} />
          </button>
        ) : null}
      </div>
      <div
        className="file-body nodrag"
        onClick={(event) => {
          const target = event.target as HTMLElement;
          if (target.closest('input, button, audio, video, img')) return;
          if (!name) pick();
        }}
        onDragOver={(event) => {
          if ([...event.dataTransfer.items].some((item) => item.kind === 'file')) {
            event.preventDefault();
            setDragOver(true);
          }
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(event) => {
          const file = event.dataTransfer.files?.[0];
          if (!file) return; // 项目资源由画布统一处理
          event.preventDefault();
          event.stopPropagation();
          setDragOver(false);
          void applyFile(file);
        }}
      >
        {!name ? (
          <button type="button" className="file-empty" onClick={pick}>
            <Paperclip size={16} />
            {t('点击选择文件，或把文件拖到这里')}
          </button>
        ) : (
          <>
            <span className="file-badge">{extension || t('文件')}</span>
            <input
              className="file-name-input"
              value={name}
              onChange={(event) =>
                updateNodeData(id, { name: event.target.value })
              }
            />
            <button
              type="button"
              className="file-clear"
              title={t('清除文件')}
              onClick={() =>
                updateNodeData(id, {
                  name: '',
                  ref: undefined,
                  mime: undefined,
                  size: undefined,
                  preview: undefined,
                })
              }
            >
              <X size={11} />
            </button>
          </>
        )}

        {category === 'image' && data.preview && (
          <img
            className="file-preview"
            src={data.preview}
            alt={name}
            draggable={false}
          />
        )}
        {category === 'audio' && mediaUrl && (
          <audio className="file-media" controls src={mediaUrl} />
        )}
        {category === 'video' && mediaUrl && (
          <video className="file-media" controls src={mediaUrl} />
        )}
        {!data.preview && !mediaUrl && name && (
          <span className="file-kind">
            <Icon size={12} />
            {[extension, size].filter(Boolean).join(' · ')}
          </span>
        )}

        {ref?.path && (
          <span className="file-path" title={ref.path}>
            {ref.path}
          </span>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void applyFile(file);
        }}
      />
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 待办清单                                                             */
/* ------------------------------------------------------------------ */

/** 到期日已过且未完成时标红；日期比较放在组件外，渲染时不做时间运算。 */
function isOverdue(due: string | undefined, done: boolean): boolean {
  if (!due || done) return false;
  return due < new Date().toISOString().slice(0, 10);
}

export const ChecklistNodeView = memo(function ChecklistNodeView({
  id,
  data,
  selected,
}: NodeProps<ChecklistNode>) {
  const { updateNodeData } = useReactFlow();
  const items = Array.isArray(data.items) ? data.items : [];
  const done = items.filter((item) => item.done).length;
  const [dragging, setDragging] = useState<string | null>(null);
  const [dueEditing, setDueEditing] = useState<string | null>(null);

  const write = (next: typeof items) => updateNodeData(id, { items: next });

  const patch = (itemId: string, change: Partial<(typeof items)[number]>) =>
    write(
      items.map((item) => (item.id === itemId ? { ...item, ...change } : item)),
    );

  const toggle = (itemId: string) => {
    const item = items.find((entry) => entry.id === itemId);
    if (item) patch(itemId, { done: !item.done });
  };

  /** 优先级循环：普通 → 高 → 中 → 低 → 普通。 */
  const priorityLabel = (priority?: string) =>
    priority === 'high'
      ? t('高优先级')
      : priority === 'medium'
        ? t('中优先级')
        : priority === 'low'
          ? t('低优先级')
          : t('普通');
  const cyclePriority = (itemId: string) => {
    const order = [undefined, 'high', 'medium', 'low'] as const;
    const item = items.find((entry) => entry.id === itemId);
    const index = order.indexOf(item?.priority);
    patch(itemId, { priority: order[(index + 1) % order.length] });
  };

  const reorder = (sourceId: string | null, targetId: string) => {
    if (!sourceId || sourceId === targetId) return;
    const from = items.findIndex((item) => item.id === sourceId);
    const to = items.findIndex((item) => item.id === targetId);
    if (from < 0 || to < 0) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    write(next);
    setDragging(null);
  };

  return (
    <div className={`node-card checklist-node ${selected ? 'is-selected' : ''}`}>
      <NodeResizer
        minWidth={240}
        minHeight={160}
        isVisible={selected}
        color="#7d9d62"
      />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <CheckSquare size={14} />
        <span>{data.title || t('待办清单')}</span>
        <em className="node-head-hint">
          {done}/{items.length}
        </em>
      </div>
      <div className="checklist-body nodrag">
        {items.length === 0 && (
          <p className="checklist-empty">{t('还没有条目，点下面加一条。')}</p>
        )}
        {items.map((item, index) => {
          const depth = Math.min(item.depth ?? 0, 2);
          const overdue = isOverdue(item.due, item.done);
          return (
            <div
              key={item.id}
              className={`checklist-row ${item.done ? 'is-done' : ''} depth-${depth} ${
                dragging === item.id ? 'is-dragging' : ''
              }`}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                reorder(dragging, item.id);
              }}
            >
              <span
                className="checklist-grip"
                draggable
                title={t('拖动排序 · Alt + ↑↓ 也可以')}
                onDragStart={() => setDragging(item.id)}
                onDragEnd={() => setDragging(null)}
              >
                ⋮⋮
              </span>
              <input
                type="checkbox"
                checked={item.done}
                onChange={() => toggle(item.id)}
                aria-label={item.text || t('未命名条目')}
              />
              <input
                className="checklist-text-input"
                value={item.text}
                placeholder={t('未命名条目')}
                onChange={(event) => patch(item.id, { text: event.target.value })}
                onKeyDown={(event) => {
                  if (event.key === 'Tab') {
                    // Tab = 缩进成子任务，Shift+Tab 退回上一层。
                    event.preventDefault();
                    const next = Math.min(
                      2,
                      Math.max(0, depth + (event.shiftKey ? -1 : 1)),
                    );
                    patch(item.id, { depth: next || undefined });
                  } else if (event.altKey && event.key === 'ArrowUp' && index > 0) {
                    event.preventDefault();
                    reorder(item.id, items[index - 1].id);
                  } else if (
                    event.altKey &&
                    event.key === 'ArrowDown' &&
                    index < items.length - 1
                  ) {
                    event.preventDefault();
                    reorder(item.id, items[index + 1].id);
                  }
                }}
              />
              <button
                className={`checklist-priority ${
                  item.priority ? `is-${item.priority}` : ''
                }`}
                title={t('优先级：{value}', {
                  value: priorityLabel(item.priority),
                })}
                onClick={() => cyclePriority(item.id)}
              >
                ●
              </button>
              {dueEditing === item.id ? (
                <input
                  className="checklist-date"
                  type="date"
                  autoFocus
                  value={item.due ?? ''}
                  onChange={(event) => patch(item.id, { due: event.target.value })}
                  onBlur={() => setDueEditing(null)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') setDueEditing(null);
                  }}
                />
              ) : (
                <button
                  className={`checklist-due ${overdue ? 'is-overdue' : ''}`}
                  title={t('截止日期')}
                  onClick={() => setDueEditing(item.id)}
                >
                  {item.due ? item.due.slice(5) : <CalendarDays size={10} />}
                </button>
              )}
              <button
                className="checklist-remove nodrag"
                title={t('删除这条')}
                onClick={() => write(items.filter((entry) => entry.id !== item.id))}
              >
                <X size={11} />
              </button>
            </div>
          );
        })}
        <button
          className="checklist-add nodrag"
          onClick={() =>
            updateNodeData(id, {
              items: [
                ...items,
                {
                  id: `todo-${crypto.randomUUID()}`,
                  text: '',
                  done: false,
                },
              ],
            })
          }
        >
          <Plus size={12} />
          {t('加一条')}
        </button>
      </div>
      <div className="checklist-progress" aria-hidden>
        <span
          style={{
            width: items.length ? `${(done / items.length) * 100}%` : '0%',
          }}
        />
      </div>
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 日期倒计时                                                           */
/* ------------------------------------------------------------------ */

export const DeadlineNodeView = memo(function DeadlineNodeView({
  id,
  data,
  selected,
}: NodeProps<DeadlineNode>) {
  const { updateNodeData } = useReactFlow();
  const remaining = daysUntil(data.date ?? '');
  const tone = deadlineTone(remaining, Boolean(data.done));

  return (
    <div
      className={`node-card deadline-node tone-${tone} ${
        selected ? 'is-selected' : ''
      }`}
    >
      <NodeResizer
        minWidth={220}
        minHeight={120}
        isVisible={selected}
        color="#cf8b5e"
      />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <CalendarClock size={14} />
        <span>{t('日期倒计时')}</span>
        <button
          className="node-action nodrag"
          onClick={() => updateNodeData(id, { done: !data.done })}
          title={data.done ? t('取消完成') : t('标记完成')}
          aria-label={data.done ? t('已完成') : t('标记完成')}
        >
          <Check size={11} />
        </button>
      </div>
      <div className="deadline-body nodrag">
        <input
          className="deadline-title-input"
          value={data.title ?? ''}
          placeholder={t('里程碑名称')}
          onChange={(event) =>
            updateNodeData(id, { title: event.target.value })
          }
        />
        <div className="deadline-main">
          <strong>
            {remaining === null
              ? '—'
              : remaining === 0
                ? t('今天')
                : remaining > 0
                  ? t('还有 {count} 天', { count: remaining })
                  : t('已过期 {count} 天', { count: Math.abs(remaining) })}
          </strong>
          <input
            type="date"
            className="deadline-date-input"
            value={data.date ?? ''}
            onChange={(event) =>
              updateNodeData(id, { date: event.target.value })
            }
          />
        </div>
      </div>
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 便签                                                                 */
/* ------------------------------------------------------------------ */

export const NoteNodeView = memo(function NoteNodeView({
  id,
  data,
  selected,
}: NodeProps<NoteNode>) {
  const openEditor = useEditor();

  return (
    <div
      className={`node-card note-node ${selected ? 'is-selected' : ''}`}
      style={{ background: data.color }}
    >
      <NodeResizer minWidth={180} minHeight={120} isVisible={selected} color="#c99a4a" />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <StickyNote size={14} />
        <span>{t('便签')}</span>
        <button
          className="node-action nodrag"
          onClick={() => openEditor(id)}
          title={t('打开便签编辑器')}
          aria-label={t('打开便签编辑器')}
        >
          <Pencil size={11} />
        </button>
      </div>
      <div
        className="node-read note-read"
        onDoubleClick={(event) => {
          event.stopPropagation();
          openEditor(id);
        }}
        title={t('拖动移动 · 双击打开编辑器')}
      >
        <div className="note-read-text">{data.text || t('双击写点什么…')}</div>
      </div>
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 标题文字                                                             */
/*                                                                     */
/* 压在节点和图片上的分区标题：没有卡片边框，只有一块半透明底色。        */
/* 双击就地输入，Esc / 点空白结束；不弹编辑器。                         */
/* ------------------------------------------------------------------ */

const HEADING_FONT_SIZE: Record<'s' | 'm' | 'l' | 'xl', number> = {
  s: 15,
  m: 20,
  l: 28,
  xl: 40,
};

export const HeadingNodeView = memo(function HeadingNodeView({
  id,
  data,
  selected,
}: NodeProps<HeadingNode>) {
  const { updateNodeData } = useReactFlow();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data.text ?? '');
  const areaRef = useRef<HTMLTextAreaElement>(null);

  // 外部改了内容（重新读取源文件、撤销、AI 草稿）时同步草稿。
  useEffect(() => {
    if (!editing) setDraft(data.text ?? '');
  }, [data.text, editing]);

  const size = data.size ?? 'l';
  const align = data.align ?? 'left';
  const tone = data.tone ?? 'dark';
  const fontSize = HEADING_FONT_SIZE[size] ?? HEADING_FONT_SIZE.l;

  const startEditing = () => {
    setDraft(data.text ?? '');
    setEditing(true);
  };

  const commit = () => {
    setEditing(false);
    if (draft !== (data.text ?? '')) {
      updateNodeData(id, { ...data, text: draft });
    }
  };

  useEffect(() => {
    if (!editing) return;
    const area = areaRef.current;
    if (!area) return;
    area.focus();
    // 光标落在末尾，直接继续打字。
    area.setSelectionRange(area.value.length, area.value.length);
  }, [editing]);

  return (
    <div
      className={`node-card heading-node is-${tone} align-${align} ${
        selected ? 'is-selected' : ''
      } ${editing ? 'is-editing' : ''}`}
      style={{ fontSize }}
      onDoubleClick={(event) => {
        // 标题文字整块都可以双击进入输入，也不会触发画布的缩放或新建便签。
        event.stopPropagation();
        if (!editing) startEditing();
      }}
    >
      <NodeResizer
        minWidth={140}
        minHeight={52}
        isVisible={selected}
        color="#8b8378"
      />
      <Handle type="target" position={Position.Left} className="port" />
      {editing ? (
        <textarea
          ref={areaRef}
          className="heading-input nodrag nowheel"
          value={draft}
          style={{ fontSize, textAlign: align }}
          placeholder={t('输入标题')}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Escape') {
              event.preventDefault();
              setDraft(data.text ?? '');
              setEditing(false);
            }
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              commit();
            }
          }}
        />
      ) : (
        <div
          className="heading-text"
          title={t('拖动移动 · 双击输入标题')}
        >
          {data.text || t('双击输入标题')}
        </div>
      )}
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 评论                                                                 */
/*                                                                     */
/* 对话气泡外观的文本节点：作者、时间、解决状态都在卡片顶部，           */
/* 双击气泡正文就地编辑，不抢标题节点的视觉层级。                       */
/* ------------------------------------------------------------------ */

export const CommentNodeView = memo(function CommentNodeView({
  id,
  data,
  selected,
}: NodeProps<CommentNode>) {
  const { updateNodeData } = useReactFlow();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(data.text ?? '');
  const areaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing) setDraft(data.text ?? '');
  }, [data.text, editing]);

  useEffect(() => {
    if (!editing) return;
    const area = areaRef.current;
    if (!area) return;
    area.focus();
    area.setSelectionRange(area.value.length, area.value.length);
  }, [editing]);

  const commit = () => {
    setEditing(false);
    if (draft !== (data.text ?? '')) {
      updateNodeData(id, {
        ...data,
        text: draft,
        createdAt: data.createdAt ?? new Date().toISOString(),
      });
    }
  };

  const accent = data.accent ?? '#7c9ec4';
  const author = data.author?.trim() || t('我');
  const stamp = data.createdAt
    ? new Date(data.createdAt).toLocaleDateString()
    : '';

  return (
    <div
      className={`node-card comment-node ${selected ? 'is-selected' : ''} ${
        data.resolved ? 'is-resolved' : ''
      }`}
      style={{ '--comment-accent': accent } as CSSProperties}
    >
      <NodeResizer
        minWidth={200}
        minHeight={110}
        isVisible={selected}
        color={accent}
      />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="comment-head">
        <span className="comment-avatar" aria-hidden>
          {author.slice(0, 1)}
        </span>
        <span className="comment-author">{author}</span>
        {stamp ? <span className="comment-time">{stamp}</span> : null}
        <button
          className="node-action nodrag comment-resolve"
          onClick={() => updateNodeData(id, { ...data, resolved: !data.resolved })}
          title={data.resolved ? t('重新打开评论') : t('标记为已解决')}
          aria-label={data.resolved ? t('重新打开评论') : t('标记为已解决')}
        >
          {data.resolved ? <RotateCcw size={11} /> : <Check size={11} />}
        </button>
      </div>
      {editing ? (
        <textarea
          ref={areaRef}
          className="comment-input nodrag nowheel"
          value={draft}
          placeholder={t('写点评论…')}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={commit}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Escape') {
              event.preventDefault();
              setDraft(data.text ?? '');
              setEditing(false);
            }
            if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
              event.preventDefault();
              commit();
            }
          }}
        />
      ) : (
        <div
          className="comment-body"
          onDoubleClick={(event) => {
            event.stopPropagation();
            setDraft(data.text ?? '');
            setEditing(true);
          }}
          title={t('拖动移动 · 双击编辑评论')}
        >
          {data.text || t('双击写评论…')}
        </div>
      )}
      <span className="comment-tail" aria-hidden />
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 图片                                                                 */
/* ------------------------------------------------------------------ */

export const ImageNodeView = memo(function ImageNodeView({
  id,
  data,
  selected,
}: NodeProps<ImageNode>) {
  const { updateNodeData } = useReactFlow();
  const openEditor = useEditor();
  const fileRef = useRef<HTMLInputElement>(null);

  const chooseFile = () => fileRef.current?.click();
  const editImage = () => openEditor(id);
  const clearImage = () =>
    updateNodeData(id, { ...data, src: '', alt: t('图片') });

  return (
    <div className={`node-card image-node ${selected ? 'is-selected' : ''}`}>
      <NodeResizer minWidth={160} minHeight={120} isVisible={selected} color="#cf755e" />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <ImageIcon size={14} />
        <span>{data.alt || t('图片')}</span>
        {data.src && (
          <button
            className="node-action nodrag"
            onClick={chooseFile}
            title={t('替换图片')}
            aria-label={t('替换图片')}
          >
            <RefreshCw size={11} />
          </button>
        )}
      </div>
      <div
        className="image-body"
        onDoubleClick={() => (data.src ? editImage() : chooseFile())}
      >
        {data.src ? (
          <>
            <img
              src={data.src}
              alt={data.alt}
              draggable={false}
              // 画布上可能有几十张图：异步解码 + 懒加载，滚到附近才真正取图。
              decoding="async"
              loading="lazy"
              title={t('双击编辑图片')}
            />
            <div className="image-actions">
              <button
                className="image-action nodrag"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={editImage}
              >
                {t('编辑图片')}
              </button>
              <button
                className="image-action nodrag"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={chooseFile}
              >
                {t('替换')}
              </button>
              <button
                className="image-action danger nodrag"
                onPointerDown={(event) => event.stopPropagation()}
                onClick={clearImage}
              >
                {t('移除')}
              </button>
            </div>
          </>
        ) : (
          <button className="image-empty nodrag" onClick={chooseFile}>
            <ImageIcon size={28} />
            <span>{t('选择本地图片')}</span>
            <small>{t('也可以把图片拖进来')}</small>
          </button>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          const { src, alt } = await readImageFile(file);
          updateNodeData(id, { ...data, src, alt });
        }}
      />
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});


/* ------------------------------------------------------------------ */
/* 2D 精灵动画                                                          */
/* ------------------------------------------------------------------ */

export const Sprite2DNodeView = memo(function Sprite2DNodeView({
  id,
  data,
  selected,
}: NodeProps<Sprite2DNode>) {
  const { updateNodeData } = useReactFlow();
  const openEditor = useEditor();
  const fileRef = useRef<HTMLInputElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const counterRef = useRef<HTMLSpanElement>(null);
  const frameRef = useRef(0);
  const startRef = useRef(0);
  const [playing, setPlaying] = useState(true);
  // 看不见就不画：几十个精灵同时在视口外跑 rAF 会一直占着主线程。
  const { ref: hostRef, visible } = useInViewport<HTMLDivElement>();
  const pageVisible = usePageVisible();
  const projectAsset = useProjectAsset(data.ref);
  const spriteSrc = projectAsset.src || data.src || '';

  const frameWidth = Math.max(1, Math.round(data.frameWidth || 32));
  const frameHeight = Math.max(1, Math.round(data.frameHeight || 32));
  const columns = Math.max(1, Math.round(data.columns || 4));
  const activeClip = spriteActiveClip(data);
  const frames = Math.max(1, Math.round(activeClip.count));
  const fps = Math.max(1, Math.min(60, Math.round(activeClip.fps)));
  const loop = activeClip.loop;

  const chooseFile = () => fileRef.current?.click();

  const applySpriteFile = async (file: File) => {
    const rows = spriteSheetRows(data, columns);
    const patch = await readSpriteFile(file, { ...data, rows });
    updateNodeData(id, {
      ...data,
      ...patch,
      ref: undefined,
      clips: data.clips,
      activeClipId: data.activeClipId,
      fps: data.fps || 8,
      loop: data.loop !== false,
    });
  };

  useEffect(() => {
    frameRef.current = 0;
    startRef.current = performance.now();
    if (counterRef.current) {
      counterRef.current.textContent = `1/${frames} · ${activeClip.name}`;
    }
  }, [activeClip.name, frames, spriteSrc]);

  useEffect(() => {
    if (playing) {
      startRef.current = performance.now() - (frameRef.current / fps) * 1000;
    }
  }, [playing, fps]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host || !spriteSrc) return;
    // 视口外或标签页在后台时，先画一帧当前帧，然后停下循环。
    const active = visible && pageVisible;

    let animation = 0;
    let lastIndex = -1;
    let image: HTMLImageElement | null = null;
    let cancelled = false;

    const paint = (now: number) => {
      if (!image || !image.complete || image.naturalWidth === 0) return;

      let index = 0;
      if (playing) {
        const elapsed = Math.max(0, now - startRef.current) / 1000;
        index = Math.floor(elapsed * fps);
        index = loop ? index % frames : Math.min(frames - 1, index);
      } else {
        index = Math.min(frames - 1, frameRef.current);
      }
      frameRef.current = index;
      if (index !== lastIndex && counterRef.current) {
        counterRef.current.textContent = `${index + 1}/${frames} · ${activeClip.name}`;
      }
      lastIndex = index;

      const context = canvas.getContext('2d');
      if (!context) return;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingEnabled = false;

      const rect = spriteFrameRect(
        activeClip,
        index,
        columns,
        frameWidth,
        frameHeight,
      );
      const scale = Math.min(
        canvas.width / frameWidth,
        canvas.height / frameHeight,
      );
      const drawWidth = frameWidth * scale;
      const drawHeight = frameHeight * scale;
      context.drawImage(
        image,
        rect.sx,
        rect.sy,
        rect.sw,
        rect.sh,
        Math.round((canvas.width - drawWidth) / 2),
        Math.round((canvas.height - drawHeight) / 2),
        Math.round(drawWidth),
        Math.round(drawHeight),
      );
    };

    const resize = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      // 改尺寸会清空画布，停止状态下要补画一帧，否则静帧也跟着消失。
      if (!active) paint(performance.now());
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    const draw = (now: number) => {
      animation = requestAnimationFrame(draw);
      paint(now);
    };

    if (active) {
      animation = requestAnimationFrame(draw);
    }

    // 同一张精灵图只解码一次：滚出视口再滚回来不用重新解析 PNG。
    void loadDecodedImage(spriteSrc).then((decoded) => {
      if (cancelled) return;
      image = decoded;
      // 解码完补一帧，暂停或视口外也看得见画面。
      paint(performance.now());
      if (active && !animation) animation = requestAnimationFrame(draw);
    });

    return () => {
      cancelled = true;
      cancelAnimationFrame(animation);
      animation = 0;
      observer.disconnect();
    };
  }, [
    activeClip,
    columns,
    fps,
    frameHeight,
    frameWidth,
    frames,
    loop,
    pageVisible,
    playing,
    spriteSrc,
    visible,
  ]);

  return (
    <div className={`node-card image-node sprite-node ${selected ? 'is-selected' : ''}`}>
      <NodeResizer minWidth={220} minHeight={180} isVisible={selected} color="#cf755e" />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <PersonStanding size={14} />
        <span>{data.name || data.label}</span>
        {spriteSrc && (
          <>
            <button
              className="node-action nodrag"
              onClick={() => openEditor(id)}
              title={t('打开精灵动画编辑器')}
              aria-label={t('打开精灵动画编辑器')}
            >
              <Maximize2 size={11} />
            </button>
            <button
              className="node-action nodrag"
              onClick={() => setPlaying((value) => !value)}
              title={playing ? t('暂停动画') : t('播放动画')}
              aria-label={playing ? t('暂停动画') : t('播放动画')}
            >
              {playing ? <Pause size={11} /> : <Play size={11} />}
            </button>
            <button
              className="node-action nodrag"
              onClick={chooseFile}
              title={t('替换精灵图')}
            >
              {t('换图')}
            </button>
          </>
        )}
      </div>
      <div
        ref={hostRef}
        className="sprite-body nodrag"
        onDoubleClick={spriteSrc ? () => openEditor(id) : chooseFile}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes('Files')) {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
          }
        }}
        onDrop={(event) => {
          const file = [...event.dataTransfer.files].find(
            (item) => mediaKindOfFile(item) === 'image',
          );
          if (!file) return;
          event.preventDefault();
          event.stopPropagation();
          void applySpriteFile(file);
        }}
        title={spriteSrc ? t('双击打开精灵动画编辑器') : t('拖入精灵图或点「选择精灵图」')}
      >
        {spriteSrc ? (
          <>
            <canvas ref={canvasRef} className="sprite-canvas" />
            <div className="sprite-overlay">
              <span ref={counterRef}>1/{frames} · {activeClip.name}</span>
              <span>{fps} FPS</span>
            </div>
          </>
        ) : (
          <button className="image-empty nodrag" onClick={chooseFile}>
            <PersonStanding size={28} />
            <span>{t('选择精灵图')}</span>
            <small>
              {projectAsset.loading
                ? t('正在读取项目图片…')
                : data.ref
                  ? t('找不到引用的项目图片')
                  : t('把整张帧图拖进来')}
            </small>
          </button>
        )}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void applySpriteFile(file);
        }}
      />
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 音频                                                                 */
/* ------------------------------------------------------------------ */

const WAVE_BARS = [
  14, 22, 30, 18, 34, 42, 26, 48, 38, 22, 32, 44, 28, 18, 36, 50, 40, 24, 30,
  42, 20, 34, 46, 28, 16, 24, 32, 20,
];

export const AudioNodeView = memo(function AudioNodeView({
  id,
  data,
  selected,
}: NodeProps<AudioNode>) {
  const { updateNodeData } = useReactFlow();
  const openEditor = useEditor();
  const audioRef = useRef<HTMLAudioElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [error, setError] = useState('');
  const { ref: hostRef, visible } = useInViewport<HTMLDivElement>();
  const pageVisible = usePageVisible();

  useEffect(() => {
    setPlaying(false);
    setCurrent(0);
    setDuration(0);
    setError('');
  }, [data.src]);

  // 节点滚出视口就停下，不然会一直有个看不见的音源在放。
  useEffect(() => {
    if (visible && pageVisible) return;
    audioRef.current?.pause();
  }, [pageVisible, visible]);

  const chooseFile = () => fileRef.current?.click();

  const clipStart = Math.max(0, data.trimStart ?? 0);
  const clipEnd =
    data.trimEnd && data.trimEnd > clipStart ? data.trimEnd : undefined;

  const toggle = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      if (audio.currentTime < clipStart || (clipEnd && audio.currentTime >= clipEnd)) {
        audio.currentTime = clipStart;
      }
      audio.volume = Math.min(1, Math.max(0, data.volume ?? 1));
      audio.playbackRate = Math.min(2, Math.max(0.25, data.rate ?? 1));
      try {
        await audio.play();
      } catch {
        setError(t('无法播放，请重新选择文件'));
      }
    } else {
      audio.pause();
    }
  };

  const progress = duration ? Math.min(current / duration, 1) : 0;
  const trimLeft = duration ? (clipStart / duration) * 100 : 0;
  const trimWidth =
    duration && clipEnd ? ((clipEnd - clipStart) / duration) * 100 : 100;

  return (
    <div
      ref={hostRef}
      className={`node-card audio-node ${selected ? 'is-selected' : ''}`}
      onDoubleClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if ((event.target as HTMLElement).closest('button')) return;
        if (data.src) openEditor(id);
      }}
      title={t('双击打开音频编辑器，剪辑片段')}
    >
      <NodeResizer minWidth={240} minHeight={130} isVisible={selected} color="#cf755e" />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <Music4 size={14} />
        <span>{data.name || t('音频')}</span>
        {data.src && (
          <>
            <button
              className="node-action nodrag"
              onClick={() => openEditor(id)}
              title={t('剪辑音频')}
            >
              {t('剪辑')}
            </button>
            <button className="node-action nodrag" onClick={chooseFile} title={t('替换音频')}>
              {t('替换')}
            </button>
          </>
        )}
      </div>
      {data.src ? (
        <div className="audio-body">
          <audio
            ref={audioRef}
            src={data.src}
            preload="metadata"
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => {
              const audio = audioRef.current;
              if (data.loop && audio) {
                audio.currentTime = clipStart;
                void audio.play();
                return;
              }
              setPlaying(false);
              if (audio) audio.currentTime = clipStart;
              setCurrent(clipStart);
            }}
            onTimeUpdate={(event) => {
              const audio = event.currentTarget;
              if (clipEnd && audio.currentTime >= clipEnd) {
                if (data.loop) {
                  audio.currentTime = clipStart;
                  void audio.play();
                } else {
                  audio.pause();
                  audio.currentTime = clipStart;
                  setCurrent(clipStart);
                  return;
                }
              }
              setCurrent(audio.currentTime);
            }}
            onLoadedMetadata={(event) => {
              const total = event.currentTarget.duration;
              setDuration(total);
              const audio = event.currentTarget;
              audio.volume = Math.min(1, Math.max(0, data.volume ?? 1));
              audio.playbackRate = Math.min(2, Math.max(0.25, data.rate ?? 1));
              if (clipStart > 0 && clipStart < total) {
                audio.currentTime = clipStart;
                setCurrent(clipStart);
              }
            }}
            onError={() => setError(t('音频格式无法读取'))}
          />
          <div className="audio-controls nodrag">
            <button
              className="audio-play"
              onClick={toggle}
              title={playing ? t('暂停') : t('播放')}
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <span className="audio-time">{formatTime(current)}</span>
            <input
              className="audio-seek"
              type="range"
              min={0}
              max={duration || 0}
              step={0.01}
              value={current}
              onChange={(event) => {
                const audio = audioRef.current;
                const value = Number(event.target.value);
                if (!audio) return;
                audio.currentTime = value;
                setCurrent(value);
              }}
            />
            <span className="audio-time">{formatTime(duration)}</span>
          </div>
          <div className="audio-wave audio-wave-range">
            <span
              className="audio-trim-range"
              style={{ left: `${trimLeft}%`, width: `${trimWidth}%` }}
            />
            {WAVE_BARS.map((height, index) => (
              <span
                key={index}
                className={
                  index / WAVE_BARS.length <= progress ? 'wave-bar active' : 'wave-bar'
                }
                style={{ height }}
              />
            ))}
          </div>
          {clipEnd && (
            <span className="audio-clip-note">
              {t('片段')} {formatTime(clipStart)} – {formatTime(clipEnd)}
              {data.loop ? ` · ${t('循环')}` : ''}
            </span>
          )}
          {error && <span className="media-error">{error}</span>}
        </div>
      ) : (
        <div className="audio-body">
          <button className="media-empty nodrag" onClick={chooseFile}>
            <Music4 size={24} />
            <span>{t('选择本地音频')}</span>
            <small>{t('也可以把音频拖进来')}</small>
          </button>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="audio/*"
        hidden
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          try {
            const binary = await readBinaryFile(file);
            updateNodeData(id, { ...data, src: binary.src, name: binary.name });
          } catch (nextError) {
            setError(nextError instanceof Error ? nextError.message : t('读取失败'));
          }
        }}
      />
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 视频                                                                 */
/* ------------------------------------------------------------------ */

export const VideoNodeView = memo(function VideoNodeView({
  id,
  data,
  selected,
}: NodeProps<VideoNode>) {
  const { updateNodeData } = useReactFlow();
  const openViewer = useMediaViewer();
  const openEditor = useEditor();
  const fileRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState('');
  const [playing, setPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const { ref: hostRef, visible } = useInViewport<HTMLDivElement>();
  const pageVisible = usePageVisible();

  // 滚出视口就停下：视频解码比节点渲染贵得多。
  useEffect(() => {
    if (visible && pageVisible) return;
    videoRef.current?.pause();
  }, [pageVisible, visible]);

  const chooseFile = () => fileRef.current?.click();

  const clipStart = Math.max(0, data.trimStart ?? 0);
  const clipEnd =
    data.trimEnd && data.trimEnd > clipStart ? data.trimEnd : undefined;

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      if (video.currentTime < clipStart || (clipEnd && video.currentTime >= clipEnd)) {
        video.currentTime = clipStart;
      }
      video.playbackRate = Math.min(2, Math.max(0.25, data.rate ?? 1));
      void video.play();
    } else video.pause();
  };

  const openPlayer = () => {
    if (!data.src) {
      chooseFile();
      return;
    }
    // 放大播放时先停掉画布里的那一份，避免两个声音叠在一起。
    videoRef.current?.pause();
    openViewer(id);
  };

  return (
    <div
      ref={hostRef}
      className={`node-card video-node ${selected ? 'is-selected' : ''}`}
      onDoubleClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if ((event.target as HTMLElement).closest('button')) return;
        openPlayer();
      }}
      title={t('双击用内置播放器放大播放')}
    >
      <NodeResizer minWidth={260} minHeight={180} isVisible={selected} color="#cf755e" />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <Film size={14} />
        <span>{data.name || t('视频')}</span>
        {data.src && (
          <>
            <button
              className="node-action nodrag"
              onClick={() => {
                videoRef.current?.pause();
                openEditor(id);
              }}
              title={t('剪辑视频')}
            >
              {t('剪辑')}
            </button>
            <button className="node-action nodrag" onClick={chooseFile} title={t('替换视频')}>
              {t('替换')}
            </button>
          </>
        )}
      </div>
      {data.src ? (
        <div className="video-body nowheel">
          <video
            ref={videoRef}
            className="nodrag"
            src={data.src}
            playsInline
            preload="metadata"
            onClick={togglePlay}
            onPlay={() => setPlaying(true)}
            onPause={() => setPlaying(false)}
            onEnded={() => {
              const video = videoRef.current;
              if (data.loop && video) {
                video.currentTime = clipStart;
                void video.play();
                return;
              }
              setPlaying(false);
              if (video) video.currentTime = clipStart;
              setCurrent(clipStart);
            }}
            onTimeUpdate={(event) => {
              const video = event.currentTarget;
              if (clipEnd && video.currentTime >= clipEnd) {
                if (data.loop) {
                  video.currentTime = clipStart;
                  void video.play();
                } else {
                  video.pause();
                  video.currentTime = clipStart;
                  setCurrent(clipStart);
                  return;
                }
              }
              setCurrent(video.currentTime);
            }}
            onLoadedMetadata={(event) => {
              const video = event.currentTarget;
              setDuration(video.duration);
              video.playbackRate = Math.min(2, Math.max(0.25, data.rate ?? 1));
              if (clipStart > 0 && clipStart < video.duration) {
                video.currentTime = clipStart;
                setCurrent(clipStart);
              }
            }}
            onDoubleClick={(event) => {
              event.preventDefault();
              event.stopPropagation();
              openPlayer();
            }}
            onError={() => setError(t('视频格式无法读取'))}
          />
          {!playing && (
            <button
              className="video-center nodrag"
              onClick={togglePlay}
              title={t('播放')}
            >
              <Play size={20} />
            </button>
          )}
          <div className="video-controls nodrag">
            <button
              className="video-mini-button"
              onClick={togglePlay}
              title={playing ? t('暂停') : t('播放')}
            >
              {playing ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <span className="video-time">
              {formatTime(current)} / {formatTime(duration)}
            </span>
            <input
              className="video-seek"
              type="range"
              min={0}
              max={duration || 0}
              step={0.1}
              value={Math.min(current, duration || 0)}
              onChange={(event) => {
                const next = Number(event.target.value);
                setCurrent(next);
                if (videoRef.current) videoRef.current.currentTime = next;
              }}
              onClick={(event) => event.stopPropagation()}
            />
            <button
              className="video-mini-button"
              onClick={openPlayer}
              title={t('在内置播放器中放大')}
            >
              <Maximize2 size={14} />
            </button>
          </div>
          <span className="media-open-hint">{t('双击放大')}</span>
          {error && <span className="media-error">{error}</span>}
        </div>
      ) : (
        <div className="video-body">
          <button className="media-empty nodrag" onClick={chooseFile}>
            <Film size={26} />
            <span>{t('选择本地视频')}</span>
            <small>{t('也可以把视频拖进来')}</small>
          </button>
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept="video/*"
        hidden
        onChange={async (event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (!file) return;
          try {
            const binary = await readBinaryFile(file);
            updateNodeData(id, { ...data, src: binary.src, name: binary.name });
          } catch (nextError) {
            setError(nextError instanceof Error ? nextError.message : t('读取失败'));
          }
        }}
      />
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* UI 布局                                                              */
/* ------------------------------------------------------------------ */

export const UiNodeView = memo(function UiNodeView({
  id,
  data,
  selected,
  draggable,
}: NodeProps<UiNode>) {
  const openEditor = useUiEditor();
  const open = () => openEditor(id);

  return (
    <div
      className={`node-card ui-node ${selected ? 'is-selected' : ''}`}
      onDoubleClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if ((event.target as HTMLElement).closest('button')) return;
        open();
      }}
      title={t('双击打开 UI 布局设计器')}
    >
      <NodeResizer
        minWidth={300}
        minHeight={220}
        isVisible={selected && draggable !== false}
        color="#cf755e"
      />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <LayoutDashboard size={14} />
        <span>{data.title || t('UI 布局')}</span>
        <span className="node-badge">
          {data.device === 'mobile' ? t('手机') : t('桌面')}
        </span>
        <button
          className="node-action nodrag"
          onClick={(event) => {
            event.stopPropagation();
            open();
          }}
          title={t('打开 UI 布局设计器')}
        >
          {t('设计')}
        </button>
      </div>
      <div className="ui-node-body">
        <UiWireframe data={data} />
      </div>
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 子画布                                                               */
/* ------------------------------------------------------------------ */

const MINI_BLOCKS = [
  { left: '8%', top: '12%', width: '28%', height: '24%', tone: 'honey' },
  { left: '40%', top: '12%', width: '20%', height: '24%', tone: 'leaf' },
  { left: '8%', top: '42%', width: '16%', height: '34%', tone: 'sky' },
  { left: '28%', top: '42%', width: '32%', height: '14%', tone: 'coral' },
  { left: '28%', top: '60%', width: '22%', height: '16%', tone: 'paper' },
  { left: '64%', top: '42%', width: '13%', height: '34%', tone: 'plum' },
];

export const CanvasNodeView = memo(function CanvasNodeView({
  data,
  selected,
}: NodeProps<CanvasNode>) {
  const openCanvas = useCanvasNav();
  const open = () => {
    if (data.ref) openCanvas(data.ref, data.label);
  };

  return (
    <div
      className={`node-card canvas-node ${selected ? 'is-selected' : ''}`}
      onDoubleClick={(event) => {
        event.stopPropagation();
        open();
      }}
      title={data.ref?.path ?? t('尚未关联画布文件')}
    >
      <NodeResizer minWidth={260} minHeight={180} isVisible={selected} color="#c9a077" />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <LayoutTemplate size={14} />
        <span>{data.label}</span>
        <span className="node-badge">{t('子画布')}</span>
      </div>
      <div className="canvas-body nodrag">
        <div className="canvas-mini">
          {MINI_BLOCKS.map((block, index) => (
            <span
              key={index}
              className={`mini-block tone-${block.tone}`}
              style={{
                left: block.left,
                top: block.top,
                width: block.width,
                height: block.height,
              }}
            />
          ))}
        </div>
        <div className="canvas-meta">
          <span className="canvas-path">
            {data.ref?.path ?? t('未关联项目文件')}
          </span>
          <small>
            {t('{nodes} 个节点 · {edges} 条连线', { nodes: data.nodeCount ?? 0, edges: data.edgeCount ?? 0 })}
          </small>
          <button
            className="node-action"
            onClick={(event) => {
              event.stopPropagation();
              open();
            }}
            disabled={!data.ref}
          >
            {t('打开画布')}
          </button>
        </div>
      </div>
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 分组                                                                 */
/* ------------------------------------------------------------------ */

export const GroupNodeView = memo(function GroupNodeView({
  id,
  data,
  selected,
}: NodeProps<GroupNode>) {
  const { updateNodeData } = useReactFlow();
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(data.label);

  const startRename = () => {
    setName(data.label);
    setRenaming(true);
  };

  const commit = () => {
    const next = name.trim();
    if (next && next !== data.label) updateNodeData(id, { label: next });
    else setName(data.label);
    setRenaming(false);
  };

  return (
    <div className={`node-card group-node ${selected ? 'is-selected' : ''}`}>
      <NodeResizer
        minWidth={180}
        minHeight={120}
        isVisible={selected}
        color="#b7a06e"
      />
      {/* 分组自己也可以对外连线；内部卡片则只在组内连接。 */}
      <Handle type="target" position={Position.Left} className="port group-port" />
      <div
        className="group-tag"
        onDoubleClick={startRename}
        title={t('拖动移动分组 · 双击重命名')}
      >
        <Frame size={14} />
        {renaming ? (
          <input
            className="group-tag-input nodrag"
            autoFocus
            value={name}
            onChange={(event) => setName(event.target.value)}
            onBlur={commit}
            onKeyDown={(event) => {
              event.stopPropagation();
              if (event.key === 'Enter') {
                event.preventDefault();
                commit();
              } else if (event.key === 'Escape') {
                event.preventDefault();
                setName(data.label);
                setRenaming(false);
              }
            }}
          />
        ) : (
          <span>{data.label}</span>
        )}
      </div>
      <div className="group-body" />
      <Handle type="source" position={Position.Right} className="port group-port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* Markdown                                                             */
/* ------------------------------------------------------------------ */

export const MarkdownNodeView = memo(function MarkdownNodeView({
  id,
  data,
  selected,
}: NodeProps<MarkdownNode>) {
  const openEditor = useEditor();

  return (
    <div className={`node-card md-node ${selected ? 'is-selected' : ''}`}>
      <NodeResizer minWidth={240} minHeight={140} isVisible={selected} color="#cf755e" />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <FileText size={14} />
        <span>Markdown</span>
        <button
          className="node-action nodrag"
          onClick={() => openEditor(id)}
          title={t('打开 Markdown 编辑器')}
        >
          {t('编辑')}
        </button>
      </div>
      <div
        className="md-preview nowheel"
        onDoubleClick={(event) => {
          event.stopPropagation();
          openEditor(id);
        }}
        title={t('拖动移动 · 双击打开编辑器')}
        dangerouslySetInnerHTML={{ __html: renderMarkdown(data.source) }}
      />
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 3D 预览                                                              */
/* ------------------------------------------------------------------ */

export const Model3DNodeView = memo(function Model3DNodeView({
  id,
  data,
  selected,
}: NodeProps<Model3DNode>) {
  const { updateNodeData } = useReactFlow();
  // 看不见就暂停渲染：3D 预览在视口外还在画是最费电的一种情况。
  const { ref: hostRef, visible } = useInViewport<HTMLDivElement>();
  const pageVisible = usePageVisible();
  const fileRef = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<'empty' | 'loading' | 'ready' | 'error'>(
    data.src ? 'loading' : 'empty',
  );
  const [error, setError] = useState('');

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let disposed = false;

    const scene = new THREE.Scene();

    const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearAlpha(0);
    renderer.domElement.className = 'model-canvas';
    host.appendChild(renderer.domElement);

    /* 小岛 ---------------------------------------------------------- */

    const stage = new THREE.Group();
    scene.add(stage);

    const subject = new THREE.Group();
    stage.add(subject);

    const buildDiorama = () => {
      const grassMaterial = new THREE.MeshStandardMaterial({
        color: 0x93b96a,
        roughness: 0.92,
        flatShading: true,
      });
      const dirtMaterial = new THREE.MeshStandardMaterial({
        color: 0xa97c52,
        roughness: 0.98,
        flatShading: true,
      });
      const trunkMaterial = new THREE.MeshStandardMaterial({
        color: 0x8a5a3b,
        roughness: 0.95,
        flatShading: true,
      });
      const leafMaterial = new THREE.MeshStandardMaterial({
        color: 0x6f9c55,
        roughness: 0.9,
        flatShading: true,
      });
      const leafLightMaterial = new THREE.MeshStandardMaterial({
        color: 0x88b266,
        roughness: 0.9,
        flatShading: true,
      });
      const creamMaterial = new THREE.MeshStandardMaterial({
        color: 0xf5e6c8,
        roughness: 0.85,
        flatShading: true,
      });
      const capMaterial = new THREE.MeshStandardMaterial({
        color: 0xd9695a,
        roughness: 0.8,
        flatShading: true,
      });
      const rockMaterial = new THREE.MeshStandardMaterial({
        color: 0xb9a68c,
        roughness: 1,
        flatShading: true,
      });

      const dirt = new THREE.Mesh(
        new THREE.CylinderGeometry(1.45, 0.95, 0.95, 12),
        dirtMaterial,
      );
      dirt.position.y = -0.62;
      subject.add(dirt);

      const grass = new THREE.Mesh(
        new THREE.CylinderGeometry(1.58, 1.45, 0.3, 12),
        grassMaterial,
      );
      grass.position.y = -0.02;
      subject.add(grass);

      const trunk = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.16, 0.9, 7),
        trunkMaterial,
      );
      trunk.position.set(0.15, 0.52, 0);
      subject.add(trunk);

      const foliageSpec = [
        { radius: 0.64, height: 0.92, y: 1.08, material: leafMaterial },
        { radius: 0.5, height: 0.76, y: 1.52, material: leafLightMaterial },
        { radius: 0.35, height: 0.6, y: 1.9, material: leafMaterial },
      ];
      for (const { radius, height, y, material } of foliageSpec) {
        const cone = new THREE.Mesh(
          new THREE.ConeGeometry(radius, height, 7),
          material,
        );
        cone.position.set(0.15, y, 0);
        subject.add(cone);
      }

      const stem = new THREE.Mesh(
        new THREE.CylinderGeometry(0.06, 0.085, 0.26, 6),
        creamMaterial,
      );
      stem.position.set(-0.86, 0.22, 0.48);
      subject.add(stem);

      const cap = new THREE.Mesh(
        new THREE.SphereGeometry(0.22, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2),
        capMaterial,
      );
      cap.scale.y = 0.72;
      cap.position.set(-0.86, 0.33, 0.48);
      subject.add(cap);

      for (const [x, z] of [
        [-0.04, 0.09],
        [0.07, -0.03],
        [-0.02, -0.12],
      ]) {
        const dot = new THREE.Mesh(
          new THREE.SphereGeometry(0.028, 6, 5),
          creamMaterial,
        );
        dot.position.set(-0.86 + x, 0.43, 0.48 + z);
        subject.add(dot);
      }

      const rock = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.18, 0),
        rockMaterial,
      );
      rock.position.set(0.96, 0.2, 0.55);
      subject.add(rock);
    };

    /* 投影 ---------------------------------------------------------- */

    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 128;
    shadowCanvas.height = 128;
    const shadowContext = shadowCanvas.getContext('2d');
    if (shadowContext) {
      const gradient = shadowContext.createRadialGradient(
        64,
        64,
        4,
        64,
        64,
        62,
      );
      gradient.addColorStop(0, 'rgba(90, 62, 38, 0.32)');
      gradient.addColorStop(1, 'rgba(90, 62, 38, 0)');
      shadowContext.fillStyle = gradient;
      shadowContext.fillRect(0, 0, 128, 128);
    }
    const shadowTexture = new THREE.CanvasTexture(shadowCanvas);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.8, 3.8),
      new THREE.MeshBasicMaterial({
        map: shadowTexture,
        transparent: true,
        depthWrite: false,
      }),
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = -1.12;
    scene.add(shadow);

    /* 灯光 ---------------------------------------------------------- */

    scene.add(new THREE.HemisphereLight(0xfff6e5, 0x8a6a4a, 1.2));
    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.3);
    keyLight.position.set(4, 6, 5);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xffd9a0, 0.8);
    fillLight.position.set(-5, 2, -3);
    scene.add(fillLight);
    const rimLight = new THREE.DirectionalLight(0xbfd8ff, 0.6);
    rimLight.position.set(-2, 3, -5);
    scene.add(rimLight);

    /* 取景：按节点实际比例把主体装进视口 ----------------------------- */

    const frameCamera = () => {
      subject.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(subject);
      if (bounds.isEmpty()) return;
      const sphere = bounds.getBoundingSphere(new THREE.Sphere());
      const targetPoint = sphere.center.clone();
      const radius = Math.max(sphere.radius, 0.6);
      const fov = THREE.MathUtils.degToRad(camera.fov);
      const fitHeight = radius / Math.sin(fov / 2);
      const fitWidth =
        radius /
        Math.sin(Math.atan(Math.tan(fov / 2) * Math.max(camera.aspect, 0.2)));
      const distance = Math.max(fitHeight, fitWidth) * 0.94;
      const direction = new THREE.Vector3(0.82, 0.55, 1).normalize();
      camera.position
        .copy(targetPoint)
        .add(direction.multiplyScalar(distance));
      camera.lookAt(targetPoint);
      camera.updateProjectionMatrix();
    };

    /* 载入内容 ------------------------------------------------------ */

    const load = async () => {
      if (!data.src) {
        buildDiorama();
        setStatus('empty');
        frameCamera();
        return;
      }

      setStatus('loading');
      setError('');
      try {
        const loader = new GLTFLoader();
        // 走缓存：视口外暂停后重新滚回来时不用再下载、再解码一遍。
        const bytes = await loadModelBytes(data.src);
        const gltf = await loader.parseAsync(bytes, '');
        if (disposed) return;

        const model = gltf.scene;
        model.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(model);
        const size = box.getSize(new THREE.Vector3());
        const maxDimension = Math.max(size.x, size.y, size.z) || 1;
        const scale = 2.6 / maxDimension;
        model.scale.setScalar(scale);
        model.updateMatrixWorld(true);
        box.setFromObject(model);
        const center = box.getCenter(new THREE.Vector3());
        model.position.sub(center);
        subject.add(model);
        setStatus('ready');
        frameCamera();
      } catch {
        if (disposed) return;
        buildDiorama();
        setStatus('error');
        setError(t('模型读取失败'));
        frameCamera();
      }
    };

    void load();

    /* 拖拽旋转 ------------------------------------------------------ */

    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onPointerDown = (event: PointerEvent) => {
      event.stopPropagation();
      dragging = true;
      lastX = event.clientX;
      lastY = event.clientY;
      try {
        renderer.domElement.setPointerCapture(event.pointerId);
      } catch {
        // 合成事件没有活跃指针，忽略。
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      stage.rotation.y += (event.clientX - lastX) * 0.01;
      stage.rotation.x = Math.max(
        -0.5,
        Math.min(0.5, stage.rotation.x + (event.clientY - lastY) * 0.006),
      );
      lastX = event.clientX;
      lastY = event.clientY;
    };
    const onPointerUp = () => {
      dragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    /* 尺寸 ---------------------------------------------------------- */

    const resize = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      frameCamera();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    /* 动画 ---------------------------------------------------------- */

    let frame = 0;
    let lastTime = performance.now();
    const animate = (now: number) => {
      frame = requestAnimationFrame(animate);
      const delta = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!dragging) stage.rotation.y += delta * 0.32;
      stage.position.y = Math.sin(now * 0.0009) * 0.035;
      renderer.render(scene, camera);
    };
    // 视口外只留最后一帧，不再跑循环。
    if (visible && pageVisible) {
      frame = requestAnimationFrame(animate);
    } else {
      renderer.render(scene, camera);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      disposeScene(scene);
      shadowTexture.dispose();
      disposeRenderer(renderer);
    };
  }, [data.src, hostRef, pageVisible, visible]);

  const applyModelFile = async (file: File) => {
    try {
      const binary = await readBinaryFile(file);
      updateNodeData(id, {
        ...data,
        label: file.name,
        name: file.name,
        src: binary.src,
      });
    } catch (nextError) {
      setError(
        nextError instanceof Error ? nextError.message : t('模型读取失败'),
      );
    }
  };

  return (
    <div className={`node-card model-node ${selected ? 'is-selected' : ''}`}>
      <NodeResizer minWidth={280} minHeight={220} isVisible={selected} color="#c9a077" />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <Box size={14} />
        <span>{data.name || data.label}</span>
        <button
          className="node-action nodrag"
          onClick={() => fileRef.current?.click()}
          title={data.src ? t('替换成另一个 GLB') : t('载入本地 GLB / glTF 模型')}
        >
          {data.src ? t('换模型') : t('载入 GLB')}
        </button>
      </div>
      <div
        ref={hostRef}
        className="model-host nodrag"
        onDoubleClick={(event) => {
          event.stopPropagation();
          fileRef.current?.click();
        }}
        title={t('拖动旋转 · 双击替换模型')}
        onDragOver={(event) => {
          if (event.dataTransfer.types.includes('Files')) {
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
          }
        }}
        onDrop={(event) => {
          const file = [...event.dataTransfer.files].find(
            (item) => mediaKindOfFile(item) === 'model',
          );
          if (!file) return;
          event.preventDefault();
          event.stopPropagation();
          void applyModelFile(file);
        }}
      >
        <span className={`model-tip ${status === 'error' ? 'is-error' : ''}`}>
          {status === 'loading'
            ? t('正在加载模型…')
            : status === 'error'
              ? error || t('模型读取失败 · 显示示例小岛')
              : status === 'ready'
                ? data.name || t('拖拽旋转 · 滚轮缩放画布')
                : t('拖入 .glb 或点「载入 GLB」')}
        </span>
      </div>
      <input
        ref={fileRef}
        type="file"
        accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void applyModelFile(file);
        }}
      />
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});


/* ------------------------------------------------------------------ */
/* 3D 关卡                                                              */
/* ------------------------------------------------------------------ */

export const Level3DNodeView = memo(function Level3DNodeView({
  id,
  data,
  selected,
}: NodeProps<Level3DNode>) {
  const openEditor = useEditor();
  // 看不见就不渲染：3D 关卡预览同样吃 GPU，视口外没必要一直画。
  const { ref: hostRef, visible } = useInViewport<HTMLDivElement>();
  const pageVisible = usePageVisible();
  const count = data.scene?.length ?? 0;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setClearAlpha(0);
    renderer.domElement.className = 'model-canvas';
    host.appendChild(renderer.domElement);

    const stage = new THREE.Group();
    scene.add(stage);
    const subject = new THREE.Group();
    stage.add(subject);
    if (data.scene?.length) subject.add(buildSceneGroup(data.scene));
    stage.rotation.y = 0.55;

    scene.add(new THREE.HemisphereLight(0xfff6e5, 0x8a6a4a, 1.15));
    const keyLight = new THREE.DirectionalLight(0xfff1d6, 2.1);
    keyLight.position.set(6, 10, 6);
    scene.add(keyLight);
    const fillLight = new THREE.DirectionalLight(0xffd9a0, 0.55);
    fillLight.position.set(-6, 4, -4);
    scene.add(fillLight);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(18, 18),
      new THREE.MeshStandardMaterial({
        color: 0xf3e6d2,
        roughness: 1,
        metalness: 0,
        transparent: true,
        opacity: 0.5,
      }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.y = -0.01;
    scene.add(ground);

    const grid = new THREE.GridHelper(18, 36, 0xc9a077, 0xe0cdb0);
    const gridMaterial = grid.material as THREE.Material;
    gridMaterial.transparent = true;
    gridMaterial.opacity = 0.38;
    scene.add(grid);

    const frameCamera = () => {
      subject.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(subject);
      const center = new THREE.Vector3(0, 0.8, 0);
      let radius = 4;
      if (!bounds.isEmpty()) {
        bounds.getCenter(center);
        radius = Math.max(bounds.getBoundingSphere(new THREE.Sphere()).radius, 1.2);
      }
      const fov = THREE.MathUtils.degToRad(camera.fov);
      const distance = (radius / Math.sin(fov / 2)) * 1.15;
      camera.position
        .copy(center)
        .add(new THREE.Vector3(1, 0.85, 1).normalize().multiplyScalar(distance));
      camera.lookAt(center);
      camera.updateProjectionMatrix();
    };

    let dragging = false;
    let lastX = 0;
    const onPointerDown = (event: PointerEvent) => {
      event.stopPropagation();
      dragging = true;
      lastX = event.clientX;
      try {
        renderer.domElement.setPointerCapture(event.pointerId);
      } catch {
        // 合成事件没有活跃指针，忽略。
      }
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!dragging) return;
      stage.rotation.y += (event.clientX - lastX) * 0.01;
      lastX = event.clientX;
    };
    const onPointerUp = () => {
      dragging = false;
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const resize = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      frameCamera();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    resize();

    let frame = 0;
    let lastTime = performance.now();
    const animate = (now: number) => {
      frame = requestAnimationFrame(animate);
      const delta = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      if (!dragging) stage.rotation.y += delta * 0.28;
      renderer.render(scene, camera);
    };
    // 视口外只保留最后一帧。
    if (visible && pageVisible) {
      frame = requestAnimationFrame(animate);
    } else {
      renderer.render(scene, camera);
    }

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      disposeScene(scene);
      disposeRenderer(renderer);
    };
  }, [data.scene, hostRef, pageVisible, visible]);

  return (
    <div className={`node-card model-node level3d-node ${selected ? 'is-selected' : ''}`}>
      <NodeResizer minWidth={300} minHeight={240} isVisible={selected} color="#8fa8c4" />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <Boxes size={14} />
        <span>{data.label}</span>
        {count > 0 && (
          <span className="node-badge">{t('{count} 体块', { count })}</span>
        )}
        <button
          className="node-action nodrag"
          onClick={() => openEditor(id)}
          title={t('打开 3D 关卡编辑器')}
        >
          {t('编辑')}
        </button>
      </div>
      <div
        ref={hostRef}
        className="model-host level3d-host nodrag"
        onDoubleClick={(event) => {
          event.stopPropagation();
          openEditor(id);
        }}
        title={t('拖动旋转 · 双击打开 3D 关卡编辑器')}
      >
        {count === 0 && (
          <span className="level3d-empty">{t('空关卡 · 双击编辑')}</span>
        )}
        <span className="model-tip">
          {count > 0
            ? t('{count} 个对象 · 双击编辑', { count })
            : t('双击打开 3D 关卡编辑器')}
        </span>
      </div>
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */
/* 2D 关卡                                                              */
/* ------------------------------------------------------------------ */

export const Level2DNodeView = memo(function Level2DNodeView({
  id,
  data,
  selected,
}: NodeProps<Level2DNode>) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const { updateNodeData } = useReactFlow();
  const openEditor = useEditor();
  const [error, setError] = useState('');

  const chooseFile = () => fileRef.current?.click();
  const applyLevelFile = async (file: File) => {
    try {
      const parsed = parseLevelText(
        await file.text(),
        file.name.replace(/\.(glevel\.)?json$/i, ''),
      );
      if (!parsed) {
        setError(t('需要 rows / legend 格式的地图 JSON'));
        return;
      }
      setError('');
      updateNodeData(id, {
        label: parsed.label,
        rows: parsed.rows,
        legend: parsed.legend,
        layers: undefined,
      });
    } catch {
      setError(t('读取地图文件失败'));
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.parentElement;
    if (!canvas || !host) return;

    const draw = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;

      const dpr = Math.min(window.devicePixelRatio, 2);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const backdrop = ctx.createLinearGradient(0, 0, 0, height);
      backdrop.addColorStop(0, '#f7edd9');
      backdrop.addColorStop(1, '#efdfc4');
      ctx.fillStyle = backdrop;
      ctx.fillRect(0, 0, width, height);

      /* 纸张纹理：几道很淡的斜线 */
      ctx.strokeStyle = 'rgba(120, 92, 60, 0.035)';
      ctx.lineWidth = 1;
      for (let i = -height; i < width; i += 14) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + height, height);
        ctx.stroke();
      }

      const mapRows = data.rows?.length ? data.rows : LEVEL_MAP;
      const legend = data.legend ?? {};
      const roleOf = (cell: string) => legend[cell] ?? DEFAULT_ROLE[cell] ?? '';

      const cols = Math.max(...mapRows.map((row) => row.length), 1);
      const rows = mapRows.length;
      const tile = Math.min(width / cols, height / rows);
      const offsetX = (width - tile * cols) / 2;
      const offsetY = (height - tile * rows) / 2;

      const mapWidth = tile * cols;
      const mapHeight = tile * rows;
      const inset = Math.min(tile * 0.03, 0.8);
      const radius = Math.min(tile * 0.24, 4);

      ctx.save();
      ctx.shadowColor = 'rgba(90, 66, 42, 0.18)';
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = '#a8c487';
      ctx.beginPath();
      ctx.roundRect(offsetX - 5, offsetY - 5, mapWidth + 10, mapHeight + 10, 8);
      ctx.fill();
      ctx.restore();

      mapRows.forEach((row, y) => {
        [...row].forEach((cell, x) => {
          if (cell === ' ') return;
          const role = roleOf(cell);
          const px = offsetX + x * tile + inset;
          const py = offsetY + y * tile + inset;
          const size = tile - inset * 2;
          const cx = px + size / 2;
          const cy = py + size / 2;

          let base = ROLE_COLORS[role] ?? '#c9b79a';
          if (role === 'grass' || role === 'canvas') {
            base = (x + y) % 2 === 0 ? '#abc78a' : '#a4c083';
          }

          ctx.fillStyle = base;
          ctx.beginPath();
          if (role === 'grass' || role === 'canvas') {
            ctx.rect(offsetX + x * tile, offsetY + y * tile, tile + 0.4, tile + 0.4);
          } else {
            ctx.roundRect(px, py, size, size, radius);
          }
          ctx.fill();

          if (role === 'stone' || role === 'frame') {
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.roundRect(px + 1.8, py + 1.8, size - 3.6, size * 0.42, radius * 0.7);
            ctx.stroke();
          }

          if (role === 'water' || role === 'info') {
            ctx.strokeStyle = 'rgba(232, 249, 252, 0.75)';
            ctx.lineWidth = Math.max(1, tile * 0.055);
            for (const dy of [-0.16, 0.14]) {
              ctx.beginPath();
              ctx.moveTo(cx - size * 0.24, cy + size * dy);
              ctx.quadraticCurveTo(
                cx - size * 0.08,
                cy + size * (dy - 0.1),
                cx + size * 0.06,
                cy + size * dy,
              );
              ctx.quadraticCurveTo(
                cx + size * 0.18,
                cy + size * (dy + 0.1),
                cx + size * 0.26,
                cy + size * dy,
              );
              ctx.stroke();
            }
          }

          if (role === 'path' || role === 'panel') {
            ctx.strokeStyle = 'rgba(146, 108, 64, 0.55)';
            ctx.lineWidth = 1;
            for (const dy of [-0.18, 0.18]) {
              ctx.beginPath();
              ctx.moveTo(px + size * 0.18, cy + size * dy);
              ctx.lineTo(px + size * 0.82, cy + size * dy);
              ctx.stroke();
            }
          }

          if (role === 'tree') {
            ctx.fillStyle = '#8a5a3b';
            ctx.beginPath();
            ctx.roundRect(
              cx - size * 0.055,
              cy + size * 0.02,
              size * 0.11,
              size * 0.3,
              size * 0.05,
            );
            ctx.fill();

            const leaves = [
              { r: 0.27, dx: 0, dy: -0.04, tone: '#7fae67' },
              { r: 0.2, dx: -0.16, dy: 0.1, tone: '#6d9a58' },
              { r: 0.18, dx: 0.16, dy: 0.1, tone: '#74a35c' },
            ];
            for (const leaf of leaves) {
              ctx.fillStyle = leaf.tone;
              ctx.beginPath();
              ctx.arc(
                cx + size * leaf.dx,
                cy + size * (leaf.dy - 0.05),
                size * leaf.r,
                0,
                Math.PI * 2,
              );
              ctx.fill();
            }
          }

          if (role === 'accent' || role === 'spawn') {
            ctx.fillStyle = 'rgba(255, 250, 240, 0.9)';
            ctx.beginPath();
            ctx.arc(cx, cy, size * 0.24, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#cf755e';
            ctx.beginPath();
            ctx.arc(cx, cy, size * 0.14, 0, Math.PI * 2);
            ctx.fill();
          }

          if (role === 'note' || role === 'memory') {
            const points = 4;
            ctx.fillStyle = role === 'memory' ? '#f6c965' : '#d9695a';
            ctx.beginPath();
            for (let index = 0; index < points * 2; index += 1) {
              const r = index % 2 === 0 ? size * 0.24 : size * 0.1;
              const angle = -Math.PI / 2 + (index * Math.PI) / points;
              const px2 = cx + Math.cos(angle) * r;
              const py2 = cy + Math.sin(angle) * r;
              if (index === 0) ctx.moveTo(px2, py2);
              else ctx.lineTo(px2, py2);
            }
            ctx.closePath();
            ctx.fill();
          }
        });
      });

      ctx.strokeStyle = 'rgba(122, 93, 61, 0.3)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(offsetX - 5, offsetY - 5, mapWidth + 10, mapHeight + 10, 8);
      ctx.stroke();
    };

    const observer = new ResizeObserver(draw);
    observer.observe(host);
    draw();

    return () => observer.disconnect();
  }, [data.rows, data.legend]);

  return (
    <div className={`node-card level-node ${selected ? 'is-selected' : ''}`}>
      <NodeResizer minWidth={280} minHeight={200} isVisible={selected} color="#cf755e" />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <Layers size={14} />
        <span>{data.label}</span>
        <span className="node-badge">{t('瓦片')}</span>
        <button
          className="node-action nodrag"
          onClick={() => openEditor(id)}
          title={t('打开 2D 关卡编辑器')}
        >
          {t('编辑')}
        </button>
        <button
          className="node-action nodrag"
          onClick={chooseFile}
          title={t('替换 2D 地图')}
        >
          {t('换地图')}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,.glevel.json,application/json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void applyLevelFile(file);
            event.target.value = '';
          }}
        />
      </div>
      {error && <p className="level-error">{error}</p>}
      <div
        className="level-host"
        onDoubleClick={(event) => {
          event.stopPropagation();
          openEditor(id);
        }}
        title={t('拖动移动 · 双击打开编辑器')}
      >
        <canvas ref={canvasRef} />
      </div>
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

/* ------------------------------------------------------------------ */

function wrapNode<T>(component: ComponentType<T>) {
  return withNodeMeta(component as unknown as ComponentType<NodeProps>);
}

const MissingNodeView = memo(function MissingNodeView({
  data,
  selected,
}: NodeProps) {
  const meta = readMissingNodeMeta(data);
  const label = meta
    ? meta.packId
      ? `${meta.packId}:${meta.kind ?? meta.type}`
      : meta.type
    : 'unknown';
  const preview = meta ? JSON.stringify(meta.data, null, 2) : '';
  return (
    <div className={`missing-node ${selected ? 'selected' : ''}`}>
      <header>
        <Boxes size={14} />
        <strong>{t('缺少节点包')}</strong>
      </header>
      <div className="missing-node-type">{label}</div>
      <p>
        {t(
          '这个节点由尚未安装的节点包提供；数据已保留，安装后可以继续编辑。',
        )}
      </p>
      <pre>{preview.slice(0, 360)}</pre>
    </div>
  );
});

const PackNodeView = memo(function PackNodeView({
  id,
  data,
  selected,
}: NodeProps) {
  const openEditor = useEditor();
  const { lang } = useI18n();
  const { byKey, loading } = useNodePacks();
  const value = data as unknown as PackNodeData;
  const entry =
    value?.packId && value?.kind
      ? byKey.get(packNodeKey(value.packId, value.kind))
      : undefined;

  if (!entry) {
    return (
      <div className={`missing-node ${selected ? 'selected' : ''}`}>
        <header>
          <Boxes size={14} />
          <strong>{t('缺少节点包')}</strong>
        </header>
        <div className="missing-node-type">
          {value?.packId ? `${value.packId}:${value.kind}` : 'packnode'}
        </div>
        <p>
          {loading
            ? t('正在读取节点包…')
            : t(
                '这个节点由尚未安装的节点包提供；数据已保留，安装后可以继续编辑。',
              )}
        </p>
        <Handle type="target" position={Position.Left} className="port" />
        <Handle type="source" position={Position.Right} className="port" />
      </div>
    );
  }

  const { pack, definition } = entry;
  const fields = value.fields ?? {};
  const title =
    value.title?.trim() ||
    packText(definition.name, lang) ||
    definition.kind;
  const rows = definition.fields.slice(0, 6).map((field) => ({
    key: field.key,
    label: packText(field.label, lang) || field.key,
    value: packFieldDisplay(field, fields[field.key], lang),
  }));

  return (
    <div
      className={`pack-node ${selected ? 'is-selected' : ''}`}
      onDoubleClick={(event) => {
        event.stopPropagation();
        openEditor(id);
      }}
      title={t('拖动移动 · 双击打开编辑器')}
    >
      <NodeResizer
        minWidth={240}
        minHeight={160}
        isVisible={selected}
        color="#8b7cc4"
      />
      <Handle type="target" position={Position.Left} className="port" />
      <header className="pack-node-head">
        <span className="pack-node-icon">
          <PackIcon name={definition.icon} size={14} />
        </span>
        <span className="pack-node-title">{title}</span>
        <span className="pack-node-pack">
          {packText(pack.name, lang) || pack.id}
        </span>
      </header>
      <div className="pack-node-fields">
        {rows.length === 0 ? (
          <p className="pack-node-empty">
            {t('这个节点还没有字段，双击打开编辑器。')}
          </p>
        ) : (
          rows.map((row) => (
            <div className="pack-node-row" key={row.key}>
              <span>{row.label}</span>
              <strong>{row.value}</strong>
            </div>
          ))
        )}
      </div>
      <button
        type="button"
        className="node-action nodrag pack-node-edit"
        onClick={(event) => {
          event.stopPropagation();
          openEditor(id);
        }}
      >
        {t('编辑')}
      </button>
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

const GlossaryNodeView = memo(function GlossaryNodeView({
  id,
  data,
  selected,
}: NodeProps<GlossaryNode>) {
  const openEditor = useEditor();
  const terms = readTerms(data);
  return (
    <div
      className={`node-card glossary-node ${selected ? 'is-selected' : ''}`}
      onDoubleClick={(event) => {
        event.stopPropagation();
        openEditor(id);
      }}
      title={t('拖动移动 · 双击打开编辑器')}
    >
      <NodeResizer
        minWidth={260}
        minHeight={160}
        isVisible={selected}
        color="#9abc83"
      />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <BookUser size={14} />
        <span>{data.title || t('术语表')}</span>
        <em className="node-head-hint">
          {t('{count} 条术语', { count: terms.length })}
        </em>
      </div>
      <div className="glossary-node-list">
        {terms.slice(0, 5).map((term) => (
          <div className="glossary-node-row" key={term.id}>
            <span className="glossary-node-abbr">{term.abbr || '·'}</span>
            <span className="glossary-node-term">{term.term}</span>
          </div>
        ))}
        {terms.length === 0 && (
          <p className="glossary-node-empty">{t('双击添加术语')}</p>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

const StoryboardNodeView = memo(function StoryboardNodeView({
  id,
  data,
  selected,
}: NodeProps<StoryboardNode>) {
  const openEditor = useEditor();
  const frames = readFrames(data);
  return (
    <div
      className={`node-card storyboard-node ${selected ? 'is-selected' : ''}`}
      onDoubleClick={(event) => {
        event.stopPropagation();
        openEditor(id);
      }}
      title={t('拖动移动 · 双击打开编辑器')}
    >
      <NodeResizer
        minWidth={260}
        minHeight={160}
        isVisible={selected}
        color="#d98a7d"
      />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <Clapperboard size={14} />
        <span>{data.title || t('分镜板')}</span>
        <em className="node-head-hint">
          {t('{count} 个镜头', { count: frames.length })}
        </em>
      </div>
      <div className="storyboard-thumbs">
        {frames.slice(0, 4).map((frame, index) => (
          <div className="storyboard-thumb" key={frame.id}>
            {frame.image ? (
              <img src={frame.image} alt="" draggable={false} />
            ) : (
              <span>{index + 1}</span>
            )}
          </div>
        ))}
        {frames.length > 4 && (
          <span className="storyboard-thumb-more">+{frames.length - 4}</span>
        )}
        {frames.length === 0 && (
          <p className="storyboard-thumbs-empty">{t('双击添加镜头')}</p>
        )}
      </div>
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
});

export const nodeTypes = {
  missing: wrapNode(MissingNodeView),
  packnode: wrapNode(PackNodeView),
  text: wrapNode(TextNodeView),
  link: wrapNode(LinkNodeView),
  file: wrapNode(FileNodeView),
  checklist: wrapNode(ChecklistNodeView),
  deadline: wrapNode(DeadlineNodeView),
  note: wrapNode(NoteNodeView),
  heading: wrapNode(HeadingNodeView),
  comment: wrapNode(CommentNodeView),
  image: wrapNode(ImageNodeView),
  markdown: wrapNode(MarkdownNodeView),
  model3d: wrapNode(Model3DNodeView),
  level3d: wrapNode(Level3DNodeView),
  level2d: wrapNode(Level2DNodeView),
  sprite2d: wrapNode(Sprite2DNodeView),
  audio: wrapNode(AudioNodeView),
  video: wrapNode(VideoNodeView),
  canvas: wrapNode(CanvasNodeView),
  group: wrapNode(GroupNodeView),
  ui: wrapNode(UiNodeView),
  flow: wrapNode(FlowNodeView),
  dialogue: wrapNode(DialogueNodeView),
  skilltree: wrapNode(SkillTreeNodeView),
  worldmap: wrapNode(WorldMapNodeView),
  datatable: wrapNode(DataTableNodeView),
  timeline: wrapNode(TimelineNodeView),
  character: wrapNode(SheetNodeView),
  quest: wrapNode(SheetNodeView),
  item: wrapNode(SheetNodeView),
  userstory: wrapNode(SheetNodeView),
  api: wrapNode(SheetNodeView),
  testcase: wrapNode(SheetNodeView),
  custom: wrapNode(SheetNodeView),
  terrain: wrapNode(SheetNodeView),
  building: wrapNode(SheetNodeView),
  loop: wrapNode(DiagramNodeView),
  relationship: wrapNode(DiagramNodeView),
  architecture: wrapNode(DiagramNodeView),
  statemachine: wrapNode(DiagramNodeView),
  erd: wrapNode(DiagramNodeView),
  userflow: wrapNode(DiagramNodeView),
  componenttree: wrapNode(DiagramNodeView),
  formula: wrapNode(FormulaNodeView),
  chapter: wrapNode(TextNodeView),
  script: wrapNode(TextNodeView),
  knowledge: wrapNode(TextNodeView),
  session: wrapNode(TextNodeView),
  scene: wrapNode(SheetNodeView),
  foreshadow: wrapNode(SheetNodeView),
  shot: wrapNode(SheetNodeView),
  question: wrapNode(SheetNodeView),
  glossary: wrapNode(GlossaryNodeView),
  campaign: wrapNode(SheetNodeView),
  npc: wrapNode(SheetNodeView),
  clue: wrapNode(SheetNodeView),
  outline: wrapNode(DiagramNodeView),
  storyboard: wrapNode(StoryboardNodeView),
  branch: wrapNode(DiagramNodeView),
} as NodeTypes;
