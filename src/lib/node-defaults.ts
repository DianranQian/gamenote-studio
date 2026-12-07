/* ------------------------------------------------------------------ */
/* 节点默认值                                                           */
/*                                                                     */
/* 不依赖 React / 浏览器，桌面应用和 MCP 服务都能直接调用。               */
/* ------------------------------------------------------------------ */

import type {
  AppNode,
  DiagramData,
  DiagramItemKind,
  NodeKind,
  SheetRow,
  SheetSection,
} from '../types';

export type Translate = (text: string) => string;

/** 正文放进 .md 的节点：key 是正文所在的 data 字段。 */
export const MARKDOWN_BODY_KEY: Partial<Record<NodeKind, string>> = {
  text: 'body',
  note: 'text',
  markdown: 'source',
  heading: 'text',
  comment: 'text',
  chapter: 'body',
  script: 'body',
  knowledge: 'body',
  session: 'body',
};

/** 整体数据放进 .json 的结构化节点。媒体和画布节点继续内联。 */
export const JSON_CONTENT_KINDS = new Set<NodeKind>([
  'ui',
  'level2d',
  'level3d',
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
  'terrain',
  'building',
  'checklist',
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

export const NODE_LABELS: Record<NodeKind | 'group' | 'packnode', string> = {
  text: '文本',
  note: '便签',
  heading: '标题文字',
  comment: '评论',
  image: '图片',
  markdown: 'Markdown',
  model3d: '3D 模型',
  level3d: '3D 关卡',
  level2d: '2D 关卡',
  sprite2d: '精灵动画',
  audio: '音频',
  video: '视频',
  canvas: '画布',
  link: '网址链接',
  file: '文件附件',
  checklist: '待办清单',
  deadline: '日期倒计时',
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
  chapter: '章节',
  scene: '场景卡',
  outline: '故事大��',
  foreshadow: '伏笔表',
  shot: '镜头卡',
  storyboard: '分镜板',
  script: '剧本',
  knowledge: '知识卡',
  question: '问题卡',
  glossary: '术语表',
  campaign: '战役卡',
  npc: 'NPC 卡',
  clue: '线索卡',
  branch: '剧情分支',
  session: '团务记录',
  terrain: '场地',
  building: '建筑',
  packnode: '节点包节点',
  group: '分组',
};

export const NOTE_COLORS = ['#f6cf7a', '#a8cfe0', '#c9b6e4', '#b9d9a8', '#efa8a0'];

export const NODE_SIZE: Record<NodeKind, { width: number; height: number }> = {
  text: { width: 340, height: 220 },
  note: { width: 260, height: 200 },
  heading: { width: 460, height: 104 },
  comment: { width: 280, height: 150 },
  image: { width: 300, height: 240 },
  markdown: { width: 360, height: 260 },
  model3d: { width: 400, height: 320 },
  level3d: { width: 440, height: 350 },
  level2d: { width: 400, height: 300 },
  sprite2d: { width: 360, height: 280 },
  audio: { width: 320, height: 170 },
  video: { width: 360, height: 260 },
  canvas: { width: 360, height: 250 },
  link: { width: 320, height: 150 },
  file: { width: 300, height: 150 },
  checklist: { width: 320, height: 300 },
  deadline: { width: 280, height: 160 },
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
  terrain: { width: 460, height: 340 },
  building: { width: 420, height: 300 },
  chapter: { width: 340, height: 220 },
  script: { width: 360, height: 240 },
  knowledge: { width: 340, height: 220 },
  session: { width: 360, height: 240 },
  scene: { width: 390, height: 340 },
  foreshadow: { width: 390, height: 320 },
  shot: { width: 390, height: 340 },
  question: { width: 390, height: 320 },
  glossary: { width: 390, height: 320 },
  campaign: { width: 390, height: 340 },
  npc: { width: 390, height: 340 },
  clue: { width: 390, height: 320 },
  outline: { width: 420, height: 320 },
  storyboard: { width: 420, height: 320 },
  branch: { width: 420, height: 320 },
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
    condition?: string;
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
    ...(item.condition ? { condition: item.condition } : {}),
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

export function createNodeWith(
  kind: NodeKind,
  position: { x: number; y: number },
  t: Translate = (text) => text,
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
        // 正文留空，由编辑器的 placeholder 提示；占位文字不能被当成内容计数或保存。
        data: { title: t('新文本'), body: '' },
      };
    case 'note':
      return {
        id,
        type: 'note',
        position,
        style,
        data: { text: t('写下一个想法、待办或设计决定。'), color: NOTE_COLORS[0] },
      };
    case 'heading':
      return {
        id,
        type: 'heading',
        position,
        style,
        data: { text: t('分区标题'), size: 'l', align: 'left', tone: 'light' },
      };
    case 'comment':
      return {
        id,
        type: 'comment',
        position,
        style,
        data: {
          text: t('这里可以写评论、疑问或修改意见。'),
          author: t('我'),
          createdAt: new Date().toISOString(),
          accent: '#7c9ec4',
        },
      };
    case 'image':
      return {
        id,
        type: 'image',
        position,
        style,
        data: { src: '', alt: t('图片') },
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
            t(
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
        data: { label: t('3D 预览') },
      };
    case 'level3d':
      return {
        id,
        type: 'level3d',
        position,
        style,
        data: { label: t('3D 关卡'), scene: [] },
      };
    case 'level2d':
      return {
        id,
        type: 'level2d',
        position,
        style,
        data: { label: t('2D 关卡') },
      };
    case 'sprite2d':
      return {
        id,
        type: 'sprite2d',
        position,
        style,
        data: {
          label: t('精灵动画'),
          name: t('精灵动画'),
          src: '',
          columns: 4,
          frames: 4,
          frameWidth: 32,
          frameHeight: 32,
          fps: 8,
          loop: true,
          clips: [
            {
              id: 'clip-default',
              name: t('默认动作'),
              row: 0,
              from: 0,
              count: 4,
              fps: 8,
              loop: true,
            },
          ],
          activeClipId: 'clip-default',
        },
      };
    case 'audio':
      return {
        id,
        type: 'audio',
        position,
        style,
        data: { src: '', name: t('音频') },
      };
    case 'video':
      return {
        id,
        type: 'video',
        position,
        style,
        data: { src: '', name: t('视频') },
      };
    case 'canvas':
      return {
        id,
        type: 'canvas',
        position,
        style,
        data: { label: t('子画布'), nodeCount: 0, edgeCount: 0 },
      };
    case 'link':
      return {
        id,
        type: 'link',
        position,
        style,
        data: {
          url: 'https://github.com/DianranQian/gamenote-studio',
          title: t('游戏手记仓库'),
          description: t('本地优先的设计工作台'),
        },
      };
    case 'file':
      return {
        id,
        type: 'file',
        position,
        style,
        data: { name: t('未选择文件') },
      };
    case 'checklist':
      return {
        id,
        type: 'checklist',
        position,
        style,
        data: {
          title: t('待办清单'),
          items: [
            { id: uid('todo'), text: t('拆出第一版范围'), done: false },
            { id: uid('todo'), text: t('整理参考资料'), done: true },
            { id: uid('todo'), text: t('排期与负责人'), done: false },
          ],
        },
      };
    case 'deadline': {
      const target = new Date();
      target.setDate(target.getDate() + 14);
      return {
        id,
        type: 'deadline',
        position,
        style,
        data: {
          title: t('里程碑'),
          date: target.toISOString().slice(0, 10),
        },
      };
    }
    case 'ui':
      return {
        id,
        type: 'ui',
        position,
        style,
        data: {
          title: t('新界面'),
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
    case 'terrain':
      return {
        id,
        type: 'terrain',
        position,
        style,
        data: {
          title: '新手村',
          subtitle: '场地 · 平原',
          tags: ['安全区', '起始区域'],
          accent: '#7d9d62',
          badge: '场地',
          sections: [
            sheetSection('环境', [
              ['氛围', '清晨薄雾'],
              ['危险等级', '低'],
              ['核心资源', '木材、草药'],
            ]),
            sheetSection('关联', [
              ['2D 关卡', 'levels/新手村.glevel.json'],
              ['包含建筑', '铁匠铺、旅店'],
            ]),
          ],
        },
      };
    case 'building':
      return {
        id,
        type: 'building',
        position,
        style,
        data: {
          title: '铁匠铺',
          subtitle: '建筑 · Lv.1',
          tags: ['可升级', '生产'],
          accent: '#c9803a',
          badge: '建筑',
          sections: [
            sheetSection('建造', [
              ['成本', '木材 20 · 石料 10'],
              ['前置', '新手村开放'],
            ]),
            sheetSection('功能', [
              ['产出', '武器、护甲'],
              ['驻守', '铁匠 1'],
            ]),
          ],
        },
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
          expression: 'x * (1 - x / 100)',
          xLabel: '攻击力',
          yLabel: '伤害',
          xMin: 0,
          xMax: 100,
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
    case 'outline':
      return {
        id,
        type: 'outline',
        position,
        style,
        data: buildDiagram(
          '故事大纲',
          [
            { label: '开端', x: 10, y: 24, kind: 'start' },
            { label: '发展', x: 34, y: 50 },
            { label: '高潮', x: 58, y: 76, kind: 'decision' },
            { label: '结局', x: 88, y: 50, kind: 'end' },
          ],
          [
            { from: 0, to: 1, label: '建立目标' },
            { from: 1, to: 2, label: '冲突升级' },
            { from: 2, to: 3, label: '代价与选择' },
          ],
        ),
      };
    case 'chapter':
      return {
        id,
        type: 'chapter',
        position,
        style,
        data: { title: t('新章节'), body: '' },
      };
    case 'script':
      return {
        id,
        type: 'script',
        position,
        style,
        data: { title: t('新剧本'), body: '' },
      };
    case 'knowledge':
      return {
        id,
        type: 'knowledge',
        position,
        style,
        data: { title: t('新知识卡'), body: '' },
      };
    case 'session':
      return {
        id,
        type: 'session',
        position,
        style,
        data: { title: t('新团务记录'), body: '' },
      };
    case 'scene':
      return {
        id,
        type: 'scene',
        position,
        style,
        data: {
          title: '雨夜的码头',
          subtitle: '场景 · 第二章',
          tags: ['主角视角', '夜'],
          accent: '#7fa9b8',
          cast: [],
          sections: [
            sheetSection('场景信息', [
              ['视角', '林岚'],
              ['时间', '雨夜 · 23:10'],
              ['地点', '旧码头'],
            ]),
            sheetSection('戏剧结构', [
              ['目标', '找到失踪的货单'],
              ['冲突', '守夜人不肯放行'],
              ['结果', '暂时退让，记下仓库编号'],
            ]),
            sheetSection('细节', [], '气味、声音、光线都可以先记在这里。'),
          ],
        },
      };
    case 'foreshadow':
      return {
        id,
        type: 'foreshadow',
        position,
        style,
        data: {
          title: '断线的红围巾',
          subtitle: '第二章 · 码头 → 第七章 · 灯塔',
          tags: ['主线'],
          accent: '#c98f9e',
          foreshadowStatus: 'planted',
          sections: [
            sheetSection(
              '备注',
              [],
              '回收时要让读者想起来，而不是重新解释一遍。',
            ),
          ],
        },
      };
    case 'shot':
      return {
        id,
        type: 'shot',
        position,
        style,
        data: {
          title: '镜头 01',
          subtitle: '开场 · 全景',
          tags: ['实拍', '日'],
          accent: '#e2a94a',
          shotSize: '全景',
          cameraMove: '推',
          shotSeconds: 4,
          sections: [
            sheetSection('声音', [
              ['台词', '（无）'],
              ['音效', '海浪、远处汽笛'],
              ['BGM', '低频铺底'],
            ]),
            sheetSection('备注', [], '先给环境，再切到人物特写。'),
          ],
        },
      };
    case 'storyboard':
      return {
        id,
        type: 'storyboard',
        position,
        style,
        data: {
          title: '分镜板 · 开场',
          frames: [
            {
              id: `frame-${crypto.randomUUID()}`,
              title: '镜头 01 · 全景',
              shotSize: '全景',
              cameraMove: '推',
              seconds: 4,
              dialogue: '（无）',
              sound: '海浪、远处汽笛',
            },
            {
              id: `frame-${crypto.randomUUID()}`,
              title: '镜头 02 · 中景',
              shotSize: '中景',
              cameraMove: '固定',
              seconds: 3,
              dialogue: '“你终于来了。”',
              sound: '雨声',
            },
            {
              id: `frame-${crypto.randomUUID()}`,
              title: '镜头 03 · 特写',
              shotSize: '特写',
              cameraMove: '摇',
              seconds: 2.5,
              dialogue: '（无）',
              sound: '心跳',
            },
          ],
        },
      };
    case 'question':
      return {
        id,
        type: 'question',
        position,
        style,
        data: {
          title: '为什么节点要按模块分组？',
          subtitle: '问题卡 · 待复习',
          tags: ['架构'],
          accent: '#8b7cc4',
          question: '为什么节点要按模块分组？',
          answer:
            '节点库只展示用得到的领域；关掉模块不会影响画布上已有的节点和数据。',
          mastery: 'new',
          sections: [
            sheetSection('来源', [
              ['出处', 'src/lib/domain-modules.ts'],
              ['相关', '领域模块 · 节点库'],
            ]),
          ],
        },
      };
    case 'glossary':
      return {
        id,
        type: 'glossary',
        position,
        style,
        data: {
          title: '术语表',
          terms: [
            {
              id: `term-${crypto.randomUUID()}`,
              term: '领域模块',
              abbr: 'MOD',
              definition: '决定节点库展示哪些领域的开关；关闭不影响画布数据。',
              banned: '不要写成「模块包」',
            },
            {
              id: `term-${crypto.randomUUID()}`,
              term: '内容文件',
              abbr: '',
              definition: 'nodes/ 下按标题命名的 .md / .json，画布只保留引用。',
              banned: '不要和「画布文件」混用',
            },
            {
              id: `term-${crypto.randomUUID()}`,
              term: '画布文件',
              abbr: '',
              definition: 'canvas.gnote.json 及 canvases/ 下的 *.gnote.json。',
              banned: '',
            },
          ],
        },
      };
    case 'campaign':
      return {
        id,
        type: 'campaign',
        position,
        style,
        data: {
          title: '沉默的灯塔',
          subtitle: '战役 · 海港悬疑',
          tags: ['悬疑', '3 名玩家'],
          accent: '#7d9d62',
          playerCount: '3–5 人',
          levelRange: 'Lv.3–5',
          campaignDuration: '4 次团 · 每次 4 小时',
          goal: '查清灯塔停摆的真相，把失踪的货单带回镇上。',
          villain: '真正的走私头目：镇议员本人。',
          houseRules: '线索卡可以互换；在灯塔里长休需要额外代价。',
          acts: [
            { id: `act-${crypto.randomUUID()}`, title: '序章 · 码头', status: 'done' },
            {
              id: `act-${crypto.randomUUID()}`,
              title: '第一章 · 灯塔',
              status: 'active',
              note: '守夜人隐瞒了货单的去向',
            },
            {
              id: `act-${crypto.randomUUID()}`,
              title: '终局 · 仓库',
              status: 'todo',
            },
          ],
          sections: [
            sheetSection('主持笔记', [], '守夜人知道得比他说得多；议员会先发制人。'),
          ],
        },
      };
    case 'npc':
      return {
        id,
        type: 'npc',
        position,
        style,
        data: {
          title: '守夜人 · 老周',
          subtitle: 'NPC · 中立',
          tags: ['码头', '知情者'],
          accent: '#7fa9b8',
          sections: [
            sheetSection('身份', [
              ['外貌', '旧雨衣，左手有烧伤'],
              ['职业', '灯塔守夜人'],
              ['语气', '话少，先反问再回答'],
            ]),
            sheetSection('核心动机', [
              ['他想要', '保住灯塔的差事，���让人查旧账'],
              ['为什么', '妻女的医药费靠这份工'],
            ]),
            sheetSection('隐藏秘密', [
              ['不为人知', '仓库里藏着失踪的货单'],
              ['触发条件', '玩家出示红围巾'],
            ]),
            sheetSection('关系', [
              ['与玩家', '互相试探'],
              ['关键卡', '红围巾'],
            ]),
          ],
        },
      };
    case 'clue':
      return {
        id,
        type: 'clue',
        position,
        style,
        data: {
          title: '仓库编号 7-B',
          subtitle: '线索 · 已发现',
          tags: ['主线'],
          accent: '#e2a94a',
          clueStatus: 'found',
          clueSource: '说服守夜人，或跟踪他',
          clueContent: '货单被换成了编号 7-B 的仓库钥匙。',
          clueTargets: [],
          sections: [
            sheetSection(
              '玩家推测',
              [['目前', '有人在替走私者打掩护']],
              '等玩家自己说出来再补充，不要提前解释。',
            ),
          ],
        },
      };
    case 'branch':
      return {
        id,
        type: 'branch',
        position,
        style,
        data: buildDiagram(
          '剧情分支 · 灯塔',
          [
            { label: '玩家抵达', x: 8, y: 50, kind: 'start' },
            {
              label: '相信守夜人',
              x: 32,
              y: 26,
              kind: 'decision',
              condition: '守夜人信任 ≥ 3',
            },
            {
              label: '强行搜查',
              x: 32,
              y: 74,
              kind: 'decision',
              condition: '持有仓库钥匙',
            },
            { label: '灯塔真相', x: 60, y: 26, kind: 'default' },
            { label: '对峙', x: 60, y: 74, kind: 'default' },
            { label: '结局', x: 88, y: 50, kind: 'end' },
          ],
          [
            { from: 0, to: 1 },
            { from: 0, to: 2 },
            { from: 1, to: 3, label: '他松口了' },
            { from: 2, to: 4, label: '惊动守卫' },
            { from: 3, to: 5 },
            { from: 4, to: 5, label: '受伤' },
          ],
        ),
      };
    default: {
      const neverKind: never = kind;
      throw new Error(`未知节点类型：${String(neverKind)}`);
    }
  }
}
