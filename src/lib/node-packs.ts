/* ------------------------------------------------------------------ */
/* 声明式节点包                                                         */
/*                                                                     */
/* 包只描述节点长什么样：字段、默认值、模板、导出。核心负责渲染、编辑、  */
/* 保存和撤销。包不执行代码，也不能直接写项目文件。                      */
/*                                                                     */
/* 项目里的布局：                                                       */
/*   packs/<包名>/pack.json                                            */
/*   packs/<包名>/nodes/<节点>.json                                     */
/*   packs.lock.json                                                   */
/* ------------------------------------------------------------------ */

import type {
  ProjectEntry,
  ProjectFile,
  ProjectFolder,
} from './project';
import { readProjectText } from './project';

export type PackLanguage = 'zh' | 'en';

/** 包里的文案可以只写一种语言，也可以中英各写一份。 */
export type LocalizedText = string | { zh?: string; en?: string };

export type PackFieldType =
  | 'text'
  | 'longtext'
  | 'number'
  | 'boolean'
  | 'enum'
  | 'list'
  | 'reference';

export type PackFieldOption = {
  value: string;
  label?: LocalizedText;
};

export type PackField = {
  key: string;
  label: LocalizedText;
  type: PackFieldType;
  options?: PackFieldOption[];
  required?: boolean;
  placeholder?: LocalizedText;
  help?: LocalizedText;
};

export type PackNodeDefinition = {
  /** 节点在包内的稳定 kind；和包 id 一起构成节点身份。 */
  kind: string;
  name: LocalizedText;
  domain?: string;
  icon?: string;
  size?: { width: number; height: number };
  schemaVersion: number;
  fields: PackField[];
  defaults: Record<string, unknown>;
  links?: string[];
  export?: { markdown?: string };
  ai?: { schema?: string; prompt?: string };
};

export type NodePackManifest = {
  id: string;
  name: LocalizedText;
  version: string;
  apiVersion: number;
  domains: string[];
  description?: LocalizedText;
  author?: string;
  license?: string;
  capabilities: string[];
  nodeKinds?: string[];
};

export type NodePack = NodePackManifest & {
  /** 包目录在项目里的相对路径，例如 packs/studio.gamenote.writing。 */
  dir: string;
  /** pack.json 原文哈希，用来对比锁文件里的版本。 */
  manifestHash: string;
  nodes: PackNodeDefinition[];
};

export type PackIssue = {
  dir: string;
  level: 'error' | 'warning';
  message: string;
};

export type PackLockEntry = {
  id: string;
  version?: string;
  hash?: string;
};

export type PackLockReport = {
  present: boolean;
  missing: PackLockEntry[];
  mismatched: { id: string; expected: string; actual: string }[];
  unlocked: string[];
};

export type LoadedNodePacks = {
  packs: NodePack[];
  issues: PackIssue[];
  lock: PackLockReport;
  hasPacksFolder: boolean;
};

export const EMPTY_PACK_LOCK: PackLockReport = {
  present: false,
  missing: [],
  mismatched: [],
  unlocked: [],
};

export const EMPTY_NODE_PACKS: LoadedNodePacks = {
  packs: [],
  issues: [],
  lock: EMPTY_PACK_LOCK,
  hasPacksFolder: false,
};

export const PACK_API_VERSION = 1;
export const MAX_PACK_FIELDS = 64;

export function packNodeKey(packId: string, kind: string): string {
  return `${packId}:${kind}`;
}

/** 取一条本地化文案；缺英文时回退中文，缺中文时回退英文。 */
export function packText(
  value: LocalizedText | undefined,
  lang: PackLanguage,
): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  const preferred = lang === 'en' ? value.en : value.zh;
  return preferred?.trim() || value.zh?.trim() || value.en?.trim() || '';
}

function asLocalizedText(value: unknown): LocalizedText | null {
  if (typeof value === 'string') {
    const text = value.trim();
    return text ? text : null;
  }
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  const zh = typeof record.zh === 'string' ? record.zh.trim() : '';
  const en = typeof record.en === 'string' ? record.en.trim() : '';
  if (!zh && !en) return null;
  return {
    ...(zh ? { zh } : {}),
    ...(en ? { en } : {}),
  };
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

function asStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter(Boolean);
}

const FIELD_TYPES = new Set<PackFieldType>([
  'text',
  'longtext',
  'number',
  'boolean',
  'enum',
  'list',
  'reference',
]);

function parseField(raw: unknown): PackField | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const key = asString(record.key);
  const label = asLocalizedText(record.label);
  if (!key || !label) return null;
  if (!/^[A-Za-z0-9_.-]+$/.test(key) || key === 'title') return null;

  const typeText = asString(record.type) ?? 'text';
  const type = (FIELD_TYPES.has(typeText as PackFieldType)
    ? typeText
    : 'text') as PackFieldType;

  const options: PackFieldOption[] = [];
  if (Array.isArray(record.options)) {
    for (const option of record.options) {
      if (typeof option === 'string' && option.trim()) {
        options.push({ value: option.trim() });
        continue;
      }
      if (!option || typeof option !== 'object') continue;
      const optionRecord = option as Record<string, unknown>;
      const value = asString(optionRecord.value);
      if (!value) continue;
      options.push({
        value,
        label: asLocalizedText(optionRecord.label) ?? undefined,
      });
    }
  }

  if (type === 'enum' && options.length === 0) return null;

  return {
    key,
    label,
    type,
    ...(options.length ? { options } : {}),
    ...(record.required === true ? { required: true } : {}),
    ...(asLocalizedText(record.placeholder)
      ? { placeholder: asLocalizedText(record.placeholder) ?? undefined }
      : {}),
    ...(asLocalizedText(record.help)
      ? { help: asLocalizedText(record.help) ?? undefined }
      : {}),
  };
}

/** 解析一个节点定义；坏字段会被跳过，坏到没有 kind 时整份返回 null。 */
export function parsePackNodeDefinition(
  text: string,
): { definition: PackNodeDefinition } | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: '节点定义不是合法 JSON' };
  }
  if (!raw || typeof raw !== 'object') return { error: '节点定义必须是对象' };
  const record = raw as Record<string, unknown>;
  const kind = asString(record.kind);
  const name = asLocalizedText(record.name);
  if (!kind) return { error: '节点定义缺少 kind' };
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(kind)) {
    return { error: `节点 kind 不合法：${kind}` };
  }
  if (!name) return { error: `节点 ${kind} 缺少名称` };

  const fields: PackField[] = [];
  if (Array.isArray(record.fields)) {
    for (const entry of record.fields.slice(0, MAX_PACK_FIELDS)) {
      const field = parseField(entry);
      if (field) fields.push(field);
    }
  }

  const sizeRecord =
    record.size && typeof record.size === 'object'
      ? (record.size as Record<string, unknown>)
      : null;
  const width = sizeRecord ? asNumber(sizeRecord.width) : null;
  const height = sizeRecord ? asNumber(sizeRecord.height) : null;

  const defaults: Record<string, unknown> = {};
  if (record.defaults && typeof record.defaults === 'object') {
    for (const [key, value] of Object.entries(
      record.defaults as Record<string, unknown>,
    )) {
      if (key === 'title') continue;
      if (
        typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'boolean' ||
        Array.isArray(value)
      ) {
        defaults[key] = value;
      }
    }
  }

  const exportRecord =
    record.export && typeof record.export === 'object'
      ? (record.export as Record<string, unknown>)
      : null;
  const aiRecord =
    record.ai && typeof record.ai === 'object'
      ? (record.ai as Record<string, unknown>)
      : null;

  return {
    definition: {
      kind,
      name,
      domain: asString(record.domain) ?? undefined,
      icon: asString(record.icon) ?? undefined,
      schemaVersion: asNumber(record.schemaVersion) ?? 1,
      fields,
      defaults,
      ...(width && height
        ? {
            size: {
              width: Math.min(960, Math.max(200, width)),
              height: Math.min(960, Math.max(120, height)),
            },
          }
        : {}),
      ...(asStringArray(record.links).length
        ? { links: asStringArray(record.links) }
        : {}),
      ...(exportRecord && typeof exportRecord.markdown === 'string'
        ? { export: { markdown: exportRecord.markdown } }
        : {}),
      ...(aiRecord &&
      (typeof aiRecord.schema === 'string' ||
        typeof aiRecord.prompt === 'string')
        ? {
            ai: {
              ...(typeof aiRecord.schema === 'string'
                ? { schema: aiRecord.schema }
                : {}),
              ...(typeof aiRecord.prompt === 'string'
                ? { prompt: aiRecord.prompt }
                : {}),
            },
          }
        : {}),
    },
  };
}

export function parsePackManifest(
  text: string,
): { manifest: NodePackManifest } | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: 'pack.json 不是合法 JSON' };
  }
  if (!raw || typeof raw !== 'object') {
    return { error: 'pack.json 必须是对象' };
  }
  const record = raw as Record<string, unknown>;
  const id = asString(record.id);
  const name = asLocalizedText(record.name);
  const version = asString(record.version);
  if (!id) return { error: 'pack.json 缺少 id' };
  if (!/^[a-z0-9][a-z0-9._-]*$/i.test(id)) {
    return { error: `包 id 不合法：${id}` };
  }
  if (!name) return { error: `包 ${id} 缺少名称` };
  if (!version) return { error: `包 ${id} 缺少版本号` };

  const apiVersion = asNumber(record.apiVersion) ?? PACK_API_VERSION;

  return {
    manifest: {
      id,
      name,
      version,
      apiVersion,
      domains: asStringArray(record.domains),
      description: asLocalizedText(record.description) ?? undefined,
      author: asString(record.author) ?? undefined,
      license: asString(record.license) ?? undefined,
      capabilities: asStringArray(record.capabilities),
      ...(asStringArray(record.nodeKinds).length
        ? { nodeKinds: asStringArray(record.nodeKinds) }
        : {}),
    },
  };
}

/** 新节点第一次放进画布时的字段值：先看包默认值，再按类型补空值。 */
export function defaultPackFields(
  definition: PackNodeDefinition,
): Record<string, unknown> {
  const values: Record<string, unknown> = {};
  for (const field of definition.fields) {
    if (field.key in definition.defaults) {
      values[field.key] = definition.defaults[field.key];
      continue;
    }
    switch (field.type) {
      case 'number':
        values[field.key] = 0;
        break;
      case 'boolean':
        values[field.key] = false;
        break;
      case 'list':
        values[field.key] = [];
        break;
      case 'enum':
        values[field.key] = field.options?.[0]?.value ?? '';
        break;
      default:
        values[field.key] = '';
    }
  }
  return values;
}

/** 把节点值显示成一行文字，画布卡片和导出模板共用。 */
export function packFieldDisplay(
  field: PackField,
  value: unknown,
  lang: PackLanguage,
): string {
  if (field.type === 'boolean') {
    if (value === true) return lang === 'en' ? 'Yes' : '是';
    if (value === false) return lang === 'en' ? 'No' : '否';
    return '—';
  }
  if (field.type === 'enum') {
    const option = field.options?.find((entry) => entry.value === value);
    if (option) return packText(option.label, lang) || option.value;
  }
  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'string' ? item : String(item)))
      .filter(Boolean)
      .join(', ');
  }
  if (value === null || value === undefined || value === '') return '—';
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return '—';
    }
  }
  return String(value);
}

/** 用包提供的 Markdown 模板生成节点正文；没有模板时返回 null。 */
export function renderPackMarkdown(
  definition: PackNodeDefinition,
  title: string,
  fields: Record<string, unknown>,
  lang: PackLanguage,
): string | null {
  const template = definition.export?.markdown;
  if (!template) return null;
  const values: Record<string, string> = { title };
  for (const field of definition.fields) {
    values[field.key] = packFieldDisplay(field, fields[field.key], lang);
  }
  return template.replace(/\{\{\s*([A-Za-z0-9_.-]+)\s*\}\}/g, (match, key) => {
    return key in values ? values[key] : match;
  });
}

/* ------------------------------------------------------------------ */
/* 项目扫描                                                             */
/* ------------------------------------------------------------------ */

function findFolder(
  entries: ProjectEntry[],
  path: string,
): ProjectFolder | null {
  for (const entry of entries) {
    if (entry.kind !== 'folder') continue;
    if (entry.path === path) return entry;
    const found = findFolder(entry.children, path);
    if (found) return found;
  }
  return null;
}

function findFileByPath(
  entries: ProjectEntry[],
  path: string,
): ProjectFile | null {
  for (const entry of entries) {
    if (entry.kind === 'file' && entry.path === path) return entry;
    if (entry.kind === 'folder') {
      const found = findFileByPath(entry.children, path);
      if (found) return found;
    }
  }
  return null;
}

function collectFiles(folder: ProjectFolder): ProjectFile[] {
  const files: ProjectFile[] = [];
  for (const entry of folder.children) {
    if (entry.kind === 'file') files.push(entry);
    else files.push(...collectFiles(entry));
  }
  return files;
}

async function sha256Hex(text: string): Promise<string> {
  try {
    const subtle = globalThis.crypto?.subtle;
    if (!subtle) return '';
    const digest = await subtle.digest(
      'SHA-256',
      new TextEncoder().encode(text),
    );
    return [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return '';
  }
}

function normalizeLockHash(hash: string | undefined): string {
  return (hash ?? '').replace(/^sha256-/i, '').toLowerCase();
}

export function resolvePackLock(
  packs: NodePack[],
  locked: PackLockEntry[],
): PackLockReport {
  const byId = new Map(packs.map((pack) => [pack.id, pack]));
  const lockedIds = new Set(locked.map((entry) => entry.id));
  const missing: PackLockEntry[] = [];
  const mismatched: { id: string; expected: string; actual: string }[] = [];

  for (const entry of locked) {
    const pack = byId.get(entry.id);
    if (!pack) {
      missing.push(entry);
      continue;
    }
    if (entry.version && entry.version !== pack.version) {
      mismatched.push({
        id: entry.id,
        expected: entry.version,
        actual: pack.version,
      });
      continue;
    }
    const expectedHash = normalizeLockHash(entry.hash);
    if (expectedHash && pack.manifestHash && expectedHash !== pack.manifestHash) {
      mismatched.push({
        id: entry.id,
        expected: `hash ${expectedHash.slice(0, 8)}`,
        actual: `hash ${pack.manifestHash.slice(0, 8)}`,
      });
    }
  }

  return {
    present: true,
    missing,
    mismatched,
    unlocked: packs
      .filter((pack) => !lockedIds.has(pack.id))
      .map((pack) => pack.id),
  };
}

async function readLock(
  entries: ProjectEntry[],
  packs: NodePack[],
  issues: PackIssue[],
): Promise<PackLockReport> {
  const entry = findFileByPath(entries, 'packs.lock.json');
  if (!entry) return EMPTY_PACK_LOCK;

  let locked: PackLockEntry[] = [];
  try {
    const raw = JSON.parse(await readProjectText(entry)) as {
      packs?: unknown;
    };
    if (Array.isArray(raw.packs)) {
      locked = raw.packs
        .map((item) => {
          if (!item || typeof item !== 'object') return null;
          const record = item as Record<string, unknown>;
          const id = asString(record.id);
          if (!id) return null;
          return {
            id,
            ...(asString(record.version)
              ? { version: asString(record.version) ?? undefined }
              : {}),
            ...(asString(record.hash)
              ? { hash: asString(record.hash) ?? undefined }
              : {}),
          };
        })
        .filter((item): item is PackLockEntry => Boolean(item));
    }
  } catch {
    issues.push({
      dir: 'packs.lock.json',
      level: 'error',
      message: 'packs.lock.json 不是合法 JSON，已忽略',
    });
    return EMPTY_PACK_LOCK;
  }

  return resolvePackLock(packs, locked);
}

/**
 * 从项目文件里读取所有声明式包。
 *
 * 不联网、不执行代码；坏包只记一条 issue，不影响其它包，
 * 也不会阻止项目打开。
 */
export async function loadProjectPacks(
  entries: ProjectEntry[],
  read: (entry: ProjectFile) => Promise<string> = readProjectText,
): Promise<LoadedNodePacks> {
  const root = findFolder(entries, 'packs');
  if (!root) {
    return {
      ...EMPTY_NODE_PACKS,
      lock: await readLock(entries, [], []),
    };
  }

  const packs: NodePack[] = [];
  const issues: PackIssue[] = [];
  const packDirs = root.children.filter(
    (entry): entry is ProjectFolder =>
      entry.kind === 'folder' && !entry.name.startsWith('.'),
  );

  for (const folder of packDirs) {
    const manifestEntry = findFileByPath(
      entries,
      `${folder.path}/pack.json`,
    );
    if (!manifestEntry) {
      issues.push({
        dir: folder.path,
        level: 'warning',
        message: '缺少 pack.json，已跳过',
      });
      continue;
    }

    let manifestText = '';
    try {
      manifestText = await read(manifestEntry);
    } catch {
      issues.push({
        dir: folder.path,
        level: 'error',
        message: 'pack.json 读取失败',
      });
      continue;
    }

    const parsed = parsePackManifest(manifestText);
    if ('error' in parsed) {
      issues.push({
        dir: folder.path,
        level: 'error',
        message: parsed.error,
      });
      continue;
    }
    const manifest = parsed.manifest;
    if (manifest.apiVersion > PACK_API_VERSION) {
      issues.push({
        dir: folder.path,
        level: 'error',
        message: `包需要更新的应用版本（apiVersion ${manifest.apiVersion}）`,
      });
      continue;
    }

    const nodesFolder = findFolder(entries, `${folder.path}/nodes`);
    const nodeFiles = nodesFolder
      ? collectFiles(nodesFolder).filter((file) =>
          file.name.toLowerCase().endsWith('.json'),
        )
      : [];
    const nodes: PackNodeDefinition[] = [];
    const seenKinds = new Set<string>();

    for (const file of nodeFiles) {
      let text = '';
      try {
        text = await read(file);
      } catch {
        issues.push({
          dir: file.path,
          level: 'warning',
          message: '节点定义读取失败，已跳过',
        });
        continue;
      }
      const definition = parsePackNodeDefinition(text);
      if ('error' in definition) {
        issues.push({
          dir: file.path,
          level: 'warning',
          message: definition.error,
        });
        continue;
      }
      if (seenKinds.has(definition.definition.kind)) {
        issues.push({
          dir: file.path,
          level: 'warning',
          message: `节点 kind 重复：${definition.definition.kind}`,
        });
        continue;
      }
      seenKinds.add(definition.definition.kind);
      nodes.push(definition.definition);
    }

    if (nodes.length === 0) {
      issues.push({
        dir: folder.path,
        level: 'warning',
        message: '包内还没有节点定义',
      });
    }

    packs.push({
      ...manifest,
      dir: folder.path,
      manifestHash: await sha256Hex(manifestText),
      nodes,
    });
  }

  packs.sort((a, b) => a.id.localeCompare(b.id));
  return {
    packs,
    issues,
    lock: await readLock(entries, packs, issues),
    hasPacksFolder: true,
  };
}

/** 按 packId + kind 找节点定义。 */
export function findPackNode(
  packs: NodePack[],
  packId: string,
  kind: string,
): { pack: NodePack; definition: PackNodeDefinition } | null {
  const pack = packs.find((entry) => entry.id === packId);
  if (!pack) return null;
  const definition = pack.nodes.find((entry) => entry.kind === kind);
  if (!definition) return null;
  return { pack, definition };
}

export type PackNodeValue = Record<string, unknown>;

/** 创建一个只会被核心渲染的 packnode；身份仍是 packId + kind。 */
export function createPackNode(
  pack: NodePack,
  definition: PackNodeDefinition,
  position: { x: number; y: number },
  lang: PackLanguage = 'zh',
): {
  id: string;
  type: 'packnode';
  position: { x: number; y: number };
  style: { width: number; height: number };
  data: {
    packId: string;
    kind: string;
    schemaVersion: number;
    title: string;
    fields: PackNodeValue;
  };
} {
  return {
    id: `packnode-${crypto.randomUUID()}`,
    type: 'packnode',
    position,
    style: { ...(definition.size ?? { width: 360, height: 280 }) },
    data: {
      packId: pack.id,
      kind: definition.kind,
      schemaVersion: definition.schemaVersion,
      title: packText(definition.name, lang) || definition.kind,
      fields: defaultPackFields(definition),
    },
  };
}
