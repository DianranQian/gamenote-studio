/* ------------------------------------------------------------------ */
/* 领域模块（MOD）                                                       */
/*                                                                     */
/* 节点按领域分组：用户只启用自己用得上的模块，节点库就不会被无关类型塞满。*/
/*                                                                     */
/* 三条硬规则：                                                         */
/* 1. 模块只决定「节点库展示什么」，不影响已存在的节点。禁用模块时，     */
/*    项目里已有的节点照常渲染、编辑、保存——禁用 ≠ 删除。               */
/* 2. 每种节点只能属于一个模块，避免出现「关掉游戏包，角色卡又冒出来」。 */
/* 3. 未来模块在这里登记；没有节点实现的模块标记 planned，不在节点库里  */
/*    伪装成可用。                                                       */
/* ------------------------------------------------------------------ */

import type { NodeKind } from '../types';

export type ModuleId =
  | 'core'
  | 'media'
  | 'game'
  | 'software'
  | 'writing'
  | 'storyboard'
  | 'knowledge'
  | 'trpg'
  | 'custom';

export type ModuleStatus = 'builtin' | 'planned';

export type DomainModule = {
  id: ModuleId;
  /** 模块名，界面直接用，不翻译成节点名。 */
  name: string;
  summary: string;
  status: ModuleStatus;
  /** 模块提供的节点；planned 模块为空。 */
  kinds: NodeKind[];
};

/**
 * 每种节点归属的领域模块。
 * 新增节点时必须在这里登记，`npm run test:meta` 会检查覆盖率。
 */
export const NODE_MODULE: Record<NodeKind, ModuleId> = {
  // 通用：任何领域都会用到
  text: 'core',
  note: 'core',
  heading: 'core',
  comment: 'core',
  markdown: 'core',
  link: 'core',
  file: 'core',
  checklist: 'core',
  deadline: 'core',
  canvas: 'core',

  // 媒体：图片、音视频、3D 与关卡预览
  image: 'media',
  sprite2d: 'media',
  model3d: 'media',
  level2d: 'media',
  level3d: 'media',
  audio: 'media',
  video: 'media',

  // 游戏研发
  flow: 'game',
  dialogue: 'game',
  skilltree: 'game',
  worldmap: 'game',
  datatable: 'game',
  timeline: 'game',
  character: 'game',
  quest: 'game',
  item: 'game',
  terrain: 'game',
  building: 'game',

  // 产品 / 软件设计
  userstory: 'software',
  api: 'software',
  testcase: 'software',
  ui: 'software',
  loop: 'software',
  relationship: 'software',
  architecture: 'software',
  statemachine: 'software',
  erd: 'software',
  userflow: 'software',
  componenttree: 'software',
  formula: 'software',

  // 小说创作
  chapter: 'writing',
  scene: 'writing',
  outline: 'writing',
  foreshadow: 'writing',

  // 视频分镜
  shot: 'storyboard',
  storyboard: 'storyboard',
  script: 'storyboard',

  // 知识管理
  knowledge: 'knowledge',
  question: 'knowledge',
  glossary: 'knowledge',

  // TRPG 与互动叙事
  campaign: 'trpg',
  npc: 'trpg',
  clue: 'trpg',
  branch: 'trpg',
  session: 'trpg',

  // 用户自己定义的模组
  custom: 'custom',
};

export const DOMAIN_MODULES: DomainModule[] = [
  {
    id: 'core',
    name: '通用创作',
    summary: '文本、便签、链接、附件、待办、倒计时——无论做什么都用得上。',
    status: 'builtin',
    kinds: [],
  },
  {
    id: 'media',
    name: '媒体预览',
    summary: '图片、精灵动画、音频、视频、3D 模型与关卡。',
    status: 'builtin',
    kinds: [],
  },
  {
    id: 'game',
    name: '游戏研发',
    summary: '角色、任务、物品、技能树、地图、数值表、时间线与场地建筑。',
    status: 'builtin',
    kinds: [],
  },
  {
    id: 'software',
    name: '产品设计',
    summary: '用户故事、接口、测试用例、架构图、状态机、数据模型与界面布局。',
    status: 'builtin',
    kinds: [],
  },
  {
    id: 'writing',
    name: '小说创作',
    summary: '章节、场景卡、故事大纲与伏笔表。',
    status: 'builtin',
    kinds: [],
  },
  {
    id: 'storyboard',
    name: '视频分镜',
    summary: '镜头卡、分镜板与剧本。',
    status: 'builtin',
    kinds: [],
  },
  {
    id: 'knowledge',
    name: '知识管理',
    summary: '知识卡、问题卡与术语表。',
    status: 'builtin',
    kinds: [],
  },
  {
    id: 'trpg',
    name: 'TRPG 与互动叙事',
    summary: '战役卡、NPC、线索、剧情分支与团务记录。',
    status: 'builtin',
    kinds: [],
  },
  {
    id: 'custom',
    name: '自定义模组',
    summary: '自己定义字段和分区，把通用模组卡扩展成想要的样子。',
    status: 'builtin',
    kinds: [],
  },
];

/**
 * 规划中的模块。只写方向，不提供节点，也不出现在节点库里；
 * 这样文档和设置页都能诚实地说明「还没做」。
 * 目前四个方向都有了第一版节点，清单暂时为空，留给下一次扩展。
 */
export const PLANNED_MODULES: { id: string; name: string; summary: string }[] =
  [];

/**
 * 每个模块实际拥有的节点，按 NODE_MODULE 的登记顺序派生。
 * 这里刻意不 import node-types：那个文件是节点清单的唯一事实源，
 * 由 tests/domain-modules.test.ts 保证两边完全一致。
 */
export const MODULE_KINDS: Record<ModuleId, NodeKind[]> = (() => {
  const map = {
    core: [],
    media: [],
    game: [],
    software: [],
    writing: [],
    storyboard: [],
    knowledge: [],
    trpg: [],
    custom: [],
  } as Record<ModuleId, NodeKind[]>;
  for (const [kind, moduleId] of Object.entries(NODE_MODULE)) {
    map[moduleId].push(kind as NodeKind);
  }
  return map;
})();

export const ALL_MODULE_IDS: ModuleId[] = DOMAIN_MODULES.map(
  (module) => module.id,
);

export function moduleOfKind(kind: string): ModuleId | null {
  return NODE_MODULE[kind as NodeKind] ?? null;
}

/** 启用集合 → 判定函数；空集合表示什么都没启用。 */
export function enabledKinds(enabled: readonly ModuleId[]): Set<NodeKind> {
  const set = new Set(enabled);
  const kinds = new Set<NodeKind>();
  for (const moduleId of ALL_MODULE_IDS) {
    if (!set.has(moduleId)) continue;
    for (const kind of MODULE_KINDS[moduleId]) kinds.add(kind);
  }
  return kinds;
}

export function isKindEnabled(
  kind: string,
  enabled: readonly ModuleId[],
): boolean {
  const moduleId = moduleOfKind(kind);
  return moduleId ? enabled.includes(moduleId) : true;
}

/* ------------------------------------------------------------------ */
/* 持久化                                                              */
/* ------------------------------------------------------------------ */

export const MODULES_KEY = 'gamenote-studio.modules';

function isModuleId(value: unknown): value is ModuleId {
  return (
    typeof value === 'string' &&
    (ALL_MODULE_IDS as string[]).includes(value)
  );
}

/**
 * 读取启用的模块。没有存过时全部启用——老用户升级后节点库不变。
 * 存过但内容全是未知 id 时同样退回全开，避免节点库莫名其妙变空。
 */
export function loadEnabledModules(): ModuleId[] {
  if (typeof localStorage === 'undefined') return [...ALL_MODULE_IDS];
  const raw = localStorage.getItem(MODULES_KEY);
  if (raw === null) return [...ALL_MODULE_IDS];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [...ALL_MODULE_IDS];
    const valid = parsed.filter(isModuleId);
    return valid.length ? [...new Set(valid)] : [...ALL_MODULE_IDS];
  } catch {
    return [...ALL_MODULE_IDS];
  }
}

export function saveEnabledModules(enabled: readonly ModuleId[]): void {
  if (typeof localStorage === 'undefined') return;
  const clean = ALL_MODULE_IDS.filter((id) => enabled.includes(id));
  localStorage.setItem(MODULES_KEY, JSON.stringify(clean));
}

/**
 * 统计项目里被禁用模块的节点数量，用来提示「数据还在，只是节点库不显示」。
 * 不参与渲染，只在设置页和提示条里用。
 */
export function countDisabledNodes(
  nodes: { type?: string }[],
  enabled: readonly ModuleId[],
): Record<ModuleId, number> {
  const counts = {
    core: 0,
    media: 0,
    game: 0,
    software: 0,
    writing: 0,
    storyboard: 0,
    knowledge: 0,
    trpg: 0,
    custom: 0,
  } as Record<ModuleId, number>;
  for (const node of nodes) {
    const moduleId = moduleOfKind(node.type ?? '');
    if (!moduleId || enabled.includes(moduleId)) continue;
    counts[moduleId] += 1;
  }
  return counts;
}
