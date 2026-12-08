/* ------------------------------------------------------------------ */
/* 游戏工程目录 → 画布资源。                                              */
/* 只读取工程目录本身，不复制、不改动文件；                                 */
/* 扫描时跳过各引擎/语言常见的编译产物和缓存目录。                           */
/* ------------------------------------------------------------------ */

import { imageFileToDataUrl, readAsDataUrl } from './image';
import { readBinaryFile } from './media';

export const ASSET_MIME = 'application/x-gamenote-asset';

export type AssetKind =
  | 'image'
  | 'model'
  | 'markdown'
  | 'code'
  | 'audio'
  | 'video'
  | 'level'
  | 'canvas'
  | 'other';

export type ProjectFile = {
  kind: 'file';
  name: string;
  path: string;
  handle: FileSystemFileHandle;
  assetKind: AssetKind;
};

export type ProjectFolder = {
  kind: 'folder';
  name: string;
  path: string;
  handle: FileSystemDirectoryHandle;
  children: ProjectEntry[];
};

export type ProjectEntry = ProjectFile | ProjectFolder;

export type GameProject = {
  /** 本地稳定 id，用于 IndexedDB 记住文件夹句柄。 */
  id: string;
  name: string;
  /** 展示用名称；官方示例会把 gamenote-design 显示成中文名。 */
  alias?: string;
  entries: ProjectEntry[];
  fileCount: number;
  ignoredCount: number;
  truncated: boolean;
  /** 浏览器是否仍持有该文件夹的读取权限。 */
  authorized: boolean;
  /** 本次会话里的目录句柄；保存画布文件时用。 */
  handle?: FileSystemDirectoryHandle;
};

export type AssetPayload =
  | { kind: 'image'; src: string; alt: string }
  | { kind: 'text'; text: string }
  | { kind: 'model'; name: string; src: string }
  | { kind: 'audio'; name: string; src: string }
  | { kind: 'video'; name: string; src: string }
  | {
      kind: 'level';
      name: string;
      rows: string[];
      legend: Record<string, string>;
    }
  | { kind: 'reference'; path: string };

/** 拖拽资源时携带的引用，指向「哪个外置文件夹里的哪个文件」。 */
export type AssetRef = { projectId: string; path: string };

export function encodeAssetRef(ref: AssetRef): string {
  return JSON.stringify(ref);
}

export function decodeAssetRef(raw: string): AssetRef | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<AssetRef>;
    if (typeof parsed.projectId !== 'string' || typeof parsed.path !== 'string') {
      return null;
    }
    return { projectId: parsed.projectId, path: parsed.path };
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* 忽略规则                                                             */
/* ------------------------------------------------------------------ */

const IGNORED_DIRS = new Set([
  // 通用构建 / 依赖 / 缓存
  'node_modules',
  'bower_components',
  'jspm_packages',
  'vendor',
  'dist',
  'build',
  'builds',
  'out',
  'output',
  'bin',
  'obj',
  'target',
  'coverage',
  '.nyc_output',
  '.next',
  '.nuxt',
  '.svelte-kit',
  '.turbo',
  '.parcel-cache',
  '.vite',
  '.rollup.cache',
  '.gradle',
  '.mvn',
  '.pytest_cache',
  '.mypy_cache',
  '__pycache__',
  '.venv',
  'venv',
  'cmake-build-debug',
  'cmake-build-release',

  // 版本控制 / IDE
  '.git',
  '.svn',
  '.hg',
  '.github',
  '.idea',
  '.vs',
  '.vscode',
  '.fleet',

  // Unity
  'library',
  'temp',
  'logs',
  'usersettings',
  'memorycaptures',

  // Unreal
  'binaries',
  'intermediate',
  'saved',
  'deriveddatacache',

  // Godot
  '.godot',
  '.mono',

  // Xcode / Apple
  'deriveddata',
  'carthage',
  'pods',

  // Java / Android
  '.gradle',
  'captures',
]);

const IGNORED_FILE_RE = [
  /\.(pyc|pyo|class|jar|war|ear)$/i,
  /\.(o|a|so|dylib|dll|lib|exp|ilk|pdb)$/i,
  /\.(tlog|idb|ipch|pch|ncb|suo|sdf|opensdf)$/i,
  /\.(tmp|temp|log|bak|orig|rej)$/i,
  /\.(map|import|wasm|spv)$/i,
  /(^|\/)(thumbs\.db|desktop\.ini)$/i,
];

function isIgnoredDir(name: string): boolean {
  const nameLower = name.toLowerCase();
  if (nameLower.startsWith('.')) return true;
  if (IGNORED_DIRS.has(nameLower)) return true;
  if (/^cmake-build-/.test(nameLower)) return true;
  return false;
}

function isIgnoredFile(name: string): boolean {
  if (name.startsWith('.')) return true;
  return IGNORED_FILE_RE.some((pattern) => pattern.test(name));
}

/* ------------------------------------------------------------------ */
/* 文件类型                                                             */
/* ------------------------------------------------------------------ */

const EXTENSION_KIND: Record<string, AssetKind> = {};

function register(kind: AssetKind, extensions: string[]) {
  for (const extension of extensions) EXTENSION_KIND[extension] = kind;
}

register('image', [
  'png',
  'jpg',
  'jpeg',
  'webp',
  'gif',
  'svg',
  'avif',
  'bmp',
  'ico',
]);
register('model', ['glb', 'gltf', 'obj', 'fbx', 'ply', 'stl']);
register('markdown', ['md', 'markdown', 'mdx']);
register('audio', ['mp3', 'wav', 'ogg', 'flac', 'm4a', 'aac']);
register('video', ['mp4', 'webm', 'mov', 'm4v']);
register('level', ['tmx', 'tmj', 'tsx', 'ldtk']);
register('code', [
  'txt',
  'json',
  'yaml',
  'yml',
  'toml',
  'ini',
  'cfg',
  'csv',
  'cs',
  'cpp',
  'cc',
  'c',
  'h',
  'hpp',
  'rs',
  'gd',
  'lua',
  'js',
  'mjs',
  'ts',
  'tsx',
  'jsx',
  'py',
  'sh',
  'hlsl',
  'glsl',
  'wgsl',
  'css',
  'html',
  'xml',
  'sql',
  'bat',
  'ps1',
]);

export function assetKindOf(name: string): AssetKind {
  const lower = name.toLowerCase();
  // 游戏手记自己的画布文档。
  if (lower.endsWith('.gnote.json')) return 'canvas';
  // 本项目约定的可读关卡格式，例如「林间空地.glevel.json」。
  if (lower.endsWith('.glevel.json')) return 'level';
  const extension = name.split('.').pop()?.toLowerCase() ?? '';
  return EXTENSION_KIND[extension] ?? 'other';
}

/* ------------------------------------------------------------------ */
/* 扫描                                                                 */
/* ------------------------------------------------------------------ */

const MAX_DEPTH = 12;
const MAX_FILES = 8000;

type DirectoryHandleLike = FileSystemDirectoryHandle & {
  values(): AsyncIterableIterator<FileSystemHandle>;
};

type ScanState = {
  fileCount: number;
  ignoredCount: number;
  truncated: boolean;
};

async function scanDirectory(
  directory: FileSystemDirectoryHandle,
  parentPath: string,
  depth: number,
  state: ScanState,
): Promise<ProjectEntry[]> {
  if (depth > MAX_DEPTH) return [];

  const entries: ProjectEntry[] = [];
  const iterator = (directory as DirectoryHandleLike).values();

  for await (const handle of iterator) {
    if (state.fileCount >= MAX_FILES) {
      state.truncated = true;
      break;
    }

    const path = parentPath ? `${parentPath}/${handle.name}` : handle.name;

    if (handle.kind === 'directory') {
      if (isIgnoredDir(handle.name)) {
        state.ignoredCount += 1;
        continue;
      }
      const children = await scanDirectory(
        handle as FileSystemDirectoryHandle,
        path,
        depth + 1,
        state,
      );
      /*
       * 空文件夹也要显示：用户刚点「新建文件夹」时它就是空的，
       * 如果不列出来，会误以为操作没成功。只过滤整棵都是编译产物的目录。
       */
      entries.push({
        kind: 'folder',
        name: handle.name,
        path,
        handle: handle as FileSystemDirectoryHandle,
        children,
      });
      continue;
    }

    state.fileCount += 1;
    if (isIgnoredFile(handle.name)) {
      state.ignoredCount += 1;
      continue;
    }

    entries.push({
      kind: 'file',
      name: handle.name,
      path,
      handle: handle as FileSystemFileHandle,
      assetKind: assetKindOf(handle.name),
    });
  }

  return sortEntries(entries);
}

function sortEntries(entries: ProjectEntry[]): ProjectEntry[] {
  return [...entries].sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'folder' ? -1 : 1;
    return a.name.localeCompare(b.name, 'zh-CN', { numeric: true });
  });
}

/**
 * 把外部文件夹的内容复制进项目里的目标目录。
 *
 * - 只读源目录，写入目标目录；
 * - 和资源扫描用同一套忽略规则（缓存 / 构建产物 / .git 等）；
 * - 有深度和文件数上限，选错目录时不会无限递归。
 */
export async function copyDirectoryContents(
  source: FileSystemDirectoryHandle,
  target: FileSystemDirectoryHandle,
  options: { maxFiles?: number; maxDepth?: number } = {},
): Promise<{ copied: number; skipped: number; truncated: boolean }> {
  const maxFiles = options.maxFiles ?? 20_000;
  const maxDepth = options.maxDepth ?? 40;
  const state = { copied: 0, skipped: 0, truncated: false };

  const walk = async (
    from: FileSystemDirectoryHandle,
    to: FileSystemDirectoryHandle,
    depth: number,
  ): Promise<void> => {
    if (depth > maxDepth || state.copied >= maxFiles) {
      state.truncated = true;
      return;
    }
    for await (const [name, handle] of (from as IterableDirectory).entries()) {
      if (handle.kind === 'directory') {
        if (isIgnoredDir(name)) {
          state.skipped += 1;
          continue;
        }
        const next = await to.getDirectoryHandle(name, { create: true });
        await walk(handle as FileSystemDirectoryHandle, next, depth + 1);
      } else {
        if (isIgnoredFile(name)) {
          state.skipped += 1;
          continue;
        }
        const file = await (handle as FileSystemFileHandle).getFile();
        if (file.size > 256 * 1024 * 1024) {
          state.skipped += 1;
          continue;
        }
        const fileHandle = await to.getFileHandle(name, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(file);
        await writable.close();
        state.copied += 1;
        if (state.copied >= maxFiles) {
          state.truncated = true;
          return;
        }
      }
    }
  };

  await walk(source, target, 0);
  return state;
}

export async function scanProject(
  root: FileSystemDirectoryHandle,
  id: string = crypto.randomUUID(),
): Promise<GameProject> {
  const state: ScanState = { fileCount: 0, ignoredCount: 0, truncated: false };
  const entries = await scanDirectory(root, '', 0, state);
  return {
    id,
    name: root.name,
    entries,
    fileCount: state.fileCount,
    ignoredCount: state.ignoredCount,
    truncated: state.truncated,
    authorized: true,
    handle: root,
  };
}

type DirectoryPicker = (options?: {
  mode?: 'read' | 'readwrite';
}) => Promise<FileSystemDirectoryHandle>;

/** 打开系统文件夹选择器；用户取消时返回 null。 */
export async function pickDirectory(
  mode: 'read' | 'readwrite' = 'read',
): Promise<FileSystemDirectoryHandle | null> {
  const picker = (
    window as typeof window & { showDirectoryPicker?: DirectoryPicker }
  ).showDirectoryPicker;

  if (!picker) {
    throw new Error('当前环境不支持读取文件夹，请用 Chrome / Electron 打开');
  }

  try {
    return await picker({ mode });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return null;
    }
    throw error;
  }
}

/**
 * 新建项目：先在系统选择器里选一个父文件夹，再在里面创建同名子文件夹。
 * 返回已有标记，方便调用方在重名时让用户确认。
 */
export async function createProjectDirectory(
  name: string,
): Promise<{ root: FileSystemDirectoryHandle; existed: boolean } | null> {
  const parent = await pickDirectory('readwrite');
  if (!parent) return null;
  const safe =
    name.replace(/[\\/:*?"<>|]/g, '-').trim().slice(0, 60) || 'design-project';
  let existed = true;
  try {
    await parent.getDirectoryHandle(safe);
  } catch {
    existed = false;
  }
  const root = await parent.getDirectoryHandle(safe, { create: true });
  return { root, existed };
}

/** 兼容旧调用：选文件夹并扫描成一个项目。 */
export async function pickGameProject(): Promise<GameProject | null> {
  const root = await pickDirectory();
  if (!root) return null;
  return scanProject(root);
}

/* ------------------------------------------------------------------ */
/* 权限                                                                 */
/* ------------------------------------------------------------------ */

type PermissionableHandle = FileSystemDirectoryHandle & {
  queryPermission?: (
    descriptor?: { mode: 'read' | 'readwrite' },
  ) => Promise<PermissionState>;
  requestPermission?: (
    descriptor?: { mode: 'read' | 'readwrite' },
  ) => Promise<PermissionState>;
};

/** 查询是否还能读取该文件夹；不支持权限 API 时视为已授权。 */
export async function folderPermission(
  handle: FileSystemDirectoryHandle,
  mode: 'read' | 'readwrite' = 'read',
): Promise<PermissionState> {
  const permissionable = handle as PermissionableHandle;
  if (!permissionable.queryPermission) return 'granted';
  try {
    return await permissionable.queryPermission({ mode });
  } catch {
    return 'prompt';
  }
}

/** 重新申请权限（必须由用户操作触发）。 */
export async function requestFolderPermission(
  handle: FileSystemDirectoryHandle,
  mode: 'read' | 'readwrite' = 'read',
): Promise<PermissionState> {
  const permissionable = handle as PermissionableHandle;
  if (!permissionable.requestPermission) return 'granted';
  try {
    return await permissionable.requestPermission({ mode });
  } catch {
    return 'denied';
  }
}

/* ------------------------------------------------------------------ */
/* 写入                                                                 */
/* ------------------------------------------------------------------ */

/** 在项目根目录写一个文本文件；需要 readwrite 权限。 */
export async function writeProjectFile(
  root: FileSystemDirectoryHandle,
  name: string,
  content: string | Blob,
): Promise<void> {
  const fileHandle = await root.getFileHandle(name, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

/** 按相对路径写入文本文件，自动创建中间目录，例如 nodes/xxx.json。 */
export async function writeProjectFileAt(
  root: FileSystemDirectoryHandle,
  path: string,
  content: string | Blob,
): Promise<void> {
  const parts = path.split('/').filter(Boolean);
  const name = parts.pop();
  if (!name) throw new Error('写入路径为空');
  let directory = root;
  for (const part of parts) {
    directory = await directory.getDirectoryHandle(part, { create: true });
  }
  const fileHandle = await directory.getFileHandle(name, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

export async function readProjectText(entry: ProjectFile): Promise<string> {
  const file = await entry.handle.getFile();
  return file.text();
}

/** 按相对路径读取项目文件；不存在时返回 null。 */
export async function readProjectPath(
  root: FileSystemDirectoryHandle,
  path: string,
): Promise<string | null> {
  try {
    const parts = path.split('/').filter(Boolean);
    const name = parts.pop();
    if (!name) return null;
    let directory = root;
    for (const part of parts) {
      directory = await directory.getDirectoryHandle(part);
    }
    const handle = await directory.getFileHandle(name);
    return await (await handle.getFile()).text();
  } catch {
    return null;
  }
}

/** 删除项目里的一个文件或目录；不存在时安静返回。 */
export async function removeProjectPath(
  root: FileSystemDirectoryHandle,
  path: string,
  options?: { recursive?: boolean },
): Promise<void> {
  try {
    const parts = path.split('/').filter(Boolean);
    const name = parts.pop();
    if (!name) return;
    let directory = root;
    for (const part of parts) {
      directory = await directory.getDirectoryHandle(part);
    }
    if (options?.recursive) {
      await directory.removeEntry(name, { recursive: true });
    } else {
      await directory.removeEntry(name);
    }
  } catch {
    // 已经不存在就算了。
  }
}

/** 项目里是否已经有这个文件或目录。 */
export async function projectPathExists(
  root: FileSystemDirectoryHandle,
  path: string,
): Promise<boolean> {
  const parts = path.split('/').filter(Boolean);
  const name = parts.pop();
  if (!name) return false;
  try {
    let directory = root;
    for (const part of parts) {
      directory = await directory.getDirectoryHandle(part);
    }
    try {
      await directory.getFileHandle(name);
      return true;
    } catch {
      await directory.getDirectoryHandle(name);
      return true;
    }
  } catch {
    return false;
  }
}

/** 递归复制一个目录的内容到 to；目标目录会自动创建。 */
async function copyDirectoryInto(
  root: FileSystemDirectoryHandle,
  source: FileSystemDirectoryHandle,
  to: string,
): Promise<void> {
  const parts = to.split('/').filter(Boolean);
  let directory = root;
  for (const part of parts) {
    directory = await directory.getDirectoryHandle(part, { create: true });
  }
  for await (const [name, child] of (
    source as IterableDirectory
  ).entries()) {
    if (child.kind === 'file') {
      const file = await (child as FileSystemFileHandle).getFile();
      await writeProjectFileAt(root, `${to}/${name}`, file);
    } else {
      await copyDirectoryInto(
        root,
        child as FileSystemDirectoryHandle,
        `${to}/${name}`,
      );
    }
  }
}

/**
 * 把项目里的文件或目录改名 / 移动到新路径。
 *
 * File System Access 没有通用的 move，所以是「复制 + 删除」：
 * - 文件按 Blob 原样复制，图片、音频等二进制内容不会损坏；
 * - 目录递归复制，空目录也会保留；
 * - 目标已存在时直接报错，绝不覆盖用户文件；
 * - 先完整写完再删旧路径，中途失败最多留下副本，不会丢数据。
 */
export async function moveProjectPath(
  root: FileSystemDirectoryHandle,
  from: string,
  to: string,
): Promise<void> {
  const source = from.split('/').filter(Boolean);
  const target = to.split('/').filter(Boolean);
  if (!source.length || !target.length) throw new Error('路径为空');
  if (from === to) return;
  if (to === from || to.startsWith(`${from}/`)) {
    throw new Error('不能把文件夹移动到它自己里面');
  }
  if (await projectPathExists(root, to)) {
    throw new Error(`目标已存在：${to}`);
  }

  const sourceName = source[source.length - 1];
  let sourceDir = root;
  for (const part of source.slice(0, -1)) {
    sourceDir = await sourceDir.getDirectoryHandle(part);
  }

  let handle: FileSystemFileHandle | FileSystemDirectoryHandle;
  try {
    handle = await sourceDir.getFileHandle(sourceName);
  } catch {
    handle = await sourceDir.getDirectoryHandle(sourceName);
  }

  if (handle.kind === 'file') {
    const file = await handle.getFile();
    await writeProjectFileAt(root, to, file);
  } else {
    await copyDirectoryInto(root, handle, to);
  }

  await sourceDir.removeEntry(sourceName, {
    recursive: handle.kind === 'directory',
  });
}

/* ------------------------------------------------------------------ */
/* 画布历史快照                                                         */
/* ------------------------------------------------------------------ */

/** 放在点目录里，项目扫描会忽略，不会混进资源列表。 */
const HISTORY_ROOT = '.gamenote';
const HISTORY_DIR = 'history';
const HISTORY_LIMIT = 5;

type IterableDirectory = FileSystemDirectoryHandle & {
  entries(): AsyncIterableIterator<[string, FileSystemHandle]>;
};

/**
 * 覆盖画布之前，把磁盘上的旧版本留一份快照。
 *
 * - 目录用 `.gamenote/history/`，扫描项目时会跳过；
 * - 只保留最近 5 份，避免无限增长；
 * - 快照失败不阻塞正常保存。
 */
export async function snapshotProjectFile(
  root: FileSystemDirectoryHandle,
  path: string,
  content: string,
): Promise<void> {
  if (!content.trim()) return;
  try {
    const base = (path.split('/').pop() ?? 'canvas').replace(
      /\.[^.]+$/,
      '',
    );
    const now = new Date();
    const stamp = now
      .toISOString()
      .replace(/[:.]/g, '-')
      .replace('T', '_')
      .replace('Z', '');
    const name = `${base}.${stamp}.json`;
    await writeProjectFileAt(
      root,
      `${HISTORY_ROOT}/${HISTORY_DIR}/${name}`,
      content,
    );

    const historyRoot = await root.getDirectoryHandle(HISTORY_ROOT);
    const directory = await historyRoot.getDirectoryHandle(HISTORY_DIR);
    const list: string[] = [];
    for await (const [entryName] of (directory as IterableDirectory).entries()) {
      if (entryName.startsWith(`${base}.`) && entryName.endsWith('.json')) {
        list.push(entryName);
      }
    }
    // ISO 时间戳排序就是时间顺序；超出的从最旧开始删。
    list.sort();
    for (const old of list.slice(0, Math.max(0, list.length - HISTORY_LIMIT))) {
      await directory.removeEntry(old);
    }
  } catch {
    // 没有历史目录、权限不足或浏览器不支持迭代都无所谓。
  }
}

/** 列出 `.gamenote/history/` 下的快照文件，供清理时避免删掉历史版本还需要的文件。 */
export async function listHistoryFiles(
  root: FileSystemDirectoryHandle,
): Promise<string[]> {
  try {
    const historyRoot = await root.getDirectoryHandle(HISTORY_ROOT);
    const directory = await historyRoot.getDirectoryHandle(HISTORY_DIR);
    const names: string[] = [];
    for await (const [name] of (directory as IterableDirectory).entries()) {
      if (name.endsWith('.json')) names.push(name);
    }
    return names.sort();
  } catch {
    return [];
  }
}

export type HistorySnapshot = { name: string; updatedAt: number };

/** 列出某个画布的历史快照，最新的在前。 */
export async function listHistorySnapshots(
  root: FileSystemDirectoryHandle,
  path: string,
): Promise<HistorySnapshot[]> {
  try {
    const base = (path.split('/').pop() ?? 'canvas').replace(
      /\.[^.]+$/,
      '',
    );
    const historyRoot = await root.getDirectoryHandle(HISTORY_ROOT);
    const directory = await historyRoot.getDirectoryHandle(HISTORY_DIR);
    const list: HistorySnapshot[] = [];
    for await (const [entryName] of (directory as IterableDirectory).entries()) {
      if (!entryName.startsWith(`${base}.`) || !entryName.endsWith('.json')) {
        continue;
      }
      try {
        const handle = await directory.getFileHandle(entryName);
        const file = await handle.getFile();
        list.push({ name: entryName, updatedAt: file.lastModified });
      } catch {
        // 单个快照读不到就跳过。
      }
    }
    return list.sort((a, b) => b.name.localeCompare(a.name));
  } catch {
    return [];
  }
}

/** 读取指定快照；不传名字时取最新一份。 */
export async function readSnapshot(
  root: FileSystemDirectoryHandle,
  path: string,
  name?: string,
): Promise<string | null> {
  try {
    const snapshots = await listHistorySnapshots(root, path);
    const target = name ?? snapshots[0]?.name;
    if (!target) return null;
    const historyRoot = await root.getDirectoryHandle(HISTORY_ROOT);
    const directory = await historyRoot.getDirectoryHandle(HISTORY_DIR);
    const handle = await directory.getFileHandle(target);
    return await (await handle.getFile()).text();
  } catch {
    return null;
  }
}

/** 文件时间戳：修改时间和大小一起用，避免同一毫秒内的写入漏判。 */
export async function readProjectFileStamp(
  entry: ProjectFile,
): Promise<string> {
  try {
    const file = await entry.handle.getFile();
    return `${file.lastModified}:${file.size}`;
  } catch {
    return '';
  }
}

export function findProjectFile(
  entries: ProjectEntry[],
  path: string,
): ProjectFile | null {
  for (const entry of entries) {
    if (entry.path === path && entry.kind === 'file') return entry;
    if (entry.kind === 'folder') {
      const found = findProjectFile(entry.children, path);
      if (found) return found;
    }
  }
  return null;
}

/**
 * 按文件名找工作区里的画布文件。
 *
 * 系统只告诉我们一个绝对路径，浏览器的文件夹句柄拿不到绝对路径，
 * 所以用文件名在项目里反查；优先根目录的同名文件。
 */
export function findProjectFileByName(
  entries: ProjectEntry[],
  name: string,
): ProjectFile | null {
  let rootMatch: ProjectFile | null = null;
  let fallback: ProjectFile | null = null;
  const walk = (list: ProjectEntry[]) => {
    for (const entry of list) {
      if (entry.kind === 'folder') {
        walk(entry.children);
        continue;
      }
      if (entry.name !== name) continue;
      if (entry.path === name) rootMatch = entry;
      else fallback ??= entry;
    }
  };
  walk(entries);
  return rootMatch ?? fallback;
}

/* ------------------------------------------------------------------ */
/* 读取                                                                 */
/* ------------------------------------------------------------------ */

const MAX_TEXT_LENGTH = 24000;

export type ParsedLevel = {
  label: string;
  rows: string[];
  legend: Record<string, string>;
};

// 2D 地图节点和项目资源读取共用同一套解析，避免两处格式不一致。
export function parseLevelText(
  text: string,
  fallbackName: string,
): ParsedLevel | null {
  try {
    const parsed = JSON.parse(text) as {
      name?: unknown;
      rows?: unknown;
      legend?: unknown;
    };
    if (
      Array.isArray(parsed.rows) &&
      parsed.rows.length > 0 &&
      parsed.rows.every((row) => typeof row === 'string')
    ) {
      const legend: Record<string, string> = {};
      if (parsed.legend && typeof parsed.legend === 'object') {
        for (const [key, value] of Object.entries(parsed.legend)) {
          if (typeof value === 'string') legend[key] = value;
        }
      }
      return {
        label:
          typeof parsed.name === 'string' && parsed.name.trim()
            ? parsed.name
            : fallbackName,
        rows: parsed.rows as string[],
        legend,
      };
    }
  } catch {
    // 解析失败时返回 null，由调用方决定退回引用还是提示。
  }
  return null;
}

export async function readAsset(
  entry: ProjectFile,
  options?: { rawImage?: boolean },
): Promise<AssetPayload> {
  const file = await entry.handle.getFile();

  if (entry.assetKind === 'image') {
    return {
      kind: 'image',
      src: options?.rawImage
        ? await readAsDataUrl(file)
        : await imageFileToDataUrl(file),
      alt: entry.name,
    };
  }

  if (entry.assetKind === 'model') {
    const binary = await readBinaryFile(file);
    return { kind: 'model', name: entry.name, src: binary.src };
  }

  if (entry.assetKind === 'audio') {
    const binary = await readBinaryFile(file);
    return { kind: 'audio', name: entry.name, src: binary.src };
  }

  if (entry.assetKind === 'video') {
    const binary = await readBinaryFile(file);
    return { kind: 'video', name: entry.name, src: binary.src };
  }

  if (entry.assetKind === 'level') {
    const parsed = parseLevelText(await file.text(), entry.name);
    if (parsed) {
      return {
        kind: 'level',
        name: parsed.label,
        rows: parsed.rows,
        legend: parsed.legend,
      };
    }
    return { kind: 'reference', path: entry.path };
  }

  if (entry.assetKind === 'markdown' || entry.assetKind === 'code') {
    const text = await file.text();
    const clipped =
      text.length > MAX_TEXT_LENGTH
        ? `${text.slice(0, MAX_TEXT_LENGTH)}\n\n…（文件较大，已截断）`
        : text;
    return { kind: 'text', text: clipped };
  }

  return { kind: 'reference', path: entry.path };
}
