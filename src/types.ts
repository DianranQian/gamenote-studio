import { translate } from './lib/i18n';
import { createNodeWith } from './lib/node-defaults';
import type { Edge, Node } from '@xyflow/react';

export type NodeKind =
  | 'text'
  | 'note'
  | 'heading'
  | 'comment'
  | 'image'
  | 'markdown'
  | 'model3d'
  | 'level3d'
  | 'level2d'
  | 'sprite2d'
  | 'audio'
  | 'video'
  | 'canvas'
  | 'link'
  | 'file'
  | 'checklist'
  | 'deadline'
  | 'ui'
  | 'flow'
  | 'dialogue'
  | 'skilltree'
  | 'worldmap'
  | 'datatable'
  | 'timeline'
  | 'character'
  | 'quest'
  | 'item'
  | 'userstory'
  | 'api'
  | 'testcase'
  | 'loop'
  | 'relationship'
  | 'architecture'
  | 'statemachine'
  | 'erd'
  | 'userflow'
  | 'componenttree'
  | 'formula'
  | 'custom'
  | 'terrain'
  | 'building'
  | 'chapter'
  | 'scene'
  | 'outline'
  | 'foreshadow'
  | 'shot'
  | 'storyboard'
  | 'script'
  | 'knowledge'
  | 'question'
  | 'glossary'
  | 'campaign'
  | 'npc'
  | 'clue'
  | 'branch'
  | 'session';

export type SourceRef = { projectId: string; path: string };

export type TextData = {
  title: string;
  body: string;
  editing?: boolean;
  /** 写作目标字数；只影响状态栏的进度显示。 */
  wordTarget?: number;
  ref?: SourceRef;
};
export type NoteData = {
  text: string;
  color: string;
  editing?: boolean;
  ref?: SourceRef;
};
/** 画布上的分区标题：半透明底、一行到多行大字，和节点内容叠在一起读。 */
export type HeadingSize = 's' | 'm' | 'l' | 'xl';
export type HeadingAlign = 'left' | 'center';
export type HeadingTone = 'dark' | 'light';
export type HeadingData = {
  text: string;
  size?: HeadingSize;
  align?: HeadingAlign;
  tone?: HeadingTone;
  ref?: SourceRef;
};
export type CommentData = {
  text: string;
  author?: string;
  /** ISO 时间；为空时表示还没有时间戳。 */
  createdAt?: string;
  resolved?: boolean;
  accent?: string;
  ref?: SourceRef;
};
export type ImageData = { src: string; alt: string; ref?: SourceRef };
export type MarkdownData = { source: string; editing: boolean; ref?: SourceRef };
export type SceneObjectKind = 'box' | 'cylinder' | 'cone' | 'sphere' | 'model';

export type SceneObject = {
  id: string;
  kind: SceneObjectKind;
  name: string;
  position: [number, number, number];
  rotation: [number, number, number];
  scale: [number, number, number];
  color: string;
  /** GLB / glTF 道具；kind === 'model' 时使用。 */
  src?: string;
  /** 道具原始文件名。 */
  sourceName?: string;
};

export type Model3DData = {
  label: string;
  src?: string;
  name?: string;
  ref?: SourceRef;
};
export type Level3DData = {
  label: string;
  scene?: SceneObject[];
  ref?: SourceRef;
};
export type LevelLayer = {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  /** 0–1；渲染时乘到每个格子上。 */
  opacity: number;
  /** 这一层自己的字符 → 角色映射，允许每层用不同调色板。 */
  legend: Record<string, string>;
  /** 稀疏图块：`"x,y"` → 字符。支持负坐标，所以能无限扩展。 */
  tiles: Record<string, string>;
};

export type Level2DData = {
  label: string;
  /** 旧格式的字符网格；新编辑器会把它迁移成 layers，并在保存时同步一份。 */
  rows?: string[];
  legend?: Record<string, string>;
  /** 新格式：多图层、稀疏图块、无限地图。 */
  layers?: LevelLayer[];
  ref?: SourceRef;
};
export type SpriteClip = {
  id: string;
  name: string;
  /** 0 起的图集行号；一行通常对应一个方向。 */
  row: number;
  /** 0 起的行内起始帧。 */
  from: number;
  /** 这个动作包含的帧数。 */
  count: number;
  fps: number;
  loop: boolean;
};

export type Sprite2DData = {
  label: string;
  name?: string;
  src?: string;
  columns?: number;
  frames?: number;
  frameWidth?: number;
  frameHeight?: number;
  fps?: number;
  loop?: boolean;
  /** 多动作 / 多方向；旧数据不填时由 frames / fps / loop 生成默认动作。 */
  clips?: SpriteClip[];
  activeClipId?: string;
  ref?: SourceRef;
};
export type AudioData = {
  src: string;
  name: string;
  /** 剪辑入点 / 出点（秒）；为空时播放整段。 */
  trimStart?: number;
  trimEnd?: number;
  loop?: boolean;
  /** 0–1。 */
  volume?: number;
  /** 0.25–2。 */
  rate?: number;
  ref?: SourceRef;
};
export type VideoData = {
  src: string;
  name: string;
  trimStart?: number;
  trimEnd?: number;
  loop?: boolean;
  /** 0.25–2。 */
  rate?: number;
  ref?: SourceRef;
};
export type CanvasData = {
  label: string;
  nodeCount?: number;
  edgeCount?: number;
  ref?: SourceRef;
};
export type GroupData = {
  label: string;
  note?: string;
};

export type UiTemplate =
  | 'workspace'
  | 'dashboard'
  | 'list'
  | 'auth'
  | 'settings';

export type UiElementKind =
  | 'frame'
  | 'text'
  | 'button'
  | 'input'
  | 'image'
  | 'icon'
  | 'toggle'
  | 'chart'
  | 'list'
  | 'divider';

export type UiLayoutMode = 'free' | 'row' | 'column';

export type UiElementStyle = {
  background: string;
  color: string;
  borderColor: string;
  borderWidth: number;
  radius: number;
  opacity: number;
  fontSize: number;
  fontWeight: number;
  align: 'left' | 'center' | 'right';
  padding: number;
  gap: number;
};

/** UI 布局节点里的一个可编辑元素；parentId 为空时直接位于舞台根层。 */
export type UiElement = {
  id: string;
  kind: UiElementKind;
  name: string;
  text: string;
  parentId?: string;
  x: number;
  y: number;
  width: number;
  height: number;
  layout: UiLayoutMode;
  style: UiElementStyle;
};

export type UiData = {
  title: string;
  device: 'desktop' | 'mobile';
  template: UiTemplate;
  accent: string;
  /** 自由编辑的元素树；为空时继续显示旧版模板线框。 */
  elements?: UiElement[];
  ref?: SourceRef;
};

/* ------------------------------------------------------------------ */
/* 游戏设计专用节点                                                      */
/* ------------------------------------------------------------------ */

export type FlowStepKind = 'start' | 'step' | 'decision' | 'end';

export type FlowLink = {
  to: string;
  /** 分支文字，例如「是」「否」或「按下攻击键」。 */
  label?: string;
};

export type FlowStep = {
  id: string;
  label: string;
  kind: FlowStepKind;
  note?: string;
  /** 画布坐标；旧数据没有时按条目顺序纵向排布。 */
  x?: number;
  y?: number;
  /** 手动连线；undefined 表示沿用旧版“连到下一条”的行为。 */
  next?: FlowLink[];
};

export type FlowData = {
  title: string;
  steps: FlowStep[];
  ref?: SourceRef;
};

export type DialogueLine = {
  id: string;
  speaker: string;
  text: string;
};

export type DialogueData = {
  title: string;
  lines: DialogueLine[];
  choices: string[];
  ref?: SourceRef;
};

export type SkillItem = {
  id: string;
  name: string;
  tier: number;
  cost: string;
  note?: string;
  /** 前置技能 id；用于解锁校验和循环检测。 */
  requires?: string[];
};

export type SkillTreeData = {
  title: string;
  skills: SkillItem[];
  /** 画布上至少显示的层级数；不填时按技能最大层级推导。 */
  tiers?: number;
  ref?: SourceRef;
};

export type MapRegionKind = 'city' | 'dungeon' | 'field' | 'poi';

export type MapRegion = {
  id: string;
  name: string;
  kind: MapRegionKind;
  x: number;
  y: number;
  note?: string;
};

export type WorldMapData = {
  title: string;
  regions: MapRegion[];
  /** 自定义底图（data URL 或图片地址）。 */
  mapImage?: string;
  ref?: SourceRef;
};

export type DataColumnType = 'text' | 'int' | 'float' | 'bool' | 'enum';

/** 数据表的列设置；数组下标与 columns 对齐。 */
export type DataColumnMeta = {
  type?: DataColumnType;
  enumValues?: string[];
  /** 以 `=` 开头，用 `[列名]` 引用其它列。 */
  formula?: string;
  width?: number;
  frozen?: boolean;
  /** 导出 CSV / TSV / JSON 时跳过这一列。 */
  hidden?: boolean;
};

export type DataTableData = {
  title: string;
  columns: string[];
  rows: string[][];
  columnMeta?: DataColumnMeta[];
  ref?: SourceRef;
};

export type TimelinePhase = {
  id: string;
  name: string;
  start: number;
  end: number;
  progress: number;
  tone?: string;
  /** 前置阶段的 id，画布上会画依赖箭头。 */
  deps?: string[];
};

export type TimelineData = {
  title: string;
  unit: string;
  phases: TimelinePhase[];
  /** 时间轴起点（ISO 日期），用来画「今天」。 */
  origin?: string;
  ref?: SourceRef;
};

/** 自定义模组字段的数据类型；不填时按单行文本处理。 */
export type SheetFieldType =
  | 'text'
  | 'longtext'
  | 'number'
  | 'select'
  | 'boolean'
  | 'image';

export type SheetRow = {
  id: string;
  label: string;
  value: string;
  /** 只影响展示与输入控件，值始终以字符串保存。 */
  type?: SheetFieldType;
  /** type 为 select 时的候选项。 */
  options?: string[];
};

export type SheetSection = {
  id: string;
  label: string;
  rows: SheetRow[];
  body?: string;
};

export type TestCaseStatus = 'untested' | 'passed' | 'failed' | 'blocked';

export type TestCaseStep = {
  id: string;
  action: string;
  expected: string;
  status?: 'pending' | 'passed' | 'failed';
};

/** 分镜的一帧：画面 + 镜头语言 + 声音。 */
export type StoryboardFrame = {
  id: string;
  /** 分镜草图 / 参考图，data URL 或图片地址。 */
  image?: string;
  title: string;
  shotSize?: string;
  cameraMove?: string;
  /** 预计时长（秒）。 */
  seconds?: number;
  /** 台词 / 画外音。 */
  dialogue?: string;
  /** 音效 / BGM。 */
  sound?: string;
  note?: string;
};

/** 战役进度轴上的一步。 */
export type CampaignAct = {
  id: string;
  title: string;
  note?: string;
  status: 'todo' | 'active' | 'done';
};

/** 术语表的一条：缩写、全称、定义和禁用写法。 */
export type GlossaryTerm = {
  id: string;
  /** 术语全称，例如「生命值」。 */
  term: string;
  /** 标准缩写，例如「HP」；没有缩写就留空。 */
  abbr?: string;
  definition: string;
  /** 禁用词 / 易混淆词，例如「禁止写成『血量』」。 */
  banned?: string;
};

export type GlossaryData = {
  title: string;
  terms: GlossaryTerm[];
  ref?: SourceRef;
};

export type StoryboardData = {
  title: string;
  frames: StoryboardFrame[];
  ref?: SourceRef;
};

export type SheetData = {
  title: string;
  subtitle: string;
  tags: string[];
  accent: string;
  /** 自定义模组显示的节点类型名称，例如「Boss 卡」「系统说明」。 */
  badge?: string;
  sections: SheetSection[];
  /** 测试用例专用：可执行步骤、预期结果与整体状态。 */
  steps?: TestCaseStep[];
  status?: TestCaseStatus;
  /** 角色卡专用：头像 / 立绘（data URL 或图片地址）。 */
  avatar?: string;
  /** 问答卡专用：正面问题与背面答案。 */
  question?: string;
  answer?: string;
  /** 问答卡专用：掌握程度。 */
  mastery?: 'new' | 'shaky' | 'known';
  /** 场景卡专用：氛围图 / 概念图（data URL 或图片地址）。 */
  concept?: string;
  /** 场景卡专用：这一场戏关联的节点 id（登场角色、事件等）。 */
  cast?: string[];
  /** 伏笔专用：生命周期状态。 */
  foreshadowStatus?: 'unplanted' | 'planted' | 'resolved' | 'dropped';
  /** 伏笔专用：埋设点 / 回收点 / 核心载体的节点 id。 */
  plantRef?: string;
  payoffRef?: string;
  carrierRef?: string;
  /** 线索卡专用：调查状态、获取方式、内容与指向。 */
  clueStatus?: 'hidden' | 'found' | 'analyzed';
  clueSource?: string;
  clueContent?: string;
  /** 指向的节点 id（NPC、场景、物品……）。 */
  clueTargets?: string[];
  /** 战役卡专用：备战信息与总体目标。 */
  playerCount?: string;
  levelRange?: string;
  campaignDuration?: string;
  goal?: string;
  villain?: string;
  houseRules?: string;
  /** 战役进度轴：序章、章节、终局。 */
  acts?: CampaignAct[];
  /** 镜头卡专用：景别、机位 / 运动与预计时长。 */
  shotSize?: string;
  cameraMove?: string;
  shotSeconds?: number;
  /** 任务卡专用：快速切换的状态。 */
  questStatus?: QuestStatus;
  /** 任务卡专用：前置任务节点 id。 */
  questPrereqs?: string[];
  /** 任务卡专用：接取 NPC 的节点 id。 */
  questGiver?: string;
  ref?: SourceRef;
};

export type QuestStatus = 'unaccepted' | 'active' | 'ready' | 'done';

/** 画布内其它卡片的轻量引用，用于关联下拉。 */
export type RelatedNodeRef = {
  id: string;
  type?: string;
  label: string;
};

export type DiagramItemKind =
  | 'default'
  | 'start'
  | 'end'
  | 'decision'
  | 'merge'
  | 'entity'
  | 'service'
  | 'screen'
  | 'state';

export type DiagramItem = {
  id: string;
  label: string;
  note?: string;
  x: number;
  y: number;
  kind: DiagramItemKind;
  /** 关联的画布节点 id（角色、场景、任务……），在节点上显示成小徽章。 */
  refs?: string[];
  /** 自定义强调色；不填时用类型默认配色。 */
  color?: string;
  /** 判断节点的判定条件，例如「好感度 > 50」「持有仓库钥匙」。 */
  condition?: string;
};

export type DiagramLink = {
  id: string;
  from: string;
  to: string;
  label?: string;
};

export type DiagramData = {
  title: string;
  items: DiagramItem[];
  links: DiagramLink[];
  ref?: SourceRef;
};

export type FormulaSeries = {
  id: string;
  name: string;
  color: string;
  values: number[];
  expression?: string;
  mode?: 'formula' | 'manual';
};

export type FormulaData = {
  title: string;
  formula: string;
  xLabel: string;
  yLabel: string;
  values: number[];
  /** 额外对比曲线；values 是主曲线。 */
  series?: FormulaSeries[];
  /** 主曲线当前是公式生成还是手动采样。 */
  mode?: 'formula' | 'manual';
  /** 可选：可直接求值的表达式（mathjs），例如 `x * (1 - x / 100)`。 */
  expression?: string;
  /** 采样区间；不填时按采样点数量自动铺 0–N。 */
  xMin?: number;
  xMax?: number;
  ref?: SourceRef;
};

export type LinkData = {
  url: string;
  title?: string;
  description?: string;
  ref?: SourceRef;
};
export type LinkNode = Node<LinkData, 'link'>;

/** 文件附件：引用项目里的 PDF / Word / 表格等，不在画布里复制内容。 */
export type FileData = {
  name: string;
  /** 引用项目内文件时使用；直接拖入的文件只保留名字和大小。 */
  ref?: SourceRef;
  size?: number;
  mime?: string;
  /** 图片的缩略图（data URL）；其它类型不存。 */
  preview?: string;
};
export type FileNode = Node<FileData, 'file'>;

export type ChecklistItem = {
  id: string;
  text: string;
  done: boolean;
  /** 优先级：高 / 中 / 低；不填表示普通。 */
  priority?: 'high' | 'medium' | 'low';
  /** 截止日期，ISO 日期（YYYY-MM-DD）。 */
  due?: string;
  /** 子任务缩进层级：0 或 1（最多两级）。 */
  depth?: number;
};
export type ChecklistData = {
  title: string;
  items: ChecklistItem[];
  ref?: SourceRef;
};
export type ChecklistNode = Node<ChecklistData, 'checklist'>;

/** 日期 / 倒计时：只存目标日期，剩余天数按当天算，不写死。 */
export type DeadlineData = {
  title: string;
  /** ISO 日期，例如 2027-03-01。 */
  date: string;
  /** 完成 / 到期后置灰。 */
  done?: boolean;
  ref?: SourceRef;
};
export type DeadlineNode = Node<DeadlineData, 'deadline'>;

export type TextNode = Node<TextData, 'text'>;
export type NoteNode = Node<NoteData, 'note'>;
export type HeadingNode = Node<HeadingData, 'heading'>;
export type CommentNode = Node<CommentData, 'comment'>;
export type ImageNode = Node<ImageData, 'image'>;
export type MarkdownNode = Node<MarkdownData, 'markdown'>;
export type Model3DNode = Node<Model3DData, 'model3d'>;
export type Level3DNode = Node<Level3DData, 'level3d'>;
export type Level2DNode = Node<Level2DData, 'level2d'>;
export type Sprite2DNode = Node<Sprite2DData, 'sprite2d'>;
export type AudioNode = Node<AudioData, 'audio'>;
export type VideoNode = Node<VideoData, 'video'>;
export type CanvasNode = Node<CanvasData, 'canvas'>;
export type GroupNode = Node<GroupData, 'group'>;
export type UiNode = Node<UiData, 'ui'>;
export type FlowNode = Node<FlowData, 'flow'>;
export type DialogueNode = Node<DialogueData, 'dialogue'>;
export type SkillTreeNode = Node<SkillTreeData, 'skilltree'>;
export type WorldMapNode = Node<WorldMapData, 'worldmap'>;
export type DataTableNode = Node<DataTableData, 'datatable'>;
export type TimelineNode = Node<TimelineData, 'timeline'>;
export type CharacterNode = Node<SheetData, 'character'>;
export type QuestNode = Node<SheetData, 'quest'>;
export type ItemNode = Node<SheetData, 'item'>;
export type UserStoryNode = Node<SheetData, 'userstory'>;
export type ApiNode = Node<SheetData, 'api'>;
export type TestCaseNode = Node<SheetData, 'testcase'>;
export type CustomNode = Node<SheetData, 'custom'>;
export type TerrainNode = Node<SheetData, 'terrain'>;
export type BuildingNode = Node<SheetData, 'building'>;
export type SceneNode = Node<SheetData, 'scene'>;
export type ForeshadowNode = Node<SheetData, 'foreshadow'>;
export type ShotNode = Node<SheetData, 'shot'>;
export type QuestionNode = Node<SheetData, 'question'>;
export type GlossaryNode = Node<GlossaryData, 'glossary'>;
export type CampaignNode = Node<SheetData, 'campaign'>;
export type NpcNode = Node<SheetData, 'npc'>;
export type ClueNode = Node<SheetData, 'clue'>;
export type LoopNode = Node<DiagramData, 'loop'>;
export type RelationshipNode = Node<DiagramData, 'relationship'>;
export type ArchitectureNode = Node<DiagramData, 'architecture'>;
export type StateMachineNode = Node<DiagramData, 'statemachine'>;
export type ErdNode = Node<DiagramData, 'erd'>;
export type UserFlowNode = Node<DiagramData, 'userflow'>;
export type ComponentTreeNode = Node<DiagramData, 'componenttree'>;
export type OutlineNode = Node<DiagramData, 'outline'>;
export type StoryboardNode = Node<StoryboardData, 'storyboard'>;
export type BranchNode = Node<DiagramData, 'branch'>;
export type FormulaNode = Node<FormulaData, 'formula'>;

/** 复用文本编辑器的长文节点：章节、剧本、知识卡、团务记录。 */
export type ChapterNode = Node<TextData, 'chapter'>;
export type ScriptNode = Node<TextData, 'script'>;
export type KnowledgeNode = Node<TextData, 'knowledge'>;
export type SessionNode = Node<TextData, 'session'>;
export type DocNode =
  | ChapterNode
  | ScriptNode
  | KnowledgeNode
  | SessionNode;

export type SheetNode =
  | CharacterNode
  | QuestNode
  | ItemNode
  | UserStoryNode
  | ApiNode
  | TestCaseNode
  | CustomNode
  | TerrainNode
  | BuildingNode
  | SceneNode
  | ForeshadowNode
  | ShotNode
  | QuestionNode
  | CampaignNode
  | NpcNode
  | ClueNode;

export type DiagramNode =
  | LoopNode
  | RelationshipNode
  | ArchitectureNode
  | StateMachineNode
  | ErdNode
  | UserFlowNode
  | ComponentTreeNode
  | OutlineNode
  | BranchNode;

export type GameBoardNode =
  | FlowNode
  | DialogueNode
  | SkillTreeNode
  | WorldMapNode
  | DataTableNode
  | TimelineNode
  | SheetNode
  | DiagramNode
  | StoryboardNode
  | GlossaryNode
  | FormulaNode;

/**
 * 声明式节点包创建的节点。
 *
 * 画布类型统一是 `packnode`，真正的身份是 `packId + kind`。
 * 这样未知包不会变成未知 React Flow 类型，数据也不会被丢掉。
 */
export type PackNodeData = {
  packId: string;
  kind: string;
  schemaVersion?: number;
  title?: string;
  fields: Record<string, unknown>;
  ref?: SourceRef;
};

export type PackNode = Node<PackNodeData, 'packnode'>;

export type AppNode = (
  | TextNode
  | NoteNode
  | HeadingNode
  | CommentNode
  | ImageNode
  | MarkdownNode
  | Model3DNode
  | Level3DNode
  | Level2DNode
  | Sprite2DNode
  | AudioNode
  | VideoNode
  | CanvasNode
  | LinkNode
  | FileNode
  | ChecklistNode
  | DeadlineNode
  | GroupNode
  | UiNode
  | GameBoardNode
  | DocNode
  | PackNode
) & {
  /** 单个节点的存储偏好；不填时跟随全局文件化开关。 */
  fileBacked?: boolean;
  /** 上一次读到的源文件时间戳（lastModified:size），用来发现外部修改。 */
  sourceStamp?: string;
};

export type DesignNode = GameBoardNode;

export type AppEdge = Edge;

export type MindLayout = 'lr' | 'rl' | 'tb' | 'radial';

import {
  NODE_LABELS,
  NOTE_COLORS,
  NODE_SIZE,
} from './lib/node-defaults';

export { NODE_LABELS, NOTE_COLORS, NODE_SIZE };

export function createNode(
  kind: NodeKind,
  position: { x: number; y: number },
): AppNode {
  return createNodeWith(kind, position, translate);
}

export const INITIAL_NODES: AppNode[] = [
  {
    id: 'welcome',
    type: 'text',
    position: { x: 120, y: 120 },
    style: { width: 420, height: 280 },
    data: {
      title: '游戏手记',
      body:
        '一张给游戏与软件设计用的无限画布。\n\n1. 点右上角「管理」接入本地项目文件夹。\n2. 在项目卡片上「生成画布」，资源会按真实文件铺开。\n3. 左侧选工具，再到画布上放置节点。\n\n所有资源都留在项目文件夹里，这里只引用。',
    },
  },
  {
    id: 'note-start',
    type: 'note',
    position: { x: 620, y: 140 },
    style: { width: 280, height: 210 },
    data: {
      text:
        '先接入 examples/gamenote-design。\n\n这是游戏手记自己的设计工程。\n用它设计自己，就是我们的自举方式。',
      color: NOTE_COLORS[0],
    },
  },
  {
    id: 'md-help',
    type: 'markdown',
    position: { x: 120, y: 460 },
    style: { width: 420, height: 280 },
    data: {
      editing: false,
      source:
        '# 节点速查\n\n- **文本 / 便签**：想法与决定\n- **Markdown**：设计文档\n- **图片**：概念图、参考\n- **3D**：GLB 模型预览\n- **2D 关卡**：`.glevel.json` 草图\n- **音频 / 视频**：氛围与动效\n\n> 从项目生成的节点会记住来源文件。\n',
    },
  },
];

export const INITIAL_EDGES: AppEdge[] = [
  {
    id: 'e-welcome-note',
    source: 'welcome',
    target: 'note-start',
    type: 'smoothstep',
  },
  {
    id: 'e-welcome-help',
    source: 'welcome',
    target: 'md-help',
    type: 'smoothstep',
  },
];
