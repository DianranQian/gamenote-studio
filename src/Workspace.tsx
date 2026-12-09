import {
  createElement,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent as ReactDragEvent,
  type FormEvent,
  type ComponentType,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  ViewportPortal,
  addEdge,
  useEdgesState,
  useNodesState,
  useReactFlow,
  useViewport,
  type Connection,
  type Edge,
} from '@xyflow/react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceBetween,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceBetween,
  ArrowLeftRight,
  Bot,
  BringToFront,
  Cable,
  Check,
  ChevronDown,
  Copy,
  ClipboardPaste,
  Database,
  Download,
  Eraser,
  EyeOff,
  Files,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Group as GroupIcon,
  Hand,
  ListOrdered,
  Ellipsis,
  Loader2,
  Lock,
  LayoutTemplate,
  MousePointer2,
  MoveDown,
  MoveLeft,
  MoveRight,
  Network,
  Orbit,
  PanelRight,
  PanelsTopLeft,
  Plus,
  Redo2,
  RefreshCw,
  Save,
  SendToBack,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Ungroup,
  Unlock,
  X,
} from 'lucide-react';
import '@xyflow/react/dist/style.css';
import { AiAssistant } from './AiAssistant';
import { AppMenu } from './AppMenu';
import { AudioEditor } from './AudioEditor';
import { BoardEditor } from './BoardEditor';
import { DataTableEditor } from './DataTableEditor';
import { ExportPanel } from './ExportPanel';
import { Inspector } from './Inspector';
import { nodeTypes } from './nodes';
import {
  MINIMAP_COLORS,
  NODE_BY_KIND,
  NODE_CATALOG,
  NODE_DRAG_MIME,
  TOOL_SHORTCUTS,
} from './node-catalog';
import { NodeLibrary } from './NodeLibrary';
import {
  buildLinkIndex,
  incomingLinks,
  nodeTitle,
  outgoingLinks,
  rewriteReferences,
} from './lib/links';
import { GraphPanel } from './GraphPanel';
import { moduleOfKind } from './lib/domain-modules';
import {
  isPathInside,
  normalizeProjectPath,
  remapNodeReferences,
  remapProjectPath,
} from './lib/project-paths';
import {
  ALL_MODULE_IDS,
  countDisabledNodes,
  loadEnabledModules,
  saveEnabledModules,
  type ModuleId,
} from './lib/domain-modules';
import { PackNodeEditor } from './PackNodeEditor';
import { NodePackProvider } from './node-pack-context';
import { PackIcon } from './pack-icons';
import { McpPanel, type McpSyncStatus } from './McpPanel';
import { ProjectManager } from './ProjectManager';
import { SideNav, type NavTab } from './SideNav';
import { MenuItem } from './MenuItem';
import { LevelEditor } from './LevelEditor';
import { Scene3DEditor } from './Scene3DEditor';
import { StructuredEditor } from './StructuredEditor';
import { TextEditor } from './TextEditor';
import { UiEditor } from './UiEditor';
import { VideoEditor } from './VideoEditor';
import { VideoPlayer } from './VideoPlayer';
import {
  ASSET_MIME,
  decodeAssetRef,
  createProjectDirectory,
  findProjectFile,
  findProjectFileByName,
  folderPermission,
  pickDirectory,
  requestFolderPermission,
  scanProject,
  readProjectText,
  readProjectFileStamp,
  readAsset,
  readProjectPath,
  removeProjectPath,
  moveProjectPath,
  projectPathExists,
  copyDirectoryContents,
  readSnapshot,
  listHistorySnapshots,
  listHistoryFiles,
  writeProjectFile,
  writeProjectFileAt,
  snapshotProjectFile,
  type AssetPayload,
  type GameProject,
  type ProjectEntry,
  type ProjectFile,
} from './lib/project';
import {
  deleteFolderHandle,
  listFolderHandles,
  saveFolderHandle,
} from './lib/folders';
import {
  forgetRecentProject,
  markProjectOpened,
  readRecentProjects,
  recentProjectMap,
} from './lib/recent-projects';
import {
  clearRecovery,
  markRecovery,
  readRecovery,
  type RecoveryInfo,
} from './lib/recovery';
import {
  loadUpdatePrefs,
  saveUpdatePrefs,
  type UpdatePrefs,
} from './lib/update-prefs';
import {
  notifyDesktopReady,
  onDesktopMenuCommand,
  onDesktopOpenProjectFile,
  syncDesktopMenuLanguage,
  type DesktopMenuCommand,
  type DesktopOpenProjectFile,
} from './lib/desktop';
import {
  SAMPLE_FOLDER,
  displayProjectName,
  withSampleAlias,
} from './lib/sample';
import {
  CANVAS_FILE,
  findCanvasFile,
  migrateLegacyNodes,
  parseCanvas,
  readCanvasFile,
  serializeCanvas,
  stripReferencedMedia,
  stripTransient,
  type CanvasDocument,
} from './lib/canvas-file';
import { formatStamp, readDiskStamp, syncTimeLabel } from './lib/mcp-sync';
import { safeFileBase } from './lib/file-names';
import {
  buildNodeContentFiles,
  contentFormatForNode,
  contentPathFor,
  hydrateNodeContents,
  isFileBackedNode,
  isFileCapableNode,
  markdownBodyKeyFor,
  readContentMarker,
} from './lib/node-files';
import { SettingsPanel } from './SettingsPanel';
import {
  applyUiDensity,
  applyUiTheme,
  DENSITY_KEY,
  loadUiDensity,
  loadUiTheme,
  THEME_KEY,
  type UiDensity,
  type UiTheme,
} from './lib/ui-prefs';
import {
  loadAiConfig,
  saveAiConfig,
  type AiConfig,
  type AiProposal,
} from './lib/ai';
import { CanvasNavContext } from './canvas-nav';
import { CanvasSwitcherPopover } from './CanvasSwitcher';
import { findAlignment } from './lib/alignment';
import { reparentNode } from './lib/node-tree';
import { reattachGroupEdges } from './lib/group-edges';
import { absolutePosition, computeNodeNumbers } from './lib/node-numbers';
import {
  buildCanvasTree,
  collectCanvasFiles,
  fileNameToTitle,
  readCanvasMeta,
  type CanvasMeta,
  type CanvasTreeItem,
} from './lib/canvas-index';
import { BoardEditorContext } from './board-editor-nav';
import { CanvasMetaContext } from './canvas-meta';
import { FloatingEdge } from './floating-edge';
import {
  DEFAULT_EDGE_VISUAL,
  DEFAULT_PAIR_OFFSET,
  readEdgePair,
  readEdgeVisual,
  withEdgeVisual,
  writeEdgePair,
  type EdgeShape,
  type EdgeVisual,
} from './edge-style';
import { EditorContext } from './editor-nav';
import { ProjectAssetContext } from './project-assets';
import { EditorWindowBar } from './EditorWindowBar';
import { SpriteEditor } from './SpriteEditor';
import { MediaViewerContext } from './media-viewer-nav';
import { UiEditorContext } from './ui-editor-nav';
import { readImageFile, readSpriteFile, spritePatchFromSource } from './lib/image';
import { sanitizeFileName } from './lib/export';
import { ImageEditor } from './ImageEditor';
import { formatBytes, mediaKindOfFile, readBinaryFile } from './lib/media';
import {
  INITIAL_EDGES,
  INITIAL_NODES,
  NODE_LABELS,
  NODE_SIZE,
  createNode,
  type AppNode,
  type GameBoardNode,
  type MindLayout,
  type NodeKind,
  type SourceRef,
  type UiNode,
  type VideoData,
} from './types';
import { translate, useI18n } from './lib/i18n';
import {
  EMPTY_NODE_PACKS,
  createPackNode,
  findPackNode,
  loadProjectPacks,
  packNodeKey,
  packText,
  type LoadedNodePacks,
} from './lib/node-packs';
import { translate as t } from './lib/i18n';
import './styles.css';

const STORAGE_KEY = 'gamenote-studio.workspace.v2';
/** 旧版把所有项目画布塞进一个键；保留它只用于一次性迁移。 */
const LEGACY_PROJECT_WORKSPACES_KEY = 'gamenote-studio.project-workspaces.v1';
const PROJECT_WORKSPACE_PREFIX = 'gamenote-studio.workspace.project.';
/** 每个项目保留一份上一分钟的缓存，主缓存损坏时还能退回来。 */
const WORKSPACE_SNAPSHOT_PREFIX = 'gamenote-studio.workspace.snapshot.';
const SNAPSHOT_INTERVAL = 60_000;
let lastSnapshotAt = 0;
const ACTIVE_PROJECT_KEY = 'gamenote-studio.active-project';
const SCRATCH_PROJECT = '__scratch';

type Snapshot = { nodes: AppNode[]; edges: Edge[] };

type CanvasRoute = {
  projectId: string;
  path: string;
  title: string;
};

type SourceChangePrompt = {
  nodeId: string;
  path: string;
  kind: 'text' | 'json' | 'media';
  stamp: string;
  text?: string;
  data?: Record<string, unknown>;
  payload?: AssetPayload;
  label: string;
  canExport: boolean;
};

type WorkspaceSnapshot = Snapshot & { routes: CanvasRoute[] };

type EditMode = 'select' | 'hand' | 'connect';

const EDGE_TYPES = { floating: FloatingEdge };
const EMPTY_PATHS = new Set<string>();

/** 去掉一条连线上的双向成对信息。 */
function clearPair(edge: Edge): Edge {
  const data = { ...edge.data } as Record<string, unknown>;
  delete data.pairOffset;
  delete data.pairId;
  delete data.pairPrimary;
  delete data.pairLabel;
  return { ...edge, data };
}

/**
 * 让 A→B 与 B→A 两条连线自动结伴：
 * 共享 pairId、向两侧弯开、只保留一个中间关系名。
 */
function ensurePairs(edges: Edge[]): Edge[] {
  const handled = new Set<string>();
  let result = edges;
  for (const edge of edges) {
    if (!edge.source || !edge.target) continue;
    const reverse = edges.find(
      (candidate) =>
        candidate.id !== edge.id &&
        candidate.source === edge.target &&
        candidate.target === edge.source,
    );
    if (!reverse) continue;
    const key = [edge.id, reverse.id].sort().join('::');
    if (handled.has(key)) continue;
    handled.add(key);

    const pairId =
      readEdgePair(edge).pairId ??
      readEdgePair(reverse).pairId ??
      `pair-${crypto.randomUUID()}`;
    const primaryId = readEdgePair(edge).primary
      ? edge.id
      : readEdgePair(reverse).primary
        ? reverse.id
        : edge.id < reverse.id
          ? edge.id
          : reverse.id;
    const label = readEdgePair(edge).label || readEdgePair(reverse).label;

    result = result.map((item) =>
      item.id === edge.id || item.id === reverse.id
        ? writeEdgePair(item, {
            offset: DEFAULT_PAIR_OFFSET,
            pairId,
            primary: item.id === primaryId,
            label,
          })
        : item,
    );
  }
  return result;
}

const EDGE_SHAPES: { id: EdgeShape; label: string; path: string }[] = [
  { id: 'curve', label: '曲线', path: 'M2 14 C 10 2, 22 2, 30 14' },
  { id: 'step', label: '折线', path: 'M2 14 L12 14 L12 4 L30 4' },
  { id: 'straight', label: '直线', path: 'M2 14 L30 4' },
];

const MIND_LAYOUTS: {
  id: MindLayout;
  label: string;
  hint: string;
  icon: ComponentType<{ size?: number }>;
}[] = [
  { id: 'lr', label: '右向树', hint: '根在左，向右展开', icon: MoveRight },
  { id: 'rl', label: '左向树', hint: '根在右，向左展开', icon: MoveLeft },
  { id: 'tb', label: '纵向树', hint: '根在上，向下展开', icon: MoveDown },
  { id: 'radial', label: '放射状', hint: '根在中心，向四周扩散', icon: Orbit },
];

function serializeWorkspace(
  nodes: AppNode[],
  edges: Edge[],
  routes: CanvasRoute[],
): string {
  return JSON.stringify({
    nodes: stripTransient(stripReferencedMedia(nodes)),
    edges: edges.map((edge) => ({ ...edge, selected: false })),
    routes,
  });
}

function isCanvasRoute(value: unknown): value is CanvasRoute {
  if (!value || typeof value !== 'object') return false;
  const route = value as Record<string, unknown>;
  return (
    typeof route.projectId === 'string' &&
    typeof route.path === 'string' &&
    typeof route.title === 'string'
  );
}

function dedupeRoutes(routes: CanvasRoute[]): CanvasRoute[] {
  const seen = new Set<string>();
  return routes.filter((route) => {
    const key = `${route.projectId}:${route.path}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function parseWorkspace(raw: string | null): WorkspaceSnapshot | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<WorkspaceSnapshot>;
    if (!Array.isArray(parsed.nodes) || !Array.isArray(parsed.edges)) {
      return null;
    }
    return {
      nodes: migrateLegacyNodes(parsed.nodes as AppNode[]).map((node) => ({
        ...node,
        selected: false,
      })),
      edges: (parsed.edges as Edge[]).map((edge) => ({
        ...edge,
        selected: false,
      })),
      routes: Array.isArray(parsed.routes)
        ? dedupeRoutes(parsed.routes.filter(isCanvasRoute))
        : [],
    };
  } catch {
    return null;
  }
}

function projectWorkspaceKey(id: string): string {
  return id === SCRATCH_PROJECT
    ? STORAGE_KEY
    : `${PROJECT_WORKSPACE_PREFIX}${id}`;
}

function workspaceSnapshotKey(id: string): string {
  return `${WORKSPACE_SNAPSHOT_PREFIX}${id}`;
}

/** 读取旧版合集键，只为把已有项目画布迁移到各自的键。 */
function readLegacyProjectWorkspaces(): Record<string, WorkspaceSnapshot> {
  try {
    const raw = localStorage.getItem(LEGACY_PROJECT_WORKSPACES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return {};
    const result: Record<string, WorkspaceSnapshot> = {};
    for (const [id, value] of Object.entries(parsed)) {
      const snapshot = parseWorkspace(JSON.stringify(value));
      if (snapshot) result[id] = snapshot;
    }
    return result;
  } catch {
    return {};
  }
}

function loadInitialWorkspace(): WorkspaceSnapshot | null {
  const activeId = localStorage.getItem(ACTIVE_PROJECT_KEY);
  if (activeId) {
    const own = parseWorkspace(
      localStorage.getItem(projectWorkspaceKey(activeId)),
    );
    if (own) return own;
    const backup = parseWorkspace(
      localStorage.getItem(workspaceSnapshotKey(activeId)),
    );
    if (backup) return backup;
    const legacy = readLegacyProjectWorkspaces()[activeId];
    if (legacy) return legacy;
    // 升级前的全局画布，归给当时记下的活动项目。
    return parseWorkspace(localStorage.getItem(STORAGE_KEY));
  }
  return (
    parseWorkspace(localStorage.getItem(STORAGE_KEY)) ??
    parseWorkspace(localStorage.getItem(workspaceSnapshotKey(SCRATCH_PROJECT)))
  );
}

function readProjectWorkspace(id: string | null): WorkspaceSnapshot | null {
  if (!id) return null;
  const own = parseWorkspace(localStorage.getItem(projectWorkspaceKey(id)));
  if (own) return own;
  const backup = parseWorkspace(
    localStorage.getItem(workspaceSnapshotKey(id)),
  );
  if (backup) return backup;
  const legacy = readLegacyProjectWorkspaces()[id];
  if (legacy) {
    try {
      localStorage.setItem(projectWorkspaceKey(id), JSON.stringify(legacy));
    } catch {
      // 迁移失败也能继续用，只是下次再试。
    }
    return legacy;
  }
  return null;
}

function deleteProjectWorkspace(id: string): void {
  try {
    localStorage.removeItem(projectWorkspaceKey(id));
    localStorage.removeItem(workspaceSnapshotKey(id));
    const legacy = readLegacyProjectWorkspaces();
    if (id in legacy) {
      delete legacy[id];
      localStorage.setItem(
        LEGACY_PROJECT_WORKSPACES_KEY,
        JSON.stringify(legacy),
      );
    }
  } catch {
    // 本地缓存损坏时忽略，不影响断开文件夹。
  }
}

/**
 * 活动项目写到自己的键，不把所有项目塞进同一个大字符串。
 * 没有项目时才写全局暂存键。
 */
function writeWorkspaceCache(
  nodes: AppNode[],
  edges: Edge[],
  routes: CanvasRoute[],
  activeProjectId: string | null,
): void {
  const serialized = serializeWorkspace(nodes, edges, routes);
  const key = activeProjectId
    ? projectWorkspaceKey(activeProjectId)
    : STORAGE_KEY;
  // 每分钟留一份上一版缓存；主缓存写坏或被清空时可以退回来。
  try {
    const previous = localStorage.getItem(key);
    if (previous && Date.now() - lastSnapshotAt > SNAPSHOT_INTERVAL) {
      localStorage.setItem(
        workspaceSnapshotKey(activeProjectId ?? SCRATCH_PROJECT),
        previous,
      );
      lastSnapshotAt = Date.now();
    }
  } catch {
    // 快照失败不影响主缓存。
  }
  if (activeProjectId) {
    localStorage.setItem(key, serialized);
    localStorage.setItem(ACTIVE_PROJECT_KEY, activeProjectId);
    return;
  }
  localStorage.setItem(key, serialized);
}

function hydratePatch(payload: AssetPayload): Record<string, unknown> | null {
  switch (payload.kind) {
    case 'image':
      return { src: payload.src, alt: payload.alt };
    case 'model':
      return { src: payload.src, name: payload.name, label: payload.name };
    case 'audio':
    case 'video':
      return { src: payload.src, name: payload.name };
    case 'level':
      return { rows: payload.rows, legend: payload.legend, layers: undefined };
    default:
      return null;
  }
}

type AlignMode =
  | 'left'
  | 'hcenter'
  | 'right'
  | 'top'
  | 'vcenter'
  | 'bottom';

const NODE_FALLBACK = { width: 240, height: 150 };

function nodeWidth(node: AppNode): number {
  return (
    Number(node.style?.width) ||
    node.measured?.width ||
    NODE_FALLBACK.width
  );
}

function nodeHeight(node: AppNode): number {
  return (
    Number(node.style?.height) ||
    node.measured?.height ||
    NODE_FALLBACK.height
  );
}

function parentOffset(
  node: AppNode,
  byId: Map<string, AppNode>,
): { x: number; y: number } {
  const abs = absolutePosition(node, byId);
  return { x: abs.x - node.position.x, y: abs.y - node.position.y };
}

/**
 * 节点 data 的浅层值比较。
 *
 * 不能直接用引用比较：媒体节点从项目文件补回 src 时会生成新的 data 对象，
 * 值却完全一样。引用比较会把它误判成用户改动，刚打开画布就显示未保存。
 */
/** 序列化前去掉 React Flow / 编辑器塞进来的临时字段，避免误判成改动。 */
const TRANSIENT_DATA_KEYS = new Set([
  'measured',
  'dragging',
  'resizing',
  'selected',
  'editing',
]);

function stableDataValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stableDataValue);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
      if (TRANSIENT_DATA_KEYS.has(key)) continue;
      out[key] = stableDataValue(item);
    }
    return out;
  }
  return value;
}

function sameDataValue(left: unknown, right: unknown): boolean {
  return (
    JSON.stringify(stableDataValue(left)) ===
    JSON.stringify(stableDataValue(right))
  );
}

function sameNodeData(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): boolean {
  if (a === b) return true;
  const keys = Object.keys(a);
  if (keys.length !== Object.keys(b).length) return false;
  for (const key of keys) {
    const left = a[key];
    const right = b[key];
    if (left === right) continue;
    // 嵌套结构（ref、__content、clips…）按值比较；只有真变了才算改动。
    if (
      left &&
      right &&
      typeof left === 'object' &&
      typeof right === 'object'
    ) {
      if (sameDataValue(left, right)) continue;
    }
    return false;
  }
  return true;
}

function sameNodeContent(a: AppNode, b: AppNode): boolean {
  return (
    a.id === b.id &&
    a.type === b.type &&
    a.position.x === b.position.x &&
    a.position.y === b.position.y &&
    a.parentId === b.parentId &&
    a.zIndex === b.zIndex &&
    Boolean(a.hidden) === Boolean(b.hidden) &&
    sameNodeData(
      a.data as Record<string, unknown>,
      b.data as Record<string, unknown>,
    ) &&
    Number(a.style?.width) === Number(b.style?.width) &&
    Number(a.style?.height) === Number(b.style?.height)
  );
}

// 只改变“选中/拖拽/测量”状态时，不应该占用一次撤销记录。
function sameCanvasContent(previous: Snapshot, next: Snapshot): boolean {
  if (previous.nodes.length !== next.nodes.length) return false;
  if (previous.edges.length !== next.edges.length) return false;
  for (let index = 0; index < previous.nodes.length; index += 1) {
    if (!sameNodeContent(previous.nodes[index], next.nodes[index])) {
      return false;
    }
  }
  for (let index = 0; index < previous.edges.length; index += 1) {
    const a = previous.edges[index];
    const b = next.edges[index];
    if (
      a.id !== b.id ||
      a.source !== b.source ||
      a.target !== b.target ||
      a.type !== b.type ||
      // 连线样式是按值比较的：重算样式会生成新对象，引用比较会误判成改动。
      !sameDataValue(a.data, b.data)
    ) {
      return false;
    }
  }
  return true;
}

type NodeSource = {
  path: string;
  kind: 'text' | 'json' | 'media';
};

const MEDIA_NODE_TYPES = new Set([
  'image',
  'sprite2d',
  'audio',
  'video',
  'model3d',
]);

/**
 * 一个节点真正的数据源：
 * - 媒体 / 关卡：data.ref 指向项目文件；
 * - Markdown / 文本：可以是 docs/*.md，也可以是 nodes/<id>.md；
 * - 结构化节点：nodes/<id>.json。
 */
function nodeSourceFor(
  node: AppNode,
  contentFilesEnabled: boolean,
): NodeSource | null {
  const data = node.data as { ref?: { path?: string } };
  const refPath = data.ref?.path;
  const type = node.type ?? 'text';

  if (refPath) {
    if (MEDIA_NODE_TYPES.has(type)) {
      return { path: refPath, kind: 'media' };
    }
    const lower = refPath.toLowerCase();
    if (lower.endsWith('.glevel.json') || lower.endsWith('.g3d.json')) {
      return { path: refPath, kind: 'json' };
    }
    if (lower.endsWith('.md') || lower.endsWith('.txt')) {
      return { path: refPath, kind: 'text' };
    }
    if (lower.endsWith('.json')) {
      return { path: refPath, kind: 'json' };
    }
    return { path: refPath, kind: 'text' };
  }

  if (isFileBackedNode(node, contentFilesEnabled)) {
    const format = contentFormatForNode(node);
    if (format) {
      return {
        path: contentPathFor(node, format),
        kind: format === 'json' ? 'json' : 'text',
      };
    }
  }
  return null;
}

/**
 * 收集「节点正文写回原文件」的写入计划。
 *
 * 拖入 / 关联进来的项目文件（data.ref）才是权威数据源：用户在节点里改了正文，
 * 保存时必须写回那个文件。只写真正变化的文件，内容没变的节点不碰磁盘。
 *
 * 同一个文件可能被多个节点引用（比如同一份文档放了两张卡片）。
 * 这时不能按「第一个遇到的节点」写盘 —— 第一个往往是没改过的旧卡片，
 * 会把用户的改动吞掉。正确做法是挑「和磁盘内容不一致」的那个节点。
 */
async function buildSourceWrites(
  project: GameProject,
  nextNodes: AppNode[],
  contentFilesEnabled: boolean,
): Promise<{ path: string; text: string }[]> {
  // 先按源文件分组，保留节点顺序（越靠后越可能是新放上去的）。
  const candidates = new Map<
    string,
    { kind: 'text' | 'json' | 'media'; texts: string[] }[]
  >();

  for (const node of nextNodes) {
    // 只处理引用项目文件的节点；自动生成的 nodes/ 内容文件另走一条路径。
    if (!(node.data as { ref?: unknown }).ref) continue;
    /*
     * 只写「整个文件就是节点正文」的节点类型。
     *
     * 画布卡片（canvas）的 ref 指向 canvases/*.gnote.json，媒体节点的 ref 指向
     * 二进制文件 —— 它们的内容不是节点数据，盲目写回会把画布/图片覆盖成一段
     * 节点 JSON。这里用「内容文件化」的同一份白名单来判断。
     */
    if (!isFileCapableNode(node)) continue;
    const source = nodeSourceFor(node, contentFilesEnabled);
    if (!source || source.kind === 'media') continue;
    const kind = source.kind;
    const text = sourceTextFor(node, kind, source.path);
    if (text === null) continue;
    const list = candidates.get(source.path) ?? [];
    const existingGroup = list.find((item) => item.kind === source.kind);
    if (existingGroup) existingGroup.texts.push(text);
    else list.push({ kind: source.kind, texts: [text] });
    candidates.set(source.path, list);
  }

  const writes: { path: string; text: string }[] = [];

  for (const [sourcePath, groups] of candidates) {
    const entry = findProjectFile(project.entries, sourcePath);
    if (!entry) continue;

    let existing: string | null = null;
    try {
      existing = await readProjectText(entry);
    } catch {
      existing = null;
    }

    for (const group of groups) {
      // 只比「有效内容」：首尾空白和多余空行不算改动。
      const diskSignature =
        existing === null ? null : contentSignature(existing);
      const changed = group.texts.filter(
        (text) => diskSignature === null || contentSignature(text) !== diskSignature,
      );
      // 都没改就一个字节都不碰磁盘。
      if (!changed.length) continue;
      // 多个节点内容不一致时，以最后一张卡片为准（用户最可能刚在这里改过）。
      writes.push({ path: sourcePath, text: changed[changed.length - 1] });
    }
  }

  return writes;
}

/**
 * 内容指纹：忽略换行风格、行尾空白和多余空行。
 * 只要有效文字没变，就不该重写文件。
 */
function contentSignature(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/, ''))
    .filter((line, index, all) => {
      // 折叠连续空行。
      if (line !== '') return true;
      return all[index - 1] !== '';
    })
    .join('\n')
    .trim();
}

/**
 * 节点正文写回源文件时的序列化。
 *
 * 必须按「文件格式」而不是「节点 data」来写：
 * - 文本 / Markdown：正文 + 结尾换行；
 * - .glevel.json：只保留 name/width/height/legend/rows(/layers)，把节点里的
 *   label、ref 之类的 UI 字段挡在外面；
 * - .g3d.json：只保留 format/version/name/objects；
 * - 其他 JSON：去掉 ref 和内容标记后整份写回。
 */
function sourceTextFor(
  node: AppNode,
  kind: 'text' | 'json' | 'media',
  path?: string,
): string | null {
  if (kind === 'media') return null;
  const data = node.data as Record<string, unknown>;
  if (kind === 'json') {
    const lower = (path ?? '').toLowerCase();
    if (lower.endsWith('.glevel.json')) {
      const rows = Array.isArray(data.rows)
        ? (data.rows as string[])
        : [];
      const layers = Array.isArray(data.layers) ? data.layers : undefined;
      const payload: Record<string, unknown> = {
        name: String(data.label ?? data.name ?? '关卡'),
        width: typeof data.width === 'number' ? data.width : rows[0]?.length ?? 0,
        height: typeof data.height === 'number' ? data.height : rows.length,
        legend:
          data.legend && typeof data.legend === 'object' ? data.legend : {},
        rows,
      };
      if (layers && layers.length) {
        payload.format = 'gamenote/level2d';
        payload.version = 2;
        payload.layers = layers;
      }
      return `${JSON.stringify(payload, null, 2)}\n`;
    }
    if (lower.endsWith('.g3d.json')) {
      return `${JSON.stringify(
        {
          format: 'gamenote/level3d',
          version: 1,
          name: String(data.label ?? data.name ?? '3D 关卡'),
          objects: Array.isArray(data.scene) ? data.scene : [],
        },
        null,
        2,
      )}\n`;
    }
    const copy = { ...data };
    delete copy.ref;
    delete copy.__content;
    return `${JSON.stringify(copy, null, 2)}\n`;
  }
  const bodyKey = textBodyKeyFor(node);
  const body = data[bodyKey];
  if (typeof body !== 'string') return null;
  return body.endsWith('\n') ? body : `${body}\n`;
}

function textBodyKeyFor(node: AppNode): string {
  const type = node.type ?? 'text';
  if (type === 'note') return 'text';
  if (type === 'markdown') return 'source';
  return markdownBodyKeyFor(node) ?? 'body';
}

/**
 * 读一遍项目里的源文件时间戳；只读元数据，不读正文。
 *
 * 载入时不覆盖已有时间戳：否则外部改动在打开软件后就被悄悄“认账”，
 * 再打开编辑器也不会提示。只有保存后（overwrite=true）才刷新，
 * 让下一次外部改动重新可检测。
 */
async function stampNodesFromProject(
  project: GameProject,
  list: AppNode[],
  contentFilesEnabled: boolean,
  overwrite = false,
): Promise<AppNode[]> {
  const stamps = new Map<string, string>();
  await Promise.all(
    list.map(async (node) => {
      if (!overwrite && node.sourceStamp) return;
      const source = nodeSourceFor(node, contentFilesEnabled);
      if (!source) return;
      const entry = findProjectFile(project.entries, source.path);
      if (!entry) return;
      const stamp = await readProjectFileStamp(entry);
      if (stamp) stamps.set(node.id, stamp);
    }),
  );
  if (!stamps.size) return list;
  return list.map((node) =>
    stamps.has(node.id)
      ? { ...node, sourceStamp: stamps.get(node.id) }
      : node,
  );
}

function displayNodeName(node: AppNode): string {
  const data = node.data as Record<string, unknown>;
  const candidate = data.title ?? data.label ?? data.name ?? data.alt;
  if (typeof candidate === 'string' && candidate.trim()) {
    return candidate.trim();
  }
  if (typeof data.text === 'string' && data.text.trim()) {
    return data.text.trim().slice(0, 20);
  }
  const type = (node.type ?? 'text') as keyof typeof NODE_LABELS;
  return translate(NODE_LABELS[type] ?? '节点');
}

// 收集项目里的内容文件与画布文件，供「清理未使用资源」比对。
function collectContentFiles(
  entries: ProjectEntry[],
  out: ProjectFile[] = [],
): ProjectFile[] {
  for (const entry of entries) {
    if (entry.kind === 'folder') {
      collectContentFiles(entry.children, out);
    } else if (
      entry.path.startsWith('nodes/') &&
      /\.(md|txt|json)$/i.test(entry.name)
    ) {
      out.push(entry);
    }
  }
  return out;
}

// 沿连线向下收集所有后代，用于折叠分支、隐藏分组和批量操作。
function collectDescendants(
  ids: Iterable<string>,
  edges: Edge[],
): Set<string> {
  const children = new Map<string, string[]>();
  for (const edge of edges) {
    if (!edge.source || !edge.target) continue;
    const list = children.get(edge.source) ?? [];
    list.push(edge.target);
    children.set(edge.source, list);
  }
  const found = new Set<string>();
  const queue = [...ids];
  while (queue.length) {
    const current = queue.pop();
    if (!current) continue;
    for (const child of children.get(current) ?? []) {
      if (found.has(child)) continue;
      found.add(child);
      queue.push(child);
    }
  }
  return found;
}

function sortNodesByPosition(
  list: AppNode[],
  byId: Map<string, AppNode>,
): AppNode[] {
  return [...list].sort((a, b) => {
    const ax = absolutePosition(a, byId);
    const bx = absolutePosition(b, byId);
    return ax.y - bx.y || ax.x - bx.x;
  });
}

function StatusBar({
  nodeCount,
  edgeCount,
  saved,
  saveError,
  saveTarget,
  canvasTitle,
  canvasPath,
  projectName,
  projectCount,
  canGoBack,
  onBack,
  onPickProject,
  onOpenResources,
}: {
  nodeCount: number;
  edgeCount: number;
  saved: boolean;
  saveError: boolean;
  saveTarget: 'cache' | 'canvas' | 'content';
  canvasTitle: string;
  canvasPath: string;
  projectName: string;
  projectCount: number;
  canGoBack: boolean;
  onBack: () => void;
  onPickProject: () => void;
  onOpenResources: () => void;
}) {
  const { zoom } = useViewport();
  const { t } = useI18n();

  return (
    <footer className="statusbar">
      <span>{Math.round(zoom * 100)}%</span>
      {canGoBack && (
        <button
          className="statusbar-back"
          onClick={onBack}
          title={t('返回上一张画布')}
        >
          ‹
        </button>
      )}
      {/*
       * 位置信息放底部：项目 › 当前画布。
       * 顶部路径条已移除，它把「浏览历史」画成了父子层级，误导用户。
       */}
      {/*
       * 位置信息全部在底部：项目 › 画布，tooltip 给完整文件路径。
       * 点项目名是切换项目 / 接入文件夹的入口，点画布名去资源库找这个文件。
       */}
      <span className="statusbar-canvas">
        <button
          className="statusbar-project"
          onClick={onPickProject}
          title={
            projectCount > 1
              ? t('切换项目（{count} 个）', { count: projectCount })
              : t('项目：接入文件夹 / 新建项目')
          }
        >
          {projectName}
        </button>
        <span className="statusbar-sep">›</span>
        <button
          className="statusbar-canvas-name"
          onClick={onOpenResources}
          title={`${canvasPath}\n${t('在资源库里定位这个文件')}`}
        >
          {canvasTitle}
        </button>
      </span>
      <span>{t('{count} 个节点', { count: nodeCount })}</span>
      <span>{t('{count} 条连线', { count: edgeCount })}</span>
      <span
        className={saveError ? 'status-error' : saved ? 'status-saved' : 'status-dirty'}
      >
        {saveError
          ? t('本地缓存已满，大图可能未保存')
          : saved
            ? saveTarget === 'content'
              ? t('已写入内容文件')
              : saveTarget === 'canvas'
                ? t('已保存到画布')
                : t('仅存在本机缓存')
            : t('正在保存…')}
      </span>
      <span className="statusbar-spacer" />
      <span>
        {t(
          'V 选择 · H 平移 · Ctrl/Cmd+G 打组 · Ctrl/Cmd+Shift+E 导出 · 拖资源上画布',
        )}
      </span>
    </footer>
  );
}

/** 可以把项目文件挂成「参考来源」但不吞掉内容的节点。 */
const REF_ONLY_KINDS = new Set<string>([
  'text',
  'note',
  'markdown',
  'heading',
  'comment',
  'link',
  'file',
  'checklist',
  'deadline',
  'flow',
  'dialogue',
  'skilltree',
  'worldmap',
  'datatable',
  'timeline',
  'character',
  'quest',
  'item',
  'userstory',
  'api',
  'testcase',
  'custom',
  'terrain',
  'building',
  'loop',
  'relationship',
  'architecture',
  'statemachine',
  'erd',
  'userflow',
  'componenttree',
  'formula',
]);

const BOARD_WINDOW_TYPES = new Set([
  'flow',
  'dialogue',
  'skilltree',
  'worldmap',
  'datatable',
  'timeline',
  'character',
  'quest',
  'item',
  'userstory',
  'api',
  'testcase',
  'loop',
  'relationship',
  'architecture',
  'statemachine',
  'erd',
  'userflow',
  'componenttree',
  'formula',
  'custom',
  'outline',
  'storyboard',
  'branch',
]);

function isBoardWindowNode(node: AppNode): boolean {
  return BOARD_WINDOW_TYPES.has(node.type ?? '');
}

const STRUCTURED_WINDOW_TYPES = new Set([
  'flow',
  'dialogue',
  'skilltree',
  'worldmap',
  'timeline',
  'loop',
  'relationship',
  'architecture',
  'statemachine',
  'erd',
  'userflow',
  'componenttree',
  'character',
  'quest',
  'item',
  'userstory',
  'api',
  'testcase',
  'custom',
  'terrain',
  'building',
  'scene',
  'foreshadow',
  'shot',
  'question',
  'glossary',
  'campaign',
  'npc',
  'clue',
  'outline',
  'storyboard',
  'branch',
]);

/** 复用文本编辑器与文本内容文件的长文节点。 */
const TEXT_WINDOW_TYPES = new Set<string>([
  'text',
  'note',
  'markdown',
  'chapter',
  'script',
  'knowledge',
  'session',
]);

function isStructuredWindowNode(node: AppNode): boolean {
  return STRUCTURED_WINDOW_TYPES.has(node.type ?? '');
}

function isTextWindowNode(node: AppNode): boolean {
  return TEXT_WINDOW_TYPES.has(node.type ?? '');
}

function ToolIcon({
  icon,
  packName,
  size,
}: {
  icon?: ComponentType<{ size?: number }>;
  packName?: string;
  size: number;
}) {
  if (icon) return createElement(icon, { size });
  return <PackIcon name={packName} size={size} />;
}

function editorWindowTitle(node: AppNode, _lang: string): string {
  const data = node.data as Record<string, unknown>;
  for (const key of ['title', 'label', 'name']) {
    const value = data[key];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  const kind = (node.type ?? 'text') as keyof typeof NODE_LABELS;
  return t(NODE_LABELS[kind] ?? '节点');
}

export default function Workspace() {
  const { lang } = useI18n();
  const saved = useMemo(() => loadInitialWorkspace(), []);
  const [nodes, setNodes, onNodesChange] = useNodesState<AppNode>(
    saved?.nodes ?? INITIAL_NODES,
  );
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(
    saved?.edges ?? INITIAL_EDGES,
  );
  const [inspectorOpen, setInspectorOpen] = useState(
    () => window.innerWidth >= 1100,
  );
  const [isSaved, setIsSaved] = useState(true);
  const [saveError, setSaveError] = useState(false);
  const [toast, setToast] = useState('');
  const [mode, setMode] = useState<EditMode>('select');
  const [activeTool, setActiveTool] = useState<NodeKind | null>(null);
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [projects, setProjects] = useState<GameProject[]>([]);
  const [recentProjects, setRecentProjects] = useState<
    ReturnType<typeof readRecentProjects>
  >(() => readRecentProjects());
  const [activeProjectId, setActiveProjectId] = useState<string | null>(() =>
    localStorage.getItem(ACTIVE_PROJECT_KEY),
  );
  const [recovery, setRecovery] = useState<RecoveryInfo | null>(() => {
    const id = localStorage.getItem(ACTIVE_PROJECT_KEY);
    return id ? readRecovery(id) : null;
  });
  /*
   * 左侧拆成三个独立面板，各自记住开关，互不牵连：
   * 画布面板（画布树）· 节点树（当前画布的层级）· 资源库（物理文件）。
   * 默认值按窗口宽度给，用户手动开关后以本机记忆为准。
   */
  const panelDefault = (key: string, fallback: boolean) => {
    const stored = localStorage.getItem(`gamenote-studio.panel.${key}`);
    if (stored === '1') return true;
    if (stored === '0') return false;
    return fallback;
  };
  /*
   * 左侧是一个导航区，两个页签：场景（画布 + 节点层级）/ 资源（物理文件）。
   * 页签和开关都记忆在本机，下次打开还是上次的样子。
   */
  const [navOpen, setNavOpen] = useState(() =>
    panelDefault('nav-open', window.innerWidth >= 1180),
  );
  const [navTab, setNavTab] = useState<NavTab>(() =>
    localStorage.getItem('gamenote-studio.nav-tab') === 'files'
      ? 'files'
      : 'scene',
  );
  const rememberPanel = (key: string, open: boolean) => {
    localStorage.setItem(`gamenote-studio.panel.${key}`, open ? '1' : '0');
  };
  const openNav = (tab: NavTab) => {
    setNavTab(tab);
    setNavOpen(true);
    rememberPanel('nav-open', true);
    localStorage.setItem('gamenote-studio.nav-tab', tab);
  };
  const [managerOpen, setManagerOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historySnapshots, setHistorySnapshots] = useState<
    { name: string; updatedAt: number }[]
  >([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [uiTheme, setUiTheme] = useState<UiTheme>(loadUiTheme);
  const [uiDensity, setUiDensity] = useState<UiDensity>(loadUiDensity);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiConfig, setAiConfig] = useState<AiConfig>(() => loadAiConfig());
  const [updatePrefs, setUpdatePrefs] = useState<UpdatePrefs>(() =>
    loadUpdatePrefs(),
  );
  const [mcpOpen, setMcpOpen] = useState(false);
  const [graphOpen, setGraphOpen] = useState(false);
  const [mcpAutoSync, setMcpAutoSync] = useState(
    () => localStorage.getItem('gamenote-studio.mcp-auto-sync') === '1',
  );
  const [mcpStatus, setMcpStatus] = useState<McpSyncStatus>('off');
  const [mcpLastSyncAt, setMcpLastSyncAt] = useState('');
  const [mcpPending, setMcpPending] = useState<{
    key: string;
    document: CanvasDocument;
  } | null>(null);
  const [mcpBusy, setMcpBusy] = useState(false);
  const [mcpProjectPath, setMcpProjectPath] = useState(
    () => localStorage.getItem('gamenote-studio.mcp-project-path') ?? '',
  );
  const [mcpServerPath, setMcpServerPath] = useState(
    () => localStorage.getItem('gamenote-studio.mcp-server-path') ?? '',
  );
  const [saveTarget, setSaveTarget] = useState<
    'cache' | 'canvas' | 'content'
  >('cache');
  const [projectBusy, setProjectBusy] = useState(false);
  const [routeStack, setRouteStack] = useState<CanvasRoute[]>(
    () => saved?.routes ?? [],
  );
  const [canvasMenuOpen, setCanvasMenuOpen] = useState(false);
  // 项目切换挂在底部状态栏，不再占顶栏。
  const [projectMenuOpen, setProjectMenuOpen] = useState(false);
  // 顶栏画布名就地改名：标题栏只显示名字，双击进入编辑。
  const [canvasTitleEditing, setCanvasTitleEditing] = useState(false);
  const [canvasTitleDraft, setCanvasTitleDraft] = useState('');
  const [canvasPrompt, setCanvasPrompt] = useState<{
    center: { x: number; y: number };
    open: boolean;
  } | null>(null);
  const [canvasPromptName, setCanvasPromptName] = useState('');
  const [creatingCanvas, setCreatingCanvas] = useState(false);
  const [orphanScan, setOrphanScan] = useState<{
    files: { path: string; size: number }[];
    selected: string[];
    busy: boolean;
  } | null>(null);
  /** 最近一次扫描出的未引用内容文件，资源库会把它们标灰。 */
  const [unusedScan, setUnusedScan] = useState<{
    projectId: string;
    paths: Set<string>;
  } | null>(null);
  const [canvasTree, setCanvasTree] = useState<CanvasTreeItem[]>([]);
  const [canvasMetaLoading, setCanvasMetaLoading] = useState(false);
  const [canvasMetaVersion, setCanvasMetaVersion] = useState(0);
  const [canvasDirty, setCanvasDirty] = useState<Record<string, boolean>>({});
  const [sourcePrompt, setSourcePrompt] = useState<SourceChangePrompt | null>(
    null,
  );
  const [openEditorIds, setOpenEditorIds] = useState<string[]>([]);
  const [activeEditorId, setActiveEditorId] = useState<string | null>(null);
  const [viewerNodeId, setViewerNodeId] = useState<string | null>(null);
  // 顶栏「更多」：新建画布 / 保存 / 导出 / 设置等低频动作。
  const [topbarMenuOpen, setTopbarMenuOpen] = useState(false);
  // 拖动节点时的对齐辅助线（画布坐标）。
  const [helperLines, setHelperLines] = useState<{
    vertical: { x: number; from: number; to: number } | null;
    horizontal: { y: number; from: number; to: number } | null;
  } | null>(null);
  const [mindLayout, setMindLayout] = useState<MindLayout>(() => {
    const stored = localStorage.getItem('gamenote-studio.mind-layout');
    return stored === 'rl' || stored === 'tb' || stored === 'radial'
      ? stored
      : 'lr';
  });
  const [edgeVisual, setEdgeVisual] = useState<EdgeVisual>(() => {
    try {
      const raw = localStorage.getItem('gamenote-studio.edge-visual');
      if (!raw) return DEFAULT_EDGE_VISUAL;
      const parsed = JSON.parse(raw) as Partial<EdgeVisual>;
      return {
        shape:
          parsed.shape === 'step' || parsed.shape === 'straight'
            ? parsed.shape
            : 'curve',
        arrow:
          parsed.arrow === 'none' || parsed.arrow === 'both'
            ? parsed.arrow
            : 'end',
        dashed: Boolean(parsed.dashed),
        width:
          typeof parsed.width === 'number'
            ? Math.min(6, Math.max(1, parsed.width))
            : 2,
      };
    } catch {
      return DEFAULT_EDGE_VISUAL;
    }
  });
  const [collapsedIds, setCollapsedIds] = useState<Set<string>>(
    () => new Set(),
  );
  const [showIndex, setShowIndex] = useState(
    () => localStorage.getItem('gamenote-studio.show-index') !== '0',
  );
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [nodeMenu, setNodeMenu] = useState<{
    x: number;
    y: number;
    flow: { x: number; y: number };
  } | null>(null);
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [layoutLocked, setLayoutLocked] = useState(
    () => localStorage.getItem('gamenote-studio.layout-locked') === '1',
  );
  const [contentFilesEnabled, setContentFilesEnabled] = useState(
    () => localStorage.getItem('gamenote-studio.content-files') !== '0',
  );
  const [connectSourceId, setConnectSourceId] = useState<string | null>(null);
  const [recentKinds, setRecentKinds] = useState<NodeKind[]>(() => {
    try {
      const raw = localStorage.getItem('gamenote-studio.recent-nodes');
      if (raw) {
        const parsed = JSON.parse(raw) as string[];
        const valid = parsed.filter((kind): kind is NodeKind =>
          NODE_BY_KIND.has(kind as NodeKind),
        );
        if (valid.length) return valid.slice(0, 6);
      }
    } catch {
      // 忽略损坏的本地记录。
    }
    return ['text', 'note', 'image', 'markdown', 'canvas'];
  });
  const [enabledModules, setEnabledModules] = useState<ModuleId[]>(
    loadEnabledModules,
  );
  const pressingRef = useRef(false);
  const hydratingRef = useRef(new Set<string>());
  const clipboardRef = useRef<AppNode[]>([]);
  const historyRef = useRef<{ past: Snapshot[]; future: Snapshot[] }>({
    past: [],
    future: [],
  });
  const lastSnapshotRef = useRef<Snapshot | null>(null);
  const lastSavedSnapshotRef = useRef<Snapshot | null>(null);
  const restoringRef = useRef(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const suppressDirtyRef = useRef(false);
  const sourceCheckRef = useRef<(id: string) => Promise<boolean>>(
    async () => true,
  );
  const canvasMetaCacheRef = useRef<Map<string, CanvasMeta>>(new Map());
  const canvasDirtyRef = useRef<Record<string, boolean>>({});
  const lastWriteHadContentRef = useRef(false);
  /** 记录每个画布最近一次快照的磁盘内容，避免自动保存刷出一堆相同快照。 */
  const lastHistorySnapshotRef = useRef(new Map<string, string>());
  /** 空画布拦截只提示一次，避免自动保存反复弹同一条。 */
  const emptyGuardWarnedRef = useRef(new Set<string>());
  const diskCleanRef = useRef(true);
  const canvasStampRef = useRef('');
  const syncBusyRef = useRef(false);
  const externalLoadRef = useRef(false);
  const initialDirtySkipRef = useRef(true);
  const connectLineRef = useRef<SVGLineElement>(null);
  const { screenToFlowPosition, fitView, zoomIn, zoomOut } = useReactFlow();
  const { zoom } = useViewport();

  // 点画布或点顶栏以外的地方时，收起顶栏浮层，不用再点一次按钮。
  useEffect(() => {
    if (!topbarMenuOpen && !canvasMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as HTMLElement | null;
      if (topbarMenuOpen && target?.closest('.topbar-more')) {
        // 顶栏「更多」自己处理开关。
      } else if (topbarMenuOpen) {
        setTopbarMenuOpen(false);
      }
      if (
        canvasMenuOpen &&
        !target?.closest('.topbar-canvas-title')
      ) {
        setCanvasMenuOpen(false);
      }
    };
    window.addEventListener('pointerdown', onPointerDown, true);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [topbarMenuOpen, canvasMenuOpen]);

  const activeProject =
    projects.find((entry) => entry.id === activeProjectId) ?? null;
  const [projectPacks, setProjectPacks] =
    useState<LoadedNodePacks>(EMPTY_NODE_PACKS);
  const [packsLoadedFor, setPacksLoadedFor] = useState('');
  const [packReloadToken, setPackReloadToken] = useState(0);
  const [activePack, setActivePack] = useState<{
    packId: string;
    kind: string;
  } | null>(null);
  const packProjectId = activeProject?.authorized ? activeProject.id : '';
  const visibleProjectPacks = packProjectId
    ? projectPacks
    : EMPTY_NODE_PACKS;
  const packsBusy = Boolean(packProjectId) && packsLoadedFor !== packProjectId;

  // 节点包只从当前项目读取；换项目或手动重扫时更新，不联网。
  useEffect(() => {
    let cancelled = false;
    if (!activeProject || !activeProject.authorized) return;
    void loadProjectPacks(activeProject.entries)
      .then((next) => {
        if (cancelled) return;
        setProjectPacks(next);
        setPacksLoadedFor(activeProject.id);
      })
      .catch(() => {
        if (cancelled) return;
        setProjectPacks(EMPTY_NODE_PACKS);
        setPacksLoadedFor(activeProject.id);
      });
    return () => {
      cancelled = true;
    };
  }, [activeProject, packReloadToken]);

  const recentAt = useMemo(
    () => recentProjectMap(recentProjects),
    [recentProjects],
  );
  const orderedProjects = useMemo(
    () =>
      [...projects].sort(
        (a, b) => (recentAt[b.id] ?? 0) - (recentAt[a.id] ?? 0),
      ),
    [projects, recentAt],
  );
  const currentRoute = routeStack[routeStack.length - 1] ?? null;
  const canvasPath = currentRoute?.path ?? CANVAS_FILE;
  const currentCanvasTitle = useMemo(() => {
    const meta = canvasMetaCacheRef.current.get(canvasPath);
    if (meta?.title) return meta.title;
    if (currentRoute?.title) return currentRoute.title;
    return canvasPath === CANVAS_FILE
      ? t('项目总览')
      : fileNameToTitle(canvasPath);
  }, [canvasPath, currentRoute, canvasMetaVersion, t]);

  // 项目里的所有 .gnote.json 都算画布；先出文件名，再在后台补标题和统计。
  useEffect(() => {
    if (!activeProject?.authorized) {
      setCanvasTree([]);
      setCanvasMetaLoading(false);
      return;
    }
    const files = collectCanvasFiles(activeProject.entries);
    const cache = canvasMetaCacheRef.current;
    const rebuild = () =>
      setCanvasTree(
        buildCanvasTree(files, cache, t('项目总览')),
      );
    rebuild();
    const missing = files.filter((file) => !cache.has(file.path));
    if (!missing.length) {
      setCanvasMetaLoading(false);
      return;
    }
    let cancelled = false;
    setCanvasMetaLoading(true);
    void Promise.all(
      missing.map(async (file) => {
        const meta = await readCanvasMeta(file);
        if (meta) cache.set(file.path, meta);
      }),
    )
      .then(() => {
        if (cancelled) return;
        rebuild();
        setCanvasMetaLoading(false);
        // 标题从画布文件补回来后，让顶栏和当前路由跟着更新。
        setCanvasMetaVersion((value) => value + 1);
      })
      .catch(() => {
        if (!cancelled) setCanvasMetaLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeProject, canvasMetaVersion, t]);

  // 画布文件里的标题是权威值；本机路由标题是旧缓存时以文件为准。
  useEffect(() => {
    const meta = canvasMetaCacheRef.current.get(canvasPath);
    if (!meta?.title) return;
    setRouteStack((current) => {
      if (!current.length) return current;
      const last = current[current.length - 1];
      if (last.path !== canvasPath || last.title === meta.title) {
        return current;
      }
      return [
        ...current.slice(0, -1),
        { ...last, title: meta.title },
      ];
    });
  }, [canvasPath, canvasMetaVersion]);

  const effectiveMcpStatus: McpSyncStatus = !activeProject
    ? 'noproject'
    : !mcpAutoSync
      ? 'off'
      : mcpStatus === 'off'
        ? 'idle'
        : mcpStatus;
  const mcpPendingDoc =
    mcpPending &&
    mcpPending.key === `${activeProjectId ?? ''}:${canvasPath}`
      ? mcpPending.document
      : null;
  const openEditorNodes = useMemo(
    () =>
      openEditorIds
        .map((id) => nodes.find((node) => node.id === id))
        .filter((node): node is AppNode => Boolean(node)),
    [nodes, openEditorIds],
  );
  const viewerNode = nodes.find((node) => node.id === viewerNodeId) ?? null;

  const editorWindowTabs = useMemo(
    () =>
      openEditorNodes.map((node) => ({
        id: node.id,
        title: editorWindowTitle(node, lang),
        kind: node.type ?? 'text',
      })),
    // 语言切换后窗口标题要重新翻译。
    [openEditorNodes, lang],
  );

  const effectiveActiveEditorId = useMemo(
    () =>
      openEditorNodes.some((node) => node.id === activeEditorId)
        ? activeEditorId
        : null,
    [activeEditorId, openEditorNodes],
  );

  const hiddenByCollapse = useMemo(
    () => collectDescendants(collapsedIds, edges),
    [collapsedIds, edges],
  );
  const hiddenIds = useMemo(() => {
    const ids = new Set<string>();
    for (const node of nodes) {
      if (node.hidden) ids.add(node.id);
    }
    for (const id of hiddenByCollapse) ids.add(id);
    return ids;
  }, [nodes, hiddenByCollapse]);
  const visibleNodes = useMemo(
    () => nodes.filter((node) => !hiddenIds.has(node.id)),
    [nodes, hiddenIds],
  );
  const visibleEdges = useMemo(
    () =>
      edges.filter(
        (edge) =>
          !hiddenIds.has(edge.source) && !hiddenIds.has(edge.target),
      ),
    [edges, hiddenIds],
  );
  // 布局锁定时，节点级 draggable 会被显式关掉，
  // 这样即使之前手动解锁过单个节点，也不会被拖动。
  const displayNodes = useMemo<AppNode[]>(
    () =>
      visibleNodes.map((node) => {
        const className = [
          node.className,
          connectSourceId === node.id ? 'is-connect-source' : '',
        ]
          .filter(Boolean)
          .join(' ');
        // data 浅拷贝让切换语言时节点内容区也重新渲染，而画布状态不受影响。
        const data = { ...node.data } as AppNode['data'];
        if (!layoutLocked && className !== node.className) {
          return { ...node, data, className: className || undefined };
        }
        return {
          ...node,
          data,
          draggable: layoutLocked ? false : node.draggable,
          connectable: layoutLocked ? false : node.connectable,
          className: className || undefined,
        };
      }) as AppNode[],
    [visibleNodes, layoutLocked, connectSourceId, lang],
  );
  const nodeById = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes],
  );
  const numberMap = useMemo(
    () => computeNodeNumbers(visibleNodes, visibleEdges),
    [visibleNodes, visibleEdges],
  );
  // 用全量连线统计子节点，折叠后仍然保留“展开”按钮。
  const childCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const edge of edges) {
      counts.set(edge.source, (counts.get(edge.source) ?? 0) + 1);
    }
    return counts;
  }, [edges]);
  const hiddenNodes = useMemo(
    () => nodes.filter((node) => node.hidden),
    [nodes],
  );

  const selectedNode = visibleNodes.find((node) => node.selected) ?? null;
  const selectedNodeSource = selectedNode
    ? nodeSourceFor(selectedNode, contentFilesEnabled)
    : null;
  const selectedNodes = useMemo(
    () => visibleNodes.filter((node) => node.selected),
    [visibleNodes],
  );
  // 节点树只关心 id，单独算一份，避免树跟着节点内容重渲染。
  const selectedNodeIds = useMemo(
    () => new Set(selectedNodes.map((node) => node.id)),
    [selectedNodes],
  );
  const selectedEdges = useMemo(
    () => visibleEdges.filter((edge) => edge.selected),
    [visibleEdges],
  );
  const activeEdgeVisual =
    selectedEdges.length > 0
      ? readEdgeVisual(selectedEdges[selectedEdges.length - 1])
      : edgeVisual;
  const selectedPair = useMemo(() => {
    const first = selectedEdges[0];
    if (!first || !first.source || !first.target) {
      return { hasReverse: false, label: '' };
    }
    const reverse = edges.find(
      (edge) =>
        edge.id !== first.id &&
        edge.source === first.target &&
        edge.target === first.source,
    );
    return {
      hasReverse: Boolean(reverse),
      label: readEdgePair(reverse ?? first).label,
    };
  }, [selectedEdges, edges]);
  const selectedEdgeEndpoints = useMemo(() => {
    const first = selectedEdges[0];
    if (!first) return undefined;
    const source = nodes.find((node) => node.id === first.source);
    const target = nodes.find((node) => node.id === first.target);
    return {
      source: source ? displayNodeName(source) : translate('起点'),
      target: target ? displayNodeName(target) : translate('终点'),
    };
  }, [selectedEdges, nodes]);
  const fileStorageStats = useMemo(() => {
    let fileBacked = 0;
    let inline = 0;
    for (const node of nodes) {
      if (!isFileCapableNode(node)) continue;
      if (isFileBackedNode(node, contentFilesEnabled)) fileBacked += 1;
      else inline += 1;
    }
    return { fileBacked, inline };
  }, [nodes, contentFilesEnabled]);
  const allLocked =
    selectedNodes.length > 0 &&
    selectedNodes.every((node) => node.draggable === false);
  const activeToolInfo = activeTool
    ? (NODE_BY_KIND.get(activeTool) ?? null)
    : null;
  const activePackEntry = activePack
    ? findPackNode(visibleProjectPacks.packs, activePack.packId, activePack.kind)
    : null;
  const activeToolSize = activeTool
    ? NODE_SIZE[activeTool]
    : activePackEntry
      ? (activePackEntry.definition.size ?? { width: 360, height: 280 })
      : null;
  const activeToolLabel = activeToolInfo
    ? t(activeToolInfo.label)
    : activePackEntry
      ? packText(activePackEntry.definition.name, lang) ||
        activePackEntry.definition.kind
      : '';

  useEffect(() => {
    // 首帧时检查器还没把画布挤窄，fitView 会算错；等布局稳定后再适配一次。
    const timer = window.setTimeout(() => {
      void fitView({ padding: '6%', duration: 180, maxZoom: 0.9 });
    }, 160);
    return () => window.clearTimeout(timer);
  }, [fitView]);

  const persistCurrentWorkspace = useCallback(() => {
    try {
      writeWorkspaceCache(nodes, edges, routeStack, activeProjectId);
      return true;
    } catch {
      return false;
    }
  }, [nodes, edges, routeStack, activeProjectId]);

  const setCanvasDirtyFlag = useCallback((path: string, dirty: boolean) => {
    if (!path) return;
    const current = canvasDirtyRef.current;
    if (Boolean(current[path]) === dirty) return;
    const next = { ...current };
    if (dirty) next[path] = true;
    else delete next[path];
    canvasDirtyRef.current = next;
    setCanvasDirty(next);
  }, []);

  const rememberCanvasMeta = useCallback((meta: CanvasMeta) => {
    canvasMetaCacheRef.current.set(meta.path, meta);
    setCanvasMetaVersion((value) => value + 1);
  }, []);

  const resetCanvasHistory = useCallback(
    (nextNodes: AppNode[], nextEdges: Edge[]) => {
      historyRef.current = { past: [], future: [] };
      const snapshot = { nodes: nextNodes, edges: nextEdges };
      lastSnapshotRef.current = snapshot;
      lastSavedSnapshotRef.current = snapshot;
      restoringRef.current = false;
    },
    [],
  );

  useEffect(() => {
    // 切换画布 / 项目时，状态是“整块换进来”的，不应该被当成用户改动。
    if (suppressDirtyRef.current) {
      suppressDirtyRef.current = false;
      setIsSaved(true);
      setSaveError(false);
      diskCleanRef.current = true;
      lastSavedSnapshotRef.current = { nodes, edges };
      setCanvasDirtyFlag(canvasPath, false);
      setSaveTarget('canvas');
      return;
    }
    if (initialDirtySkipRef.current) {
      initialDirtySkipRef.current = false;
      lastSavedSnapshotRef.current = { nodes, edges };
      return;
    }
    const snapshot = { nodes, edges };
    const baseline = lastSavedSnapshotRef.current;
    // 正在从项目文件补回媒体内容：这属于“载入”而不是用户改动，
    // 顺便把基线对齐到当前内容，避免补载完成后一直显示未保存。
    if (hydratingRef.current.size > 0) {
      lastSavedSnapshotRef.current = snapshot;
      setIsSaved(true);
      return;
    }
    if (baseline && sameCanvasContent(baseline, snapshot)) {
      // 只改了选中、测量等临时状态：保持“已保存”，不点亮未保存点。
      setIsSaved(true);
      return;
    }
    diskCleanRef.current = externalLoadRef.current ? true : false;
    externalLoadRef.current = false;
    setSaveTarget('cache');
    setIsSaved(false);
    setCanvasDirtyFlag(canvasPath, true);
    const timer = window.setTimeout(() => {
      try {
        writeWorkspaceCache(nodes, edges, routeStack, activeProjectId);
        if (!diskCleanRef.current && activeProjectId) {
          markRecovery(activeProjectId, {
            updatedAt: Date.now(),
            canvasPath,
            canvasTitle: currentCanvasTitle,
          });
        }
        setIsSaved(true);
        setSaveError(false);
      } catch {
        setIsSaved(false);
        setSaveError(true);
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [
    nodes,
    edges,
    routeStack,
    activeProjectId,
    canvasPath,
    currentCanvasTitle,
    setCanvasDirtyFlag,
  ]);

  // 历史记录：改动停下来之后记一个快照，拖拽过程不会塞满撤销栈。
  useEffect(() => {
    const snapshot: Snapshot = { nodes, edges };
    if (!lastSnapshotRef.current) {
      lastSnapshotRef.current = snapshot;
      return;
    }
    if (restoringRef.current) {
      restoringRef.current = false;
      lastSnapshotRef.current = snapshot;
      return;
    }
    const timer = window.setTimeout(() => {
      const previous = lastSnapshotRef.current;
      if (!previous) return;
      if (sameCanvasContent(previous, snapshot)) {
        // 只是选中状态变了：更新基线，但不制造撤销步骤。
        lastSnapshotRef.current = snapshot;
        return;
      }
      const history = historyRef.current;
      history.past.push(previous);
      if (history.past.length > 80) history.past.shift();
      history.future = [];
      lastSnapshotRef.current = snapshot;
    }, 420);
    return () => window.clearTimeout(timer);
  }, [nodes, edges]);

  const toastTimerRef = useRef<number | null>(null);
  const showToast = useCallback((message: string) => {
    setToast(message);
    // 清掉上一条的定时器：否则旧提示的计时会把新提示提前清空。
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2200);
  }, []);

  const rescanNodePacks = useCallback(async () => {
    if (!activeProject) return;
    setPacksLoadedFor('');
    if (activeProject.handle) {
      try {
        const refreshed = withSampleAlias(
          await scanProject(activeProject.handle, activeProject.id),
        );
        setProjects((current) =>
          current.map((item) =>
            item.id === refreshed.id ? refreshed : item,
          ),
        );
      } catch {
        showToast(t('重新扫描节点包失败'));
      }
    }
    setPackReloadToken((value) => value + 1);
  }, [activeProject, showToast]);

  // 布局锁定时，所有会改变节点位置、尺寸或数量的操作都走这里。
  const guardLayout = useCallback(() => {
    if (!layoutLocked) return false;
    showToast(t('布局已锁定，先解锁再调整'));
    return true;
  }, [layoutLocked, showToast]);

  useEffect(() => {
    applyUiTheme(uiTheme);
    localStorage.setItem(THEME_KEY, uiTheme);
  }, [uiTheme]);

  useEffect(() => {
    applyUiDensity(uiDensity);
    localStorage.setItem(DENSITY_KEY, uiDensity);
  }, [uiDensity]);

  useEffect(() => {
    localStorage.setItem('gamenote-studio.show-index', showIndex ? '1' : '0');
  }, [showIndex]);

  useEffect(() => {
    localStorage.setItem('gamenote-studio.mind-layout', mindLayout);
  }, [mindLayout]);

  useEffect(() => {
    localStorage.setItem(
      'gamenote-studio.edge-visual',
      JSON.stringify(edgeVisual),
    );
  }, [edgeVisual]);

  // 旧画布里的连线也统一换成可调节的浮动连线。
  useEffect(() => {
    setEdges((current) =>
      current.map((edge) =>
        edge.type === 'floating'
          ? edge
          : withEdgeVisual(edge, edgeVisual),
      ),
    );
  }, []);

  const applyEdgeVisual = useCallback(
    (patch: Partial<EdgeVisual>, all = false) => {
      const base =
        !all && selectedEdges.length
          ? readEdgeVisual(selectedEdges[selectedEdges.length - 1])
          : edgeVisual;
      const next = { ...base, ...patch };
      setEdgeVisual(next);
      const targets =
        all || selectedEdges.length === 0 ? edges : selectedEdges;
      const ids = new Set(targets.map((edge) => edge.id));
      setEdges((current) =>
        current.map((edge) =>
          ids.has(edge.id) ? withEdgeVisual(edge, next) : edge,
        ),
      );
    },
    [edgeVisual, edges, selectedEdges, setEdges],
  );

  const updateSelectedEdgeLabel = useCallback(
    (label: string) => {
      setEdges((current) =>
        current.map((edge) =>
          edge.selected ? { ...edge, label } : edge,
        ),
      );
    },
    [setEdges],
  );

  const deleteSelectedEdges = useCallback(() => {
    if (guardLayout()) return;
    setEdges((current) => {
      const remaining = current.filter((edge) => !edge.selected);
      const counts = new Map<string, number>();
      for (const edge of remaining) {
        const pairId = readEdgePair(edge).pairId;
        if (pairId) counts.set(pairId, (counts.get(pairId) ?? 0) + 1);
      }
      return remaining.map((edge) => {
        const pairId = readEdgePair(edge).pairId;
        return pairId && (counts.get(pairId) ?? 0) < 2
          ? clearPair(edge)
          : edge;
      });
    });
  }, [setEdges, guardLayout]);

  const toggleBidirectional = useCallback(() => {
    if (guardLayout()) return;
    const edge = selectedEdges[0];
    if (!edge) return;
    setEdges((current) => {
      const picked = current.find((item) => item.id === edge.id) ?? edge;
      const reverse = current.find(
        (item) =>
          item.id !== picked.id &&
          item.source === picked.target &&
          item.target === picked.source,
      );
      if (reverse) {
        return current
          .filter((item) => item.id !== reverse.id)
          .map((item) =>
            item.id === picked.id ? clearPair(item) : item,
          );
      }
      const pairId = `pair-${crypto.randomUUID()}`;
      const label = readEdgePair(picked).label;
      const forward = current.map((item) =>
        item.id === picked.id
          ? writeEdgePair(item, {
              offset: DEFAULT_PAIR_OFFSET,
              pairId,
              primary: true,
              label,
            })
          : item,
      );
      return [
        ...forward,
        writeEdgePair(
          {
            ...picked,
            id: `edge-${crypto.randomUUID()}`,
            source: picked.target,
            target: picked.source,
            selected: false,
            label: '',
          },
          {
            offset: DEFAULT_PAIR_OFFSET,
            pairId,
            primary: false,
            label,
          },
        ),
      ];
    });
  }, [guardLayout, selectedEdges, setEdges]);

  const updateDefaultEdgeVisual = useCallback(
    (patch: Partial<EdgeVisual>) => {
      const next = { ...edgeVisual, ...patch };
      setEdgeVisual(next);
      localStorage.setItem(
        'gamenote-studio.edge-visual',
        JSON.stringify(next),
      );
    },
    [edgeVisual],
  );

  const updatePairLabel = useCallback(
    (label: string) => {
      setEdges((current) => {
        const first = current.find((edge) => edge.selected);
        if (!first) return current;
        const pairId = readEdgePair(first).pairId;
        const ids = new Set<string>([first.id]);
        for (const edge of current) {
          if (edge.id === first.id) continue;
          if (
            (pairId && readEdgePair(edge).pairId === pairId) ||
            (edge.source === first.target && edge.target === first.source)
          ) {
            ids.add(edge.id);
          }
        }
        return current.map((edge) =>
          ids.has(edge.id) ? writeEdgePair(edge, { label }) : edge,
        );
      });
    },
    [setEdges],
  );

  const actuallyOpenEditor = useCallback(
    (id: string) => {
      setOpenEditorIds((current) => {
        const valid = current.filter((entry) =>
          nodes.some((node) => node.id === entry),
        );
        return valid.includes(id) ? valid : [...valid, id];
      });
      setActiveEditorId(id);
    },
    [nodes],
  );

  const openEditorWindow = useCallback(
    (id: string) => {
      const node = nodes.find((entry) => entry.id === id);
      if (!node) return;
      if (node.draggable === false) {
        showToast(t('节点已锁定，先解锁再编辑'));
        return;
      }
      if ((node.type as string) === 'missing') {
        showToast(t('安装节点包后才能编辑这个节点'));
        return;
      }
      if (node.type === 'packnode') {
        const data = node.data as { packId?: string; kind?: string };
        if (
          !data.packId ||
          !data.kind ||
          !findPackNode(visibleProjectPacks.packs, data.packId, data.kind)
        ) {
          showToast(t('安装节点包后才能编辑这个节点'));
          return;
        }
      }
      void (async () => {
        const proceed = await sourceCheckRef.current(id);
        if (proceed) actuallyOpenEditor(id);
      })();
    },
    [nodes, showToast, actuallyOpenEditor, visibleProjectPacks.packs],
  );

  const closeEditorWindow = useCallback(
    (id: string) => {
      const index = openEditorNodes.findIndex((node) => node.id === id);
      if (index < 0) return;
      const next = openEditorNodes
        .filter((node) => node.id !== id)
        .map((node) => node.id);
      setOpenEditorIds(next);
      if (effectiveActiveEditorId === id) {
        setActiveEditorId(next[index] ?? next[next.length - 1] ?? null);
      }
    },
    [effectiveActiveEditorId, openEditorNodes],
  );

  const openMediaViewer = useCallback(
    (id: string) => {
      const node = nodes.find((entry) => entry.id === id);
      if (node?.draggable === false) {
        showToast(t('节点已锁定，先解锁再播放'));
        return;
      }
      setViewerNodeId(id);
    },
    [nodes, showToast],
  );

  // 某些浏览器把“双击画布里的 <video>”当成全屏手势，这里统一拦掉。
  useEffect(() => {
    const preventVideoFullscreen = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest?.('.react-flow__node video')) {
        event.preventDefault();
      }
    };
    const exitNodeFullscreen = () => {
      const element = document.fullscreenElement as HTMLElement | null;
      if (element?.closest?.('.react-flow__node')) {
        void document.exitFullscreen();
      }
    };
    document.addEventListener('dblclick', preventVideoFullscreen, true);
    document.addEventListener('fullscreenchange', exitNodeFullscreen);
    return () => {
      document.removeEventListener('dblclick', preventVideoFullscreen, true);
      document.removeEventListener('fullscreenchange', exitNodeFullscreen);
    };
  }, []);

  /* -------------------------- 画布文件 -------------------------- */

  const writeCanvasForProject = useCallback(
    async (
      target: GameProject,
      title: string,
      nextNodes: AppNode[],
      nextEdges: Edge[],
      path = CANVAS_FILE,
      options?: { snapshot?: boolean },
    ): Promise<boolean> => {
      if (!target.handle) {
        showToast(t('这个项目没有可写入的文件夹句柄'));
        return false;
      }
      try {
        const state = await folderPermission(target.handle, 'readwrite');
        const granted =
          state === 'granted'
            ? state
            : await requestFolderPermission(target.handle, 'readwrite');
        if (granted !== 'granted') {
          showToast(t('没有写入权限，画布只保存在本地缓存'));
          return false;
        }

        const entry = findProjectFile(target.entries, path);
        // 覆盖前先留下旧画布与旧内容文件，用于「恢复上一版」和重命名清理。
        let previousText = '';
        if (entry) {
          try {
            previousText = await readProjectText(entry);
          } catch {
            // 读不到旧文件就当作首次保存。
          }
        }
        const previousDoc = previousText
          ? parseCanvas(previousText)
          : null;
        if (options?.snapshot !== false && previousText.trim()) {
          const key = `${target.id}:${path}`;
          if (lastHistorySnapshotRef.current.get(key) !== previousText) {
            lastHistorySnapshotRef.current.set(key, previousText);
            // 快照要自带正文，后面清理旧内容文件时才不会丢数据。
            const snapshotText = previousDoc
              ? serializeCanvas(
                  previousDoc.title,
                  await hydrateNodeContents(
                    previousDoc.nodes,
                    (contentPath) =>
                      readProjectPath(target.handle!, contentPath),
                    (type, node) =>
                      createNode(type, node.position).data as Record<
                        string,
                        unknown
                      >,
                  ),
                  previousDoc.edges,
                )
              : previousText;
            await snapshotProjectFile(target.handle, path, snapshotText);
          }
        }

        // 指向项目文件的节点要把正文写回原文件，否则修改只活在画布里。
        // 只写真正变过的：没改的节点不碰磁盘，避免无谓的时间戳变动。
        const sourceWrites = await buildSourceWrites(
          target,
          nextNodes,
          contentFilesEnabled,
        );
        (window as unknown as Record<string, unknown>).__gnSrcWrites = sourceWrites.map((w) => w.path);
        for (const write of sourceWrites) {
          await writeProjectFileAt(
            target.handle,
            write.path,
            write.text,
          );
        }

        const prepared = buildNodeContentFiles(nextNodes, contentFilesEnabled);
        lastWriteHadContentRef.current =
          prepared.files.length > 0 || sourceWrites.length > 0;
        for (const file of prepared.files) {
          await writeProjectFileAt(target.handle, file.path, file.text);
        }
        /*
         * 只有“同一个节点换了文件名”（改名 / 换格式）才自动删旧文件，因为内容已经
         * 写进新文件。节点被删除时保留旧文件，交给资源库的「清理未使用资源」，
         * 避免删卡片时把正文一起悄悄删掉。
         */
        const staleContentPaths = new Set<string>();
        if (previousDoc) {
          const nextPathByNode = new Map<string, string>();
          for (const node of prepared.nodes) {
            const marker = readContentMarker(node);
            if (marker) nextPathByNode.set(node.id, marker.path);
          }
          for (const node of previousDoc.nodes) {
            const marker = readContentMarker(node);
            const nextPath = nextPathByNode.get(node.id);
            if (marker && nextPath && nextPath !== marker.path) {
              staleContentPaths.add(marker.path);
            }
          }
        }
        // 内容文件写完后再取时间戳，一并写进画布；下次启动才能发现外部改动。
        const stampedNodes = await stampNodesFromProject(
          target,
          prepared.nodes,
          contentFilesEnabled,
          true,
        );
        const text = serializeCanvas(title, stampedNodes, nextEdges);
        if (entry) {
          const writable = await entry.handle.createWritable();
          await writable.write(text);
          await writable.close();
        } else {
          const name = path.includes('/')
            ? path.split('/').pop() ?? CANVAS_FILE
            : path;
          await writeProjectFile(target.handle, name, text);
        }
        for (const stale of staleContentPaths) {
          await removeProjectPath(target.handle, stale);
        }
        // 记下刚写出的时间戳：之后磁盘再变就是外部改动，需要先提示。
        try {
          const parts = path.split('/').filter(Boolean);
          const name = parts.pop() ?? CANVAS_FILE;
          let directory = target.handle;
          for (const part of parts) {
            directory = await directory.getDirectoryHandle(part);
          }
          const written = await (
            await directory.getFileHandle(name)
          ).getFile();
          canvasStampRef.current = `${written.lastModified}:${written.size}`;
        } catch {
          // 读不到时间戳不影响写入本身，下次保存再补。
        }
        return true;
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : t('写入项目失败'),
        );
        return false;
      }
    },
    [showToast, contentFilesEnabled],
  );

  const canvasEntry = useMemo(() => {
    if (!activeProject) return null;
    return (
      findProjectFile(activeProject.entries, canvasPath) ??
      findCanvasFile(activeProject.entries)
    );
  }, [activeProject, canvasPath]);

  const readCanvasContentFile = useCallback(
    async (path: string): Promise<string | null> => {
      if (!activeProject) return null;
      const file = findProjectFile(activeProject.entries, path);
      if (!file) return null;
      try {
        return await readProjectText(file);
      } catch {
        return null;
      }
    },
    [activeProject],
  );

  const saveCanvasToProject = useCallback(
    async (
      target?: GameProject,
      options?: {
        silent?: boolean;
        checkDisk?: boolean;
        /** 用户明确选择「保留我的改动」时跳过磁盘比对。 */
        overwrite?: boolean;
      },
    ) => {
      const project = target ?? activeProject;
      if (!project) {
        showToast(t('先接入一个项目文件夹'));
        return false;
      }
      if (syncBusyRef.current) return false;
      syncBusyRef.current = true;
      setProjectBusy(true);
      try {
        // 写盘前先看磁盘有没有新改动；有就停下来让用户选，绝不静默覆盖。
        // 用户已经在冲突提示里选了「保留我的改动」时才允许强制覆盖。
        if (canvasEntry && !options?.overwrite) {
          // MCP 轮询可能已经读过磁盘改动并记下了时间戳；此时仍不能直接写盘。
          if (mcpPendingDoc) {
            showToast(t('磁盘上的画布有外部改动，先处理冲突再写盘'));
            return false;
          }
          const diskStamp = await readDiskStamp(canvasEntry);
          if (diskStamp) {
            const formatted = formatStamp(diskStamp);
            if (
              canvasStampRef.current &&
              formatted !== canvasStampRef.current
            ) {
              const document = await readCanvasFile(
                canvasEntry,
                project.id,
                readCanvasContentFile,
              );
              if (document) {
                canvasStampRef.current = formatted;
                setMcpPending({
                  key: `${project.id}:${canvasPath}`,
                  document,
                });
                setMcpStatus('conflict');
                showToast(
                  options?.silent
                    ? t('检测到磁盘上的新改动，已暂停自动写盘')
                    : t('磁盘上的画布有外部改动，先处理冲突再写盘'),
                );
              }
              return false;
            }
          }
        }

        // 空画布不能悄悄把文件里的内容清掉：先读盘确认，再让用户决定。
        if (canvasEntry && nodes.length === 0 && edges.length === 0) {
          let diskDocument: CanvasDocument | null = null;
          try {
            diskDocument = parseCanvas(await readProjectText(canvasEntry));
          } catch {
            diskDocument = null;
          }
          if (diskDocument && diskDocument.nodes.length > 0) {
            if (options?.silent) {
              const key = `${project.id}:${canvasPath}`;
              if (!emptyGuardWarnedRef.current.has(key)) {
                emptyGuardWarnedRef.current.add(key);
                showToast(
                  t('画布是空的，已暂停自动写盘，避免覆盖文件里的内容'),
                );
              }
              return false;
            }
            const overwrite = window.confirm(
              t(
                '当前画布是空的，但项目文件里已有 {count} 个节点。继续保存会把文件清空，确定吗？',
                { count: diskDocument.nodes.length },
              ),
            );
            if (!overwrite) {
              showToast(t('已取消保存，文件内容保持不变'));
              return false;
            }
          }
        }

        const saved = await writeCanvasForProject(
          project,
          currentCanvasTitle,
          nodes,
          edges,
          canvasPath,
          { snapshot: !options?.silent },
        );
        if (!saved) return false;
        emptyGuardWarnedRef.current.delete(`${project.id}:${canvasPath}`);

        diskCleanRef.current = true;
        lastSavedSnapshotRef.current = { nodes, edges };
        clearRecovery(project.id);
        setRecovery(null);
        setCanvasDirtyFlag(canvasPath, false);
        setSaveTarget(lastWriteHadContentRef.current ? 'content' : 'canvas');
        setIsSaved(true);
        setSaveError(false);
        rememberCanvasMeta({
          path: canvasPath,
          title: currentCanvasTitle,
          nodeCount: nodes.length,
          edgeCount: edges.length,
          updatedAt: new Date().toISOString(),
        });
        setMcpLastSyncAt(syncTimeLabel());

        // 把刚写入的时间戳同步回内存，本机缓存下次启动才能继续检测外部改动。
        const stamped = await stampNodesFromProject(
          project,
          nodes,
          contentFilesEnabled,
          true,
        );
        const stampChanged = stamped.some(
          (node, index) => node.sourceStamp !== nodes[index].sourceStamp,
        );
        if (stampChanged) {
          setNodes(stamped);
          try {
            writeWorkspaceCache(
              stamped,
              edges,
              routeStack,
              project.id,
            );
          } catch {
            // 缓存写不进去不影响项目文件，下次保存再试。
          }
        }

        let entry =
          findProjectFile(project.entries, canvasPath) ??
          findCanvasFile(project.entries);
        if (project.handle) {
          try {
            const refreshed = withSampleAlias(
              await scanProject(project.handle, project.id),
            );
            setProjects((current) =>
              current.map((item) =>
                item.id === project.id ? refreshed : item,
              ),
            );
            entry =
              findProjectFile(refreshed.entries, canvasPath) ??
              findCanvasFile(refreshed.entries) ??
              entry;
          } catch {
            // 刷新目录失败不影响已经写入的文件。
          }
        }
        if (entry) {
          const stamp = await readDiskStamp(entry);
          if (stamp) canvasStampRef.current = formatStamp(stamp);
        }

        if (!options?.silent) {
          showToast(t('已写入项目：{path}', { path: canvasPath }));
        }
        return true;
      } finally {
        syncBusyRef.current = false;
        setProjectBusy(false);
      }
    },
    [
      activeProject,
      currentCanvasTitle,
      nodes,
      edges,
      routeStack,
      canvasPath,
      canvasEntry,
      mcpPendingDoc,
      readCanvasContentFile,
      writeCanvasForProject,
      showToast,
      setCanvasDirtyFlag,
      rememberCanvasMeta,
    ],
  );

  /** 设置里的历史版本列表：打开设置时读一次当前画布的快照。 */
  const refreshHistorySnapshots = useCallback(async () => {
    const project = activeProject;
    if (!project?.handle) {
      setHistorySnapshots([]);
      return;
    }
    setHistoryLoading(true);
    try {
      setHistorySnapshots(
        await listHistorySnapshots(project.handle, canvasPath),
      );
    } finally {
      setHistoryLoading(false);
    }
  }, [activeProject, canvasPath]);

  const openSettings = useCallback(() => {
    setSettingsOpen(true);
    void refreshHistorySnapshots();
  }, [refreshHistorySnapshots]);

  const flushCurrentCanvas = useCallback(async (): Promise<boolean> => {
    if (!activeProject?.handle || !canvasEntry) return true;
    if (!canvasDirtyRef.current[canvasPath] && diskCleanRef.current) {
      return true;
    }
    if (syncBusyRef.current) {
      showToast(t('正在保存，请稍候再切换画布'));
      return false;
    }
    const ok = await saveCanvasToProject(activeProject, {
      checkDisk: true,
    });
    if (!ok) {
      showToast(t('当前画布还没写入项目，先处理冲突或保存后再切换'));
    }
    return ok;
  }, [
    activeProject,
    canvasEntry,
    canvasPath,
    saveCanvasToProject,
    showToast,
    t,
  ]);

  /**
   * 把磁盘上的画布直接换进当前视图。外部智能体写文件后走这里。
   */
  const applyExternalCanvas = useCallback(
    (document: CanvasDocument, path = canvasPath) => {
      const nextNodes = migrateLegacyNodes(document.nodes).map((node) => ({
        ...node,
        selected: false,
      }));
      const nextEdges = document.edges.map((edge) => ({
        ...edge,
        selected: false,
      }));
      suppressDirtyRef.current = true;
      resetCanvasHistory(nextNodes, nextEdges);
      setNodes(nextNodes);
      setEdges(nextEdges);
      diskCleanRef.current = true;
      externalLoadRef.current = false;
      clearRecovery(activeProjectId);
      setRecovery(null);
      setSaveTarget('canvas');
      setIsSaved(true);
      setSaveError(false);
      setCanvasDirtyFlag(path, false);
      rememberCanvasMeta({
        path,
        title: document.title,
        nodeCount: nextNodes.length,
        edgeCount: nextEdges.length,
        updatedAt: document.updatedAt,
      });
      setMcpPending(null);
      setMcpStatus('idle');
      setMcpLastSyncAt(syncTimeLabel());
    },
    [
      activeProjectId,
      canvasPath,
      resetCanvasHistory,
      setCanvasDirtyFlag,
      rememberCanvasMeta,
      setNodes,
      setEdges,
    ],
  );

  /**
   * 扫描 nodes/ 里没有被任何画布引用的内容文件。
   * 同时把当前内存节点和历史快照算进引用，避免误删还没保存的内容。
   */
  const scanUnusedContent = useCallback(async () => {
    const project = activeProject;
    if (!project?.handle) {
      showToast(t('先接入一个项目文件夹'));
      return;
    }
    setOrphanScan({ files: [], selected: [], busy: true });
    try {
      const referenced = new Set<string>();
      const remember = (list: AppNode[]) => {
        for (const node of list) {
          const marker = readContentMarker(node);
          if (marker) referenced.add(marker.path);
        }
      };
      remember(nodes);
      for (const entry of collectCanvasFiles(project.entries)) {
        const document = parseCanvas(await readProjectText(entry));
        // 有画布读不出来时宁可停下，也不能把它的内容文件当成孤儿删掉。
        if (!document) throw new Error(t('有画布无法读取，已停止清理'));
        remember(document.nodes);
      }
      // 旧快照可能仍带 __content 引用；删掉对应文件会让恢复时丢内容。
      for (const name of await listHistoryFiles(project.handle)) {
        const text = await readProjectPath(
          project.handle,
          `.gamenote/history/${name}`,
        );
        if (!text) continue;
        const document = parseCanvas(text);
        if (document) remember(document.nodes);
      }

      const files: { path: string; size: number }[] = [];
      for (const entry of collectContentFiles(project.entries)) {
        if (referenced.has(entry.path)) continue;
        let size = 0;
        try {
          size = (await entry.handle.getFile()).size;
        } catch {
          // 读不到大小就显示 0 B，不影响删除。
        }
        files.push({ path: entry.path, size });
      }
      files.sort((a, b) => a.path.localeCompare(b.path));
      setUnusedScan({
        projectId: project.id,
        paths: new Set(files.map((file) => file.path)),
      });
      setOrphanScan({
        files,
        selected: files.map((file) => file.path),
        busy: false,
      });
    } catch (error) {
      showToast(error instanceof Error ? error.message : t('扫描失败'));
      setOrphanScan(null);
    }
  }, [activeProject, nodes, showToast]);

  const deleteUnusedContent = useCallback(async () => {
    const project = activeProject;
    if (!project?.handle || !orphanScan || orphanScan.busy) return;
    const targets = orphanScan.selected;
    if (!targets.length) return;
    if (
      !window.confirm(
        t('确定删除选中的 {count} 个文件？此操作不可撤销。', {
          count: targets.length,
        }),
      )
    ) {
      return;
    }
    setOrphanScan({ ...orphanScan, busy: true });
    let removed = 0;
    for (const path of targets) {
      await removeProjectPath(project.handle, path);
      removed += 1;
    }
    try {
      const refreshed = withSampleAlias(
        await scanProject(project.handle, project.id),
      );
      setProjects((current) =>
        current.map((entry) =>
          entry.id === project.id ? refreshed : entry,
        ),
      );
    } catch {
      // 目录刷新失败不影响已经删掉的文件。
    }
    setUnusedScan(null);
    setOrphanScan(null);
    showToast(t('已清理 {count} 个未使用文件', { count: removed }));
  }, [activeProject, orphanScan, setProjects, showToast]);

  /** 从 .gamenote/history/ 恢复当前画布的某一版；不传名字时取最新。 */
  const restoreLatestSnapshot = useCallback(async (name?: string) => {
    const project = activeProject;
    if (!project?.handle) {
      showToast(t('先接入一个项目文件夹'));
      return;
    }
    const text = await readSnapshot(project.handle, canvasPath, name);
    if (!text) {
      showToast(t('还没有可恢复的历史版本'));
      return;
    }
    const document = parseCanvas(text);
    if (!document) {
      showToast(t('历史版本读取失败'));
      return;
    }
    if (
      !window.confirm(
        t('恢复上一版会替换当前画布。当前状态会先存成快照，继续吗？'),
      )
    ) {
      return;
    }
    const saved = await writeCanvasForProject(
      project,
      document.title,
      document.nodes,
      document.edges,
      canvasPath,
    );
    if (!saved) return;
    applyExternalCanvas(document);
    const entry =
      findProjectFile(project.entries, canvasPath) ??
      findCanvasFile(project.entries);
    if (entry) {
      const stamp = await readDiskStamp(entry);
      if (stamp) canvasStampRef.current = formatStamp(stamp);
    }
    showToast(t('已恢复上一版画布'));
  }, [
    activeProject,
    canvasPath,
    writeCanvasForProject,
    applyExternalCanvas,
    showToast,
  ]);

  const reloadCanvasFromDisk = useCallback(
    async (options?: { confirm?: boolean; silent?: boolean }) => {
      if (!activeProject || !canvasEntry || syncBusyRef.current) return;
      if (
        options?.confirm &&
        !diskCleanRef.current &&
        !window.confirm(
          t('这会丢弃编辑器里尚未写入磁盘的改动，确定重新载入吗？'),
        )
      ) {
        return;
      }
      syncBusyRef.current = true;
      setMcpBusy(true);
      setMcpStatus('reading');
      try {
        const document = await readCanvasFile(
          canvasEntry,
          activeProject.id,
          readCanvasContentFile,
        );
        if (!document) throw new Error('invalid canvas');
        applyExternalCanvas(document);
        const stamp = await readDiskStamp(canvasEntry);
        if (stamp) canvasStampRef.current = formatStamp(stamp);
        if (!options?.silent) showToast(t('已从磁盘载入画布'));
      } catch {
        setMcpStatus('error');
        showToast(t('读取磁盘画布失败'));
      } finally {
        syncBusyRef.current = false;
        setMcpBusy(false);
      }
    },
    [
      activeProject,
      canvasEntry,
      applyExternalCanvas,
      readCanvasContentFile,
      showToast,
    ],
  );

  const writeCanvasNow = useCallback(async () => {
    if (!activeProject) {
      showToast(t('先接入一个项目文件夹'));
      return;
    }
    await saveCanvasToProject(activeProject);
  }, [activeProject, saveCanvasToProject, showToast]);

  const toggleMcpAutoSync = useCallback(
    (next: boolean) => {
      setMcpAutoSync(next);
      localStorage.setItem(
        'gamenote-studio.mcp-auto-sync',
        next ? '1' : '0',
      );
      setMcpPending(null);
      setMcpStatus(next ? 'idle' : 'off');
      if (next && canvasEntry) {
        void readDiskStamp(canvasEntry).then((stamp) => {
          if (stamp) canvasStampRef.current = formatStamp(stamp);
        });
      }
      showToast(
        next ? t('已开启 MCP 实时同步') : t('已关闭 MCP 实时同步'),
      );
    },
    [canvasEntry, showToast],
  );

  const mcpInitKeyRef = useRef('');

  // 切换项目 / 画布时重置基线，避免把旧项目的文件时间戳当成外部改动。
  useEffect(() => {
    const key = `${activeProjectId ?? ''}:${canvasPath}`;
    if (mcpInitKeyRef.current === key) return;
    mcpInitKeyRef.current = key;
    canvasStampRef.current = '';
    diskCleanRef.current = true;
    if (!canvasEntry) return;
    let cancelled = false;
    void readDiskStamp(canvasEntry).then((stamp) => {
      if (!cancelled && stamp) canvasStampRef.current = formatStamp(stamp);
    });
    return () => {
      cancelled = true;
    };
  }, [activeProjectId, canvasPath, canvasEntry]);

  // 外部智能体改了 canvas.gnote.json：没有本地改动就自动载入，有改动就先冲突提示。
  // 这里始终轮询外部改动；「实时同步」开关只控制本地改动是否自动写回。
  useEffect(() => {
    if (!activeProject || !canvasEntry) return;

    let cancelled = false;
    let timer = 0;
    const schedule = () => {
      if (!cancelled) timer = window.setTimeout(tick, 2000);
    };
    const tick = async () => {
      if (cancelled) return;
      if (syncBusyRef.current) {
        schedule();
        return;
      }
      try {
        const stamp = await readDiskStamp(canvasEntry);
        if (cancelled) return;
        if (!stamp) {
          timer = window.setTimeout(tick, 3000);
          return;
        }
        const formatted = formatStamp(stamp);
        if (!canvasStampRef.current) {
          canvasStampRef.current = formatted;
        } else if (formatted !== canvasStampRef.current) {
          syncBusyRef.current = true;
          setMcpStatus('reading');
          try {
            const document = await readCanvasFile(
              canvasEntry,
              activeProject.id,
              readCanvasContentFile,
            );
            if (cancelled) return;
            if (!document) {
              setMcpStatus('error');
            } else if (!diskCleanRef.current) {
              canvasStampRef.current = formatted;
              setMcpPending({
                key: `${activeProject.id}:${canvasPath}`,
                document,
              });
              setMcpStatus('conflict');
              showToast(
                t('智能体更新了项目文件，点 MCP 面板里的「载入磁盘版本」查看'),
              );
            } else {
              canvasStampRef.current = formatted;
              applyExternalCanvas(document);
              showToast(t('已载入智能体写入的改动'));
            }
          } finally {
            syncBusyRef.current = false;
          }
        }
      } catch {
        if (!cancelled) setMcpStatus('error');
      }
      schedule();
    };
    void tick();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    activeProject,
    canvasEntry,
    canvasPath,
    applyExternalCanvas,
    readCanvasContentFile,
    showToast,
  ]);

  // 本地改动安静 1.5 秒后自动写盘，让智能体读到最新画布。
  useEffect(() => {
    if (!mcpAutoSync || !activeProject?.handle || !canvasEntry) return;
    if (diskCleanRef.current || mcpPendingDoc) return;
    const timer = window.setTimeout(() => {
      if (!diskCleanRef.current && !syncBusyRef.current) {
        void saveCanvasToProject(activeProject, { silent: true });
      }
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [
    nodes,
    edges,
    mcpAutoSync,
    activeProject,
    canvasEntry,
    mcpPendingDoc,
    saveCanvasToProject,
  ]);

  /**
   * 子画布卡片上显示它自己的标题、节点数和连线数。
   * 每次打开 / 返回画布时用画布索引里的最新统计刷新，卡片不会一直停在 0。
   */
  const withCanvasCardMeta = useCallback((list: AppNode[]): AppNode[] => {
    const metas = canvasMetaCacheRef.current;
    if (!metas.size) return list;
    let changed = false;
    const next = list.map((node) => {
      if (node.type !== 'canvas') return node;
      const ref = (node.data as { ref?: { path?: string } }).ref;
      const meta = ref?.path ? metas.get(ref.path) : undefined;
      if (!meta) return node;
      const data = node.data as {
        label?: string;
        nodeCount?: number;
        edgeCount?: number;
      };
      if (
        data.nodeCount === meta.nodeCount &&
        data.edgeCount === meta.edgeCount &&
        data.label === meta.title
      ) {
        return node;
      }
      changed = true;
      return {
        ...node,
        data: {
          ...node.data,
          label: meta.title || data.label,
          nodeCount: meta.nodeCount,
          edgeCount: meta.edgeCount,
        },
      } as AppNode;
    });
    return changed ? next : list;
  }, []);

  const loadCanvasEntry = useCallback(
    async (
      project: GameProject,
      entry: ProjectFile,
      mode: 'replace' | 'push',
    ) => {      const switchingCanvas =
        project.id !== activeProjectId || entry.path !== canvasPath;
      if (switchingCanvas) {
        const flushed = await flushCurrentCanvas();
        if (!flushed) return;
      }
      try {
        const document = await readCanvasFile(
          entry,
          project.id,
          async (path) => {
            const file = findProjectFile(project.entries, path);
            if (!file) return null;
            try {
              return await readProjectText(file);
            } catch {
              return null;
            }
          },
        );
        if (!document) {
          showToast(t('画布文件格式无法识别'));
          return;
        }
        const nextNodes = await stampNodesFromProject(
          project,
          migrateLegacyNodes(document.nodes),
          contentFilesEnabled,
        );
        const nextEdges = document.edges.map((edge) =>
          withEdgeVisual(edge, edgeVisual),
        );
        const route: CanvasRoute = {
          projectId: project.id,
          path: entry.path,
          title: document.title,
        };
        const crossProject = project.id !== activeProjectId;
        const existingIndex =
          mode === 'push' && !crossProject
            ? routeStack.findIndex(
                (item) =>
                  item.projectId === project.id &&
                  item.path === entry.path,
              )
            : -1;
        const nextRoutes =
          existingIndex >= 0
            ? routeStack.slice(0, existingIndex + 1)
            : mode === 'push' && !crossProject
              ? [...routeStack, route]
              : [route];

        // 跨项目打开画布时，先把当前画布收进它自己的快照。
        if (crossProject) persistCurrentWorkspace();

        suppressDirtyRef.current = true;
        resetCanvasHistory(nextNodes, nextEdges);
        setNodes(withCanvasCardMeta(nextNodes));
        setEdges(nextEdges);
        setActiveProjectId(project.id);
        localStorage.setItem(ACTIVE_PROJECT_KEY, project.id);
        setRouteStack(nextRoutes);
        setCanvasDirtyFlag(entry.path, false);
        setSaveTarget('canvas');
        setIsSaved(true);
        rememberCanvasMeta({
          path: entry.path,
          title: document.title,
          nodeCount: nextNodes.length,
          edgeCount: nextEdges.length,
          updatedAt: document.updatedAt,
        });
        try {
          writeWorkspaceCache(nextNodes, nextEdges, nextRoutes, project.id);
          setSaveError(false);
        } catch {
          setSaveError(true);
        }

        showToast(t('已打开「{title}」', { title: document.title }));
        window.setTimeout(() => {
          void fitView({ padding: '6%', duration: 300, maxZoom: 0.85 });
        }, 100);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : t('打开画布失败'),
        );
      }
    },
    [
      activeProjectId,
      canvasPath,
      flushCurrentCanvas,
      resetCanvasHistory,
      setCanvasDirtyFlag,
      rememberCanvasMeta,
      setNodes,
      setEdges,
      showToast,
      fitView,
      edgeVisual,
      routeStack,
      persistCurrentWorkspace,
      withCanvasCardMeta,
    ],
  );

  const openCanvasRef = useCallback(
    (ref: { projectId: string; path: string }) => {
      const project = projects.find((entry) => entry.id === ref.projectId);
      if (!project) {
        showToast(t('找不到画布的来源项目'));
        return;
      }
      const entry = findProjectFile(project.entries, ref.path);
      if (!entry) {
        showToast(t('画布文件不存在，可能已被移动'));
        return;
      }
      void loadCanvasEntry(project, entry, 'push');
    },
    [projects, loadCanvasEntry, showToast],
  );

  const openCanvasByPath = useCallback(
    (path: string) => {
      if (!activeProject) return;
      if (path === canvasPath) {
        setCanvasMenuOpen(false);
        return;
      }
      openCanvasRef({ projectId: activeProject.id, path });
    },
    [activeProject, canvasPath, openCanvasRef],
  );

  const goToRoute = useCallback(
    async (index: number) => {
      const route = routeStack[index];
      if (!route) return;
      const project = projects.find((entry) => entry.id === route.projectId);
      const entry = project
        ? findProjectFile(project.entries, route.path)
        : null;
      if (!project || !entry) {
        showToast(t('这张画布暂时不可用'));
        return;
      }
      if (project.id === activeProjectId && route.path === canvasPath) {
        setRouteStack(routeStack.slice(0, index + 1));
        return;
      }
      const flushed = await flushCurrentCanvas();
      if (!flushed) return;
      try {
        const document = await readCanvasFile(
          entry,
          project.id,
          async (path) => {
            const file = findProjectFile(project.entries, path);
            if (!file) return null;
            try {
              return await readProjectText(file);
            } catch {
              return null;
            }
          },
        );
        if (!document) return;
        const nextNodes = await stampNodesFromProject(
          project,
          migrateLegacyNodes(document.nodes),
          contentFilesEnabled,
        );
        const nextEdges = document.edges.map((edge) =>
          withEdgeVisual(edge, edgeVisual),
        );
        const nextRoutes = routeStack.slice(0, index + 1);
        const crossProject = project.id !== activeProjectId;
        if (crossProject) persistCurrentWorkspace();

        suppressDirtyRef.current = true;
        resetCanvasHistory(nextNodes, nextEdges);
        setNodes(withCanvasCardMeta(nextNodes));
        setEdges(nextEdges);
        setActiveProjectId(project.id);
        localStorage.setItem(ACTIVE_PROJECT_KEY, project.id);
        setRouteStack(nextRoutes);
        setCanvasDirtyFlag(route.path, false);
        setSaveTarget('canvas');
        setIsSaved(true);
        rememberCanvasMeta({
          path: route.path,
          title: document.title,
          nodeCount: nextNodes.length,
          edgeCount: nextEdges.length,
          updatedAt: document.updatedAt,
        });
        try {
          writeWorkspaceCache(nextNodes, nextEdges, nextRoutes, project.id);
          setSaveError(false);
        } catch {
          setSaveError(true);
        }

        showToast(t('已回到「{title}」', { title: document.title }));
        window.setTimeout(() => {
          void fitView({ padding: '6%', duration: 280, maxZoom: 0.85 });
        }, 100);
      } catch {
        showToast(t('读取画布失败'));
      }
    },
    [
      routeStack,
      projects,
      activeProjectId,
      canvasPath,
      flushCurrentCanvas,
      resetCanvasHistory,
      setCanvasDirtyFlag,
      rememberCanvasMeta,
      setNodes,
      setEdges,
      showToast,
      fitView,
      edgeVisual,
      persistCurrentWorkspace,
      withCanvasCardMeta,
    ],
  );

  /**
   * 切换项目：先把当前画布收进项目快照，再打开目标项目自己的画布。
   * 目标项目没有快照时，优先读它文件夹里的 canvas.gnote.json，否则给一张空白画布。
   */
  const openProject = useCallback(
    async (
      project: GameProject,
      options?: {
        persist?: boolean;
        force?: boolean;
        closeManager?: boolean;
        silent?: boolean;
      },
    ) => {
      const closeManager = options?.closeManager !== false;
      if (!options?.force && project.id === activeProjectId) {
        if (project.authorized) setRecentProjects(markProjectOpened(project.id));
        openNav('files');
        if (closeManager) setManagerOpen(false);
        return;
      }

      // 先把当前画布写回项目（有未保存改动时），再切换。
      if (options?.persist !== false) {
        const flushed = await flushCurrentCanvas();
        if (!flushed) return;
        persistCurrentWorkspace();
      }

      openNav('files');
      if (closeManager) setManagerOpen(false);

      if (!project.authorized) {
        // 没拿到权限就不切换活动项目，避免旧画布被写进新项目。
        if (!options?.silent) {
          showToast(t('「{name}」需要重新授权读取', { name: displayProjectName(project) }));
        }
        return;
      }

      setRecentProjects(markProjectOpened(project.id));

      /** 一次性提交目标项目的画布，避免切换过程中旧画布被写进新项目。 */
      const commit = (
        nextNodes: AppNode[],
        nextEdges: Edge[],
        nextRoutes: CanvasRoute[],
        path: string,
        title: string,
        updatedAt = '',
      ) => {
        suppressDirtyRef.current = true;
        resetCanvasHistory(nextNodes, nextEdges);
        setNodes(withCanvasCardMeta(nextNodes));
        setEdges(nextEdges);
        setRouteStack(nextRoutes);
        setActiveProjectId(project.id);
        localStorage.setItem(ACTIVE_PROJECT_KEY, project.id);
        setCanvasDirtyFlag(path, false);
        setSaveTarget('canvas');
        setIsSaved(true);
        if (path) {
          rememberCanvasMeta({
            path,
            title,
            nodeCount: nextNodes.length,
            edgeCount: nextEdges.length,
            updatedAt,
          });
        }
        try {
          writeWorkspaceCache(nextNodes, nextEdges, nextRoutes, project.id);
          setSaveError(false);
        } catch {
          setSaveError(true);
        }
      };

      const reveal = () => {
        window.setTimeout(() => {
          void fitView({ padding: '6%', duration: 280, maxZoom: 0.85 });
        }, 100);
      };

      const snapshot = readProjectWorkspace(project.id);
      const pendingRecovery = readRecovery(project.id);
      /*
       * 磁盘文件是权威数据源：
       * - 只有存在「未保存改动」的恢复标记时，才先回到本机缓存让用户决定；
       * - 否则即使 localStorage 里有旧快照，也先读磁盘，
       *   避免内存里的空画布反过来覆盖 MCP 刚写入的文件。
       */
      if (snapshot && pendingRecovery) {
        const routes = snapshot.routes.filter(
          (route) => route.projectId === project.id,
        );
        const route = routes[routes.length - 1];
        commit(
          snapshot.nodes,
          snapshot.edges,
          routes,
          route?.path ?? CANVAS_FILE,
          route?.title ?? t('项目总览'),
        );
        if (!options?.silent) {
          showToast(t('已切换到「{name}」', { name: displayProjectName(project) }));
        }
        reveal();
        return;
      }

      const canvasEntry = findCanvasFile(project.entries);
      if (canvasEntry) {
        try {
          const document = await readCanvasFile(
            canvasEntry,
            project.id,
            async (path) => {
              const file = findProjectFile(project.entries, path);
              if (!file) return null;
              try {
                return await readProjectText(file);
              } catch {
                return null;
              }
            },
          );
          if (document) {
            const nextNodes = await stampNodesFromProject(
              project,
              migrateLegacyNodes(document.nodes),
              contentFilesEnabled,
            );
            const nextEdges = document.edges.map((edge) =>
              withEdgeVisual(edge, edgeVisual),
            );
            const stamp = await readDiskStamp(canvasEntry);
            if (stamp) canvasStampRef.current = formatStamp(stamp);
            commit(
              nextNodes,
              nextEdges,
              [
                {
                  projectId: project.id,
                  path: canvasEntry.path,
                  title: document.title,
                },
              ],
              canvasEntry.path,
              document.title,
              document.updatedAt,
            );
            if (!options?.silent) {
              showToast(t('已打开「{title}」', { title: document.title }));
            }
            reveal();
            return;
          }
        } catch {
          // 读文件失败就退回空白画布，不让切换卡住。
        }
      }

      // 磁盘上没有画布时，才退回本机快照。
      if (snapshot) {
        const routes = snapshot.routes.filter(
          (route) => route.projectId === project.id,
        );
        const route = routes[routes.length - 1];
        commit(
          snapshot.nodes,
          snapshot.edges,
          routes,
          route?.path ?? CANVAS_FILE,
          route?.title ?? t('项目总览'),
        );
        if (!options?.silent) {
          showToast(t('已切换到「{name}」', { name: displayProjectName(project) }));
        }
        reveal();
        return;
      }

      commit([], [], [], '', '');
      if (!options?.silent) {
        showToast(
          t('已切换到「{name}」：这是它自己的空白画布', {
            name: displayProjectName(project),
          }),
        );
      }
    },
    [
      activeProjectId,
      flushCurrentCanvas,
      persistCurrentWorkspace,
      resetCanvasHistory,
      setCanvasDirtyFlag,
      rememberCanvasMeta,
      setNodes,
      setEdges,
      showToast,
      fitView,
      edgeVisual,
      t,
      withCanvasCardMeta,
    ],
  );

  const createSubCanvasAt = useCallback(
    async (
      rawLabel: string,
      center: { x: number; y: number },
      options?: { open?: boolean },
    ): Promise<boolean> => {
      const label = rawLabel.trim();
      if (!label) {
        showToast(t('先给画布起个名字'));
        return false;
      }

      const project = activeProject;
      let path = `canvases/${Date.now()}.gnote.json`;
      let saved = false;
      let refreshedProject: GameProject | null = null;
      let canvasEntry: ProjectFile | null = null;

      if (project?.handle) {
        const safe = safeFileBase(label, t('新画布'));
        const fileName = `${safe}.gnote.json`;
        path = `canvases/${fileName}`;
        try {
          const state = await folderPermission(project.handle, 'readwrite');
          const granted =
            state === 'granted'
              ? state
              : await requestFolderPermission(project.handle, 'readwrite');
          if (granted !== 'granted') {
            showToast(t('没有写入权限，无法创建画布文件'));
            return false;
          }
          const directory = await project.handle.getDirectoryHandle('canvases', {
            create: true,
          });
          let exists = false;
          try {
            await directory.getFileHandle(fileName);
            exists = true;
          } catch {
            // 文件不存在，继续创建。
          }
          if (
            exists &&
            !window.confirm(
              t('画布「{name}」已经存在，要覆盖它吗？', { name: label }),
            )
          ) {
            return false;
          }
          const file = await directory.getFileHandle(fileName, {
            create: true,
          });
          const writable = await file.createWritable();
          await writable.write(serializeCanvas(label, [], []));
          await writable.close();
          saved = true;

          const refreshed = withSampleAlias(
            await scanProject(project.handle, project.id),
          );
          refreshedProject = refreshed;
          canvasEntry = findProjectFile(refreshed.entries, path);
          setProjects((current) =>
            current.map((entry) =>
              entry.id === project.id ? refreshed : entry,
            ),
          );
          canvasMetaCacheRef.current.delete(path);
          setCanvasMetaVersion((value) => value + 1);
        } catch (error) {
          showToast(
            error instanceof Error ? error.message : t('创建画布失败'),
          );
          return false;
        }
      }

      if (options?.open) {
        if (!refreshedProject || !canvasEntry) {
          showToast(t('先接入项目文件夹，才能新建独立画布'));
          return false;
        }
        await loadCanvasEntry(refreshedProject, canvasEntry, 'push');
        showToast(t('已新建并打开「{name}」', { name: label }));
        return true;
      }

      const size = NODE_SIZE.canvas;
      const node = createNode('canvas', {
        x: center.x - size.width / 2,
        y: center.y - size.height / 2,
      }) as AppNode;
      const filled = {
        ...node,
        data: {
          ...node.data,
          label,
          nodeCount: 0,
          edgeCount: 0,
          ref: project
            ? { projectId: project.id, path }
            : undefined,
        },
      } as AppNode;
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        { ...filled, selected: true },
      ]);
      showToast(
        saved
          ? t('已创建画布「{name}」并放到画布上', { name: label })
          : t('已放置「{name}」，接入项目后才会落成文件', { name: label }),
      );
      return true;
    },
    [
      activeProject,
      loadCanvasEntry,
      setNodes,
      setProjects,
      showToast,
    ],
  );

  /** 先弹应用内命名框；桌面版没有 window.prompt，直接调用它会毫无反应。 */
  const askCanvasName = useCallback(
    (
      center: { x: number; y: number },
      options?: { open?: boolean },
    ) => {
      setCanvasPromptName(t('新画布'));
      setCanvasPrompt({ center, open: options?.open ?? false });
    },
    [],
  );

  const confirmCanvasPrompt = useCallback(async () => {
    if (!canvasPrompt || creatingCanvas) return;
    const name = canvasPromptName.trim();
    if (!name) return;
    setCreatingCanvas(true);
    try {
      const ok = await createSubCanvasAt(name, canvasPrompt.center, {
        open: canvasPrompt.open,
      });
      if (ok) setCanvasPrompt(null);
    } finally {
      setCreatingCanvas(false);
    }
  }, [
    canvasPrompt,
    canvasPromptName,
    creatingCanvas,
    createSubCanvasAt,
  ]);

  const createCanvasFromList = useCallback(() => {
    askCanvasName({ x: 0, y: 0 }, { open: true });
  }, [askCanvasName]);

  const createCanvasAndOpen = useCallback(() => {
    if (guardLayout()) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    const center = rect
      ? screenToFlowPosition({
          x: rect.left + rect.width / 2,
          y: rect.top + rect.height / 2,
        })
      : { x: 0, y: 0 };
    askCanvasName(center, { open: true });
  }, [askCanvasName, screenToFlowPosition, guardLayout]);

  /** 把一个外部文件夹复制进当前项目（浏览器 API 拿不到源目录的父级，所以不能真正“移动”）。 */
  const importFolderIntoProject = useCallback(async () => {
    const project = activeProject;
    if (!project?.handle) {
      showToast(t('先接入一个项目文件夹'));
      return;
    }
    const source = await pickDirectory('read');
    if (!source) return;
    if (await source.isSameEntry(project.handle)) {
      showToast(t('不能把项目文件夹导入到它自己'));
      return;
    }
    const name = source.name;
    if (
      !window.confirm(
        t('把「{name}」复制到项目根目录？原文件夹不会被移动。', { name }),
      )
    ) {
      return;
    }
    setProjectBusy(true);
    try {
      let target: FileSystemDirectoryHandle | null = null;
      try {
        target = await project.handle.getDirectoryHandle(name);
        if (
          !window.confirm(
            t('项目里已有「{name}」，要合并吗？同名文件会被覆盖。', { name }),
          )
        ) {
          return;
        }
      } catch {
        target = await project.handle.getDirectoryHandle(name, {
          create: true,
        });
      }
      const result = await copyDirectoryContents(source, target);
      const refreshed = withSampleAlias(
        await scanProject(project.handle, project.id),
      );
      setProjects((current) =>
        current.map((entry) =>
          entry.id === project.id ? refreshed : entry,
        ),
      );
      showToast(
        result.truncated
          ? t('已导入 {count} 个文件，达到上限后停止（跳过 {skipped} 个缓存项）', {
              count: result.copied,
              skipped: result.skipped,
            })
          : t('已导入 {count} 个文件（跳过 {skipped} 个缓存项）', {
              count: result.copied,
              skipped: result.skipped,
            }),
      );
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : t('导入文件夹失败'),
      );
    } finally {
      setProjectBusy(false);
    }
  }, [activeProject, setProjects, showToast]);

  /** 当前画布是否就是这个路径，或者在这个目录里面。 */
  const touchesCurrentCanvas = useCallback(
    (projectId: string, path: string) =>
      projectId === activeProjectId && isPathInside(canvasPath, path),
    [activeProjectId, canvasPath],
  );

  /** 重新扫描项目并清掉画布元信息缓存。 */
  const rescanProject = useCallback(
    async (project: GameProject) => {
      if (!project.handle) return;
      const refreshed = withSampleAlias(
        await scanProject(project.handle, project.id),
      );
      setProjects((current) =>
        current.map((entry) =>
          entry.id === project.id ? refreshed : entry,
        ),
      );
      canvasMetaCacheRef.current.clear();
      setCanvasMetaVersion((value) => value + 1);
    },
    [setProjects],
  );

  /** 删除资源库里的文件或目录；当前正在看的画布必须先切走。 */
  const deleteProjectEntry = useCallback(
    async (projectId: string, entry: ProjectEntry) => {
      const project = projects.find((item) => item.id === projectId);
      if (!project?.handle) {
        showToast(t('这个项目没有可写入的文件夹句柄'));
        return;
      }
      if (entry.path === CANVAS_FILE) {
        showToast(t('入口画布不能删除；可以先把内容迁到别的画布'));
        return;
      }
      if (touchesCurrentCanvas(projectId, entry.path)) {
        showToast(t('先切换到别的画布，再删除当前画布或它所在的文件夹'));
        return;
      }
      const referenced = nodes.filter((node) => {
        const data = node.data as {
          ref?: { path?: string };
          __content?: { path?: string };
        };
        const path = data.ref?.path ?? data.__content?.path;
        return Boolean(path) && isPathInside(path!, entry.path);
      }).length;
      const isFolder = entry.kind === 'folder';
      const base = isFolder
        ? t('确定删除文件夹「{name}」及其全部内容吗？此操作不可逆。', {
            name: entry.name,
          })
        : t('确定删除「{name}」吗？此操作不可逆。', { name: entry.name });
      const message = referenced
        ? t(
            '当前画布上有 {count} 个节点引用它。删除后这些节点会显示资源缺失。',
            { count: referenced },
          ) + `\n${base}`
        : base;
      if (!window.confirm(message)) return;
      try {
        await removeProjectPath(project.handle, entry.path, {
          recursive: isFolder,
        });
        setRouteStack((current) =>
          current.filter(
            (route) =>
              !(route.projectId === project.id &&
                isPathInside(route.path, entry.path)),
          ),
        );
        await rescanProject(project);
        showToast(t('已删除「{name}」', { name: entry.name }));
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : t('删除失败'),
        );
      }
    },
    [
      nodes,
      projects,
      rescanProject,
      showToast,
      touchesCurrentCanvas,
    ],
  );

  /**
   * 改名或移动资源库里的文件 / 目录。
   * 磁盘移动成功后，同步所有画布里指向旧路径的引用，避免节点变成「资源缺失」。
   */
  const renameProjectEntry = useCallback(
    async (
      projectId: string,
      entry: ProjectEntry,
      rawPath: string,
      options?: { allowCurrent?: boolean },
    ) => {
      const project = projects.find((item) => item.id === projectId);
      if (!project?.handle) {
        showToast(t('这个项目没有可写入的文件夹句柄'));
        return;
      }
      const nextPath = normalizeProjectPath(rawPath);
      if (!nextPath || nextPath === entry.path) return;
      if (entry.path === CANVAS_FILE) {
        showToast(t('入口画布不能改名或移动'));
        return;
      }
      /*
       * 重命名当前画布要先把内容落盘，否则改完文件名，
       * 内存里的改动会跟着旧路径一起丢。
       * 删除 / 移动文件夹仍然必须先切走。
       */
      if (
        touchesCurrentCanvas(projectId, entry.path) &&
        !(options?.allowCurrent && entry.path === canvasPath)
      ) {
        showToast(t('先切换到别的画布，再移动当前画布或它所在的文件夹'));
        return;
      }
      if (options?.allowCurrent && entry.path === canvasPath) {
        const flushed = await flushCurrentCanvas();
        if (!flushed) return;
      }
      try {
        await moveProjectPath(project.handle, entry.path, nextPath);

        // 1. 磁盘上的其它画布：改写 ref 和内容文件路径。
        for (const file of collectCanvasFiles(project.entries)) {
          const path = remapProjectPath(file.path, entry.path, nextPath);
          if (path === canvasPath && projectId === activeProjectId) continue;
          const text = await readProjectPath(project.handle, path);
          if (!text) continue;
          const doc = parseCanvas(text);
          if (!doc) continue;
          const remapped = remapNodeReferences(
            doc.nodes,
            entry.path,
            nextPath,
          );
          if (!remapped.changed) continue;
          await snapshotProjectFile(project.handle, path, text);
          await writeProjectFileAt(
            project.handle,
            path,
            serializeCanvas(doc.title, remapped.nodes, doc.edges),
          );
        }

        /*
         * 1.5 画布文件的内部标题跟着文件名走。
         *
         * 界面上画布名以文件名为准，但文件里的 title 会被 MCP 和外部工具读，
         * 留着旧名字会让人以为改名没生效。
         */
        if (/\.gnote\.json$/i.test(nextPath)) {
          const text = await readProjectPath(project.handle, nextPath);
          const doc = text ? parseCanvas(text) : null;
          if (doc && text) {
            const newTitle =
              nextPath.split('/').pop()?.replace(/\.gnote\.json$/i, '') ?? '';
            if (newTitle && doc.title !== newTitle) {
              await snapshotProjectFile(project.handle, nextPath, text);
              await writeProjectFileAt(
                project.handle,
                nextPath,
                serializeCanvas(newTitle, doc.nodes, doc.edges),
              );
            }
          }
        }

        /*
         * 2. 当前画布内存里的引用。
         *
         * 只改内存是不够的：用户移动完文件马上关窗口，磁盘上的
         * canvas.gnote.json 还指着旧路径，下次打开就是断链。
         * 这里同步写盘一次，并把新内容当作「已保存」基线。
         */
        setNodes((current) => {
          const remapped = remapNodeReferences(
            current,
            entry.path,
            nextPath,
          );
          if (!remapped.changed) return current;
          const nextEdges = edges;
          lastSavedSnapshotRef.current = {
            nodes: remapped.nodes,
            edges: nextEdges,
          };
          if (canvasEntry) {
            void writeCanvasForProject(
              project,
              currentCanvasTitle,
              remapped.nodes,
              nextEdges,
              canvasPath,
              { snapshot: false },
            );
          }
          return remapped.nodes;
        });

        // 3. 已经打开的画布标签：路径跟着改，正被重命名的那张同时换标题。
        const renamedTitle =
          nextPath.split('/').pop()?.replace(/\.gnote\.json$/i, '') ?? '';
        setRouteStack((current) =>
          current.map((route) => {
            if (route.projectId !== project.id) return route;
            const path = remapProjectPath(route.path, entry.path, nextPath);
            return {
              ...route,
              path,
              title:
                path === nextPath && renamedTitle ? renamedTitle : route.title,
            };
          }),
        );

        await rescanProject(project);
        showToast(
          t('已移动到「{path}」', { path: nextPath }),
        );
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : t('移动失败'),
        );
      }
    },
    [
      activeProjectId,
      canvasEntry,
      canvasPath,
      currentCanvasTitle,
      edges,
      flushCurrentCanvas,
      projects,
      rescanProject,
      setNodes,
      showToast,
      touchesCurrentCanvas,
      writeCanvasForProject,
    ],
  );

  /**
   * 资源库里的「改名」只给文件名，不带目录。
   *
   * 这样用户不用懂相对路径；目录部分沿用原位置，
   * 真正的移动交给拖拽，两件事各干各的。
   */
  const renameProjectEntryByName = useCallback(
    async (
      projectId: string,
      entry: ProjectEntry,
      name: string,
      options?: { allowCurrent?: boolean },
    ) => {
      let clean = name.trim().replace(/[\\/:*?"<>|]/g, '-');
      if (!clean) return;
      /*
       * 画布后缀由软件维护：界面上只显示、只编辑前缀，
       * 用户输入「问题区」也会落成 问题区.gnote.json。
       */
      if (entry.kind === 'file' && /\.gnote\.json$/i.test(entry.name)) {
        clean = clean.replace(/(\.gnote)?\.json$/i, '');
        clean = `${clean}.gnote.json`;
      }
      const folder = entry.path.includes('/')
        ? entry.path.slice(0, entry.path.lastIndexOf('/'))
        : '';
      const nextPath = folder ? `${folder}/${clean}` : clean;
      await renameProjectEntry(projectId, entry, nextPath, options);
    },
    [renameProjectEntry],
  );

  /*
   * 顶栏画布名改名。
   *
   * 普通画布：改的是磁盘文件名（后缀由软件维护）。
   * 入口画布 canvas.gnote.json 的文件名固定，改的是文件里的标题，
   * 只影响显示，不动磁盘结构。
   */
  const startCanvasTitleEdit = useCallback(() => {
    setCanvasTitleDraft(currentCanvasTitle);
    setCanvasTitleEditing(true);
  }, [currentCanvasTitle]);

  const cancelCanvasTitle = useCallback(() => {
    setCanvasTitleEditing(false);
  }, []);

  const commitCanvasTitle = useCallback(() => {
    const next = canvasTitleDraft.trim();
    setCanvasTitleEditing(false);
    if (!next || next === currentCanvasTitle) return;
    if (canvasPath === CANVAS_FILE) {
      setRouteStack((current) => {
        if (!current.length) return current;
        const last = current[current.length - 1];
        return [...current.slice(0, -1), { ...last, title: next }];
      });
      rememberCanvasMeta({
        path: canvasPath,
        title: next,
        nodeCount: nodes.length,
        edgeCount: edges.length,
        updatedAt: new Date().toISOString(),
      });
      setIsSaved(false);
      showToast(t('画布名改为「{name}」，保存后写进文件', { name: next }));
      return;
    }
    const entry = activeProject
      ? findProjectFile(activeProject.entries, canvasPath)
      : null;
    if (!entry || !activeProjectId) {
      showToast(t('找不到这张画布的文件'));
      return;
    }
    void renameProjectEntryByName(activeProjectId, entry, next, {
      allowCurrent: true,
    });
  }, [
    canvasTitleDraft,
    currentCanvasTitle,
    canvasPath,
    nodes.length,
    edges.length,
    activeProject,
    activeProjectId,
    rememberCanvasMeta,
    renameProjectEntryByName,
    showToast,
  ]);

  /** 把一个文件 / 文件夹拖进另一个目录。 */
  const moveProjectEntryInto = useCallback(
    async (projectId: string, sourcePath: string, folderPath: string) => {
      const project = projects.find((item) => item.id === projectId);
      if (!project?.handle) {
        showToast(t('这个项目没有可写入的文件夹句柄'));
        return;
      }
      const name = sourcePath.split('/').pop() ?? '';
      if (!name) return;
      // 拖回原位或拖进自己里面：什么都不做，也不要报错烦人。
      if (sourcePath === folderPath) return;
      if (folderPath && isPathInside(folderPath, sourcePath)) return;
      const nextPath = folderPath ? `${folderPath}/${name}` : name;
      if (nextPath === sourcePath) return;
      // renameProjectEntry 只读 entry.path，这里传一个最小对象即可。
      await renameProjectEntry(
        projectId,
        { path: sourcePath } as ProjectEntry,
        nextPath,
      );
    },
    [projects, renameProjectEntry, showToast],
  );

  /** 在某个目录（空字符串表示项目根）下新建文件夹。 */
  const createProjectFolder = useCallback(
    async (projectId: string, folder: string, name: string) => {
      const project = projects.find((item) => item.id === projectId);
      if (!project?.handle) {
        showToast(t('这个项目没有可写入的文件夹句柄'));
        return;
      }
      const clean = name.trim().replace(/[\\/:*?"<>|]/g, '-');
      if (!clean) return;
      const path = folder ? `${folder}/${clean}` : clean;
      try {
        if (await projectPathExists(project.handle, path)) {
          showToast(t('「{name}」已经存在', { name: clean }));
          return;
        }
        let directory = project.handle;
        for (const part of path.split('/').filter(Boolean)) {
          directory = await directory.getDirectoryHandle(part, {
            create: true,
          });
        }
        await rescanProject(project);
        showToast(t('已新建文件夹「{path}」', { path }));
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : t('新建文件夹失败'),
        );
      }
    },
    [projects, rescanProject, showToast],
  );

  const addNodeAt = useCallback(
    (kind: NodeKind, center: { x: number; y: number }) => {
      if (guardLayout()) return;
      if (kind === 'canvas') {
        askCanvasName(center);
        return;
      }
      const size = NODE_SIZE[kind];
      const node = createNode(kind, {
        x: center.x - size.width / 2,
        y: center.y - size.height / 2,
      });
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        { ...node, selected: true },
      ]);
    },
    [setNodes, askCanvasName, guardLayout],
  );

  const addPackNodeAt = useCallback(
    (
      packId: string,
      kind: string,
      center: { x: number; y: number },
    ) => {
      if (guardLayout()) return;
      const entry = findPackNode(visibleProjectPacks.packs, packId, kind);
      if (!entry) {
        showToast(t('找不到这个节点包，重新扫描后再试'));
        return;
      }
      const size = entry.definition.size ?? { width: 360, height: 280 };
      const node = createPackNode(
        entry.pack,
        entry.definition,
        {
          x: center.x - size.width / 2,
          y: center.y - size.height / 2,
        },
        lang,
      );
      setNodes((current) => [
        ...current.map((item) => ({ ...item, selected: false })),
        { ...node, selected: true } as AppNode,
      ]);
    },
    [
      guardLayout,
      lang,
      visibleProjectPacks.packs,
      setNodes,
      showToast,
    ],
  );

  const pickNodeFromMenu = useCallback(
    (kind: NodeKind) => {
      if (!nodeMenu) return;
      addNodeAt(kind, nodeMenu.flow);
      setRecentKinds((current) =>
        [kind, ...current.filter((item) => item !== kind)].slice(0, 6),
      );
      setNodeMenu(null);
    },
    [addNodeAt, nodeMenu],
  );

  const pickPackFromMenu = useCallback(
    (packId: string, kind: string) => {
      if (!nodeMenu) return;
      addPackNodeAt(packId, kind, nodeMenu.flow);
      setNodeMenu(null);
    },
    [addPackNodeAt, nodeMenu],
  );

  const chooseTool = useCallback((kind: NodeKind) => {
    setMode('select');
    setActiveTool((current) => (current === kind ? null : kind));
    setActivePack(null);
    setConnectSourceId(null);
    setPointer(null);
    pressingRef.current = false;
    setLibraryOpen(false);
    setRecentKinds((current) =>
      [kind, ...current.filter((item) => item !== kind)].slice(0, 6),
    );
  }, []);

  const choosePackTool = useCallback((packId: string, kind: string) => {
    setMode('select');
    setActiveTool(null);
    setActivePack((current) =>
      current?.packId === packId && current.kind === kind
        ? null
        : { packId, kind },
    );
    setConnectSourceId(null);
    setPointer(null);
    pressingRef.current = false;
    setLibraryOpen(false);
  }, []);

  useEffect(() => {
    localStorage.setItem(
      'gamenote-studio.recent-nodes',
      JSON.stringify(recentKinds),
    );
  }, [recentKinds]);

  // 模块开关只保存偏好；画布内容永远不受影响。
  useEffect(() => {
    saveEnabledModules(enabledModules);
  }, [enabledModules]);

  const toggleModule = useCallback((moduleId: ModuleId) => {
    setEnabledModules((current) =>
      current.includes(moduleId)
        ? current.filter((id) => id !== moduleId)
        : ALL_MODULE_IDS.filter(
            (id) => current.includes(id) || id === moduleId,
          ),
    );
  }, []);

  /** 项目里存在但当前模块被关掉的节点，用来提示「数据还在」。 */
  // 引用索引只在节点集合变化时重建；正文改动也会触发，代价是 O(节点数)。
  const linkIndex = useMemo(() => buildLinkIndex(nodes), [nodes]);
  const selectedOutgoing = useMemo(
    () => (selectedNode ? outgoingLinks(selectedNode, linkIndex, nodes) : []),
    [selectedNode, linkIndex, nodes],
  );
  const selectedIncoming = useMemo(
    () => (selectedNode ? incomingLinks(selectedNode.id, linkIndex, nodes) : []),
    [selectedNode, linkIndex, nodes],
  );

  // 关系图谱：当前画布的节点 + 引用边 + 画布连线边。
  const graphNodes = useMemo(
    () =>
      nodes.map((node) => {
        const type = node.type ?? 'text';
        return {
          id: node.id,
          label: nodeTitle(node) || t('未命名节点'),
          module: moduleOfKind(type) ?? undefined,
          type,
        };
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [nodes],
  );
  const graphEdges = useMemo(() => {
    const list: { source: string; target: string; kind: 'reference' | 'canvas' }[] = [];
    for (const [source, targets] of linkIndex.outgoing) {
      for (const target of targets) {
        list.push({ source, target, kind: 'reference' });
      }
    }
    for (const edge of edges) {
      list.push({ source: edge.source, target: edge.target, kind: 'canvas' });
    }
    return list;
  }, [linkIndex, edges]);

  /** 从检查器的引用跳到目标节点：选中并把它移到视口中间。 */
  /**
   * 节点树 → 画布：单击选中（不移动视口），双击定位。
   * 多选用 Ctrl / Shift 在这里不展开，保持和树里一行一个的状态一致。
   */
  const selectNodeFromTree = useCallback(
    (id: string) => {
      setNodes((current) =>
        current.map((node) => ({
          ...node,
          selected: node.id === id && !node.hidden,
        })),
      );
      setEdges((current) =>
        current.map((edge) => ({ ...edge, selected: false })),
      );
    },
    [setNodes, setEdges],
  );

  /**
   * 节点树里拖拽改层级：拖进分组成为成员，拖到空白处移出。
   * 画布数据结构变（parentId / 坐标），分组不够大时顺带长大。
   */
  const reparentNodeInTree = useCallback(
    (id: string, groupId: string | null) => {
      if (guardLayout()) return;
      let moved = false;
      setNodes((current) => {
        const next = reparentNode(current, id, groupId);
        if (!next) return current;
        moved = true;
        return next;
      });
      if (!moved) {
        showToast(
          groupId ? t('不能放进这个分组') : t('这个节点本来就在顶层'),
        );
      }
    },
    [guardLayout, setNodes, showToast],
  );

  const revealNode = useCallback(
    (id: string) => {
      const target = nodes.find((node) => node.id === id);
      if (!target) return;
      setNodes((current) =>
        current.map((node) => ({ ...node, selected: node.id === id })),
      );
      setInspectorOpen(true);
      void fitView({
        nodes: [{ id }],
        padding: '25%',
        duration: 320,
        maxZoom: 1.1,
      });
    },
    [nodes, setNodes, fitView],
  );

  const disabledNodeCounts = useMemo(
    () => countDisabledNodes(nodes, enabledModules),
    [nodes, enabledModules],
  );

  const chooseMode = useCallback(
    (next: EditMode) => {
      if (next === 'connect' && guardLayout()) return;
      setMode(next);
      setActiveTool(null);
      setActivePack(null);
      setConnectSourceId(null);
      setPointer(null);
      pressingRef.current = false;
      if (next === 'connect') {
        showToast(t('连线模式：点击起点，再点击终点'));
      }
    },
    [guardLayout, showToast],
  );

  const toggleLayoutLock = useCallback(() => {
    const next = !layoutLocked;
    setLayoutLocked(next);
    if (next) {
      setMode('select');
      setConnectSourceId(null);
    }
    localStorage.setItem('gamenote-studio.layout-locked', next ? '1' : '0');
    showToast(
      next
        ? t('布局已锁定：节点不能拖动、缩放或增删')
        : t('布局已解锁，可以自由整理'),
    );
  }, [layoutLocked, showToast]);

  const toggleContentFiles = useCallback(() => {
    const next = !contentFilesEnabled;
    setContentFilesEnabled(next);
    localStorage.setItem('gamenote-studio.content-files', next ? '1' : '0');
    showToast(
      next
        ? t('节点内容文件化已开启：保存时写入 nodes/ 目录')
        : t('节点内容文件化已关闭：内容内联在画布 JSON'),
    );
  }, [contentFilesEnabled, showToast]);

  // 启动时从 IndexedDB 取回上次接入的文件夹。
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const stored = await listFolderHandles();
        for (const item of stored) {
          if (cancelled) return;
          const state = await folderPermission(item.handle);
          if (state === 'granted') {
            const project = withSampleAlias(
              await scanProject(item.handle, item.id),
            );
            if (cancelled) return;
            setProjects((current) =>
              current.some((entry) => entry.id === project.id)
                ? current
                : [...current, project],
            );
            setActiveProjectId((current) => current ?? project.id);
          } else {
            const placeholder: GameProject = withSampleAlias({
              id: item.id,
              name: item.handle.name,
              entries: [],
              fileCount: 0,
              ignoredCount: 0,
              truncated: false,
              authorized: false,
              handle: item.handle,
            });
            setProjects((current) =>
              current.some((entry) => entry.id === item.id)
                ? current
                : [...current, placeholder],
            );
            setActiveProjectId((current) => current ?? item.id);
          }
        }
        const activeId = localStorage.getItem(ACTIVE_PROJECT_KEY);
        if (
          !cancelled &&
          activeId &&
          stored.some((item) => item.id === activeId)
        ) {
          setRecentProjects(markProjectOpened(activeId));
        }
      } catch {
        // IndexedDB 不可用（隐私模式等）时保持空资源库即可。
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  /**
   * 启动时以磁盘画布为准。
   *
   * localStorage 只是缓存：如果上次退出后 MCP（或别的工具）改了项目里的
   * canvas.gnote.json，不能拿旧缓存甚至空白画布把它盖回去。
   * 有恢复标记时例外，先让用户在恢复横幅里决定。
   */
  const startupReconciledRef = useRef(false);
  useEffect(() => {
    if (startupReconciledRef.current || !projects.length) return;
    const id = localStorage.getItem(ACTIVE_PROJECT_KEY);
    const project = projects.find((entry) => entry.id === id) ?? projects[0];
    if (!project?.handle) return;
    startupReconciledRef.current = true;
    if (readRecovery(project.id)) return;
    const entry = findCanvasFile(project.entries);
    if (!entry) return;

    void (async () => {
      try {
        const document = await readCanvasFile(entry, project.id, async (path) => {
          const file = findProjectFile(project.entries, path);
          if (!file) return null;
          try {
            return await readProjectText(file);
          } catch {
            return null;
          }
        });
        if (!document) return;
        const nextNodes = migrateLegacyNodes(document.nodes).map((node) => ({
          ...node,
          selected: false,
        }));
        const nextEdges = document.edges.map((edge) => ({
          ...edge,
          selected: false,
        }));
        const route: CanvasRoute = {
          projectId: project.id,
          path: entry.path,
          title: document.title,
        };
        suppressDirtyRef.current = true;
        resetCanvasHistory(nextNodes, nextEdges);
        setNodes(nextNodes);
        setEdges(nextEdges);
        setRouteStack([route]);
        setActiveProjectId(project.id);
        localStorage.setItem(ACTIVE_PROJECT_KEY, project.id);
        setCanvasDirtyFlag(entry.path, false);
        setSaveTarget('canvas');
        setIsSaved(true);
        const stamp = await readDiskStamp(entry);
        if (stamp) canvasStampRef.current = formatStamp(stamp);
        rememberCanvasMeta({
          path: entry.path,
          title: document.title,
          nodeCount: nextNodes.length,
          edgeCount: nextEdges.length,
          updatedAt: document.updatedAt,
        });
        try {
          writeWorkspaceCache(nextNodes, nextEdges, [route], project.id);
        } catch {
          // 缓存写不进去不影响磁盘内容。
        }
      } catch {
        // 磁盘读不到就保持本机缓存，不阻塞启动。
      }
    })();
  }, [
    projects,
    resetCanvasHistory,
    setCanvasDirtyFlag,
    rememberCanvasMeta,
    setNodes,
    setEdges,
  ]);

  const addProject = useCallback(async () => {
    setProjectBusy(true);
    try {
      const root = await pickDirectory();
      if (!root) return;
      const next = withSampleAlias(await scanProject(root));
      try {
        await saveFolderHandle(next.id, root);
      } catch {
        // 记不住句柄不影响本次使用。
      }
      setProjects((current) => [...current, next]);
      await openProject(next, { persist: true });
      showToast(
        next.name === SAMPLE_FOLDER
          ? t('已接入示例项目「游戏手记 · 自举设计」')
          : t('已接入「{name}」', { name: next.name }),
      );
    } catch (error) {
      showToast(error instanceof Error ? error.message : t('无法读取文件夹'));
    } finally {
      setProjectBusy(false);
    }
  }, [openProject, showToast]);

  const openCreateProject = useCallback(() => {
    setManagerOpen(false);
    setNodeMenu(null);
    setNewProjectName(t('我的设计项目'));
    setNewProjectOpen(true);
  }, []);

  const createProject = useCallback(async (rawName: string) => {
    const name = rawName.trim();
    if (!name) {
      showToast(t('项目名不能为空'));
      return;
    }

    setProjectBusy(true);
    try {
      const created = await createProjectDirectory(name);
      if (!created) return;
      const { root, existed } = created;

      if (existed) {
        let hasContent = false;
        for await (const _entry of root.values()) {
          hasContent = true;
          break;
        }
        if (
          hasContent &&
          !window.confirm(
            t(
              '文件夹「{name}」里已有内容。继续会在里面创建 / 更新 canvas.gnote.json，但不会删除已有文件。确定吗？',
              { name: root.name },
            ),
          )
        ) {
          return;
        }
      }

      const granted = await requestFolderPermission(root, 'readwrite');
      if (granted !== 'granted') {
        showToast(t('没有写入权限，无法创建项目'));
        return;
      }

      await writeProjectFile(
        root,
        CANVAS_FILE,
        serializeCanvas(name, [], []),
      );
      try {
        await root.getFileHandle('README.md');
      } catch {
        await writeProjectFile(
          root,
          'README.md',
          `# ${name}\n\n游戏手记设计项目。\n\n- \`canvas.gnote.json\`：项目总览\n- \`docs/\`：设计文档（按需新建）\n- \`levels/\`：2D / 3D 关卡草图（按需新建）\n- \`assets/\`：图片、音频、视频与模型（按需新建）\n\n直接用游戏手记打开这个文件夹即可。\n`,
        );
      }
      try {
        await root.getFileHandle('.gitignore');
      } catch {
        // 只忽略自动历史快照；画布和节点内容仍然可以正常进版本库。
        await writeProjectFile(
          root,
          '.gitignore',
          '# 游戏手记自动保存的画布历史快照\n.gamenote/history/\n',
        );
      }

      const next = withSampleAlias(await scanProject(root));
      try {
        await saveFolderHandle(next.id, root);
      } catch {
        // 记不住句柄不影响本次使用。
      }
      setProjects((current) => [...current, next]);
      setManagerOpen(false);
      await openProject(next, { persist: true });
      showToast(t('已创建项目「{name}」', { name: displayProjectName(next) }));
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : t('新项目文件夹创建失败'),
      );
    } finally {
      setProjectBusy(false);
    }
  }, [openProject, showToast]);

  const submitCreateProject = useCallback(
    (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const name = newProjectName.trim();
      if (!name) {
        showToast(t('项目名不能为空'));
        return;
      }
      setNewProjectOpen(false);
      void createProject(name);
    },
    [createProject, newProjectName, showToast],
  );

  const removeProject = useCallback(
    async (id: string) => {
      const target = projects.find((entry) => entry.id === id);
      if (!target) return;
      if (
        !window.confirm(
          t('断开「{name}」？\n\n它的本地画布快照会一起移除；项目文件夹里的文件不会被删除。', { name: target.name }),
        )
      ) {
        return;
      }
      const wasActive = activeProjectId === id;
      const remaining = projects.filter((entry) => entry.id !== id);
      setProjects(remaining);
      deleteProjectWorkspace(id);
      clearRecovery(id);
      void deleteFolderHandle(id).catch(() => undefined);
      setRecentProjects(forgetRecentProject(id));

      if (wasActive) {
        const next = remaining[0];
        if (next) {
          await openProject(next, { persist: false, force: true });
        } else {
          setActiveProjectId(null);
          localStorage.removeItem(ACTIVE_PROJECT_KEY);
          suppressDirtyRef.current = true;
          resetCanvasHistory(INITIAL_NODES, INITIAL_EDGES);
          setNodes(INITIAL_NODES);
          setEdges(INITIAL_EDGES);
          setRouteStack([]);
          setIsSaved(true);
        }
      }
      showToast(t('已断开「{name}」', { name: target.name }));
    },
    [
      projects,
      activeProjectId,
      openProject,
      resetCanvasHistory,
      setNodes,
      setEdges,
      showToast,
    ],
  );

  const reauthorizeProject = useCallback(async (id: string) => {
    setProjectBusy(true);
    try {
      const stored = await listFolderHandles();
      const item = stored.find((entry) => entry.id === id);
      if (!item) {
        showToast(t('文件夹记录已失效，请重新添加'));
        return;
      }
      const granted = await requestFolderPermission(item.handle);
      if (granted !== 'granted') {
        showToast(t('没有获得读取权限'));
        return;
      }
      const next = withSampleAlias(await scanProject(item.handle, id));
      setProjects((current) =>
        current.map((entry) => (entry.id === id ? next : entry)),
      );
      await openProject(next, { persist: false, force: true });
      showToast(t('已重新读取「{name}」', { name: next.name }));
    } catch (error) {
      showToast(error instanceof Error ? error.message : t('重新授权失败'));
    } finally {
      setProjectBusy(false);
    }
  }, [openProject, showToast]);

  const addAssetAt = useCallback(
    async (
      projectId: string,
      entry: ProjectFile,
      center: { x: number; y: number },
    ) => {
      if (guardLayout()) return;
      try {
        const payload = await readAsset(entry);
        let kind: NodeKind = 'text';
        let patch: Record<string, unknown> = {};

        switch (payload.kind) {
          case 'image':
            kind = 'image';
            patch = { src: payload.src, alt: payload.alt };
            break;
          case 'model':
            kind = 'model3d';
            patch = { label: payload.name, name: payload.name, src: payload.src };
            break;
          case 'audio':
            kind = 'audio';
            patch = { name: payload.name, src: payload.src };
            break;
          case 'video':
            kind = 'video';
            patch = { name: payload.name, src: payload.src };
            break;
          case 'level':
            kind = 'level2d';
            patch = {
              label: payload.name,
              rows: payload.rows,
              legend: payload.legend,
              layers: undefined,
            };
            break;
          case 'text':
            if (entry.assetKind === 'markdown') {
              kind = 'markdown';
              patch = { source: payload.text, editing: false };
            } else {
              kind = 'text';
              patch = { title: entry.name, body: payload.text };
            }
            break;
          case 'reference':
            kind = 'text';
            patch = {
              title: entry.name,
              body: t('资源路径：{path}\n\n该类型暂未内嵌预览，先作为设计参考放在画布上。', { path: payload.path }),
            };
            break;
        }

        const size = NODE_SIZE[kind];
        const node = createNode(kind, {
          x: center.x - size.width / 2,
          y: center.y - size.height / 2,
        }) as AppNode;
        const filled = {
          ...node,
          data: {
            ...node.data,
            ...patch,
            ref: { projectId, path: entry.path },
          },
        } as AppNode;

        setNodes((current) => [
          ...current.map((item) => ({ ...item, selected: false })),
          { ...filled, selected: true },
        ]);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : t('读取文件失败'),
        );
      }
    },
    [setNodes, showToast, guardLayout],
  );

  useEffect(() => {
    if (!activeTool && !activePack) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveTool(null);
        setActivePack(null);
        setPointer(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activePack, activeTool]);

  useEffect(() => {
    if (mode !== 'connect') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setConnectSourceId(null);
        setMode('select');
        showToast(t('已退出连线模式'));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, showToast]);

  useEffect(() => {
    if (!newProjectOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setNewProjectOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [newProjectOpen]);

  useEffect(() => {
    if (!libraryOpen && !nodeMenu) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLibraryOpen(false);
        setNodeMenu(null);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [libraryOpen, nodeMenu]);

  const handlePlaceDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    if (layoutLocked) {
      showToast(t('布局已锁定，先解锁再添加节点'));
      return;
    }
    event.preventDefault();
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 合成事件（测试/自动化）没有活跃指针，忽略即可。
    }
    pressingRef.current = true;
    const rect = event.currentTarget.getBoundingClientRect();
    setPointer({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
  };

  const handlePlaceMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    setPointer({
      x: event.clientX - rect.left,
      y: event.clientY - rect.top,
    });
  };

  const handlePlaceUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if ((!activeTool && !activePack) || !pressingRef.current) return;
    pressingRef.current = false;
    const point = screenToFlowPosition({
      x: event.clientX,
      y: event.clientY,
    });
    if (activeTool) addNodeAt(activeTool, point);
    else if (activePack) {
      addPackNodeAt(activePack.packId, activePack.kind, point);
    }
    // 放完一个就回到「选择」状态，除非按住 Shift 连续放置。
    if (!event.shiftKey) {
      setActiveTool(null);
      setActivePack(null);
      setPointer(null);
    }
  };

  const handlePlaceLeave = () => {
    if (pressingRef.current) return;
    setPointer(null);
  };

  /**
   * 把项目内引用解析成可以直接放进 <img>/canvas 的 data URL。
   * 解析失败时 node 会显示「资源缺失」，不会悄悄变成空白。
   */
  const resolveProjectAsset = useCallback(
    async (ref: SourceRef): Promise<string | null> => {
      // 同一个文件夹可能被接入过两次，projectId 对不上时回退到当前项目。
      const candidates = [
        ref.projectId
          ? projects.find((entry) => entry.id === ref.projectId)
          : undefined,
        activeProject,
      ].filter((project): project is GameProject => Boolean(project));
      for (const project of candidates) {
        const entry = findProjectFile(project.entries, ref.path);
        if (!entry || entry.assetKind !== 'image') continue;
        try {
          const payload = await readAsset(entry, { rawImage: true });
          if (payload.kind === 'image') return payload.src;
        } catch {
          // 继续尝试下一个候选项目。
        }
      }
      return null;
    },
    [projects, activeProject],
  );

  const saveEditedImage = useCallback(
    async (_nodeId: string, blob: Blob, baseName: string) => {
      const project = activeProject;
      if (!project?.handle) return null;
      const granted = await requestFolderPermission(project.handle, 'readwrite');
      if (granted !== 'granted') {
        showToast(t('没有写入项目文件夹的权限'));
        return null;
      }
      const safe = sanitizeFileName(baseName, 'image');
      const used = new Set(project.entries.map((entry) => entry.path));
      let path = `assets/images/${safe}.png`;
      let index = 2;
      while (used.has(path)) {
        path = `assets/images/${safe}-${index}.png`;
        index += 1;
      }
      await writeProjectFileAt(project.handle, path, blob);
      const refreshed = withSampleAlias(
        await scanProject(project.handle, project.id),
      );
      setProjects((current) =>
        current.map((entry) => (entry.id === project.id ? refreshed : entry)),
      );
      const entry = findProjectFile(refreshed.entries, path);
      if (!entry) return { src: '', path, projectId: project.id };
      const payload = await readAsset(entry, { rawImage: true });
      return {
        src: payload.kind === 'image' ? payload.src : '',
        path,
        projectId: project.id,
      };
    },
    [activeProject, showToast, t],
  );

  const updateData = useCallback(
    (id: string, patch: Record<string, unknown>) => {
      setNodes((current) => {
        const target = current.find((node) => node.id === id);
        if (!target || target.draggable === false) return current;

        const nextTarget = {
          ...target,
          data: { ...target.data, ...patch },
        } as AppNode;
        const before = nodeTitle(target);
        const after = nodeTitle(nextTarget);

        const replaced = current.map((node) =>
          node.id === id ? nextTarget : node,
        );
        // 改名就顺手把其它节点里的 [[旧标题]] 改成新标题，
        // 引用因此不用用户自己找一遍。
        if (before !== after && before.trim()) {
          return rewriteReferences(replaced, [{ from: before, to: after }])
            .nodes;
        }
        return replaced;
      });
    },
    [setNodes],
  );

  const applyAiProposal = useCallback(
    (id: string, proposal: AiProposal): boolean => {
      const target = nodes.find((node) => node.id === id);
      if (!target) return false;
      if (target.draggable === false) {
        showToast(t('节点已锁定，先解锁再编辑'));
        return false;
      }
      setNodes((current) =>
        current.map((node) => {
          if (node.id !== id) return node;
          if (proposal.format !== 'json') {
            const key = markdownBodyKeyFor(node) ?? 'body';
            return {
              ...node,
              data: { ...node.data, [key]: proposal.text },
            } as AppNode;
          }
          return {
            ...node,
            data: proposal.data as AppNode['data'],
          } as AppNode;
        }),
      );
      showToast(t('AI 修改已应用'));
      return true;
    },
    [nodes, setNodes, showToast],
  );

  const setNodeFileBacked = useCallback(
    (id: string, fileBacked: boolean | undefined) => {
      setNodes((current) =>
        current.map((node) =>
          node.id === id
            ? ({ ...node, fileBacked } as AppNode)
            : node,
        ),
      );
    },
    [setNodes],
  );

  const updateNodeMeta = useCallback(
    (id: string, patch: Partial<AppNode>) => {
      setNodes((current) =>
        current.map((node) =>
          node.id === id ? ({ ...node, ...patch } as AppNode) : node,
        ),
      );
    },
    [setNodes],
  );

  const applyPromptPayload = useCallback(
    async (prompt: SourceChangePrompt) => {
      const node = nodes.find((entry) => entry.id === prompt.nodeId);
      if (!node) return;
      if (prompt.kind === 'text') {
        updateData(node.id, {
          [textBodyKeyFor(node)]: (prompt.text ?? '').replace(/\n$/, ''),
        });
        return;
      }
      if (prompt.kind === 'json') {
        updateData(node.id, {
          ...(prompt.data ?? {}),
          ref: (node.data as { ref?: unknown }).ref,
        });
        return;
      }
      if (!prompt.payload) return;
      if (node.type === 'sprite2d' && prompt.payload.kind === 'image') {
        updateData(
          node.id,
          await spritePatchFromSource(
            prompt.payload.src,
            prompt.payload.alt,
            node.data as { columns?: number; frames?: number },
          ),
        );
        return;
      }
      const patch = hydratePatch(prompt.payload);
      if (patch) updateData(node.id, patch);
    },
    [nodes, updateData],
  );

  const checkNodeSource = useCallback(
    async (id: string): Promise<boolean> => {
      if (!activeProject) return true;
      const node = nodes.find((entry) => entry.id === id);
      if (!node) return false;
      const source = nodeSourceFor(node, contentFilesEnabled);
      if (!source) return true;
      const entry = findProjectFile(activeProject.entries, source.path);
      if (!entry) return true;
      const stamp = await readProjectFileStamp(entry);
      if (!stamp) return true;
      if (!node.sourceStamp) {
        updateNodeMeta(id, { sourceStamp: stamp });
        return true;
      }
      // 画布里没记内容摘要（旧画布 / 静态示例）时，只能用时间戳判断。
      // 记了摘要就先比内容：换个环境打开、文件被重新拷贝但内容没变，
      // 不该被当成「外部修改」拦下来。
      if (stamp === node.sourceStamp) return true;

      try {
        if (source.kind === 'text') {
          const text = await readProjectText(entry);
          const bodyKey = textBodyKeyFor(node);
          const current = String(
            (node.data as Record<string, unknown>)[bodyKey] ?? '',
          );
          if ((text ?? '').replace(/\n$/, '') === current) {
            updateNodeMeta(id, { sourceStamp: stamp });
            return true;
          }
          setSourcePrompt({
            nodeId: id,
            path: source.path,
            kind: 'text',
            stamp,
            text,
            label: displayNodeName(node),
            canExport: true,
          });
          return false;
        }
        if (source.kind === 'json') {
          const text = await readProjectText(entry);
          const parsed = JSON.parse(text) as Record<string, unknown>;
          const current = { ...(node.data as Record<string, unknown>) };
          delete current.ref;
          delete current.__content;
          if (JSON.stringify(parsed) === JSON.stringify(current)) {
            updateNodeMeta(id, { sourceStamp: stamp });
            return true;
          }
          setSourcePrompt({
            nodeId: id,
            path: source.path,
            kind: 'json',
            stamp,
            data: parsed,
            label: displayNodeName(node),
            canExport: true,
          });
          return false;
        }
        const payload = await readAsset(entry, {
          rawImage: node.type === 'sprite2d',
        });
        setSourcePrompt({
          nodeId: id,
          path: source.path,
          kind: 'media',
          stamp,
          payload,
          label: displayNodeName(node),
          canExport: false,
        });
        return false;
      } catch {
        return true;
      }
    },
    [
      activeProject,
      nodes,
      contentFilesEnabled,
      updateNodeMeta,
    ],
  );

  useEffect(() => {
    sourceCheckRef.current = checkNodeSource;
  }, [checkNodeSource]);

  const reloadNodeSource = useCallback(
    async (id: string) => {
      if (!activeProject) return;
      const node = nodes.find((entry) => entry.id === id);
      if (!node) return;
      const source = nodeSourceFor(node, contentFilesEnabled);
      if (!source) return;
      const entry = findProjectFile(activeProject.entries, source.path);
      if (!entry) {
        showToast(t('源文件不存在，可能已被移动'));
        return;
      }
      try {
        const stamp = await readProjectFileStamp(entry);
        if (source.kind === 'text') {
          const text = await readProjectText(entry);
          updateData(id, {
            [textBodyKeyFor(node)]: (text ?? '').replace(/\n$/, ''),
          });
        } else if (source.kind === 'json') {
          const parsed = JSON.parse(await readProjectText(entry)) as Record<
            string,
            unknown
          >;
          updateData(id, {
            ...parsed,
            ref: (node.data as { ref?: unknown }).ref,
          });
        } else {
          const payload = await readAsset(entry, {
            rawImage: node.type === 'sprite2d',
          });
          if (node.type === 'sprite2d' && payload.kind === 'image') {
            updateData(
              id,
              await spritePatchFromSource(
                payload.src,
                payload.alt,
                node.data as { columns?: number; frames?: number },
              ),
            );
          } else {
            const patch = hydratePatch(payload);
            if (patch) updateData(id, patch);
          }
        }
        if (stamp) updateNodeMeta(id, { sourceStamp: stamp });
        showToast(t('已重新读取源文件'));
      } catch {
        showToast(t('读取源文件失败'));
      }
    },
    [
      activeProject,
      nodes,
      contentFilesEnabled,
      updateData,
      updateNodeMeta,
      showToast,
      t,
    ],
  );

  const resolveSourcePrompt = useCallback(
    async (action: 'reload' | 'keep' | 'export' | 'cancel') => {
      const prompt = sourcePrompt;
      if (!prompt) return;
      setSourcePrompt(null);
      const node = nodes.find((entry) => entry.id === prompt.nodeId);
      if (!node) return;
      if (action === 'cancel') return;

      if (action === 'reload') {
        await applyPromptPayload(prompt);
        updateNodeMeta(prompt.nodeId, { sourceStamp: prompt.stamp });
        actuallyOpenEditor(prompt.nodeId);
        return;
      }

      if (action === 'keep') {
        updateNodeMeta(prompt.nodeId, { sourceStamp: prompt.stamp });
        actuallyOpenEditor(prompt.nodeId);
        return;
      }

      // 导出为新文件：保留外部文件，把节点改成内联内容。
      if (!prompt.canExport || !activeProject?.handle) {
        showToast(t('这个节点不能导出为新文件'));
        actuallyOpenEditor(prompt.nodeId);
        return;
      }
      try {
        const bodyKey = textBodyKeyFor(node);
        const currentData = node.data as Record<string, unknown>;
        const stampName = new Date()
          .toISOString()
          .replace(/[:.]/g, '-');
        if (prompt.kind === 'text') {
          const path = `nodes/${node.id}-export-${stampName}.md`;
          await writeProjectFileAt(
            activeProject.handle,
            path,
            `${String(currentData[bodyKey] ?? '')}\n`,
          );
          updateNodeMeta(node.id, {
            fileBacked: false,
            sourceStamp: undefined,
          });
          updateData(node.id, { ref: undefined });
          showToast(
            t('已导出到 {path}，这个节点改为内联保存', { path }),
          );
        } else {
          const path = `nodes/${node.id}-export-${stampName}.json`;
          const copy = { ...currentData };
          delete copy.ref;
          delete copy.__content;
          await writeProjectFileAt(
            activeProject.handle,
            path,
            `${JSON.stringify(copy, null, 2)}\n`,
          );
          updateNodeMeta(node.id, {
            fileBacked: false,
            sourceStamp: undefined,
          });
          updateData(node.id, { ref: undefined });
          showToast(
            t('已导出到 {path}，这个节点改为内联保存', { path }),
          );
        }
      } catch {
        showToast(t('导出新文件失败'));
      }
      actuallyOpenEditor(prompt.nodeId);
    },
    [
      sourcePrompt,
      nodes,
      applyPromptPayload,
      updateNodeMeta,
      updateData,
      actuallyOpenEditor,
      activeProject,
      showToast,
      t,
    ],
  );

  /**
   * 从项目文件补回媒体 src 属于“载入”，不是用户改动；
   * 不抑制的话，刚切完画布就会立刻亮起未保存点。
   */
  const updateDataFromSource = useCallback(
    (id: string, patch: Record<string, unknown>) => {
      updateData(id, patch);
      // 从项目文件补回媒体属于“载入”，同步更新已保存基线，
      // 否则一打开画布就显示未保存。
      const baseline = lastSavedSnapshotRef.current;
      if (!baseline) return;
      lastSavedSnapshotRef.current = {
        nodes: baseline.nodes.map((node) =>
          node.id === id
            ? ({
                ...node,
                data: { ...node.data, ...patch },
              } as AppNode)
            : node,
        ),
        edges: baseline.edges,
      };
    },
    [updateData],
  );

  // 启动保存恢复后，来自项目的媒体节点重新按 ref 读取文件，避免把大文件塞进缓存。
  useEffect(() => {
    const authorized = projects.filter((project) => project.authorized);
    if (!authorized.length) return;

    for (const node of nodes) {
      if (
        node.type !== 'image' &&
        node.type !== 'sprite2d' &&
        node.type !== 'model3d' &&
        node.type !== 'audio' &&
        node.type !== 'video' &&
        node.type !== 'level2d'
      ) {
        continue;
      }
      const data = node.data as {
        ref?: { projectId: string; path: string };
        src?: string;
        rows?: unknown;
      };
      if (!data.ref || hydratingRef.current.has(node.id)) continue;
      if (node.type === 'level2d' ? data.rows : data.src) continue;

      const project = authorized.find(
        (entry) => entry.id === data.ref?.projectId,
      );
      if (!project) continue;
      const entry = findProjectFile(project.entries, data.ref.path);
      if (!entry) continue;

      hydratingRef.current.add(node.id);
      void readAsset(entry, { rawImage: node.type === 'sprite2d' })
        .then(async (payload) => {
          if (node.type === 'sprite2d' && payload.kind === 'image') {
            updateDataFromSource(
              node.id,
              await spritePatchFromSource(
                payload.src,
                payload.alt,
                node.data as { columns?: number; frames?: number },
              ),
            );
            return;
          }
          const patch = hydratePatch(payload);
          if (patch) updateDataFromSource(node.id, patch);
        })
        .catch(() => undefined)
        .finally(() => hydratingRef.current.delete(node.id));
    }
  }, [nodes, projects, updateDataFromSource]);

  const addImagesAt = useCallback(
    async (files: File[], center: { x: number; y: number }) => {
      if (guardLayout()) return;
      for (const [index, file] of files.entries()) {
        const { src, alt } = await readImageFile(file);
        const size = NODE_SIZE.image;
        const node = createNode('image', {
          x: center.x - size.width / 2 + index * 28,
          y: center.y - size.height / 2 + index * 28,
        }) as AppNode;
        const filled = {
          ...node,
          data: { ...node.data, src, alt },
        } as AppNode;
        setNodes((current) => [
          ...current.map((item) => ({ ...item, selected: false })),
          { ...filled, selected: true },
        ]);
      }
    },
    [setNodes, guardLayout],
  );

  const addMediaFilesAt = useCallback(
    async (files: File[], center: { x: number; y: number }) => {
      if (guardLayout()) return;
      for (const [index, file] of files.entries()) {
        const mediaKind = mediaKindOfFile(file);
        if (!mediaKind || mediaKind === 'image') continue;
        try {
          const binary = await readBinaryFile(file);
          const kind: NodeKind =
            mediaKind === 'model' ? 'model3d' : mediaKind;
          const size = NODE_SIZE[kind];
          const node = createNode(kind, {
            x: center.x - size.width / 2 + index * 28,
            y: center.y - size.height / 2 + index * 28,
          }) as AppNode;
          const patch =
            kind === 'model3d'
              ? { label: file.name, name: file.name, src: binary.src }
              : { name: file.name, src: binary.src };
          const filled = {
            ...node,
            data: { ...node.data, ...patch },
          } as AppNode;
          setNodes((current) => [
            ...current.map((item) => ({ ...item, selected: false })),
            { ...filled, selected: true },
          ]);
        } catch (error) {
          showToast(error instanceof Error ? error.message : t('读取文件失败'));
        }
      }
    },
    [setNodes, showToast, guardLayout],
  );

  const handleCanvasDragOver = (event: ReactDragEvent<HTMLElement>) => {
    if (
      event.dataTransfer.types.includes(ASSET_MIME) ||
      event.dataTransfer.types.includes(NODE_DRAG_MIME) ||
      event.dataTransfer.types.includes('Files')
    ) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleCanvasDrop = useCallback(
    async (event: ReactDragEvent<HTMLElement>) => {
      const draggedKind = event.dataTransfer.getData(NODE_DRAG_MIME) as
        | NodeKind
        | '';
      if (draggedKind) {
        event.preventDefault();
        if (layoutLocked) {
          showToast(t('布局已锁定，先解锁再添加节点'));
          return;
        }
        addNodeAt(
          draggedKind,
          screenToFlowPosition({
            x: event.clientX,
            y: event.clientY,
          }),
        );
        return;
      }
      const assetRef = decodeAssetRef(event.dataTransfer.getData(ASSET_MIME));
      const refProject = assetRef
        ? projects.find((entry) => entry.id === assetRef.projectId) ?? null
        : null;
      const entry =
        assetRef && refProject
          ? findProjectFile(refProject.entries, assetRef.path)
          : null;
      const files = [...event.dataTransfer.files];
      if (!entry && !files.length) return;
      event.preventDefault();

      const dropElement = (event.target as HTMLElement).closest(
        '.react-flow__node',
      );
      const dropNodeId = dropElement?.getAttribute('data-id');
      const dropNode = dropNodeId
        ? nodes.find((node) => node.id === dropNodeId)
        : null;
      if (layoutLocked && !dropNode) {
        showToast(t('布局已锁定，先解锁再拖入新资源'));
        return;
      }
      const position = screenToFlowPosition({
        x: event.clientX,
        y: event.clientY,
      });

      // 拖到已有节点上：直接把资源塞进这个节点，而不是铺一张新节点。
      if (dropNode?.type === 'image' && entry?.assetKind === 'image') {
        const payload = await readAsset(entry);
        if (payload.kind === 'image') {
          updateData(dropNode.id, { src: payload.src, alt: payload.alt });
          return;
        }
      }

      if (dropNode?.type === 'sprite2d' && entry?.assetKind === 'image') {
        const payload = await readAsset(entry, { rawImage: true });
        if (payload.kind === 'image') {
          const patch = await spritePatchFromSource(
            payload.src,
            payload.alt,
            dropNode.data as { columns?: number; frames?: number },
          );
          // 项目里的图只存引用，不把整张 base64 抄进画布。
          updateData(dropNode.id, {
            ...patch,
            src: '',
            ref: { projectId: refProject?.id ?? '', path: entry.path },
          });
          showToast(t('已引用项目图片：{path}', { path: entry.path }));
          return;
        }
      }

      if (dropNode?.type === 'model3d' && entry?.assetKind === 'model') {
        const payload = await readAsset(entry);
        if (payload.kind === 'model') {
          updateData(dropNode.id, {
            label: payload.name,
            name: payload.name,
            src: payload.src,
          });
          return;
        }
      }

      if (dropNode?.type === 'audio' && entry?.assetKind === 'audio') {
        const payload = await readAsset(entry);
        if (payload.kind === 'audio') {
          updateData(dropNode.id, { name: payload.name, src: payload.src });
          return;
        }
      }

      if (dropNode?.type === 'video' && entry?.assetKind === 'video') {
        const payload = await readAsset(entry);
        if (payload.kind === 'video') {
          updateData(dropNode.id, { name: payload.name, src: payload.src });
          return;
        }
      }

      // 文件附件节点接受任意类型的项目文件，只记录引用，不复制内容。
      if (dropNode?.type === 'file' && entry) {
        updateData(dropNode.id, {
          name: entry.name,
          ref: { projectId: refProject?.id ?? '', path: entry.path },
        });
        showToast(t('已关联项目文件：{path}', { path: entry.path }));
        return;
      }

      if (dropNode?.type === 'file') {
        const dropped = files[0];
        if (dropped) {
          updateData(dropNode.id, {
            name: dropped.name,
            mime: dropped.type || undefined,
            size: dropped.size,
            ref: undefined,
          });
          showToast(
            t('已记录文件名「{name}」；要建立真实引用，请把文件放进项目文件夹后从资源栏拖入', {
              name: dropped.name,
            }),
          );
          return;
        }
      }

      if (dropNode?.type === 'image') {
        const imageFile = files.find((file) =>
          file.type.startsWith('image/'),
        );
        if (imageFile) {
          const { src, alt } = await readImageFile(imageFile);
          updateData(dropNode.id, { src, alt });
          return;
        }
      }

      if (dropNode?.type === 'sprite2d') {
        const imageFile = files.find((file) =>
          file.type.startsWith('image/'),
        );
        if (imageFile) {
          updateData(
            dropNode.id,
            await readSpriteFile(
              imageFile,
              dropNode.data as { columns?: number; frames?: number },
            ),
          );
          return;
        }
      }

      if (dropNode?.type === 'model3d') {
        const modelFile = files.find(
          (file) =>
            mediaKindOfFile(file) === 'model',
        );
        if (modelFile) {
          try {
            const binary = await readBinaryFile(modelFile);
            updateData(dropNode.id, {
              label: binary.name,
              name: binary.name,
              src: binary.src,
            });
          } catch (error) {
            showToast(error instanceof Error ? error.message : t('读取模型失败'));
          }
          return;
        }
      }

      if (dropNode?.type === 'audio' || dropNode?.type === 'video') {
        const wantsVideo = dropNode.type === 'video';
        const mediaFile = files.find(
          (file) => mediaKindOfFile(file) === (wantsVideo ? 'video' : 'audio'),
        );
        if (mediaFile) {
          try {
            const binary = await readBinaryFile(mediaFile);
            updateData(dropNode.id, {
              name: binary.name,
              src: binary.src,
            });
          } catch (error) {
            showToast(error instanceof Error ? error.message : t('读取媒体失败'));
          }
          return;
        }
      }

      // 把项目文件拖到已有节点上：只建立来源关联，不覆盖节点内容，
      // 也不写回源文件。代码 / 文档文件因此可以挂在设计节点上做参考。
      if (dropNode && entry && REF_ONLY_KINDS.has(dropNode.type ?? '')) {
        updateData(dropNode.id, {
          ref: { projectId: refProject?.id ?? '', path: entry.path },
        });
        showToast(t('已设为参考文件：{path}', { path: entry.path }));
        return;
      }

      if (entry) {
        await addAssetAt(refProject?.id ?? projects[0]?.id ?? '', entry, position);
        return;
      }

      const imageFiles = files.filter((file) =>
        file.type.startsWith('image/'),
      );
      if (imageFiles.length) await addImagesAt(imageFiles, position);

      const mediaFiles = files.filter((file) => {
        const kind = mediaKindOfFile(file);
        return kind && kind !== 'image';
      });
      if (mediaFiles.length) await addMediaFilesAt(mediaFiles, position);
    },
    [
      nodes,
      projects,
      screenToFlowPosition,
      updateData,
      addAssetAt,
      addImagesAt,
      addMediaFilesAt,
      addNodeAt,
      showToast,
      layoutLocked,
    ],
  );

  const updatePosition = useCallback(
    (id: string, position: { x: number; y: number }) => {
      if (guardLayout()) return;
      setNodes((current) =>
        current.map((node) =>
          node.id === id && node.draggable !== false
            ? { ...node, position }
            : node,
        ),
      );
    },
    [setNodes, guardLayout],
  );

  const updateSize = useCallback(
    (id: string, size: { width: number; height: number }) => {
      if (guardLayout()) return;
      setNodes((current) =>
        current.map((node) =>
          node.id === id && node.draggable !== false
            ? { ...node, style: { ...node.style, ...size } }
            : node,
        ),
      );
    },
    [setNodes, guardLayout],
  );

  const duplicateSelected = useCallback(() => {
    if (guardLayout()) return;
    setNodes((current) => {
      const selected = current.filter((node) => node.selected);
      if (!selected.length) return current;
      const idMap = new Map<string, string>();
      selected.forEach((node) =>
        idMap.set(node.id, `${node.type}-${crypto.randomUUID()}`),
      );
      const copies = selected.map((node) => {
        const nestedCopy = Boolean(node.parentId && idMap.has(node.parentId));
        return {
          ...node,
          id: idMap.get(node.id)!,
          parentId: nestedCopy ? idMap.get(node.parentId!) : node.parentId,
          position: {
            x: node.position.x + (nestedCopy ? 0 : 44),
            y: node.position.y + (nestedCopy ? 0 : 44),
          },
          selected: true,
          // 复制出来的节点默认是解锁的，方便继续编辑。
          draggable: true,
          connectable: true,
          className: undefined,
          style: node.style ? { ...node.style } : undefined,
          data: { ...node.data },
        } as AppNode;
      });
      return [
        ...current.map((node) => ({ ...node, selected: false })),
        ...copies,
      ];
    });
  }, [setNodes, guardLayout]);

  const deleteSelected = useCallback(() => {
    if (guardLayout()) return;
    const targets = nodes.filter(
      (node) => node.selected && node.draggable !== false,
    );
    const ids = new Set(targets.map((node) => node.id));
    if (!ids.size) {
      if (nodes.some((node) => node.selected)) {
        showToast(t('选中的节点已锁定，先解锁再删除'));
      }
      return;
    }
    // 删除分组时连同组内节点一起删除，避免留下失去归属的孤儿节点。
    let grew = true;
    while (grew) {
      grew = false;
      for (const node of nodes) {
        if (node.parentId && ids.has(node.parentId) && !ids.has(node.id)) {
          ids.add(node.id);
          grew = true;
        }
      }
    }
    setNodes((current) => current.filter((node) => !ids.has(node.id)));
    setEdges((current) =>
      current.filter(
        (edge) => !ids.has(edge.source) && !ids.has(edge.target),
      ),
    );
  }, [nodes, setNodes, setEdges, showToast, guardLayout]);

  const selectAll = useCallback(() => {
    setNodes((current) =>
      current.map((node) =>
        hiddenIds.has(node.id)
          ? { ...node, selected: false }
          : { ...node, selected: true },
      ),
    );
  }, [hiddenIds, setNodes]);

  const toggleLockSelected = useCallback(() => {
    const targets = nodes.filter((node) => node.selected);
    if (!targets.length) return;
    const lock = targets.some((node) => node.draggable !== false);
    const ids = new Set(targets.map((node) => node.id));
    setNodes((current) =>
      current.map((node) =>
        ids.has(node.id)
          ? {
              ...node,
              draggable: !lock,
              connectable: !lock,
              className: lock ? 'is-locked' : undefined,
            }
          : node,
      ),
    );
    showToast(lock ? t('已锁定，节点不再响应拖动和编辑') : t('已解锁'));
  }, [nodes, setNodes, showToast]);

  const hideSelected = useCallback(() => {
    const targets = nodes.filter((node) => node.selected);
    if (!targets.length) return;
    // 只隐藏当前选中的节点；要收起整条分支请用节点上的折叠按钮。
    const ids = new Set(targets.map((node) => node.id));
    setNodes((current) =>
      current.map((node) =>
        ids.has(node.id)
          ? { ...node, hidden: true, selected: false }
          : node,
      ),
    );
    showToast(t('已隐藏 {count} 个节点', { count: ids.size }));
  }, [nodes, setNodes, showToast]);

  const unhideNode = useCallback(
    (id: string) => {
      setNodes((current) =>
        current.map((node) =>
          node.id === id ? { ...node, hidden: false } : node,
        ),
      );
    },
    [setNodes],
  );

  const unhideAll = useCallback(() => {
    setNodes((current) =>
      current.map((node) => (node.hidden ? { ...node, hidden: false } : node)),
    );
    showToast(t('已显示全部隐藏节点'));
  }, [setNodes, showToast]);

  const bringToFront = useCallback(() => {
    const targets = nodes.filter(
      (node) => node.selected && node.type !== 'group',
    );
    if (!targets.length) return;
    const max = Math.max(1001, ...nodes.map((node) => node.zIndex ?? 1001));
    const order = new Map(
      targets.map((node, index) => [node.id, max + 1 + index]),
    );
    setNodes((current) =>
      current.map((node) =>
        order.has(node.id) ? { ...node, zIndex: order.get(node.id) } : node,
      ),
    );
    showToast(t('已置于顶层'));
  }, [nodes, setNodes, showToast]);

  const sendToBack = useCallback(() => {
    const targets = nodes.filter(
      (node) => node.selected && node.type !== 'group',
    );
    if (!targets.length) return;
    const min = Math.min(...nodes.map((node) => node.zIndex ?? 1001), 1001);
    const base = Math.max(1, min - targets.length - 1);
    const order = new Map(
      targets.map((node, index) => [node.id, base + index]),
    );
    setNodes((current) =>
      current.map((node) =>
        order.has(node.id) ? { ...node, zIndex: order.get(node.id) } : node,
      ),
    );
    showToast(t('已置于底层'));
  }, [nodes, setNodes, showToast]);

  const toggleCollapse = useCallback(
    (id: string) => {
      const willCollapse = !collapsedIds.has(id);
      setCollapsedIds((current) => {
        const next = new Set(current);
        if (willCollapse) next.add(id);
        else next.delete(id);
        return next;
      });
      if (willCollapse) {
        const descendants = collectDescendants([id], edges);
        setNodes((current) =>
          current.map((node) =>
            descendants.has(node.id)
              ? { ...node, selected: false }
              : node,
          ),
        );
      }
    },
    [collapsedIds, edges, setNodes],
  );

  const canvasMeta = useMemo(
    () => ({
      numberMap,
      showIndex,
      childCounts,
      collapsedIds,
      toggleCollapse,
    }),
    [numberMap, showIndex, childCounts, collapsedIds, toggleCollapse],
  );

  const layoutMindMap = useCallback(
    (layout: MindLayout = mindLayout) => {
      if (guardLayout()) return;
      const groupIds = new Set(
        visibleNodes
          .filter((node) => node.type === 'group')
          .map((node) => node.id),
      );
      if (groupIds.size > 0) {
        if (
          !window.confirm(
            t(
              '画布里有 {count} 个分组。整理成思维导图会自动解组并按连线重新排版，继续吗？',
              { count: groupIds.size },
            ),
          )
        ) {
          return;
        }
      }
      // 分组要解散了：先把它外框上的线接回子节点，树关系才不会丢。
      const layoutEdges = reattachGroupEdges(visibleNodes, visibleEdges, groupIds);
      // 分组里的节点按绝对坐标参与排版；分组外框本身不再是树节点。
      const layoutNodes = visibleNodes
        .filter((node) => !groupIds.has(node.id))
        .map((node) =>
          node.parentId
            ? ({
                ...node,
                parentId: undefined,
                extent: undefined,
                position: absolutePosition(node, nodeById),
              } as AppNode)
            : node,
        );
      if (!layoutNodes.length) return;
      const idSet = new Set(layoutNodes.map((node) => node.id));
      const byId = new Map(layoutNodes.map((node) => [node.id, node]));
      const children = new Map<string, string[]>();
      const claimed = new Set<string>();

      for (const edge of layoutEdges) {
        if (!idSet.has(edge.source) || !idSet.has(edge.target)) continue;
        if (edge.source === edge.target || claimed.has(edge.target)) continue;
        claimed.add(edge.target);
        const list = children.get(edge.source) ?? [];
        list.push(edge.target);
        children.set(edge.source, list);
      }

      const sortByPosition = (a: AppNode, b: AppNode) => {
        const ax = absolutePosition(a, nodeById);
        const bx = absolutePosition(b, nodeById);
        return ax.y - bx.y || ax.x - bx.x;
      };
      const roots = sortNodesByPosition(
        layoutNodes.filter((node) => !claimed.has(node.id)),
        nodeById,
      );
      for (const list of children.values()) {
        list.sort((a, b) => {
          const nodeA = byId.get(a);
          const nodeB = byId.get(b);
          return nodeA && nodeB ? sortByPosition(nodeA, nodeB) : 0;
        });
      }

      const depth = new Map<string, number>();
      const queue = roots.map((root) => root.id);
      roots.forEach((root) => depth.set(root.id, 0));
      while (queue.length) {
        const id = queue.shift();
        if (!id) continue;
        for (const child of children.get(id) ?? []) {
          if (depth.has(child)) continue;
          depth.set(child, (depth.get(id) ?? 0) + 1);
          queue.push(child);
        }
      }
      layoutNodes.forEach((node) => {
        if (!depth.has(node.id)) depth.set(node.id, 0);
      });
      const maxDepth = Math.max(...depth.values(), 0);

      const positions = new Map<string, { x: number; y: number }>();

      if (layout === 'radial') {
        // 每个根节点长成一朵放射状的树；多个根就并排放几朵。
        const leafCount = new Map<string, number>();
        const counting = new Set<string>();
        const countLeaves = (id: string): number => {
          const cached = leafCount.get(id);
          if (cached !== undefined) return cached;
          if (counting.has(id)) return 1;
          counting.add(id);
          const kids = (children.get(id) ?? []).filter((child) =>
            idSet.has(child),
          );
          const total = kids.length
            ? kids.reduce((sum, child) => sum + countLeaves(child), 0)
            : 1;
          counting.delete(id);
          leafCount.set(id, Math.max(1, total));
          return leafCount.get(id)!;
        };

        // 节点本身可能有 400–500px 宽，半径太小时同一层会叠在一起。
        const radiusStep = 520;
        const clusterSpan = maxDepth * 2 * radiusStep + 720;
        const placeRadial = (
          id: string,
          center: { x: number; y: number },
          currentDepth: number,
          startAngle: number,
          endAngle: number,
        ) => {
          const node = byId.get(id);
          if (!node) return;
          const angle =
            currentDepth === 0 ? 0 : (startAngle + endAngle) / 2;
          const radius = currentDepth * radiusStep;
          positions.set(id, {
            x: center.x + Math.cos(angle) * radius - nodeWidth(node) / 2,
            y: center.y + Math.sin(angle) * radius - nodeHeight(node) / 2,
          });
          const kids = (children.get(id) ?? []).filter((child) =>
            idSet.has(child),
          );
          if (!kids.length) return;
          const total = kids.reduce(
            (sum, child) => sum + countLeaves(child),
            0,
          );
          let cursorAngle = startAngle;
          for (const child of kids) {
            const span = (endAngle - startAngle) * (countLeaves(child) / total);
            placeRadial(
              child,
              center,
              currentDepth + 1,
              cursorAngle,
              cursorAngle + span,
            );
            cursorAngle += span;
          }
        };

        roots.forEach((root, index) => {
          const center = {
            x: index * (clusterSpan + 240),
            y: 0,
          };
          placeRadial(
            root.id,
            center,
            0,
            -Math.PI / 2,
            (Math.PI * 3) / 2,
          );
        });
      } else {
        const vertical = layout === 'tb';
        const primarySize = (node: AppNode) =>
          vertical ? nodeHeight(node) : nodeWidth(node);
        const secondarySize = (node: AppNode) =>
          vertical ? nodeWidth(node) : nodeHeight(node);

        const levelSize = new Map<number, number>();
        layoutNodes.forEach((node) => {
          const level = depth.get(node.id) ?? 0;
          levelSize.set(
            level,
            Math.max(levelSize.get(level) ?? 0, primarySize(node)),
          );
        });
        const levelOffset = new Map<number, number>();
        let primary = 0;
        for (let level = 0; level <= maxDepth; level += 1) {
          levelOffset.set(level, primary);
          primary += (levelSize.get(level) ?? 220) + 120;
        }

        let cursor = 0;
        const gap = 28;
        const place = (
          id: string,
        ): { start: number; end: number } => {
          const existing = positions.get(id);
          const node = byId.get(id);
          if (!node) return { start: cursor, end: cursor };
          if (existing) {
            const start = vertical ? existing.x : existing.y;
            return {
              start,
              end: start + secondarySize(node),
            };
          }
          const childIds = (children.get(id) ?? []).filter((child) =>
            idSet.has(child),
          );
          let secondary = cursor;
          if (childIds.length) {
            const bounds = childIds.map(place);
            const start = Math.min(...bounds.map((bound) => bound.start));
            const end = Math.max(...bounds.map((bound) => bound.end));
            secondary = (start + end) / 2 - secondarySize(node) / 2;
          } else {
            cursor += secondarySize(node) + gap;
          }
          const main = levelOffset.get(depth.get(id) ?? 0) ?? 0;
          positions.set(
            id,
            vertical
              ? { x: secondary, y: main }
              : { x: main, y: secondary },
          );
          return {
            start: secondary,
            end: secondary + secondarySize(node),
          };
        };

        roots.forEach((root) => {
          place(root.id);
          cursor += 52;
        });
        layoutNodes.forEach((node) => {
          if (!positions.has(node.id)) place(node.id);
        });

        if (layout === 'rl') {
          let maxRight = 0;
          layoutNodes.forEach((node) => {
            const position = positions.get(node.id);
            if (!position) return;
            maxRight = Math.max(maxRight, position.x + nodeWidth(node));
          });
          layoutNodes.forEach((node) => {
            const position = positions.get(node.id);
            if (!position) return;
            positions.set(node.id, {
              x: maxRight - position.x - nodeWidth(node),
              y: position.y,
            });
          });
        }
      }

      setNodes((current) =>
        current
          .filter((node) => !groupIds.has(node.id))
          .map((node) => {
            const position = positions.get(node.id);
            if (!position) return node;
            const flat = node.parentId
              ? ({ ...node, parentId: undefined, extent: undefined } as AppNode)
              : node;
            return { ...flat, position };
          }),
      );
      setEdges((current) =>
        current
          .filter(
            (edge) =>
              !groupIds.has(edge.source) && !groupIds.has(edge.target),
          )
          .map((edge) => withEdgeVisual(edge, edgeVisual)),
      );
      const label =
        translate(MIND_LAYOUTS.find((item) => item.id === layout)?.label ?? '思维导图');
      showToast(t('已整理为{layout}', { layout: label }));
      window.setTimeout(() => {
        void fitView({ padding: '8%', duration: 380, maxZoom: 0.9 });
      }, 80);
    },
    [
      visibleNodes,
      visibleEdges,
      nodeById,
      setNodes,
      setEdges,
      showToast,
      fitView,
      mindLayout,
      edgeVisual,
      guardLayout,
    ],
  );

  const copySelected = useCallback(() => {
    const selected = nodes.filter((node) => node.selected);
    if (!selected.length) {
      showToast(t('先选中要复制的节点'));
      return;
    }
    clipboardRef.current = selected.map((node) => ({
      ...node,
      style: node.style ? { ...node.style } : undefined,
      data: { ...node.data },
    })) as AppNode[];
    showToast(t('已复制 {count} 个节点', { count: selected.length }));
  }, [nodes, showToast]);

  const pasteClipboard = useCallback(() => {
    if (guardLayout()) return;
    const source = clipboardRef.current;
    if (!source.length) {
      showToast(t('剪贴板里还没有节点'));
      return;
    }
    setNodes((current) => {
      const idMap = new Map<string, string>();
      source.forEach((node) =>
        idMap.set(node.id, `${node.type}-${crypto.randomUUID()}`),
      );
      const copies = source.map((node) => {
        const nestedCopy = Boolean(node.parentId && idMap.has(node.parentId));
        return {
          ...node,
          id: idMap.get(node.id)!,
          parentId: nestedCopy ? idMap.get(node.parentId!) : undefined,
          position: {
            x: node.position.x + (nestedCopy ? 0 : 60),
            y: node.position.y + (nestedCopy ? 0 : 60),
          },
          selected: true,
          style: node.style ? { ...node.style } : undefined,
          data: { ...node.data },
        } as AppNode;
      });
      return [
        ...current.map((node) => ({ ...node, selected: false })),
        ...copies,
      ];
    });
    clipboardRef.current = source.map((node) => ({
      ...node,
      position: node.parentId
        ? node.position
        : { x: node.position.x + 60, y: node.position.y + 60 },
    })) as AppNode[];
    showToast(t('已粘贴 {count} 个节点', { count: source.length }));
  }, [setNodes, showToast, guardLayout]);

  const groupSelected = useCallback(() => {
    if (guardLayout()) return;
    const targets = nodes.filter(
      (node) => node.selected && node.type !== 'group',
    );
    if (targets.length < 2) {
      showToast(t('至少选中两个节点才能打组'));
      return;
    }
    if (targets.some((node) => node.parentId)) {
      showToast(t('先把嵌套的分组解开，再重新打组'));
      return;
    }

    const left = Math.min(...targets.map((node) => node.position.x));
    const top = Math.min(...targets.map((node) => node.position.y));
    const right = Math.max(
      ...targets.map((node) => node.position.x + nodeWidth(node)),
    );
    const bottom = Math.max(
      ...targets.map((node) => node.position.y + nodeHeight(node)),
    );
    const pad = 34;
    const header = 34;
    const origin = { x: left - pad, y: top - pad - header };
    const groupId = `group-${crypto.randomUUID()}`;

    const ids = new Set(targets.map((node) => node.id));
    const rest = nodes
      .filter((node) => !ids.has(node.id))
      .map((node) => ({ ...node, selected: false }));
    const children = nodes
      .filter((node) => ids.has(node.id))
      .map(
        (node) =>
          ({
            ...node,
            parentId: groupId,
            extent: 'parent',
            selected: false,
            position: {
              x: node.position.x - origin.x,
              y: node.position.y - origin.y,
            },
          }) as AppNode,
      );
    const group = {
      id: groupId,
      type: 'group',
      position: origin,
      style: {
        width: right - left + pad * 2,
        height: bottom - top + pad * 2 + header,
      },
      data: { label: t('分组') },
      selected: true,
      zIndex: 0,
    } as AppNode;
    setNodes([...rest, group, ...children]);
    showToast(t('已打组 · 拖动组内空白处可整体移动'));
  }, [nodes, setNodes, showToast, guardLayout]);

  const ungroupSelected = useCallback(() => {
    if (guardLayout()) return;
    const groups = nodes.filter(
      (node) => node.selected && node.type === 'group',
    );
    if (!groups.length) {
      showToast(t('先选中一个分组'));
      return;
    }
    const groupIds = new Set(groups.map((group) => group.id));
    // 分组没了，原来连在它外框上的线要接回某个子节点，不然会悬空。
    setEdges((current) => reattachGroupEdges(nodes, current, groupIds));
    setNodes((current) => {
      const byId = new Map(current.map((node) => [node.id, node]));
      const next: AppNode[] = [];
      for (const node of current) {
        if (groupIds.has(node.id)) continue;
        if (node.parentId && groupIds.has(node.parentId)) {
          const parent = byId.get(node.parentId);
          next.push({
            ...node,
            parentId: undefined,
            extent: undefined,
            selected: true,
            position: {
              x: node.position.x + (parent?.position.x ?? 0),
              y: node.position.y + (parent?.position.y ?? 0),
            },
          } as AppNode);
          continue;
        }
        next.push(node);
      }
      return next;
    });
    showToast(t('已解组，节点保留在原位'));
  }, [nodes, setNodes, setEdges, showToast, guardLayout]);

  const alignSelected = useCallback(
    (mode: AlignMode) => {
      if (guardLayout()) return;
      setNodes((current) => {
        const targets = current.filter(
          (node) => node.selected && node.draggable !== false,
        );
        if (targets.length < 2) return current;
        const byId = new Map(current.map((node) => [node.id, node]));
        const boxes = targets.map((node) => ({
          node,
          abs: absolutePosition(node, byId),
          width: nodeWidth(node),
          height: nodeHeight(node),
        }));
        const left = Math.min(...boxes.map((box) => box.abs.x));
        const top = Math.min(...boxes.map((box) => box.abs.y));
        const right = Math.max(
          ...boxes.map((box) => box.abs.x + box.width),
        );
        const bottom = Math.max(
          ...boxes.map((box) => box.abs.y + box.height),
        );
        const centerX = (left + right) / 2;
        const centerY = (top + bottom) / 2;

        return current.map((node) => {
          const box = boxes.find((entry) => entry.node.id === node.id);
          if (!box) return node;
          let x = box.abs.x;
          let y = box.abs.y;
          if (mode === 'left') x = left;
          if (mode === 'right') x = right - box.width;
          if (mode === 'hcenter') x = centerX - box.width / 2;
          if (mode === 'top') y = top;
          if (mode === 'bottom') y = bottom - box.height;
          if (mode === 'vcenter') y = centerY - box.height / 2;
          const offset = parentOffset(node, byId);
          return {
            ...node,
            position: { x: x - offset.x, y: y - offset.y },
          };
        });
      });
    },
    [setNodes, guardLayout],
  );

  const distributeSelected = useCallback(
    (axis: 'x' | 'y') => {
      if (guardLayout()) return;
      if (
        nodes.filter(
          (node) => node.selected && node.draggable !== false,
        ).length < 3
      ) {
        showToast(t('至少选中三个未锁定节点才能等距分布'));
        return;
      }
      setNodes((current) => {
        const targets = current.filter(
          (node) => node.selected && node.draggable !== false,
        );
        if (targets.length < 3) return current;
        const byId = new Map(current.map((node) => [node.id, node]));
        const boxes = targets.map((node) => ({
          node,
          abs: absolutePosition(node, byId),
          width: nodeWidth(node),
          height: nodeHeight(node),
        }));
        const sorted = [...boxes].sort((a, b) =>
          axis === 'x' ? a.abs.x - b.abs.x : a.abs.y - b.abs.y,
        );
        const first = sorted[0];
        const last = sorted[sorted.length - 1];
        const span =
          axis === 'x'
            ? last.abs.x + last.width - first.abs.x
            : last.abs.y + last.height - first.abs.y;
        const total = sorted.reduce(
          (sum, box) => sum + (axis === 'x' ? box.width : box.height),
          0,
        );
        const gap = (span - total) / (sorted.length - 1);
        let cursor = axis === 'x' ? first.abs.x : first.abs.y;
        const positions = new Map<string, { x: number; y: number }>();
        for (const box of sorted) {
          const offset = parentOffset(box.node, byId);
          positions.set(box.node.id, {
            x: (axis === 'x' ? cursor : box.abs.x) - offset.x,
            y: (axis === 'y' ? cursor : box.abs.y) - offset.y,
          });
          cursor += (axis === 'x' ? box.width : box.height) + gap;
        }
        return current.map((node) => {
          const next = positions.get(node.id);
          return next ? { ...node, position: next } : node;
        });
      });
    },
    [nodes, setNodes, showToast, guardLayout],
  );

  const undo = useCallback(() => {
    const history = historyRef.current;
    const previous = history.past.pop();
    if (!previous) {
      showToast(t('没有可以撤销的操作'));
      return;
    }
    history.future.push({ nodes, edges });
    restoringRef.current = true;
    lastSnapshotRef.current = previous;
    setNodes(previous.nodes);
    setEdges(previous.edges);
    window.setTimeout(() => {
      restoringRef.current = false;
    }, 0);
    showToast(t('已撤销'));
  }, [nodes, edges, setNodes, setEdges, showToast]);

  const redo = useCallback(() => {
    const history = historyRef.current;
    const next = history.future.pop();
    if (!next) {
      showToast(t('没有可以重做的操作'));
      return;
    }
    history.past.push({ nodes, edges });
    restoringRef.current = true;
    lastSnapshotRef.current = next;
    setNodes(next.nodes);
    setEdges(next.edges);
    window.setTimeout(() => {
      restoringRef.current = false;
    }, 0);
    showToast(t('已重做'));
  }, [nodes, edges, setNodes, setEdges, showToast]);

  const saveNow = useCallback(async () => {
    try {
      writeWorkspaceCache(nodes, edges, routeStack, activeProjectId);
      setIsSaved(true);
      setSaveError(false);
    } catch {
      setSaveError(true);
      showToast(t('保存失败：本地缓存空间不足'));
      return;
    }
    if (activeProject?.handle) {
      // 手动保存同样先看磁盘：外部改过就先提示，不静默覆盖。
      await saveCanvasToProject(activeProject, { checkDisk: true });
    } else {
      showToast(t('已保存到浏览器缓存'));
    }
  }, [
    nodes,
    edges,
    routeStack,
    activeProjectId,
    activeProject,
    saveCanvasToProject,
    showToast,
  ]);

  /** 丢弃本机缓存里的未保存改动，重新读取项目里的画布。 */
  const discardRecovery = useCallback(async () => {
    if (!activeProject || !canvasEntry) {
      showToast(t('先授权项目，才能重新读取磁盘上的画布'));
      return;
    }
    if (
      !window.confirm(
        t('丢弃上次未保存的改动，重新读取项目里的画布？'),
      )
    ) {
      return;
    }
    clearRecovery(activeProjectId);
    setRecovery(null);
    await reloadCanvasFromDisk({ confirm: false });
  }, [
    activeProject,
    canvasEntry,
    activeProjectId,
    reloadCanvasFromDisk,
    showToast,
  ]);

  const clearCanvas = useCallback(() => {
    if (guardLayout()) return;
    if (!window.confirm(t('清空画布上的所有节点和连线？'))) return;
    setNodes([]);
    setEdges([]);
  }, [setNodes, setEdges, guardLayout]);

  const connectNodes = useCallback(
    (sourceId: string, targetId: string): boolean => {
      if (sourceId === targetId) return false;
      const source = nodes.find((entry) => entry.id === sourceId);
      const target = nodes.find((entry) => entry.id === targetId);
      if (!source || !target) return false;
      if (
        edges.some(
          (edge) => edge.source === sourceId && edge.target === targetId,
        )
      ) {
        showToast(t('这两个节点已经有连线'));
        return false;
      }
      setEdges((current) =>
        ensurePairs(
          addEdge(
            withEdgeVisual(
              {
                id: `edge-${crypto.randomUUID()}`,
                source: sourceId,
                target: targetId,
                type: 'floating',
              },
              edgeVisual,
            ),
            current,
          ),
        ),
      );
      showToast(
        t('已连线：{source} → {target}', { source: displayNodeName(source), target: displayNodeName(target) }),
      );
      return true;
    },
    [nodes, edges, setEdges, edgeVisual, showToast],
  );

  // 连线模式：按住节点拖到另一个节点即可连线；单击起点再单击终点也可以。
  useEffect(() => {
    if (mode !== 'connect' || layoutLocked) return;
    const wrap = canvasRef.current;
    const line = connectLineRef.current;
    if (!wrap || !line) return;

    let active: {
      sourceId: string;
      startX: number;
      startY: number;
      moved: boolean;
    } | null = null;

    const nodeElement = (target: EventTarget | null) =>
      target instanceof Element
        ? (target.closest('.react-flow__node') as HTMLElement | null)
        : null;
    const interactive = (target: EventTarget | null) =>
      target instanceof Element &&
      Boolean(
        target.closest('button, input, textarea, select, a, .nodrag'),
      );
    const setLine = (visible: boolean, x2 = 0, y2 = 0) => {
      line.style.opacity = visible ? '1' : '0';
      if (visible) {
        line.setAttribute('x2', String(x2));
        line.setAttribute('y2', String(y2));
      }
    };

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0 || interactive(event.target)) return;
      const el = nodeElement(event.target);
      const id = el?.getAttribute('data-id');
      if (!el || !id) return;
      event.preventDefault();
      event.stopPropagation();
      const wr = wrap.getBoundingClientRect();
      const nr = el.getBoundingClientRect();
      active = {
        sourceId: id,
        startX: nr.left + nr.width / 2 - wr.left,
        startY: nr.top + nr.height / 2 - wr.top,
        moved: false,
      };
      el.classList.add('is-connect-dragging');
      line.setAttribute('x1', String(active.startX));
      line.setAttribute('y1', String(active.startY));
      setLine(true, event.clientX - wr.left, event.clientY - wr.top);
    };

    const onMove = (event: PointerEvent) => {
      if (!active) return;
      const wr = wrap.getBoundingClientRect();
      const x = event.clientX - wr.left;
      const y = event.clientY - wr.top;
      if (Math.hypot(x - active.startX, y - active.startY) > 6) {
        active.moved = true;
      }
      setLine(true, x, y);
    };

    const onUp = (event: PointerEvent) => {
      if (!active) return;
      const current = active;
      active = null;
      setLine(false);
      wrap
        .querySelectorAll('.react-flow__node.is-connect-dragging')
        .forEach((el) => el.classList.remove('is-connect-dragging'));

      const wr = wrap.getBoundingClientRect();
      const moved =
        current.moved ||
        Math.hypot(
          event.clientX - wr.left - current.startX,
          event.clientY - wr.top - current.startY,
        ) > 6;
      const targetEl = nodeElement(
        document.elementFromPoint(event.clientX, event.clientY),
      );
      const targetId = targetEl?.getAttribute('data-id');

      if (moved) {
        if (targetId && targetId !== current.sourceId) {
          connectNodes(current.sourceId, targetId);
          setConnectSourceId(null);
        }
        return;
      }

      if (!connectSourceId) {
        setConnectSourceId(current.sourceId);
        const node = nodes.find((entry) => entry.id === current.sourceId);
        showToast(
          t('起点：{node}，再点击目标节点', { node: node ? displayNodeName(node) : t('节点') }),
        );
        return;
      }
      if (connectSourceId === current.sourceId) {
        setConnectSourceId(null);
        showToast(t('已取消连线起点'));
        return;
      }
      connectNodes(connectSourceId, current.sourceId);
      setConnectSourceId(null);
    };

    wrap.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointermove', onMove, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onUp, true);
    return () => {
      wrap.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointermove', onMove, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onUp, true);
    };
  }, [
    mode,
    layoutLocked,
    connectSourceId,
    connectNodes,
    nodes,
    showToast,
  ]);

  /**
   * 拖动节点时的对齐吸附。
   *
   * 和其它节点的左 / 中 / 右、上 / 中 / 下比较，
   * 距离在阈值内就轻微磁吸，并画出虚线辅助线。
   * 多选拖动和锁定布局不做吸附，避免与 React Flow 自己的拖动打架。
   */
  const handleNodeDrag = useCallback(
    (_event: MouseEvent | TouchEvent, node: AppNode, dragged: AppNode[]) => {
      if (layoutLocked || dragged.length !== 1) {
        setHelperLines(null);
        return;
      }
      const byId = new Map(nodes.map((item) => [item.id, item]));
      const own = absolutePosition(node, byId);
      const width = nodeWidth(node);
      const height = nodeHeight(node);

      const isDescendant = (item: AppNode) => {
        let parentId = item.parentId;
        let guard = 0;
        while (parentId && guard < 12) {
          if (parentId === node.id) return true;
          parentId = byId.get(parentId)?.parentId;
          guard += 1;
        }
        return false;
      };

      const others = nodes
        .filter((item) => item.id !== node.id && !isDescendant(item))
        .map((item) => {
          const point = absolutePosition(item, byId);
          return {
            x: point.x,
            y: point.y,
            w: nodeWidth(item),
            h: nodeHeight(item),
          };
        });

      const alignment = findAlignment(
        { x: own.x, y: own.y, w: width, h: height },
        others,
      );
      if (!alignment) {
        setHelperLines(null);
        return;
      }

      // 轻微磁吸：把节点挪到对齐位置。
      setNodes((current) =>
        current.map((item) =>
          item.id === node.id
            ? {
                ...item,
                position: {
                  x: item.position.x + alignment.dx,
                  y: item.position.y + alignment.dy,
                },
              }
            : item,
        ),
      );
      setHelperLines({
        vertical: alignment.vertical,
        horizontal: alignment.horizontal,
      });
    },
    [layoutLocked, nodes, setNodes],
  );

  const onConnect = useCallback(
    (connection: Connection) => {
      setEdges((current) =>
        ensurePairs(
          addEdge(
            withEdgeVisual(
              {
                ...connection,
                id: `edge-${crypto.randomUUID()}`,
                type: 'floating',
              },
              edgeVisual,
            ),
            current,
          ),
        ),
      );
    },
    [edgeVisual, setEdges],
  );

  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      // 编辑器或播放器打开时，画布快捷键让位给弹窗。
      if (document.querySelector('.editor-backdrop')) return;
      const target = event.target as HTMLElement | null;
      const editing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (editing) return;

      if (!event.ctrlKey && !event.metaKey && !event.altKey) {
        const key = event.key.toLowerCase();
        if (event.shiftKey && key === 'h') {
          event.preventDefault();
          chooseTool('heading');
          return;
        }
        if (key === 'v') {
          event.preventDefault();
          chooseMode('select');
          return;
        }
        if (key === 'h') {
          event.preventDefault();
          chooseMode('hand');
          return;
        }
        if (key === 'e') {
          event.preventDefault();
          chooseMode('connect');
          return;
        }
        const kind = TOOL_SHORTCUTS[key];
        if (kind) {
          event.preventDefault();
          chooseTool(kind);
          return;
        }
      }

      if (event.ctrlKey || event.metaKey) {
        const key = event.key.toLowerCase();
        if (key === 'z') {
          event.preventDefault();
          if (event.shiftKey) redo();
          else undo();
          return;
        }
        if (key === 'y') {
          event.preventDefault();
          redo();
          return;
        }
        if (key === 'a') {
          event.preventDefault();
          selectAll();
          return;
        }
        if (key === 'c') {
          event.preventDefault();
          copySelected();
          return;
        }
        if (key === 'v') {
          event.preventDefault();
          pasteClipboard();
          return;
        }
        if (key === 'g') {
          event.preventDefault();
          if (event.shiftKey) ungroupSelected();
          else groupSelected();
          return;
        }
        if (key === '0') {
          event.preventDefault();
          void fitView({ padding: '6%', duration: 260, maxZoom: 0.9 });
          return;
        }
      }

      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        deleteSelected();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        duplicateSelected();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        void saveNow();
      }
      if (
        (event.ctrlKey || event.metaKey) &&
        event.shiftKey &&
        event.key.toLowerCase() === 'e'
      ) {
        event.preventDefault();
        setExportOpen(true);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [
    deleteSelected,
    duplicateSelected,
    saveNow,
    chooseTool,
    chooseMode,
    undo,
    redo,
    selectAll,
    copySelected,
    pasteClipboard,
    groupSelected,
    ungroupSelected,
    fitView,
  ]);

  useEffect(() => {
    syncDesktopMenuLanguage(lang);
  }, [lang]);

  // 原生菜单只是另一个入口：真正的保存、撤销、缩放仍然走页面现有的逻辑。
  // 订阅只建立一次，处理函数从 ref 里取最新版本，避免重订阅的空档吞掉菜单事件。
  const desktopMenuHandlerRef = useRef<(command: DesktopMenuCommand) => void>(
    () => {},
  );
  useEffect(() => {
    desktopMenuHandlerRef.current = (command) => {
      const editorOpen = Boolean(document.querySelector('.editor-backdrop'));
      // 菜单点击时先看焦点：输入框里做文本操作，画布上才做节点操作。
      const editText = (
        action: 'cut' | 'copy' | 'paste' | 'select-all' | 'undo' | 'redo',
      ) => {
        const target = document.activeElement as HTMLElement | null;
        const editing =
          target?.tagName === 'INPUT' ||
          target?.tagName === 'TEXTAREA' ||
          target?.isContentEditable === true;
        if (!editing) return false;
        if (action === 'paste') {
          void navigator.clipboard
            .readText()
            .then((text) => {
              if (text) document.execCommand('insertText', false, text);
            })
            .catch(() => undefined);
        } else if (action === 'undo' || action === 'redo') {
          document.execCommand(action);
        } else {
          document.execCommand(action === 'select-all' ? 'selectAll' : action);
        }
        return true;
      };
      switch (command) {
        case 'file:new-project':
          openCreateProject();
          break;
        case 'file:add-folder':
          void addProject();
          break;
        case 'file:manager':
          setManagerOpen((value) => !value);
          break;
        case 'file:save':
          void saveNow();
          break;
        case 'file:export':
          setExportOpen(true);
          break;
        case 'edit:undo':
          if (!editText('undo') && !editorOpen) undo();
          break;
        case 'edit:redo':
          if (!editText('redo') && !editorOpen) redo();
          break;
        case 'edit:cut':
          if (!editText('cut') && !editorOpen) {
            copySelected();
            deleteSelected();
          }
          break;
        case 'edit:copy':
          if (!editText('copy') && !editorOpen) copySelected();
          break;
        case 'edit:paste':
          if (!editText('paste') && !editorOpen) pasteClipboard();
          break;
        case 'edit:select-all':
          if (!editText('select-all') && !editorOpen) selectAll();
          break;
        case 'view:project-panel':
          openNav('files');
          break;
        case 'view:canvas-panel':
          openNav('scene');
          break;
        case 'view:node-tree':
          openNav('scene');
          break;
        case 'view:inspector':
          setInspectorOpen((value) => !value);
          break;
        case 'view:settings':
          openSettings();
          break;
        case 'view:zoom-in':
          if (!editorOpen) void zoomIn({ duration: 160 });
          break;
        case 'view:zoom-out':
          if (!editorOpen) void zoomOut({ duration: 160 });
          break;
        case 'view:fit':
          if (!editorOpen) {
            void fitView({ padding: '6%', duration: 260, maxZoom: 0.9 });
          }
          break;
      }
    };
  });

  useEffect(
    () =>
      onDesktopMenuCommand((command) =>
        desktopMenuHandlerRef.current(command),
      ),
    [],
  );

  /*
   * 原生菜单栏在 Windows / Linux 上已经移除，
   * 原来由菜单注册的应用级快捷键改由页面处理（和菜单走同一套命令）。
   * 单独一个监听器：即使焦点在输入框里，Ctrl+N / Ctrl+O 也应该有效。
   */
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) return;
      if (document.querySelector('.editor-backdrop')) return;
      const key = event.key.toLowerCase();
      const command =
        key === 'n'
          ? 'file:new-project'
          : key === 'o'
            ? 'file:add-folder'
            : key === ','
              ? 'view:settings'
              : key === '=' || key === '+'
                ? 'view:zoom-in'
                : key === '-'
                  ? 'view:zoom-out'
                  : null;
      if (!command) return;
      event.preventDefault();
      desktopMenuHandlerRef.current(command);
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  // 双击 canvas.gnote.json 时，系统只给绝对路径；用文件夹名匹配已接入的项目。
  const desktopOpenFileHandlerRef = useRef<
    (request: DesktopOpenProjectFile) => void
  >(() => {});
  useEffect(() => {
    desktopOpenFileHandlerRef.current = (request) => {
      const target = projects.find(
        (project) =>
          project.name === request.name ||
          displayProjectName(project) === request.name,
      );
      if (!target) {
        openNav('files');
        setManagerOpen(true);
        showToast(
          t('未找到「{name}」对应的项目，请先接入这个文件夹', {
            name: request.name,
          }),
        );
        return;
      }
      void (async () => {
        await openProject(target, {
          force: target.id === activeProjectId,
          persist: true,
        });
        if (!target.authorized || request.fileName === CANVAS_FILE) return;
        const entry = findProjectFileByName(target.entries, request.fileName);
        if (entry) {
          openCanvasRef({ projectId: target.id, path: entry.path });
        } else {
          showToast(t('找不到画布「{name}」', { name: request.fileName }));
        }
      })();
    };
  });

  useEffect(() => {
    const unsubscribe = onDesktopOpenProjectFile((request) =>
      desktopOpenFileHandlerRef.current(request),
    );
    // 订阅之后再报到，桌面壳才会把启动参数里的画布路径发过来。
    notifyDesktopReady();
    return unsubscribe;
  }, []);

  return (
    <NodePackProvider
      packs={visibleProjectPacks.packs}
      issues={visibleProjectPacks.issues}
      lock={visibleProjectPacks.lock}
      hasPacksFolder={visibleProjectPacks.hasPacksFolder}
      loading={packsBusy}
    >
    <ProjectAssetContext.Provider value={resolveProjectAsset}>
    <EditorContext.Provider value={openEditorWindow}>
      <UiEditorContext.Provider value={openEditorWindow}>
      <BoardEditorContext.Provider value={openEditorWindow}>
      <MediaViewerContext.Provider value={openMediaViewer}>
      <div className="app">
      {openEditorNodes.length > 0 && (
        <EditorWindowBar
          tabs={editorWindowTabs}
          activeId={effectiveActiveEditorId}
          onShowCanvas={() => setActiveEditorId(null)}
          onSelect={setActiveEditorId}
        />
      )}
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">
            <Sparkles size={14} />
          </span>
          <span className="brand-name">{t('游戏手记')}</span>
        </div>
        <AppMenu
          onCommand={(command) => desktopMenuHandlerRef.current(command)}
        />
        <span className="topbar-divider" />
        {/*
         * 顶部身份区只放当前画布名：干净、可双击改名。
         * 项目与完整路径在底部状态栏；画布树、节点树、资源库都在左侧面板。
         * 切换画布走左面板或「视图」菜单，不再占顶栏宽度。
         */}
        <div className="topbar-canvas-title">
          {canvasTitleEditing ? (
            <input
              className="topbar-title-input"
              autoFocus
              value={canvasTitleDraft}
              onChange={(event) => setCanvasTitleDraft(event.target.value)}
              onBlur={commitCanvasTitle}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === 'Enter') {
                  event.preventDefault();
                  commitCanvasTitle();
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  cancelCanvasTitle();
                }
              }}
              aria-label={t('画布名称')}
            />
          ) : (
            <button
              className="topbar-title-button"
              onClick={() => setCanvasMenuOpen((value) => !value)}
              onDoubleClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                setCanvasMenuOpen(false);
                startCanvasTitleEdit();
              }}
              title={
                canvasPath === CANVAS_FILE
                  ? t('{title}\n双击改名', { title: currentCanvasTitle })
                  : t('{title}\n{path}\n双击改名', {
                      title: currentCanvasTitle,
                      path: canvasPath,
                    })
              }
            >
              <LayoutTemplate size={14} />
              <span className="topbar-title-text">{currentCanvasTitle}</span>
              {!isSaved && <i className="topbar-title-dirty" />}
              <ChevronDown size={11} />
            </button>
          )}
          {canvasMenuOpen && (
            /*
             * 不用全屏遮罩：遮罩会吃掉第二次点击，
             * 双击改名就永远触发不了。改成「点别处关闭」。
             */
            <CanvasSwitcherPopover
                tree={canvasTree}
                currentPath={canvasPath}
                currentTitle={currentCanvasTitle}
                dirtyPaths={canvasDirty}
                loading={canvasMetaLoading}
                onOpen={openCanvasByPath}
                onCreate={createCanvasFromList}
                onClose={() => setCanvasMenuOpen(false)}
              />
          )}
        </div>
        <span className="topbar-spacer" />
        {/* 全局撤销 / 重做：顶栏保留的三个高频动作之一。 */}
        <button
          className="icon-button"
          onClick={undo}
          title={t('撤销（Ctrl/Cmd + Z）')}
        >
          <Undo2 size={16} />
        </button>
        <button
          className="icon-button"
          onClick={redo}
          title={t('重做（Ctrl/Cmd + Shift + Z）')}
        >
          <Redo2 size={16} />
        </button>
        <span className="topbar-divider" />
        {/*
         * 导航区只有两个入口：场景（画布 + 节点层级）与资源（物理文件）。
         * 再点一次当前页签就收起，和 IDE 的侧栏行为一致。
         */}
        <div className="topbar-nav-switch">
          <button
            className={`ghost-button ${navOpen && navTab === 'scene' ? 'active' : ''}`}
            onClick={() => {
              if (navOpen && navTab === 'scene') {
                setNavOpen(false);
                rememberPanel('nav-open', false);
                return;
              }
              openNav('scene');
            }}
            title={t('场景：画布树与当前画布的节点层级')}
          >
            <LayoutTemplate size={15} />
            <span className="button-label">{t('场景')}</span>
          </button>
          <button
            className={`ghost-button ${navOpen && navTab === 'files' ? 'active' : ''}`}
            onClick={() => {
              if (navOpen && navTab === 'files') {
                setNavOpen(false);
                rememberPanel('nav-open', false);
                return;
              }
              openNav('files');
            }}
            title={t('资源库：项目文件夹里的真实文件')}
          >
            <FolderOpen size={15} />
            <span className="button-label">{t('资源')}</span>
          </button>
        </div>
        {/*
         * 低频动作收进「更多」：新建画布、保存、导出、设置都在菜单里。
         * 顶栏只留 Logo、画布名、撤销/重做、场景/资源，以及右侧区域的开关。
         */}
        <button
          className={`icon-button save-button ${isSaved ? 'is-saved' : 'is-dirty'}`}
          onClick={() => void saveNow()}
          title={t('保存到项目文件夹')}
        >
          <Save size={16} />
        </button>
        <div className="topbar-more">
          <button
            className={`icon-button ${topbarMenuOpen ? 'active' : ''}`}
            onClick={() => setTopbarMenuOpen((value) => !value)}
            title={t('更多操作：新建画布、导出、设置、AI')}
            aria-haspopup="menu"
            aria-expanded={topbarMenuOpen}
          >
            <Ellipsis size={16} />
            {hiddenNodes.length > 0 && (
              <em className="hidden-count">{hiddenNodes.length}</em>
            )}
          </button>
          {topbarMenuOpen && (
            <>
              <div
                className="canvas-menu-backdrop"
                onClick={() => setTopbarMenuOpen(false)}
              />
              <div className="canvas-menu topbar-more-menu" role="menu">
                <MenuItem
                  icon={<PanelsTopLeft size={14} />}
                  label={creatingCanvas ? t('创建中…') : t('新建画布')}
                  disabled={creatingCanvas}
                  onClick={() => {
                    setTopbarMenuOpen(false);
                    createCanvasAndOpen();
                  }}
                />
                <MenuItem
                  icon={<Download size={14} />}
                  label={t('导出画布')}
                  isActive={exportOpen}
                  onClick={() => {
                    setTopbarMenuOpen(false);
                    setExportOpen(true);
                  }}
                />

                <div className="more-submenu-wrap">
                  <MenuItem
                    icon={<GitBranch size={14} />}
                    label={t('整理成思维导图')}
                    hasSubmenu
                  />
                  <div
                    className="more-submenu"
                    role="menu"
                    aria-label={t('排版方向')}
                  >
                    {MIND_LAYOUTS.map((item) => {
                      const LayoutIcon = item.icon;
                      return (
                        <MenuItem
                          key={item.id}
                          icon={<LayoutIcon size={14} />}
                          label={t(item.label)}
                          title={t(item.hint)}
                          isActive={mindLayout === item.id}
                          onClick={() => {
                            setTopbarMenuOpen(false);
                            setMindLayout(item.id);
                            layoutMindMap(item.id);
                          }}
                        />
                      );
                    })}
                  </div>
                </div>

                <MenuItem
                  icon={
                    layoutLocked ? <Lock size={14} /> : <Unlock size={14} />
                  }
                  label={layoutLocked ? t('解锁布局') : t('锁定布局')}
                  isActive={layoutLocked}
                  onClick={() => {
                    setTopbarMenuOpen(false);
                    toggleLayoutLock();
                  }}
                />
                <MenuItem
                  icon={<ListOrdered size={14} />}
                  label={
                    showIndex ? t('隐藏思维导图序号') : t('显示思维导图序号')
                  }
                  isActive={showIndex}
                  onClick={() => {
                    setTopbarMenuOpen(false);
                    setShowIndex((value) => !value);
                  }}
                />

                <div className="more-section">
                  <header>
                    <Database size={13} />
                    <strong>{t('数据')}</strong>
                  </header>
                  <MenuItem
                    icon={<Files size={14} />}
                    label={t('节点内容文件化')}
                    isActive={contentFilesEnabled}
                    state={contentFilesEnabled ? t('开') : t('关')}
                    onClick={toggleContentFiles}
                  />
                  <MenuItem
                    icon={<Trash2 size={14} />}
                    label={t('清空当前画布')}
                    isDanger
                    onClick={() => {
                      setTopbarMenuOpen(false);
                      clearCanvas();
                    }}
                  />
                </div>

                <div className="more-section">
                  <header>
                    <Cable size={13} />
                    <strong>{t('协作')}</strong>
                  </header>
                  <MenuItem
                    icon={<Cable size={14} />}
                    label={t('MCP 协作')}
                    isActive={mcpOpen}
                    onClick={() => {
                      setTopbarMenuOpen(false);
                      setMcpOpen((value) => !value);
                    }}
                  />
                </div>

                <div className="more-section">
                  <header>
                    <EyeOff size={13} />
                    <strong>{t('隐藏的节点')}</strong>
                    <span>{t('{count} 个', { count: hiddenNodes.length })}</span>
                  </header>
                  {hiddenNodes.length === 0 ? (
                    <p className="hidden-empty">{t('还没有隐藏任何节点。')}</p>
                  ) : (
                    <ul>
                      {hiddenNodes.map((node) => (
                        <li key={node.id}>
                          <span>{displayNodeName(node)}</span>
                          <button
                            className="hidden-restore"
                            onClick={() => unhideNode(node.id)}
                          >
                            {t('显示')}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {hiddenNodes.length > 0 && (
                    <button className="hidden-restore-all" onClick={unhideAll}>
                      {t('全部显示')}
                    </button>
                  )}
                </div>

                <div className="more-section">
                  <MenuItem
                    icon={<Bot size={14} />}
                    label={t('AI 助手')}
                    isActive={aiOpen}
                    onClick={() => {
                      setTopbarMenuOpen(false);
                      setAiOpen((value) => !value);
                    }}
                  />
                  <MenuItem
                    icon={<Network size={14} />}
                    label={t('关系图谱')}
                    isActive={graphOpen}
                    onClick={() => {
                      setTopbarMenuOpen(false);
                      setGraphOpen((value) => !value);
                    }}
                  />
                  <MenuItem
                    icon={<SlidersHorizontal size={14} />}
                    label={t('设置')}
                    onClick={() => {
                      setTopbarMenuOpen(false);
                      openSettings();
                    }}
                  />
                </div>
              </div>
            </>
          )}
        </div>
        <span className="topbar-divider" />
        <button
          className={`icon-button ${inspectorOpen ? 'active' : ''}`}
          onClick={() => setInspectorOpen((value) => !value)}
          title={t('检查器')}
        >
          <PanelRight size={16} />
        </button>
      </header>

      {recovery && (
        <div className="recovery-banner" role="status">
          <span className="recovery-icon" aria-hidden>
            <RefreshCw size={14} />
          </span>
          <div className="recovery-copy">
            <strong>{t('已恢复上次未保存的画布改动')}</strong>
            <small>
              {t('{time} · 还没写进项目文件夹，保存后才会覆盖磁盘上的画布。', {
                time: new Date(recovery.updatedAt).toLocaleString(),
              })}
            </small>
          </div>
          <div className="recovery-actions">
            <button
              className="ghost-button"
              onClick={() => setRecovery(null)}
            >
              {t('保留在本机')}
            </button>
            <button
              className="primary-button"
              onClick={() => void saveNow()}
            >
              {t('保存到项目')}
            </button>
            <button
              className="icon-button slim"
              onClick={() => void discardRecovery()}
              title={t('丢弃改动')}
              aria-label={t('丢弃改动')}
            >
              <Trash2 size={14} />
            </button>
          </div>
        </div>
      )}

      <div className="body">
        <aside className="toolrail">
          <div className="tool-group">
            <span className="rail-caption">{t('操作')}</span>
            <button
              className={`tool ${mode === 'select' && !activeTool ? 'active' : ''}`}
              onClick={() => chooseMode('select')}
              title={t('选择工具（V）')}
            >
              <MousePointer2 size={18} />
              <span>{t('选择')}</span>
              <kbd className="tool-key">V</kbd>
            </button>
            <button
              className={`tool ${mode === 'hand' ? 'active' : ''}`}
              onClick={() => chooseMode('hand')}
              title={t('手型工具（H）：拖动平移画布')}
            >
              <Hand size={18} />
              <span>{t('平移')}</span>
              <kbd className="tool-key">H</kbd>
            </button>
            <button
              className={`tool ${mode === 'connect' ? 'active' : ''}`}
              onClick={() => chooseMode('connect')}
              title={t('连线工具（E）：点击起点，再点击终点')}
            >
              <Cable size={18} />
              <span>{t('连线')}</span>
              <kbd className="tool-key">E</kbd>
            </button>
          </div>

          <div className="rail-divider" />

          <button
            type="button"
            className={`tool rail-library-button ${
              libraryOpen ? 'active' : ''
            }`}
            onClick={() => {
              setNodeMenu(null);
              setLibraryOpen((value) => !value);
            }}
            title={t('打开节点库（{count} 种节点）', { count: NODE_CATALOG.length })}
          >
            <ListOrdered size={18} />
            <span>{t('节点库')}</span>
            <kbd className="tool-key">{NODE_CATALOG.length}</kbd>
          </button>

          <div className="rail-divider" />

          <div className="tool-group">
            <span className="rail-caption">{t('常用')}</span>
            <button
              className={`tool ${activeTool === 'canvas' ? 'active' : ''}`}
              onClick={() => chooseTool('canvas')}
              title={t('画布节点（C）：在画布上放置一个子画布入口，双击打开')}
            >
              <PanelsTopLeft size={18} />
              <span>{t('画布')}</span>
              <kbd className="tool-key">C</kbd>
            </button>
          </div>

          {recentKinds.some((kind) => kind !== 'canvas') && (
            <>
              <div className="rail-divider" />
              <div className="tool-group">
                <span className="rail-caption">{t('最近')}</span>
                {recentKinds
                  .filter((kind) => kind !== 'canvas')
                  .slice(0, 6)
                  .map((kind) => {
                    const item = NODE_BY_KIND.get(kind);
                    if (!item) return null;
                    const Icon = item.icon;
                    return (
                      <button
                        key={kind}
                        className={`tool ${activeTool === kind ? 'active' : ''}`}
                        onClick={() => chooseTool(kind)}
                        title={t('{label}（{key}）：选中后到画布上点击放置', { label: translate(item.label), key: item.shortcut })}
                      >
                        <Icon size={18} />
                        <span>{translate(item.shortLabel)}</span>
                        <kbd className="tool-key">{item.shortcut}</kbd>
                      </button>
                    );
                  })}
              </div>
            </>
          )}

          <span className="rail-hint">
            {t('打开节点库')}
            <br />
            {t('找全部节点')}
          </span>
        </aside>

        <NodeLibrary
          open={libraryOpen}
          activeKind={activeTool}
          activePackKey={
            activePack ? packNodeKey(activePack.packId, activePack.kind) : null
          }
          onPick={chooseTool}
          onPickPack={choosePackTool}
          onClose={() => setLibraryOpen(false)}
          enabledModules={enabledModules}
        />

        <NodeLibrary
          open={Boolean(nodeMenu)}
          variant="popup"
          position={nodeMenu}
          activeKind={null}
          activePackKey={null}
          onPick={pickNodeFromMenu}
          onPickPack={pickPackFromMenu}
          onClose={() => setNodeMenu(null)}
          enabledModules={enabledModules}
        />

        {navOpen && (
          <SideNav
            tab={navTab}
            onTab={(tab) => {
              setNavTab(tab);
              localStorage.setItem('gamenote-studio.nav-tab', tab);
            }}
            onCollapse={() => {
              setNavOpen(false);
              rememberPanel('nav-open', false);
            }}
            canvasTree={canvasTree}
            currentCanvasPath={canvasPath}
            canvasDirty={canvasDirty}
            canvasLoading={canvasMetaLoading}
            onOpenCanvas={openCanvasByPath}
            onCreateCanvas={createCanvasFromList}
            onRenameCanvas={(path, name) => {
              const entry = activeProject
                ? findProjectFile(activeProject.entries, path)
                : null;
              if (!entry || !activeProjectId) return;
              void renameProjectEntryByName(activeProjectId, entry, name);
            }}
            nodes={nodes}
            hiddenIds={hiddenIds}
            selectedIds={selectedNodeIds}
            onSelectNode={selectNodeFromTree}
            onFocusNode={revealNode}
            onReparentNode={reparentNodeInTree}
            edges={graphEdges}
            onOpenGraph={() => setGraphOpen(true)}
            projects={orderedProjects}
            activeProjectId={activeProjectId}
            busy={projectBusy}
            onAddFolder={() => void addProject()}
            onCreateProject={openCreateProject}
            onReauthorize={(id) => void reauthorizeProject(id)}
            onManage={() => setManagerOpen(true)}
            onRefresh={() =>
              activeProject ? rescanProject(activeProject) : undefined
            }
            onAddFile={(projectId, entry) => {
              setActiveProjectId(projectId);
              const rect = canvasRef.current?.getBoundingClientRect();
              if (!rect) return;
              void addAssetAt(
                projectId,
                entry,
                screenToFlowPosition({
                  x: rect.left + rect.width / 2,
                  y: rect.top + rect.height / 2,
                }),
              );
            }}
            onOpenCanvasFile={(projectId, entry) =>
              openCanvasRef({ projectId, path: entry.path })
            }
            onDeleteEntry={(projectId, entry) =>
              void deleteProjectEntry(projectId, entry)
            }
            onRenameEntry={(projectId, entry, name) =>
              void renameProjectEntryByName(projectId, entry, name)
            }
            onMoveEntry={(projectId, sourcePath, folder) =>
              void moveProjectEntryInto(projectId, sourcePath, folder)
            }
            onCreateFolder={(projectId, folder, name) =>
              void createProjectFolder(projectId, folder, name)
            }
            onImportFolder={() => void importFolderIntoProject()}
            onCleanupUnused={() => void scanUnusedContent()}
            unusedPaths={
              unusedScan && unusedScan.projectId === activeProjectId
                ? unusedScan.paths
                : EMPTY_PATHS
            }
          />
        )}

        <main
          className={`canvas-wrap mode-${mode} ${
            layoutLocked ? 'layout-locked' : ''
          }`}
          ref={canvasRef}
          onDragOver={handleCanvasDragOver}
          onDrop={handleCanvasDrop}
        >
          {layoutLocked && (
            <button
              className="layout-lock-badge"
              onClick={toggleLayoutLock}
              title={t('布局已锁定：节点位置固定，点击解锁')}
            >
              <Lock size={12} />
              {t('布局已锁定')}
            </button>
          )}
          <CanvasNavContext.Provider value={openCanvasRef}>
            <CanvasMetaContext.Provider value={canvasMeta}>
            <ReactFlow
            nodes={displayNodes}
            edges={visibleEdges}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={onConnect}
            onNodeDrag={handleNodeDrag}
            onNodeDragStop={() => setHelperLines(null)}
            onPaneContextMenu={(event) => {
              event.preventDefault();
              if (layoutLocked) {
                showToast(t('布局已锁定，先解锁再添加节点'));
                return;
              }
              setLibraryOpen(false);
              setNodeMenu({
                x: event.clientX,
                y: event.clientY,
                flow: screenToFlowPosition({
                  x: event.clientX,
                  y: event.clientY,
                }),
              });
            }}
            onEdgeDoubleClick={(event) => {
              event.preventDefault();
              setInspectorOpen(true);
            }}
            nodeTypes={nodeTypes}
            edgeTypes={EDGE_TYPES}
            defaultEdgeOptions={{ type: 'floating' }}
            fitView
            fitViewOptions={{ padding: '6%', maxZoom: 0.9 }}
            minZoom={0.15}
            maxZoom={2.5}
            // 节点多的时候只渲染视口附近的那些，视口外的 3D 预览/精灵不会白跑。
            onlyRenderVisibleElements={nodes.length > 24}
            deleteKeyCode={null}
            zoomOnDoubleClick={false}
            proOptions={{ hideAttribution: true }}
            panOnDrag={mode === 'hand' ? true : [1]}
            selectionOnDrag={mode === 'select' && !activeTool && !activePack}
            nodesDraggable={mode === 'select' && !layoutLocked}
            nodesConnectable={!layoutLocked}
            edgesReconnectable={!layoutLocked}
            elementsSelectable={mode === 'select'}
          >
            <Background
              variant={BackgroundVariant.Dots}
              gap={26}
              size={1.4}
              color={
                uiTheme === 'dark'
                  ? '#3c3f49'
                  : uiTheme === 'light'
                    ? '#d6dae2'
                    : '#d9c3a2'
              }
            />
            <ViewportPortal>
              {helperLines?.vertical && (
                <div
                  className="helper-line vertical"
                  style={{
                    left: helperLines.vertical.x,
                    top: helperLines.vertical.from,
                    height:
                      helperLines.vertical.to - helperLines.vertical.from,
                  }}
                />
              )}
              {helperLines?.horizontal && (
                <div
                  className="helper-line horizontal"
                  style={{
                    top: helperLines.horizontal.y,
                    left: helperLines.horizontal.from,
                    width:
                      helperLines.horizontal.to - helperLines.horizontal.from,
                  }}
                />
              )}
            </ViewportPortal>
            <Controls showInteractive={false} />
            <MiniMap
              pannable
              zoomable
              style={{ width: 128, height: 84 }}
              nodeColor={(node) => MINIMAP_COLORS[node.type ?? 'text'] ?? '#c9a077'}
              maskColor="rgba(248, 239, 222, 0.72)"
            />
          </ReactFlow>
            </CanvasMetaContext.Provider>
          </CanvasNavContext.Provider>

          <svg className="connect-drag-layer" aria-hidden>
            <line ref={connectLineRef} x1="0" y1="0" x2="0" y2="0" />
          </svg>

          {selectedEdges.length > 0 && selectedNodes.length === 0 && (
            <div
              className="selection-bar edge-bar"
              role="toolbar"
              aria-label={t('连线工具')}
            >
              <span className="selection-count">
                {t('{count} 条连线', { count: selectedEdges.length })}
              </span>
              {EDGE_SHAPES.map((shape) => (
                <button
                  key={shape.id}
                  className={`selection-button edge-shape-mini ${
                    activeEdgeVisual.shape === shape.id ? 'active' : ''
                  }`}
                  onClick={() => applyEdgeVisual({ shape: shape.id })}
                  title={t(shape.label)}
                >
                  <svg viewBox="0 0 32 18" aria-hidden>
                    <path d={shape.path} />
                  </svg>
                </button>
              ))}
              <span className="selection-divider" />
              <button
                className={`selection-button wide ${
                  activeEdgeVisual.dashed ? 'active' : ''
                }`}
                onClick={() =>
                  applyEdgeVisual({ dashed: !activeEdgeVisual.dashed })
                }
                title={t('切换虚线')}
              >
                {t('虚线')}
              </button>
              <button
                className="selection-button wide"
                onClick={() =>
                  applyEdgeVisual({
                    arrow:
                      activeEdgeVisual.arrow === 'end'
                        ? 'both'
                        : activeEdgeVisual.arrow === 'both'
                          ? 'none'
                          : 'end',
                  })
                }
                title={t('切换箭头')}
              >
                {t('箭头')}
              </button>
              <button
                className={`selection-button wide ${
                  selectedPair.hasReverse ? 'active' : ''
                }`}
                onClick={toggleBidirectional}
                title={
                  selectedPair.hasReverse
                    ? t('当前是双向两条线，点击删除反向线')
                    : t('双向：再生成一条反向连线，两条线分开显示')
                }
              >
                <ArrowLeftRight size={15} />
                {t('双向')}
              </button>
              <button
                className="selection-button danger"
                onClick={deleteSelectedEdges}
                title={t('删除连线')}
              >
                <Trash2 size={15} />
              </button>
            </div>
          )}

          {selectedNodes.length > 0 && (
            <div className="selection-bar" role="toolbar" aria-label={t('选中节点工具')}>
              <span className="selection-count">{t('{count} 项', { count: selectedNodes.length })}</span>
              {selectedNodes.length >= 2 && (
                <>
                  <span className="selection-divider" />
                  <button
                    className="selection-button"
                    onClick={() => alignSelected('left')}
                    title={t('左对齐')}
                  >
                    <AlignStartVertical size={15} />
                  </button>
                  <button
                    className="selection-button"
                    onClick={() => alignSelected('hcenter')}
                    title={t('水平居中对齐')}
                  >
                    <AlignCenterVertical size={15} />
                  </button>
                  <button
                    className="selection-button"
                    onClick={() => alignSelected('right')}
                    title={t('右对齐')}
                  >
                    <AlignEndVertical size={15} />
                  </button>
                  <button
                    className="selection-button"
                    onClick={() => alignSelected('top')}
                    title={t('顶对齐')}
                  >
                    <AlignStartHorizontal size={15} />
                  </button>
                  <button
                    className="selection-button"
                    onClick={() => alignSelected('vcenter')}
                    title={t('垂直居中对齐')}
                  >
                    <AlignCenterHorizontal size={15} />
                  </button>
                  <button
                    className="selection-button"
                    onClick={() => alignSelected('bottom')}
                    title={t('底对齐')}
                  >
                    <AlignEndHorizontal size={15} />
                  </button>
                  <span className="selection-divider" />
                  <button
                    className="selection-button"
                    onClick={() => distributeSelected('x')}
                    title={t('水平等距分布')}
                  >
                    <AlignHorizontalSpaceBetween size={15} />
                  </button>
                  <button
                    className="selection-button"
                    onClick={() => distributeSelected('y')}
                    title={t('垂直等距分布')}
                  >
                    <AlignVerticalSpaceBetween size={15} />
                  </button>
                </>
              )}
              <span className="selection-divider" />
              <button
                className="selection-button wide"
                onClick={groupSelected}
                disabled={
                  selectedNodes.filter((node) => node.type !== 'group').length <
                  2
                }
                title={t('打组（Ctrl/Cmd + G）')}
              >
                <GroupIcon size={15} />
                {t('打组')}
              </button>
              {selectedNodes.some((node) => node.type === 'group') && (
                <button
                  className="selection-button wide"
                  onClick={ungroupSelected}
                  title={t('解组（Ctrl/Cmd + Shift + G）')}
                >
                  <Ungroup size={15} />
                  {t('解组')}
                </button>
              )}
              <span className="selection-divider" />
              <button
                className="selection-button"
                onClick={toggleLockSelected}
                title={allLocked ? t('解锁选中节点') : t('锁定选中节点')}
              >
                {allLocked ? <Unlock size={15} /> : <Lock size={15} />}
              </button>
              <button
                className="selection-button"
                onClick={hideSelected}
                title={t('隐藏选中节点，可从顶栏「隐藏节点」恢复')}
              >
                <EyeOff size={15} />
              </button>
              <button
                className="selection-button"
                onClick={bringToFront}
                title={t('置于顶层')}
              >
                <BringToFront size={15} />
              </button>
              <button
                className="selection-button"
                onClick={sendToBack}
                title={t('置于底层')}
              >
                <SendToBack size={15} />
              </button>
              <span className="selection-divider" />
              <button
                className="selection-button"
                onClick={copySelected}
                title={t('复制（Ctrl/Cmd + C）')}
              >
                <Copy size={15} />
              </button>
              <button
                className="selection-button"
                onClick={pasteClipboard}
                title={t('粘贴（Ctrl/Cmd + V）')}
              >
                <ClipboardPaste size={15} />
              </button>
              <button
                className="selection-button"
                onClick={duplicateSelected}
                title={t('就地复制一份（Ctrl/Cmd + D）')}
              >
                <PanelsTopLeft size={15} />
              </button>
              <button
                className="selection-button danger"
                onClick={deleteSelected}
                title={t('删除（Delete）')}
              >
                <Trash2 size={15} />
              </button>
            </div>
          )}

          {(activeTool || activePack) &&
            activeToolSize &&
            (activeToolInfo || activePackEntry) && (
              <div
                className="placement-layer"
                onPointerDown={handlePlaceDown}
                onPointerMove={handlePlaceMove}
                onPointerUp={handlePlaceUp}
                onPointerLeave={handlePlaceLeave}
                onContextMenu={(event) => event.preventDefault()}
              >
                <div className="placement-hint">
                  <ToolIcon
                    icon={activeToolInfo?.icon}
                    packName={activePackEntry?.definition.icon}
                    size={14}
                  />
                  {t('点击画布放置{label} · 拖动可调整 · Esc 取消', {
                    label: activeToolLabel,
                  })}
                </div>
                {pointer && (
                  <div
                    className="placement-preview"
                    style={{
                      left: pointer.x - (activeToolSize.width * zoom) / 2,
                      top: pointer.y - (activeToolSize.height * zoom) / 2,
                      width: activeToolSize.width * zoom,
                      height: activeToolSize.height * zoom,
                    }}
                  >
                    <ToolIcon
                      icon={activeToolInfo?.icon}
                      packName={activePackEntry?.definition.icon}
                      size={22}
                    />
                    <span>{activeToolLabel}</span>
                    <small>{t('松手放置')}</small>
                  </div>
                )}
              </div>
            )}

          {toast && <div className="toast">{toast}</div>}
        </main>

        {inspectorOpen && (
          <Inspector
            node={selectedNode}
            layoutLocked={layoutLocked}
            onClose={() => setInspectorOpen(false)}
            onData={updateData}
            onPosition={updatePosition}
            onSize={updateSize}
            onDuplicate={duplicateSelected}
            onDelete={deleteSelected}
            selectedEdges={selectedEdges}
            edgeVisual={activeEdgeVisual}
            edgeSource={selectedEdgeEndpoints?.source}
            edgeTarget={selectedEdgeEndpoints?.target}
            edgeHasReverse={selectedPair.hasReverse}
            edgePairLabel={selectedPair.label}
            onEdgeVisual={(patch) => applyEdgeVisual(patch)}
            onEdgeLabel={updateSelectedEdgeLabel}
            onEdgePairLabel={updatePairLabel}
            onToggleEdgePair={toggleBidirectional}
            onDeleteEdges={deleteSelectedEdges}
            contentFilesEnabled={contentFilesEnabled}
            onFileBacked={setNodeFileBacked}
            sourcePath={selectedNodeSource?.path}
            onReloadSource={(id) => void reloadNodeSource(id)}
            outgoing={selectedOutgoing}
            incoming={selectedIncoming}
            onOpenLinked={revealNode}
            onAi={() => setAiOpen(true)}
            onOpenLevelEditor={() => {
              if (selectedNode) openEditorWindow(selectedNode.id);
            }}
            onOpenSceneEditor={() => {
              if (selectedNode) openEditorWindow(selectedNode.id);
            }}
            onOpenSpriteEditor={() => {
              if (selectedNode) openEditorWindow(selectedNode.id);
            }}
          />
        )}
      </div>

      <StatusBar
        nodeCount={visibleNodes.length}
        edgeCount={visibleEdges.length}
        saved={isSaved}
        saveError={saveError}
        saveTarget={saveTarget}
        canvasTitle={currentCanvasTitle}
        canvasPath={canvasPath}
        projectName={
          activeProject ? displayProjectName(activeProject) : t('未命名工作区')
        }
        projectCount={orderedProjects.length}
        canGoBack={routeStack.length > 1}
        onBack={() => void goToRoute(routeStack.length - 2)}
        onPickProject={() => setProjectMenuOpen((value) => !value)}
        onOpenResources={() => openNav('files')}
      />

      {/*
       * 项目切换浮层：从底部状态栏的项目名弹出。
       * 位置信息本来就归底部，切换项目也在这里，顶栏不再有项目控件。
       */}
      {projectMenuOpen && (
        <>
          <div
            className="canvas-menu-backdrop"
            onClick={() => setProjectMenuOpen(false)}
          />
          <div
            className="canvas-menu status-project-menu"
            role="menu"
            aria-label={t('切换项目')}
          >
            <div className="canvas-menu-head">
              <div>
                <strong>{t('切换项目')}</strong>
                <span>
                  {t('{count} 个文件夹 · 各自独立画布', {
                    count: orderedProjects.length,
                  })}
                </span>
              </div>
              <button
                className="icon-button slim"
                onClick={() => {
                  setProjectMenuOpen(false);
                  setManagerOpen(true);
                }}
                title={t('项目管理')}
              >
                <Settings2 size={13} />
              </button>
            </div>

            <div className="project-menu-list">
              {orderedProjects.map((project) => {
                const isActive = project.id === activeProjectId;
                return (
                  <button
                    key={project.id}
                    className={`project-menu-item ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      setProjectMenuOpen(false);
                      if (isActive) return;
                      if (project.authorized) void openProject(project);
                      else void reauthorizeProject(project.id);
                    }}
                    title={
                      project.authorized
                        ? project.name
                        : t('「{name}」需要重新授权读取', {
                            name: displayProjectName(project),
                          })
                    }
                  >
                    {project.authorized ? (
                      <FolderOpen size={14} />
                    ) : (
                      <ShieldAlert size={14} />
                    )}
                    <span className="project-menu-name">
                      {displayProjectName(project)}
                    </span>
                    {!project.authorized && <em>{t('待授权')}</em>}
                    {isActive && (
                      <Check size={13} className="project-menu-check" />
                    )}
                  </button>
                );
              })}
            </div>

            <div className="project-menu-actions">
              <button
                onClick={() => {
                  setProjectMenuOpen(false);
                  void addProject();
                }}
                disabled={projectBusy}
              >
                <FolderPlus size={13} />
                {t('接入文件夹…')}
              </button>
              <button
                onClick={() => {
                  setProjectMenuOpen(false);
                  openCreateProject();
                }}
                disabled={projectBusy}
              >
                <Plus size={13} />
                {t('新建项目')}
              </button>
            </div>
          </div>
        </>
      )}

      {sourcePrompt && (
        <div
          className="source-dialog-backdrop"
          onClick={() => void resolveSourcePrompt('cancel')}
        >
          <div
            className="source-dialog"
            onClick={(event) => event.stopPropagation()}
          >
            <header>
              <RefreshCw size={15} />
              <strong>{t('源文件已变化')}</strong>
              <span>{sourcePrompt.label}</span>
            </header>
            <p>
              {t(
                '这个节点的源文件在外部被修改了。重新载入会用磁盘内容覆盖当前节点；保留当前内容会继续使用节点里的版本，不再提示这次修改；导出为新文件会把当前内容另存，并让这个节点改为内联。',
              )}
            </p>
            <code>{sourcePrompt.path}</code>
            <div className="source-dialog-actions">
              <button
                className="primary-button"
                onClick={() => void resolveSourcePrompt('reload')}
              >
                {t('重新载入')}
              </button>
              <button
                className="ghost-button"
                onClick={() => void resolveSourcePrompt('keep')}
              >
                {t('保留当前内容')}
              </button>
              {sourcePrompt.canExport && (
                <button
                  className="ghost-button"
                  onClick={() => void resolveSourcePrompt('export')}
                >
                  {t('导出为新文件')}
                </button>
              )}
              <button
                className="ghost-button"
                onClick={() => void resolveSourcePrompt('cancel')}
              >
                {t('取消')}
              </button>
            </div>
          </div>
        </div>
      )}

      {newProjectOpen && (
        <div
          className="manager-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setNewProjectOpen(false);
          }}
        >
          <form
            className="new-project-dialog"
            onSubmit={submitCreateProject}
          >
            <header className="new-project-head">
              <div>
                <strong>{t('新建设计项目')}</strong>
                <span>{t('先选父文件夹，再创建同名子文件夹和空白画布。')}</span>
              </div>
              <button
                type="button"
                className="icon-button"
                onClick={() => setNewProjectOpen(false)}
                title={t('取消')}
              >
                <X size={16} />
              </button>
            </header>

            <label className="field new-project-name">
              <span>{t('项目名称')}</span>
              <input
                autoFocus
                value={newProjectName}
                onChange={(event) => setNewProjectName(event.target.value)}
                placeholder={t('我的设计项目')}
              />
            </label>

            <p className="new-project-hint">
              {t(
                '点「选择父文件夹并创建」后，游戏手记会在你选的文件夹里新建同名子文件夹，写入 canvas.gnote.json 和 README.md。已有文件不会被删除。',
              )}
            </p>

            <footer className="new-project-foot">
              <button
                type="button"
                className="ghost-button"
                onClick={() => setNewProjectOpen(false)}
              >
                {t('取消')}
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={!newProjectName.trim() || projectBusy}
              >
                <FolderPlus size={14} />
                {t('选择父文件夹并创建')}
              </button>
            </footer>
          </form>
        </div>
      )}

      {managerOpen && (
        <ProjectManager
          projects={orderedProjects}
          activeId={activeProjectId}
          recentAt={recentAt}
          busy={projectBusy}
          onAddFolder={() => void addProject()}
          onCreateProject={openCreateProject}
          onSelect={(id) => {
            const target = projects.find((entry) => entry.id === id);
            if (target) void openProject(target);
          }}
          onReauthorize={(id) => void reauthorizeProject(id)}
          onRemove={removeProject}
          onClose={() => setManagerOpen(false)}
        />
      )}

      {exportOpen && (
        <ExportPanel
          title={currentCanvasTitle}
          projectName={activeProject ? displayProjectName(activeProject) : undefined}
          canvasPath={canvasPath}
          nodes={visibleNodes}
          edges={visibleEdges}
          selectedIds={selectedNodes.map((node) => node.id)}
          onClose={() => setExportOpen(false)}
          onDone={(message) => showToast(message)}
          onError={(message) => showToast(message)}
        />
      )}

      {orphanScan && (
        <div
          className="prompt-backdrop"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              !orphanScan.busy
            ) {
              setOrphanScan(null);
            }
          }}
        >
          <div
            className="prompt-dialog orphan-dialog"
            role="dialog"
            aria-label={t('清理未使用资源')}
          >
            <header>
              <Eraser size={15} />
              <strong>{t('清理未使用资源')}</strong>
            </header>

            {orphanScan.busy && orphanScan.files.length === 0 ? (
              <p className="orphan-scanning">
                <Loader2 size={14} className="spin" />
                {t('正在扫描 nodes 文件夹…')}
              </p>
            ) : orphanScan.files.length === 0 ? (
              <p>
                {t('nodes/ 里的文件都被画布引用了，没有需要清理的内容。')}
              </p>
            ) : (
              <>
                <p>
                  {t(
                    '有 {count} 个文件没有被任何画布引用，合计 {size}。勾选后删除。',
                    {
                      count: orphanScan.files.length,
                      size: formatBytes(
                        orphanScan.files
                          .filter((file) =>
                            orphanScan.selected.includes(file.path),
                          )
                          .reduce((sum, file) => sum + file.size, 0),
                      ),
                    },
                  )}
                </p>
                <div className="orphan-list">
                  <label className="orphan-row orphan-all">
                    <input
                      type="checkbox"
                      checked={
                        orphanScan.selected.length ===
                        orphanScan.files.length
                      }
                      onChange={(event) =>
                        setOrphanScan({
                          ...orphanScan,
                          selected: event.target.checked
                            ? orphanScan.files.map((file) => file.path)
                            : [],
                        })
                      }
                    />
                    <span>{t('全选')}</span>
                  </label>
                  {orphanScan.files.map((file) => (
                    <label key={file.path} className="orphan-row">
                      <input
                        type="checkbox"
                        checked={orphanScan.selected.includes(file.path)}
                        onChange={(event) =>
                          setOrphanScan({
                            ...orphanScan,
                            selected: event.target.checked
                              ? [...orphanScan.selected, file.path]
                              : orphanScan.selected.filter(
                                  (path) => path !== file.path,
                                ),
                          })
                        }
                      />
                      <span className="orphan-path" title={file.path}>
                        {file.path}
                      </span>
                      <em>{formatBytes(file.size)}</em>
                    </label>
                  ))}
                </div>
              </>
            )}

            <div className="prompt-actions">
              <button
                type="button"
                className="ghost-button"
                onClick={() => setOrphanScan(null)}
                disabled={orphanScan.busy}
              >
                {t('取消')}
              </button>
              <button
                type="button"
                className="danger-button"
                onClick={() => void deleteUnusedContent()}
                disabled={
                  orphanScan.busy || orphanScan.selected.length === 0
                }
              >
                {orphanScan.busy ? (
                  <Loader2 size={13} className="spin" />
                ) : (
                  <Trash2 size={13} />
                )}
                {orphanScan.busy
                  ? t('删除中…')
                  : t('删除选中（{count}）', {
                      count: orphanScan.selected.length,
                    })}
              </button>
            </div>
          </div>
        </div>
      )}

      {canvasPrompt && (
        <div
          className="prompt-backdrop"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget && !creatingCanvas) {
              setCanvasPrompt(null);
            }
          }}
        >
          <form
            className="prompt-dialog"
            role="dialog"
            aria-label={t('新建画布')}
            onSubmit={(event) => {
              event.preventDefault();
              void confirmCanvasPrompt();
            }}
            onKeyDown={(event) => {
              if (event.key === 'Escape') {
                event.preventDefault();
                if (!creatingCanvas) setCanvasPrompt(null);
              }
            }}
          >
            <header>
              <PanelsTopLeft size={15} />
              <strong>{t('新建画布')}</strong>
            </header>
            <p>
              {canvasPrompt.open
                ? t('新画布会保存为 canvases/<名称>.gnote.json 并立即打开。')
                : t('画布节点会放到当前画布上，双击即可进入。')}
            </p>
            <input
              className="prompt-input"
              autoFocus
              value={canvasPromptName}
              placeholder={t('画布名称')}
              onChange={(event) => setCanvasPromptName(event.target.value)}
              onKeyDown={(event) => {
                event.stopPropagation();
                if (event.key === 'Escape') {
                  event.preventDefault();
                  if (!creatingCanvas) setCanvasPrompt(null);
                }
              }}
            />
            <div className="prompt-actions">
              <button
                type="button"
                className="ghost-button"
                disabled={creatingCanvas}
                onClick={() => setCanvasPrompt(null)}
              >
                {t('取消')}
              </button>
              <button
                type="submit"
                className="primary-button"
                disabled={creatingCanvas || !canvasPromptName.trim()}
              >
                {creatingCanvas ? (
                  <Loader2 size={13} className="spin" />
                ) : null}
                {creatingCanvas ? t('创建中…') : t('创建')}
              </button>
            </div>
          </form>
        </div>
      )}

      {settingsOpen && (
        <SettingsPanel
          onClose={() => setSettingsOpen(false)}
          contentFilesEnabled={contentFilesEnabled}
          onToggleContentFiles={toggleContentFiles}
          fileBackedCount={fileStorageStats.fileBacked}
          inlineCount={fileStorageStats.inline}
          layoutLocked={layoutLocked}
          onToggleLayoutLock={() => toggleLayoutLock()}
          showIndex={showIndex}
          onToggleShowIndex={() => setShowIndex((value) => !value)}
          mindLayout={mindLayout}
          onChangeMindLayout={(layout) => setMindLayout(layout)}
          edgeVisual={edgeVisual}
          onChangeEdgeVisual={updateDefaultEdgeVisual}
          onApplyEdgeVisualToAll={() => applyEdgeVisual({}, true)}
          uiTheme={uiTheme}
          onChangeUiTheme={setUiTheme}
          uiDensity={uiDensity}
          onChangeUiDensity={setUiDensity}
          aiConfig={aiConfig}
          onChangeAiConfig={(patch) => {
            const next = { ...aiConfig, ...patch };
            setAiConfig(next);
            saveAiConfig(next);
          }}
          updatePrefs={updatePrefs}
          onChangeUpdatePrefs={(patch) => {
            setUpdatePrefs((current) => {
              const next = { ...current, ...patch };
              saveUpdatePrefs(next);
              return next;
            });
          }}
          nodePacks={visibleProjectPacks}
          packsBusy={packsBusy}
          onRescanPacks={() => void rescanNodePacks()}
          historySnapshots={historySnapshots}
          historyLoading={historyLoading}
          onRefreshHistory={() => void refreshHistorySnapshots()}
          onRestoreCanvasSnapshot={(name) => void restoreLatestSnapshot(name)}
          enabledModules={enabledModules}
          onToggleModule={toggleModule}
          disabledNodeCounts={disabledNodeCounts}
          onRestoreAllModules={() => setEnabledModules([...ALL_MODULE_IDS])}
        />
      )}

      {aiOpen && (
        <AiAssistant
          node={selectedNode}
          config={aiConfig}
          onClose={() => setAiOpen(false)}
          onOpenSettings={openSettings}
          onApply={applyAiProposal}
        />
      )}

      {graphOpen && (
        <GraphPanel
          nodes={graphNodes}
          edges={graphEdges}
          onOpenNode={(id) => {
            revealNode(id);
            setGraphOpen(false);
          }}
          onClose={() => setGraphOpen(false)}
        />
      )}

      {mcpOpen && (
        <McpPanel
          projectName={activeProject ? displayProjectName(activeProject) : ''}
          projectPath={mcpProjectPath}
          onChangeProjectPath={(value) => {
            setMcpProjectPath(value);
            localStorage.setItem('gamenote-studio.mcp-project-path', value);
          }}
          serverPath={mcpServerPath}
          onChangeServerPath={(value) => {
            setMcpServerPath(value);
            localStorage.setItem('gamenote-studio.mcp-server-path', value);
          }}
          canvasPath={canvasPath}
          autoSync={mcpAutoSync}
          onToggleAutoSync={toggleMcpAutoSync}
          status={effectiveMcpStatus}
          lastSyncAt={mcpLastSyncAt}
          pending={Boolean(mcpPendingDoc)}
          busy={mcpBusy}
          onReload={() => void reloadCanvasFromDisk({ confirm: true })}
          onWrite={() => void writeCanvasNow()}
          onDismiss={() => {
            setMcpPending(null);
            setMcpStatus('idle');
            if (activeProject) {
              void saveCanvasToProject(activeProject, {
                silent: true,
                overwrite: true,
              });
            }
          }}
          onClose={() => setMcpOpen(false)}
        />
      )}

      {openEditorNodes.map((node) => {
        const active = node.id === effectiveActiveEditorId;
        return (
          <div
            key={node.id}
            className={`editor-window ${active ? 'is-active' : ''}`}
            aria-hidden={!active}
          >
            {node.type === 'level3d' && (
              <Scene3DEditor
                node={node}
                active={active}
                onChange={updateData}
                onClose={() => closeEditorWindow(node.id)}
              />
            )}
            {node.type === 'level2d' && (
              <LevelEditor
                node={node}
                active={active}
                aiConfig={aiConfig}
                onChange={updateData}
                onClose={() => closeEditorWindow(node.id)}
              />
            )}
            {node.type === 'sprite2d' && (
              <SpriteEditor
                node={node}
                active={active}
                onChange={updateData}
                onClose={() => closeEditorWindow(node.id)}
              />
            )}
            {node.type === 'ui' && (
              <UiEditor
                node={node as UiNode}
                active={active}
                onChange={updateData}
                onClose={() => closeEditorWindow(node.id)}
              />
            )}
            {node.type === 'image' && (
              <ImageEditor
                node={node}
                active={active}
                onChange={updateData}
                onClose={() => closeEditorWindow(node.id)}
                onSaveAsset={saveEditedImage}
              />
            )}
            {node.type === 'audio' && (
              <AudioEditor
                node={node}
                active={active}
                onChange={updateData}
                onClose={() => closeEditorWindow(node.id)}
              />
            )}
            {node.type === 'video' && (
              <VideoEditor
                node={node}
                active={active}
                onChange={updateData}
                onClose={() => closeEditorWindow(node.id)}
              />
            )}
            {node.type === 'packnode' && (
              <PackNodeEditor
                node={node}
                active={active}
                onChange={updateData}
                onClose={() => closeEditorWindow(node.id)}
              />
            )}
            {isStructuredWindowNode(node) && (
              <StructuredEditor
                node={node as GameBoardNode}
                active={active}
                aiConfig={aiConfig}
                related={nodes.map((entry) => ({
                  id: entry.id,
                  type: entry.type,
                  label: displayNodeName(entry),
                }))}
                onOpenRelated={(id) => {
                  const target = nodes.find((entry) => entry.id === id);
                  if (target) openEditorWindow(id);
                }}
                onChange={updateData}
                onClose={() => closeEditorWindow(node.id)}
              />
            )}
            {node.type === 'datatable' && (
              <DataTableEditor
                node={node}
                active={active}
                onChange={updateData}
                onClose={() => closeEditorWindow(node.id)}
              />
            )}
            {isBoardWindowNode(node) &&
              !isStructuredWindowNode(node) &&
              node.type !== 'datatable' && (
                <BoardEditor
                  node={node as GameBoardNode}
                  active={active}
                  onChange={updateData}
                  onClose={() => closeEditorWindow(node.id)}
                />
              )}
            {isTextWindowNode(node) && (
              <TextEditor
                node={node}
                active={active}
                aiConfig={aiConfig}
                related={nodes.map((entry) => ({
                  id: entry.id,
                  type: entry.type,
                  label: displayNodeName(entry),
                }))}
                onChange={updateData}
                onClose={() => closeEditorWindow(node.id)}
              />
            )}
          </div>
        );
      })}

      {viewerNode?.type === 'video' && (
        <VideoPlayer
          name={(viewerNode.data as VideoData).name}
          src={(viewerNode.data as VideoData).src}
          source={(viewerNode.data as VideoData).ref?.path}
          trimStart={(viewerNode.data as VideoData).trimStart}
          trimEnd={(viewerNode.data as VideoData).trimEnd}
          loop={(viewerNode.data as VideoData).loop}
          rate={(viewerNode.data as VideoData).rate}
          onClose={() => setViewerNodeId(null)}
        />
      )}
      </div>
      </MediaViewerContext.Provider>
      </BoardEditorContext.Provider>
      </UiEditorContext.Provider>
    </EditorContext.Provider>
    </ProjectAssetContext.Provider>
    </NodePackProvider>
  );
}
