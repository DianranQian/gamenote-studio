import { translate } from './lib/i18n';
import type { Edge, Node } from '@xyflow/react';

export type NodeKind =
  | 'text'
  | 'note'
  | 'image'
  | 'markdown'
  | 'model3d'
  | 'level2d'
  | 'audio'
  | 'video'
  | 'canvas'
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
  | 'custom';

export type SourceRef = { projectId: string; path: string };

export type TextData = {
  title: string;
  body: string;
  editing?: boolean;
  ref?: SourceRef;
};
export type NoteData = {
  text: string;
  color: string;
  editing?: boolean;
  ref?: SourceRef;
};
export type ImageData = { src: string; alt: string; ref?: SourceRef };
export type MarkdownData = { source: string; editing: boolean; ref?: SourceRef };
export type Model3DData = {
  label: string;
  src?: string;
  name?: string;
  ref?: SourceRef;
};
export type Level2DData = {
  label: string;
  rows?: string[];
  legend?: Record<string, string>;
  ref?: SourceRef;
};
export type AudioData = { src: string; name: string; ref?: SourceRef };
export type VideoData = { src: string; name: string; ref?: SourceRef };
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

export type UiData = {
  title: string;
  device: 'desktop' | 'mobile';
  template: UiTemplate;
  accent: string;
  ref?: SourceRef;
};

/* ------------------------------------------------------------------ */
/* 游戏设计专用节点                                                      */
/* ------------------------------------------------------------------ */

export type FlowStepKind = 'start' | 'step' | 'decision' | 'end';

export type FlowStep = {
  id: string;
  label: string;
  kind: FlowStepKind;
  note?: string;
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
};

export type SkillTreeData = {
  title: string;
  skills: SkillItem[];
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
  ref?: SourceRef;
};

export type DataTableData = {
  title: string;
  columns: string[];
  rows: string[][];
  ref?: SourceRef;
};

export type TimelinePhase = {
  id: string;
  name: string;
  start: number;
  end: number;
  progress: number;
  tone?: string;
};

export type TimelineData = {
  title: string;
  unit: string;
  phases: TimelinePhase[];
  ref?: SourceRef;
};

export type SheetRow = {
  id: string;
  label: string;
  value: string;
};

export type SheetSection = {
  id: string;
  label: string;
  rows: SheetRow[];
  body?: string;
};

export type SheetData = {
  title: string;
  subtitle: string;
  tags: string[];
  accent: string;
  /** 自定义模组显示的节点类型名称，例如「Boss 卡」「系统说明」。 */
  badge?: string;
  sections: SheetSection[];
  ref?: SourceRef;
};

export type DiagramItemKind =
  | 'default'
  | 'start'
  | 'end'
  | 'decision'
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

export type FormulaData = {
  title: string;
  formula: string;
  xLabel: string;
  yLabel: string;
  values: number[];
  ref?: SourceRef;
};

export type TextNode = Node<TextData, 'text'>;
export type NoteNode = Node<NoteData, 'note'>;
export type ImageNode = Node<ImageData, 'image'>;
export type MarkdownNode = Node<MarkdownData, 'markdown'>;
export type Model3DNode = Node<Model3DData, 'model3d'>;
export type Level2DNode = Node<Level2DData, 'level2d'>;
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
export type LoopNode = Node<DiagramData, 'loop'>;
export type RelationshipNode = Node<DiagramData, 'relationship'>;
export type ArchitectureNode = Node<DiagramData, 'architecture'>;
export type StateMachineNode = Node<DiagramData, 'statemachine'>;
export type ErdNode = Node<DiagramData, 'erd'>;
export type UserFlowNode = Node<DiagramData, 'userflow'>;
export type ComponentTreeNode = Node<DiagramData, 'componenttree'>;
export type FormulaNode = Node<FormulaData, 'formula'>;

export type SheetNode =
  | CharacterNode
  | QuestNode
  | ItemNode
  | UserStoryNode
  | ApiNode
  | TestCaseNode
  | CustomNode;

export type DiagramNode =
  | LoopNode
  | RelationshipNode
  | ArchitectureNode
  | StateMachineNode
  | ErdNode
  | UserFlowNode
  | ComponentTreeNode;

export type GameBoardNode =
  | FlowNode
  | DialogueNode
  | SkillTreeNode
  | WorldMapNode
  | DataTableNode
  | TimelineNode
  | SheetNode
  | DiagramNode
  | FormulaNode;

export type AppNode = (
  | TextNode
  | NoteNode
  | ImageNode
  | MarkdownNode
  | Model3DNode
  | Level2DNode
  | AudioNode
  | VideoNode
  | CanvasNode
  | GroupNode
  | UiNode
  | GameBoardNode
) & {
  /** 单个节点的存储偏好；不填时跟随全局文件化开关。 */
  fileBacked?: boolean;
};

export type DesignNode = GameBoardNode;

export type AppEdge = Edge;

export type MindLayout = 'lr' | 'rl' | 'tb' | 'radial';

export const NODE_LABELS: Record<NodeKind | 'group', string> = {
  text: '文本',
  note: '便签',
  image: '图片',
  markdown: 'Markdown',
  model3d: '3D 模型',
  level2d: '2D 关卡',
  audio: '音频',
  video: '视频',
  canvas: '画布',
  ui: 'UI 布局',
  flow: '流程图',
  dialogue: '对话剧情',
  skilltree: '技能树',
  worldmap: '世界地图',
  datatable: '数据表',
  timeline: '时间线',
  character: '角色卡',
  quest: '任务卡',
  item: '物品卡',
  userstory: '用户故事',
  api: 'API 接口',
  testcase: '测试用例',
  loop: '玩法循环',
  relationship: '关系图',
  architecture: '架构图',
  statemachine: '状态机',
  erd: '数据模型',
  userflow: '用户流程',
  componenttree: '组件树',
  formula: '数值曲线',
  custom: '自定义模组',
  group: '分组',
};

export const NOTE_COLORS = ['#f6cf7a', '#a8cfe0', '#c9b6e4', '#b9d9a8', '#efa8a0'];

export const NODE_SIZE: Record<NodeKind, { width: number; height: number }> = {
  text: { width: 340, height: 220 },
  note: { width: 260, height: 200 },
  image: { width: 300, height: 240 },
  markdown: { width: 360, height: 260 },
  model3d: { width: 400, height: 320 },
  level2d: { width: 400, height: 300 },
  audio: { width: 320, height: 170 },
  video: { width: 360, height: 260 },
  canvas: { width: 360, height: 250 },
  ui: { width: 440, height: 320 },
  flow: { width: 430, height: 360 },
  dialogue: { width: 390, height: 320 },
  skilltree: { width: 460, height: 340 },
  worldmap: { width: 460, height: 330 },
  datatable: { width: 500, height: 330 },
  timeline: { width: 480, height: 310 },
  character: { width: 390, height: 340 },
  quest: { width: 390, height: 320 },
  item: { width: 370, height: 300 },
  userstory: { width: 400, height: 330 },
  api: { width: 420, height: 330 },
  testcase: { width: 400, height: 320 },
  loop: { width: 480, height: 360 },
  relationship: { width: 500, height: 360 },
  architecture: { width: 520, height: 360 },
  statemachine: { width: 500, height: 350 },
  erd: { width: 520, height: 360 },
  userflow: { width: 520, height: 310 },
  componenttree: { width: 480, height: 350 },
  formula: { width: 450, height: 310 },
  custom: { width: 400, height: 340 },
};

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID()}`;
}

function sheetRow(label: string, value: string): SheetRow {
  return { id: uid('row'), label, value };
}

function sheetSection(
  label: string,
  rows: [string, string][],
  body?: string,
): SheetSection {
  return {
    id: uid('section'),
    label,
    rows: rows.map(([rowLabel, rowValue]) => sheetRow(rowLabel, rowValue)),
    body,
  };
}

function buildDiagram(
  title: string,
  items: {
    label: string;
    x: number;
    y: number;
    kind?: DiagramItemKind;
    note?: string;
  }[],
  links: { from: number; to: number; label?: string }[],
): DiagramData {
  const built = items.map((item) => ({
    id: uid('diagram'),
    label: item.label,
    x: item.x,
    y: item.y,
    kind: item.kind ?? 'default',
    note: item.note,
  }));
  return {
    title,
    items: built,
    links: links.map((link) => ({
      id: uid('link'),
      from: built[link.from]?.id ?? '',
      to: built[link.to]?.id ?? '',
      label: link.label,
    })),
  };
}

export function createNode(
  kind: NodeKind,
  position: { x: number; y: number },
): AppNode {
  const id = `${kind}-${crypto.randomUUID()}`;
  const style = { ...NODE_SIZE[kind] };

  switch (kind) {
    case 'text':
      return {
        id,
        type: 'text',
        position,
        style,
        data: { title: translate('新文本'), body: translate('双击这里输入内容……') },
      };
    case 'note':
      return {
        id,
        type: 'note',
        position,
        style,
        data: { text: translate('写下一个想法、待办或设计决定。'), color: NOTE_COLORS[0] },
      };
    case 'image':
      return {
        id,
        type: 'image',
        position,
        style,
        data: { src: '', alt: translate('图片') },
      };
    case 'markdown':
      return {
        id,
        type: 'markdown',
        position,
        style,
        data: {
          editing: false,
          source:
            translate(
              '# Markdown 节点\n\n把**设计文档**、清单和表格放在画布上。\n\n- 双击进入编辑\n- 支持标题、列表、代码\n',
            ),
        },
      };
    case 'model3d':
      return {
        id,
        type: 'model3d',
        position,
        style,
        data: { label: translate('3D 预览') },
      };
    case 'level2d':
      return {
        id,
        type: 'level2d',
        position,
        style,
        data: { label: translate('2D 关卡') },
      };
    case 'audio':
      return {
        id,
        type: 'audio',
        position,
        style,
        data: { src: '', name: translate('音频') },
      };
    case 'video':
      return {
        id,
        type: 'video',
        position,
        style,
        data: { src: '', name: translate('视频') },
      };
    case 'canvas':
      return {
        id,
        type: 'canvas',
        position,
        style,
        data: { label: translate('子画布'), nodeCount: 0, edgeCount: 0 },
      };
    case 'ui':
      return {
        id,
        type: 'ui',
        position,
        style,
        data: {
          title: translate('新界面'),
          device: 'desktop',
          template: 'workspace',
          accent: '#cf755e',
        },
      };
    case 'flow':
      return {
        id,
        type: 'flow',
        position,
        style,
        data: {
          title: '任务流程',
          steps: [
            { id: uid('flow'), label: '接到委托', kind: 'start' },
            { id: uid('flow'), label: '前往遗迹', kind: 'step' },
            { id: uid('flow'), label: '找到线索？', kind: 'decision' },
            { id: uid('flow'), label: '进入密室', kind: 'step' },
            { id: uid('flow'), label: '完成任务', kind: 'end' },
          ],
        },
      };
    case 'dialogue':
      return {
        id,
        type: 'dialogue',
        position,
        style,
        data: {
          title: '铁匠的对话',
          lines: [
            { id: uid('line'), speaker: '铁匠', text: '又是一把卷刃的剑？' },
            { id: uid('line'), speaker: '旅人', text: '山里的风比刀还利。' },
            {
              id: uid('line'),
              speaker: '铁匠',
              text: '给我一块矿石，我替你重铸。',
            },
          ],
          choices: ['交出矿石', '再考虑一下'],
        },
      };
    case 'skilltree':
      return {
        id,
        type: 'skilltree',
        position,
        style,
        data: {
          title: '元素法术',
          skills: [
            { id: uid('skill'), name: '火焰箭', tier: 0, cost: '1 点' },
            { id: uid('skill'), name: '冰霜新星', tier: 1, cost: '2 点' },
            { id: uid('skill'), name: '连锁闪电', tier: 1, cost: '2 点' },
            { id: uid('skill'), name: '元素精通', tier: 2, cost: '3 点' },
            { id: uid('skill'), name: '陨石术', tier: 3, cost: '5 点' },
          ],
        },
      };
    case 'worldmap':
      return {
        id,
        type: 'worldmap',
        position,
        style,
        data: {
          title: '北境地图',
          regions: [
            { id: uid('region'), name: '晨曦港', kind: 'city', x: 18, y: 64 },
            {
              id: uid('region'),
              name: '迷雾森林',
              kind: 'field',
              x: 38,
              y: 38,
            },
            {
              id: uid('region'),
              name: '灰烬矿洞',
              kind: 'dungeon',
              x: 58,
              y: 70,
            },
            {
              id: uid('region'),
              name: '风息高原',
              kind: 'field',
              x: 74,
              y: 30,
            },
            { id: uid('region'), name: '王都', kind: 'city', x: 86, y: 58 },
          ],
        },
      };
    case 'datatable':
      return {
        id,
        type: 'datatable',
        position,
        style,
        data: {
          title: '武器数值',
          columns: ['名称', '攻击', '攻速', '稀有度'],
          rows: [
            ['短剑', '12', '1.4', '普通'],
            ['猎弓', '9', '0.9', '精良'],
            ['星辉法杖', '18', '1.1', '史诗'],
          ],
        },
      };
    case 'timeline':
      return {
        id,
        type: 'timeline',
        position,
        style,
        data: {
          title: '开发里程碑',
          unit: '周',
          phases: [
            {
              id: uid('phase'),
              name: '原型',
              start: 0,
              end: 4,
              progress: 100,
              tone: '#7d9d62',
            },
            {
              id: uid('phase'),
              name: '垂直切片',
              start: 4,
              end: 8,
              progress: 70,
              tone: '#e2a94a',
            },
            {
              id: uid('phase'),
              name: 'Alpha',
              start: 8,
              end: 14,
              progress: 32,
              tone: '#cf755e',
            },
            {
              id: uid('phase'),
              name: 'Beta',
              start: 14,
              end: 20,
              progress: 8,
              tone: '#7fa9b8',
            },
          ],
        },
      };
    case 'character':
      return {
        id,
        type: 'character',
        position,
        style,
        data: {
          title: '无名旅人',
          subtitle: '角色 · Lv.1',
          tags: ['可操作', '近战'],
          accent: '#cf755e',
          sections: [
            sheetSection('属性', [
              ['生命', '100'],
              ['攻击', '12'],
              ['防御', '8'],
              ['速度', '10'],
            ]),
            sheetSection('技能', [
              ['火焰箭', '消耗 1 点'],
              ['冲刺', '冷却 6 秒'],
            ]),
            sheetSection('掉落', [
              ['金币', '10–20'],
              ['铁矿石', '30%'],
            ]),
            sheetSection('关系', [
              ['阵营', '晨曦公会'],
              ['宿敌', '灰烬骑士'],
            ]),
          ],
        },
      };
    case 'quest':
      return {
        id,
        type: 'quest',
        position,
        style,
        data: {
          title: '失踪的商队',
          subtitle: '支线任务 · Lv.3',
          tags: ['可重复', '限时'],
          accent: '#e2a94a',
          sections: [
            sheetSection('目标', [
              ['找到商队', '0 / 1'],
              ['护送回城', '0 / 1'],
            ]),
            sheetSection('奖励', [
              ['经验', '120'],
              ['金币', '80'],
            ]),
            sheetSection('前置', [
              ['任务', '边境来信'],
              ['声望', '晨曦友善'],
            ]),
            sheetSection('状态', [
              ['当前', '进行中'],
              ['难度', '普通'],
            ]),
          ],
        },
      };
    case 'item':
      return {
        id,
        type: 'item',
        position,
        style,
        data: {
          title: '星辉法杖',
          subtitle: '武器 · 史诗',
          tags: ['法杖', '可锻造'],
          accent: '#a27f9b',
          sections: [
            sheetSection('数值', [
              ['攻击', '18'],
              ['攻速', '1.1'],
              ['暴击', '8%'],
            ]),
            sheetSection('合成', [
              ['星辉木', '2'],
              ['秘银锭', '1'],
            ]),
            sheetSection('描述', [], '杖头封存着一小片夜空。'),
          ],
        },
      };
    case 'userstory':
      return {
        id,
        type: 'userstory',
        position,
        style,
        data: {
          title: '快速回到上次关卡',
          subtitle: '用户故事 · P1',
          tags: ['体验', 'P1'],
          accent: '#7d9d62',
          sections: [
            sheetSection('作为', [['角色', '想继续挑战的玩家']]),
            sheetSection('我希望', [['行为', '从主菜单一键继续']]),
            sheetSection('以便', [['价值', '减少重复操作']]),
            sheetSection('验收标准', [
              ['有存档时', '显示“继续”'],
              ['无存档时', '隐藏入口'],
            ]),
          ],
        },
      };
    case 'api':
      return {
        id,
        type: 'api',
        position,
        style,
        data: {
          title: '获取关卡列表',
          subtitle: 'GET /api/levels',
          tags: ['GET', '需要登录'],
          accent: '#7fa9b8',
          sections: [
            sheetSection('请求参数', [
              ['chapter', '可选'],
              ['page', '默认 1'],
            ]),
            sheetSection('响应', [
              ['levels', '数组'],
              ['total', '数字'],
            ]),
            sheetSection('错误', [
              ['401', '未登录'],
              ['404', '章节不存在'],
            ]),
            sheetSection('鉴权', [['方式', 'Bearer Token']]),
          ],
        },
      };
    case 'testcase':
      return {
        id,
        type: 'testcase',
        position,
        style,
        data: {
          title: '暂停菜单可以关闭',
          subtitle: '测试用例 · P0',
          tags: ['回归', 'P0'],
          accent: '#c98f9e',
          sections: [
            sheetSection('步骤', [
              ['1', '打开暂停菜单'],
              ['2', '点击继续'],
            ]),
            sheetSection('预期', [
              ['菜单', '关闭'],
              ['战斗', '恢复'],
            ]),
            sheetSection('环境', [
              ['平台', '桌面'],
              ['版本', '0.1.0'],
            ]),
          ],
        },
      };
    case 'loop':
      return {
        id,
        type: 'loop',
        position,
        style,
        data: buildDiagram(
          '核心玩法循环',
          [
            { label: '探索', x: 50, y: 10, kind: 'start' },
            { label: '战斗', x: 84, y: 38, kind: 'decision' },
            { label: '获取', x: 68, y: 82, kind: 'default' },
            { label: '成长', x: 30, y: 82, kind: 'default' },
            { label: '再出发', x: 14, y: 38, kind: 'end' },
          ],
          [
            { from: 0, to: 1, label: '遭遇' },
            { from: 1, to: 2, label: '胜利' },
            { from: 2, to: 3, label: '资源' },
            { from: 3, to: 4, label: '变强' },
            { from: 4, to: 0, label: '再次探索' },
          ],
        ),
      };
    case 'relationship':
      return {
        id,
        type: 'relationship',
        position,
        style,
        data: buildDiagram(
          '阵营与角色关系',
          [
            { label: '晨曦公会', x: 22, y: 24, kind: 'entity' },
            { label: '灰烬骑士团', x: 78, y: 22, kind: 'entity' },
            { label: '流浪商队', x: 50, y: 52, kind: 'entity' },
            { label: '玩家', x: 18, y: 78, kind: 'start' },
            { label: '王都', x: 82, y: 74, kind: 'entity' },
          ],
          [
            { from: 0, to: 2, label: '保护' },
            { from: 1, to: 0, label: '敌对' },
            { from: 2, to: 3, label: '雇佣' },
            { from: 3, to: 1, label: '复仇' },
            { from: 3, to: 4, label: '前往' },
          ],
        ),
      };
    case 'architecture':
      return {
        id,
        type: 'architecture',
        position,
        style,
        data: buildDiagram(
          '客户端与服务架构',
          [
            { label: '客户端', x: 16, y: 20, kind: 'service' },
            { label: 'API 网关', x: 50, y: 20, kind: 'service' },
            { label: '游戏服务', x: 20, y: 60, kind: 'entity' },
            { label: '数据服务', x: 50, y: 60, kind: 'entity' },
            { label: '缓存', x: 78, y: 60, kind: 'entity' },
            { label: '第三方服务', x: 84, y: 20, kind: 'service' },
          ],
          [
            { from: 0, to: 1, label: 'HTTPS' },
            { from: 1, to: 2, label: 'RPC' },
            { from: 2, to: 3, label: '读写' },
            { from: 2, to: 4, label: '热点' },
            { from: 1, to: 5, label: '回调' },
          ],
        ),
      };
    case 'statemachine':
      return {
        id,
        type: 'statemachine',
        position,
        style,
        data: buildDiagram(
          '玩家状态机',
          [
            { label: '待机', x: 12, y: 50, kind: 'start' },
            { label: '移动', x: 38, y: 20, kind: 'state' },
            { label: '攻击', x: 38, y: 80, kind: 'state' },
            { label: '受击', x: 66, y: 50, kind: 'state' },
            { label: '死亡', x: 90, y: 80, kind: 'end' },
          ],
          [
            { from: 0, to: 1, label: '输入' },
            { from: 1, to: 2, label: '攻击键' },
            { from: 2, to: 0, label: '动作结束' },
            { from: 3, to: 0, label: '硬直结束' },
            { from: 0, to: 3, label: '受到伤害' },
            { from: 3, to: 4, label: '生命归零' },
          ],
        ),
      };
    case 'erd':
      return {
        id,
        type: 'erd',
        position,
        style,
        data: buildDiagram(
          '数据模型',
          [
            { label: '玩家', x: 14, y: 28, kind: 'entity' },
            { label: '角色', x: 44, y: 18, kind: 'entity' },
            { label: '物品', x: 80, y: 28, kind: 'entity' },
            { label: '背包', x: 44, y: 70, kind: 'entity' },
          ],
          [
            { from: 0, to: 1, label: '1 : N' },
            { from: 1, to: 2, label: 'N : M' },
            { from: 1, to: 3, label: '1 : N' },
          ],
        ),
      };
    case 'userflow':
      return {
        id,
        type: 'userflow',
        position,
        style,
        data: buildDiagram(
          '首次进入流程',
          [
            { label: '启动', x: 8, y: 50, kind: 'start' },
            { label: '主菜单', x: 28, y: 50, kind: 'screen' },
            { label: '关卡选择', x: 50, y: 50, kind: 'screen' },
            { label: '战斗', x: 72, y: 50, kind: 'screen' },
            { label: '结算', x: 92, y: 50, kind: 'end' },
          ],
          [
            { from: 0, to: 1 },
            { from: 1, to: 2, label: '开始游戏' },
            { from: 2, to: 3, label: '进入关卡' },
            { from: 3, to: 4, label: '完成' },
          ],
        ),
      };
    case 'componenttree':
      return {
        id,
        type: 'componenttree',
        position,
        style,
        data: buildDiagram(
          '界面组件树',
          [
            { label: '根组件', x: 50, y: 10, kind: 'start' },
            { label: '顶部栏', x: 20, y: 42, kind: 'service' },
            { label: '画布', x: 50, y: 42, kind: 'service' },
            { label: '侧栏', x: 80, y: 42, kind: 'service' },
            { label: '工具栏', x: 34, y: 78, kind: 'entity' },
            { label: '节点', x: 62, y: 78, kind: 'entity' },
          ],
          [
            { from: 0, to: 1 },
            { from: 0, to: 2 },
            { from: 0, to: 3 },
            { from: 2, to: 4 },
            { from: 2, to: 5 },
          ],
        ),
      };
    case 'formula':
      return {
        id,
        type: 'formula',
        position,
        style,
        data: {
          title: '伤害公式',
          formula: 'damage = attack × (1 − defense / (defense + 100))',
          xLabel: '攻击力',
          yLabel: '伤害',
          values: [12, 18, 25, 33, 42, 52, 63, 75],
        },
      };
    case 'custom':
      return {
        id,
        type: 'custom',
        position,
        style,
        data: {
          title: '自定义模组',
          subtitle: '模组 · 双击编辑',
          tags: ['自定义'],
          accent: '#8f9bb3',
          badge: '模组',
          sections: [
            sheetSection('用途', [
              ['说明', '这个节点要记录什么'],
              ['适用', '角色、系统、关卡……'],
            ]),
            sheetSection('字段', [
              ['字段 1', '值 1'],
              ['字段 2', '值 2'],
            ]),
            sheetSection('规则', [], '双击节点或点「设计」打开编辑器，随意增删分区和字段。'),
          ],
        },
      };
    default: {
      const neverKind: never = kind;
      throw new Error(`未知节点类型：${String(neverKind)}`);
    }
  }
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
