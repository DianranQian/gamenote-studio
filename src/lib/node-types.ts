/* ------------------------------------------------------------------ */
/* 节点类型清单：画布加载时用它判断「这个类型当前认不认识」。            */
/* 未知类型不会被丢掉，而是包成 missing 节点，保存时再原样写回。        */
/* ------------------------------------------------------------------ */

/** 核心内置的节点类型；新增内置节点时必须同步这里。 */
export const BUILTIN_NODE_TYPES = [
  'text',
  'note',
  'heading',
  'comment',
  'markdown',
  'image',
  'model3d',
  'level3d',
  'level2d',
  'sprite2d',
  'audio',
  'video',
  'canvas',
  'link',
  'file',
  'checklist',
  'deadline',
  'group',
  'ui',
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
  'loop',
  'relationship',
  'architecture',
  'statemachine',
  'erd',
  'userflow',
  'componenttree',
  'formula',
  'packnode',
  'terrain',
  'building',
  'chapter',
  'scene',
  'outline',
  'foreshadow',
  'shot',
  'storyboard',
  'script',
  'knowledge',
  'question',
  'glossary',
  'campaign',
  'npc',
  'clue',
  'branch',
  'session',
] as const;

/** 节点库对外展示的节点种类（分组和节点包容器不算独立节点）。 */
export const DESIGNABLE_NODE_KINDS = BUILTIN_NODE_TYPES.filter(
  (kind) => kind !== 'group' && kind !== 'packnode',
);

/** 文档里用 N 表示的数量；永远从 BUILTIN_NODE_TYPES 派生。 */
export const NODE_COUNT = DESIGNABLE_NODE_KINDS.length;

/** 未知节点的占位类型；只活在当前画布，写盘时会还原成原类型。 */
export const MISSING_NODE_TYPE = 'missing';

const KNOWN = new Set<string>([...BUILTIN_NODE_TYPES, MISSING_NODE_TYPE]);

export function isKnownNodeType(type: string | undefined | null): boolean {
  return typeof type === 'string' && KNOWN.has(type);
}

export type MissingNodeMeta = {
  /** 原始节点类型，例如未来版本新增的 pack 节点 kind。 */
  type: string;
  /** 原始 data，原样保留，安装节点包后再迁移。 */
  data: unknown;
  packId?: string;
  kind?: string;
  schemaVersion?: number;
};

/** 从 missing 节点的 data 里取出原始类型和原始数据。 */
export function readMissingNodeMeta(data: unknown): MissingNodeMeta | null {
  if (!data || typeof data !== 'object') return null;
  const meta = (data as { __missing?: unknown }).__missing;
  if (!meta || typeof meta !== 'object') return null;
  const value = meta as Record<string, unknown>;
  if (typeof value.type !== 'string' || !value.type) return null;
  return {
    type: value.type,
    data: value.data,
    packId: typeof value.packId === 'string' ? value.packId : undefined,
    kind: typeof value.kind === 'string' ? value.kind : undefined,
    schemaVersion:
      typeof value.schemaVersion === 'number' ? value.schemaVersion : undefined,
  };
}
