import { Plus, Trash2 } from 'lucide-react';
import type {
  DiagramData,
  DiagramItemKind,
  DialogueData,
  FlowData,
  FlowStep,
  MapRegion,
  MapRegionKind,
  SheetData,
  SheetRow,
  SheetSection,
  StoryboardFrame,
  GlossaryTerm,
  SkillItem,
  SkillTreeData,
  TimelineData,
  TimelinePhase,
  WorldMapData,
} from './types';
import { translate as t } from './lib/i18n';
import { CustomTemplateBar } from './CustomTemplateBar';
import {
  StructuredField,
  StructuredFieldsRow,
  type StructuredData,
  type StructuredError,
  type StructuredSpec,
} from './structured-shared';
import { MASTERY_LEVELS } from './lib/mastery';
import { SERIES_COLORS } from './lib/design-tokens';
import { CAMERA_MOVES, SHOT_SIZES } from './lib/shot';
import { createFrame, readFrames, totalSeconds } from './lib/storyboard';
import { createTerm, readTerms } from './lib/glossary';
import { CLUE_STATUS } from './lib/clue';

const FLOW_KINDS: { id: FlowStep['kind']; label: string }[] = [
  { id: 'start', label: '开始' },
  { id: 'step', label: '步骤' },
  { id: 'decision', label: '判断' },
  { id: 'end', label: '结束' },
];

const REGION_KINDS: { id: MapRegionKind; label: string }[] = [
  { id: 'city', label: '城镇' },
  { id: 'field', label: '区域' },
  { id: 'dungeon', label: '副本' },
  { id: 'poi', label: '地点' },
];

const DIAGRAM_KINDS: { id: DiagramItemKind; label: string }[] = [
  { id: 'default', label: '普通' },
  { id: 'start', label: '起点' },
  { id: 'end', label: '终点' },
  { id: 'decision', label: '判断' },
  { id: 'merge', label: '汇合' },
  { id: 'entity', label: '实体' },
  { id: 'service', label: '服务' },
  { id: 'screen', label: '页面' },
  { id: 'state', label: '状态' },
];

function titleField(
  data: StructuredData,
  update: (patch: StructuredData) => void,
) {
  return (
    <StructuredField label={t('标题')}>
      <input
        data-field="title"
        value={String(data.title ?? '')}
        onChange={(event) => update({ title: event.target.value })}
      />
    </StructuredField>
  );
}

function kindLabel<T extends string>(
  list: { id: T; label: string }[],
  kind: T,
): string {
  const item = list.find((entry) => entry.id === kind);
  return item ? t(item.label) : kind;
}

function addExtrasRow(
  label: string,
  count: number,
  action: () => void,
) {
  return (
    <div className="structured-extras-head">
      <span>
        {label} · {count}
      </span>
      <button type="button" onClick={action}>
        <Plus size={12} /> {t('添加')}
      </button>
    </div>
  );
}

function flowSpec(data: StructuredData): StructuredSpec {
  const flow = data as unknown as FlowData;
  const steps = flow.steps ?? [];
  return {
    title: t('流程图编辑器'),
    subtitle: t('任务、事件与判断分支'),
    typeClass: 'type-game',
    topFields: titleField,
    items: steps,
    itemsKey: 'steps',
    itemLabel: (item) => (item as FlowStep).label || t('未命名步骤'),
    itemMeta: (item) => kindLabel(FLOW_KINDS, (item as FlowStep).kind),
    itemSearch: (item) => {
      const step = item as FlowStep;
      return `${step.label} ${step.kind}`;
    },
    addLabel: t('添加步骤'),
    emptyLabel: t('还没有步骤'),
    createItem: () => ({
      id: `flow-${crypto.randomUUID()}`,
      label: t('新步骤'),
      kind: 'step',
    }),
    renderFields: (item, update) => {
      const step = item as FlowStep;
      return (
        <>
          <StructuredField label={t('步骤名称')}>
            <input
              data-field="label"
              value={step.label}
              placeholder={t('步骤名称')}
              onChange={(event) => update({ label: event.target.value })}
            />
          </StructuredField>
          <StructuredField label={t('类型')}>
            <select
              value={step.kind}
              onChange={(event) => update({ kind: event.target.value })}
            >
              {FLOW_KINDS.map((kind) => (
                <option key={kind.id} value={kind.id}>
                  {t(kind.label)}
                </option>
              ))}
            </select>
          </StructuredField>
          <p className="structured-hint">
            {t(
              '开始 / 判断 / 结束会改变画布上的形状；在画布上拖动节点、从边缘圆点拉线，判断节点会自动分配「是 / 否」。',
            )}
          </p>
        </>
      );
    },
    validate: () => {
      return steps
        .filter((step) => !step.label.trim())
        .map<StructuredError>((step) => ({
          itemId: step.id,
          field: 'label',
          message: t('步骤名称不能为空'),
        }));
    },
  };
}

function dialogueSpec(data: StructuredData): StructuredSpec {
  const dialogue = data as unknown as DialogueData;
  const lines = dialogue.lines ?? [];
  return {
    title: t('对话剧情编辑器'),
    subtitle: t('NPC 台词、玩家选项与剧情节奏'),
    typeClass: 'type-game',
    topFields: titleField,
    items: lines,
    itemsKey: 'lines',
    itemLabel: (item) =>
      (item as DialogueData['lines'][number]).speaker || t('旁白'),
    itemMeta: (item) => {
      const line = item as DialogueData['lines'][number];
      const text = line.text.trim();
      return text.length > 18 ? `${text.slice(0, 18)}…` : text || t('空台词');
    },
    itemSearch: (item) => {
      const line = item as DialogueData['lines'][number];
      return `${line.speaker} ${line.text}`;
    },
    addLabel: t('添加台词'),
    emptyLabel: t('还没有台词'),
    createItem: () => ({
      id: `line-${crypto.randomUUID()}`,
      speaker: t('旁白'),
      text: t('新的台词……'),
    }),
    renderFields: (item, update) => {
      const line = item as DialogueData['lines'][number];
      return (
        <>
          <StructuredField label={t('说话人')}>
            <input
              data-field="speaker"
              value={line.speaker}
              placeholder={t('说话人')}
              onChange={(event) => update({ speaker: event.target.value })}
            />
          </StructuredField>
          <StructuredField label={t('台词内容')}>
            <textarea
              data-field="text"
              rows={5}
              value={line.text}
              placeholder={t('台词内容')}
              onChange={(event) => update({ text: event.target.value })}
            />
          </StructuredField>
        </>
      );
    },
    renderExtras: (value, update) => {
      const current = value as unknown as DialogueData;
      return (
        <div className="structured-extras">
          {addExtrasRow(t('玩家选项'), (current.choices ?? []).length, () =>
            update({
              choices: [...(current.choices ?? []), t('新选项')],
            }),
          )}
          <div className="structured-extras-list">
            {(current.choices ?? []).map((choice, index) => (
              <div className="structured-extras-row" key={`${choice}-${index}`}>
                <input
                  value={choice}
                  placeholder={t('选项文本')}
                  onChange={(event) => {
                    const choices = [...(current.choices ?? [])];
                    choices[index] = event.target.value;
                    update({ choices });
                  }}
                />
                <button
                  type="button"
                  className="structured-icon-button danger"
                  title={t('删除选项')}
                  onClick={() =>
                    update({
                      choices: (current.choices ?? []).filter(
                        (_, itemIndex) => itemIndex !== index,
                      ),
                    })
                  }
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      );
    },
    validate: () => {
      return lines
        .filter((line) => !line.text.trim())
        .map<StructuredError>((line) => ({
          itemId: line.id,
          field: 'text',
          message: t('台词不能为空'),
        }));
    },
  };
}

function skillSpec(data: StructuredData): StructuredSpec {
  const tree = data as unknown as SkillTreeData;
  const skills = tree.skills ?? [];
  return {
    title: t('技能树编辑器'),
    subtitle: t('解锁层级、前置关系与消耗'),
    typeClass: 'type-game',
    topFields: titleField,
    items: skills,
    itemsKey: 'skills',
    itemLabel: (item) => (item as SkillItem).name || t('未命名技能'),
    itemMeta: (item) => {
      const skill = item as SkillItem;
      return `${t('层级 {n}', { n: skill.tier })} · ${skill.cost}`;
    },
    itemSearch: (item) => {
      const skill = item as SkillItem;
      return `${skill.name} ${skill.cost} ${skill.note ?? ''}`;
    },
    addLabel: t('添加技能'),
    emptyLabel: t('还没有技能'),
    createItem: () => ({
      id: `skill-${crypto.randomUUID()}`,
      name: t('新技能'),
      tier: 1,
      cost: t('1 点'),
    }),
    renderFields: (item, update) => {
      const skill = item as SkillItem;
      return (
        <>
          <StructuredField label={t('技能名')}>
            <input
              data-field="name"
              value={skill.name}
              placeholder={t('技能名')}
              onChange={(event) => update({ name: event.target.value })}
            />
          </StructuredField>
          <StructuredFieldsRow>
            <StructuredField label={t('层级')} hint={t('层级，从 0 开始')}>
              <input
                data-field="tier"
                className="number"
                type="number"
                min={0}
                value={skill.tier}
                onChange={(event) =>
                  update({ tier: Number(event.target.value) || 0 })
                }
              />
            </StructuredField>
            <StructuredField label={t('消耗')}>
              <input
                value={skill.cost}
                placeholder={t('消耗')}
                onChange={(event) => update({ cost: event.target.value })}
              />
            </StructuredField>
          </StructuredFieldsRow>
          {(skill.requires?.length ?? 0) > 0 && (
            <StructuredField label={t('前置技能')}>
              <div className="structured-requires">
                {(skill.requires ?? []).map((id) => {
                  const from = skills.find((item) => item.id === id);
                  if (!from) return null;
                  return (
                    <button
                      key={id}
                      type="button"
                      className="structured-require-chip"
                      title={t('移除这条前置关系')}
                      onClick={() =>
                        update({
                          requires: (skill.requires ?? []).filter(
                            (item) => item !== id,
                          ),
                        })
                      }
                    >
                      {from.name || t('未命名技能')} ×
                    </button>
                  );
                })}
              </div>
            </StructuredField>
          )}
          <StructuredField label={t('备注')}>
            <textarea
              rows={3}
              value={skill.note ?? ''}
              placeholder={t('前置条件、效果或设计备注')}
              onChange={(event) => update({ note: event.target.value })}
            />
          </StructuredField>
          <p className="structured-hint">
            {t('层级数字决定列位置，同一层的技能会并排显示。')}
          </p>
        </>
      );
    },
    validate: () => {
      return skills.flatMap<StructuredError>((skill) => {
        if (!skill.name.trim()) {
          return [
            {
              itemId: skill.id,
              field: 'name',
              message: t('技能名不能为空'),
            },
          ];
        }
        if (skill.tier < 0 || skill.tier > 12) {
          return [
            {
              itemId: skill.id,
              field: 'tier',
              message: t('层级需要在 0–12 之间'),
            },
          ];
        }
        return [];
      });
    },
  };
}

function mapSpec(data: StructuredData): StructuredSpec {
  const map = data as unknown as WorldMapData;
  const regions = map.regions ?? [];
  return {
    title: t('世界地图编辑器'),
    subtitle: t('区域、城镇、副本与地点标记'),
    typeClass: 'type-game',
    topFields: titleField,
    items: regions,
    itemsKey: 'regions',
    itemLabel: (item) => (item as MapRegion).name || t('未命名地点'),
    itemMeta: (item) => {
      const region = item as MapRegion;
      return `${kindLabel(REGION_KINDS, region.kind)} · ${region.x}, ${region.y}%`;
    },
    itemSearch: (item) => {
      const region = item as MapRegion;
      return `${region.name} ${region.kind}`;
    },
    addLabel: t('添加地点'),
    emptyLabel: t('还没有地点'),
    createItem: () => ({
      id: `region-${crypto.randomUUID()}`,
      name: t('新地点'),
      kind: 'poi',
      x: 50,
      y: 50,
    }),
    renderFields: (item, update) => {
      const region = item as MapRegion;
      return (
        <>
          <StructuredField label={t('地点名')}>
            <input
              data-field="name"
              value={region.name}
              placeholder={t('地点名')}
              onChange={(event) => update({ name: event.target.value })}
            />
          </StructuredField>
          <StructuredField label={t('类型')}>
            <select
              value={region.kind}
              onChange={(event) => update({ kind: event.target.value })}
            >
              {REGION_KINDS.map((kind) => (
                <option key={kind.id} value={kind.id}>
                  {t(kind.label)}
                </option>
              ))}
            </select>
          </StructuredField>
          <StructuredFieldsRow>
            <StructuredField label={t('横向位置 %')}>
              <input
                data-field="x"
                className="number"
                type="number"
                min={0}
                max={100}
                value={region.x}
                onChange={(event) =>
                  update({ x: Number(event.target.value) || 0 })
                }
              />
            </StructuredField>
            <StructuredField label={t('纵向位置 %')}>
              <input
                data-field="y"
                className="number"
                type="number"
                min={0}
                max={100}
                value={region.y}
                onChange={(event) =>
                  update({ y: Number(event.target.value) || 0 })
                }
              />
            </StructuredField>
          </StructuredFieldsRow>
          <p className="structured-hint">
            {t('横向 / 纵向位置是 0–100 的百分比，决定地图上的落点。')}
          </p>
        </>
      );
    },
    validate: () => {
      return regions.flatMap<StructuredError>((region) => {
        if (!region.name.trim()) {
          return [
            {
              itemId: region.id,
              field: 'name',
              message: t('地点名不能为空'),
            },
          ];
        }
        const errors: StructuredError[] = [];
        if (region.x < 0 || region.x > 100) {
          errors.push({
            itemId: region.id,
            field: 'x',
            message: t('横向位置需要在 0–100 之间'),
          });
        }
        if (region.y < 0 || region.y > 100) {
          errors.push({
            itemId: region.id,
            field: 'y',
            message: t('纵向位置需要在 0–100 之间'),
          });
        }
        return errors;
      });
    },
  };
}

function timelineSpec(data: StructuredData): StructuredSpec {
  const timeline = data as unknown as TimelineData;
  const phases = timeline.phases ?? [];
  return {
    title: t('时间线编辑器'),
    subtitle: t('阶段、里程碑与完成进度'),
    typeClass: 'type-game',
    topFields: (value, update) => (
      <StructuredFieldsRow>
        {titleField(value, update)}
        <StructuredField label={t('时间单位')}>
          <input
            value={String(value.unit ?? '')}
            onChange={(event) => update({ unit: event.target.value })}
          />
        </StructuredField>
      </StructuredFieldsRow>
    ),
    items: phases,
    itemsKey: 'phases',
    itemLabel: (item) => (item as TimelinePhase).name || t('未命名阶段'),
    itemMeta: (item) => {
      const phase = item as TimelinePhase;
      return `${phase.start} – ${phase.end} · ${phase.progress}%`;
    },
    itemSearch: (item) => (item as TimelinePhase).name,
    addLabel: t('添加阶段'),
    emptyLabel: t('还没有阶段'),
    createItem: () => ({
      id: `phase-${crypto.randomUUID()}`,
      name: t('新阶段'),
      start: 0,
      end: 4,
      progress: 0,
    }),
    renderFields: (item, update) => {
      const phase = item as TimelinePhase;
      return (
        <>
          <StructuredField label={t('阶段名')}>
            <input
              data-field="name"
              value={phase.name}
              placeholder={t('阶段名')}
              onChange={(event) => update({ name: event.target.value })}
            />
          </StructuredField>
          <StructuredFieldsRow>
            <StructuredField label={t('开始')}>
              <input
                data-field="start"
                className="number"
                type="number"
                min={0}
                value={phase.start}
                onChange={(event) =>
                  update({ start: Number(event.target.value) || 0 })
                }
              />
            </StructuredField>
            <StructuredField label={t('结束')}>
              <input
                data-field="end"
                className="number"
                type="number"
                min={0}
                value={phase.end}
                onChange={(event) =>
                  update({ end: Number(event.target.value) || 0 })
                }
              />
            </StructuredField>
            <StructuredField label={t('进度 %')}>
              <input
                data-field="progress"
                className="number"
                type="number"
                min={0}
                max={100}
                value={phase.progress}
                onChange={(event) =>
                  update({
                    progress: Math.min(
                      100,
                      Math.max(0, Number(event.target.value) || 0),
                    ),
                  })
                }
              />
            </StructuredField>
          </StructuredFieldsRow>
          <p className="structured-hint">
            {t('数字依次是开始、结束、进度百分比。条形长度按最大值自动换算。')}
          </p>
        </>
      );
    },
    validate: () => {
      return phases.flatMap<StructuredError>((phase) => {
        if (!phase.name.trim()) {
          return [
            {
              itemId: phase.id,
              field: 'name',
              message: t('阶段名不能为空'),
            },
          ];
        }
        if (phase.end < phase.start) {
          return [
            {
              itemId: phase.id,
              field: 'end',
              message: t('结束不能早于开始'),
            },
          ];
        }
        if (phase.progress < 0 || phase.progress > 100) {
          return [
            {
              itemId: phase.id,
              field: 'progress',
              message: t('进度需要在 0–100 之间'),
            },
          ];
        }
        return [];
      });
    },
  };
}

const SHEET_ACCENTS = ['#cf755e', '#e2a94a', '#7d9d62', '#7fa9b8', '#a27f9b'];

const SHEET_META: Record<string, { title: string; subtitle: string }> = {
  character: { title: '角色卡编辑器', subtitle: '身份、属性、能力与关系' },
  quest: { title: '任务编辑器', subtitle: '目标、奖励、前置与状态' },
  item: { title: '物品编辑器', subtitle: '稀有度、数值与合成材料' },
  userstory: {
    title: '用户故事编辑器',
    subtitle: '角色、目标、价值与验收条件',
  },
  api: { title: 'API 编辑器', subtitle: '方法、路径、请求与响应' },
  testcase: {
    title: '测试用例编辑器',
    subtitle: '步骤、预期结果、环境与优先级',
  },
  custom: { title: '自定义模组编辑器', subtitle: '自定义字段、分区与颜色' },
  terrain: { title: '场地编辑器', subtitle: '环境、危险度、资源与关联关卡' },
  building: { title: '建筑编辑器', subtitle: '建造成本、功能产出、驻守与前置' },
  scene: { title: '场景编辑器', subtitle: '视角、时间、地点与戏剧结构' },
  foreshadow: { title: '伏笔编辑器', subtitle: '埋设、线索、回收与状态' },
  shot: { title: '镜头编辑器', subtitle: '景别、机位、时长与声音' },
  question: { title: '问题卡编辑器', subtitle: '问题、答案、来源与掌握程度' },
  glossary: { title: '术语表编辑器', subtitle: '名词、缩写与团队约定' },
  campaign: { title: '战役编辑器', subtitle: '世界观、规则、玩家与进度' },
  npc: { title: 'NPC 编辑器', subtitle: '身份、动机、秘密与关系' },
  clue: { title: '线索编辑器', subtitle: '内容、获取方式、指向与状态' },
};

type SpecContext = {
  related?: { id: string; type?: string; label: string }[];
  onOpenRelated?: (id: string) => void;
};

function sheetSpec(
  nodeType: string,
  data: StructuredData,
  context?: SpecContext,
): StructuredSpec {
  const sheet = data as unknown as SheetData;
  const sections = sheet.sections ?? [];
  const meta = SHEET_META[nodeType] ?? SHEET_META.custom;
  const splitTags = (value: string) =>
    value
      .split(/[,，、]/)
      .map((tag) => tag.trim())
      .filter(Boolean);

  return {
    title: t(meta.title),
    subtitle: t(meta.subtitle),
    typeClass: 'type-game',
    topFields: (value, update) => {
      const current = value as unknown as SheetData;
      // 线索卡先问清「怎么拿到、看到了什么、指向谁」。
      if (nodeType === 'clue') {
        const targets = current.clueTargets ?? [];
        const status = current.clueStatus ?? 'found';
        const candidates = (context?.related ?? []).filter(
          (entry) => !targets.includes(entry.id),
        );
        const targetLabel = (id: string) =>
          context?.related?.find((entry) => entry.id === id)?.label ??
          t('已关联');
        return (
          <>
            {titleField(value, update)}
            <StructuredField label={t('获取方式')}>
              <input
                data-field="clueSource"
                value={current.clueSource ?? ''}
                placeholder={t('搜刮、对话、解谜……')}
                onChange={(event) => update({ clueSource: event.target.value })}
              />
            </StructuredField>
            <StructuredField label={t('线索内容')}>
              <textarea
                data-field="clueContent"
                rows={3}
                value={current.clueContent ?? ''}
                placeholder={t('看到了什么、写了什么')}
                onChange={(event) => update({ clueContent: event.target.value })}
              />
            </StructuredField>
            <div className="structured-field">
              <span>{t('状态')}</span>
              <div className="clue-status-row">
                {CLUE_STATUS.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    className={`clue-status-chip is-${entry.id} ${
                      status === entry.id ? 'active' : ''
                    }`}
                    aria-pressed={status === entry.id}
                    onClick={() => update({ clueStatus: entry.id })}
                  >
                    {t(entry.label)}
                  </button>
                ))}
              </div>
            </div>
            <StructuredField label={t('指向目标')}>
              <div className="clue-target-editor">
                {targets.map((id) => (
                  <span className="clue-target-chip" key={id}>
                    {targetLabel(id)}
                    <button
                      type="button"
                      title={t('取消关联')}
                      onClick={() =>
                        update({
                          clueTargets: targets.filter((entry) => entry !== id),
                        })
                      }
                    >
                      ×
                    </button>
                  </span>
                ))}
                <select
                  data-field="clueTargets"
                  value=""
                  onChange={(event) => {
                    if (!event.target.value) return;
                    update({
                      clueTargets: [...targets, event.target.value],
                    });
                  }}
                >
                  <option value="">{t('关联节点…')}</option>
                  {candidates.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              </div>
            </StructuredField>
          </>
        );
      }
      // 问答卡把最高频的两件事放在最上面：问题、答案，以及掌握程度。
      // 标签、主色这类低频操作不在这里出现，减少右侧的噪音。
      // 战役卡先问清「谁、多久、要干什么、谁挡路」。
      if (nodeType === 'campaign') {
        return (
          <>
            {titleField(value, update)}
            <StructuredFieldsRow>
              <StructuredField label={t('玩家人数')}>
                <input
                  data-field="playerCount"
                  value={current.playerCount ?? ''}
                  placeholder={t('例如：3–5 人')}
                  onChange={(event) =>
                    update({ playerCount: event.target.value })
                  }
                />
              </StructuredField>
              <StructuredField label={t('推荐等级')}>
                <input
                  data-field="levelRange"
                  value={current.levelRange ?? ''}
                  placeholder={t('例如：Lv.3–5')}
                  onChange={(event) =>
                    update({ levelRange: event.target.value })
                  }
                />
              </StructuredField>
            </StructuredFieldsRow>
            <StructuredField label={t('预计时长')}>
              <input
                data-field="campaignDuration"
                value={current.campaignDuration ?? ''}
                placeholder={t('例如：4 次团 · 每次 4 小时')}
                onChange={(event) =>
                  update({ campaignDuration: event.target.value })
                }
              />
            </StructuredField>
            <StructuredField label={t('核心目标')}>
              <textarea
                data-field="goal"
                rows={2}
                value={current.goal ?? ''}
                onChange={(event) => update({ goal: event.target.value })}
              />
            </StructuredField>
            <StructuredField label={t('主要反派')}>
              <input
                data-field="villain"
                value={current.villain ?? ''}
                onChange={(event) => update({ villain: event.target.value })}
              />
            </StructuredField>
            <StructuredField label={t('特殊规则 / 房规')}>
              <textarea
                data-field="houseRules"
                rows={3}
                value={current.houseRules ?? ''}
                onChange={(event) => update({ houseRules: event.target.value })}
              />
            </StructuredField>
          </>
        );
      }
      // 镜头卡把影视语言放在最上面：景别、机位 / 运动、时长。
      if (nodeType === 'shot') {
        return (
          <>
            {titleField(value, update)}
            <StructuredFieldsRow>
              <StructuredField label={t('景别')}>
                <select
                  data-field="shotSize"
                  value={current.shotSize ?? ''}
                  onChange={(event) =>
                    update({ shotSize: event.target.value })
                  }
                >
                  <option value="">{t('未设置')}</option>
                  {SHOT_SIZES.map((size) => (
                    <option key={size} value={size}>
                      {t(size)}
                    </option>
                  ))}
                </select>
              </StructuredField>
              <StructuredField label={t('机位 / 运动')}>
                <select
                  data-field="cameraMove"
                  value={current.cameraMove ?? ''}
                  onChange={(event) =>
                    update({ cameraMove: event.target.value })
                  }
                >
                  <option value="">{t('未设置')}</option>
                  {CAMERA_MOVES.map((move) => (
                    <option key={move} value={move}>
                      {t(move)}
                    </option>
                  ))}
                </select>
              </StructuredField>
            </StructuredFieldsRow>
            <StructuredField label={t('预计时长（秒）')}>
              <input
                data-field="shotSeconds"
                className="number"
                type="number"
                min={0}
                step={0.5}
                value={current.shotSeconds ?? 0}
                onChange={(event) =>
                  update({ shotSeconds: Number(event.target.value) || 0 })
                }
              />
            </StructuredField>
          </>
        );
      }
      if (nodeType === 'question') {
        return (
          <>
            {titleField(value, update)}
            <StructuredField label={t('问题（正面）')}>
              <textarea
                data-field="question"
                rows={3}
                value={current.question ?? ''}
                placeholder={t('学习者看到的那一面')}
                onChange={(event) =>
                  update({ question: event.target.value })
                }
              />
            </StructuredField>
            <StructuredField label={t('答案 / 解析（背面）')}>
              <textarea
                data-field="answer"
                rows={5}
                value={current.answer ?? ''}
                placeholder={t('翻转后看到的内容')}
                onChange={(event) => update({ answer: event.target.value })}
              />
            </StructuredField>
            <div className="structured-field">
              <span>{t('掌握程度')}</span>
              <div className="question-mastery-editor">
                {MASTERY_LEVELS.map((level) => (
                  <button
                    key={level.id}
                    type="button"
                    className={`question-mastery-chip is-${level.id} ${
                      (current.mastery ?? 'new') === level.id ? 'active' : ''
                    }`}
                    onClick={() => update({ mastery: level.id })}
                  >
                    {t(level.label)}
                  </button>
                ))}
              </div>
            </div>
          </>
        );
      }
      return (
        <>
          {titleField(value, update)}
          {nodeType === 'custom' && (
            <StructuredField label={t('节点类型名称')}>
              <input
                value={current.badge ?? t('模组')}
                placeholder={t('例如：Boss 卡、系统说明、事件表')}
                onChange={(event) => update({ badge: event.target.value })}
              />
            </StructuredField>
          )}
          {nodeType === 'custom' && (
            <CustomTemplateBar
              sections={current.sections ?? []}
              accent={current.accent}
              onApply={(template) =>
                update({
                  sections: template.sections,
                  ...(template.accent ? { accent: template.accent } : {}),
                })
              }
            />
          )}
          <StructuredField label={t('副标题')}>
            <input
              value={current.subtitle}
              placeholder={t('例如：角色 · Lv.1 / GET /api/levels')}
              onChange={(event) => update({ subtitle: event.target.value })}
            />
          </StructuredField>
          <StructuredField label={t('标签（用逗号分隔）')}>
            <input
              value={current.tags.join('、')}
              placeholder={t('近战、可操作、P1')}
              onChange={(event) =>
                update({ tags: splitTags(event.target.value) })
              }
            />
          </StructuredField>
          <div className="structured-field">
            <span>{t('主色')}</span>
            <div className="swatches">
              {SHEET_ACCENTS.map((color) => (
                <button
                  type="button"
                  key={color}
                  className={`swatch ${
                    current.accent === color ? 'active' : ''
                  }`}
                  style={{ background: color }}
                  onClick={() => update({ accent: color })}
                  title={color}
                  aria-label={color}
                />
              ))}
            </div>
          </div>
        </>
      );
    },
    items: sections,
    itemsKey: 'sections',
    itemLabel: (item) => (item as SheetSection).label || t('未命名分区'),
    itemMeta: (item) => {
      const section = item as SheetSection;
      return `${(section.rows ?? []).length} ${t('个字段')}`;
    },
    itemSearch: (item) => {
      const section = item as SheetSection;
      return [
        section.label,
        section.body ?? '',
        ...(section.rows ?? []).map((row) => `${row.label} ${row.value}`),
      ].join(' ');
    },
    addLabel: t('添加分区'),
    emptyLabel: t('还没有分区'),
    createItem: () => ({
      id: `section-${crypto.randomUUID()}`,
      label: t('新分区'),
      rows: [],
    }),
    renderFields: (item, update) => {
      const section = item as SheetSection;
      return (
        <>
          <StructuredField label={t('分区标题')}>
            <input
              data-field="label"
              value={section.label}
              placeholder={t('分区标题')}
              onChange={(event) => update({ label: event.target.value })}
            />
          </StructuredField>
          <StructuredField
            label={t('补充说明')}
            hint={t('显示在这个分区字段的下方。')}
          >
            <textarea
              data-field="body"
              rows={3}
              value={section.body ?? ''}
              placeholder={t('这一区的补充说明（可选）')}
              onChange={(event) => update({ body: event.target.value })}
            />
          </StructuredField>
          <p className="structured-hint">
            {t('字段在下方「字段」区维护，每行一个名称和值。')}
          </p>
        </>
      );
    },
    renderExtras: (value, update, context) => {
      const current = value as unknown as SheetData;
      const selected = context.selected as SheetSection | null;
      if (!selected) {
        return (
          <p className="structured-empty">
            {t('先选择一个分区，再编辑它的字段。')}
          </p>
        );
      }
      const section = (current.sections ?? []).find(
        (entry) => entry.id === selected.id,
      );
      const rows = section?.rows ?? [];
      const setRows = (next: SheetRow[]) =>
        update({
          sections: (current.sections ?? []).map((entry) =>
            entry.id === selected.id ? { ...entry, rows: next } : entry,
          ),
        });

      return (
        <div className="structured-extras">
          {addExtrasRow(t('字段'), rows.length, () =>
            setRows([
              ...rows,
              {
                id: `row-${crypto.randomUUID()}`,
                label: t('新字段'),
                value: '',
              },
            ]),
          )}
          <div className="structured-extras-list">
            {rows.length === 0 ? (
              <p className="structured-empty">{t('还没有字段')}</p>
            ) : (
              rows.map((row) => (
                <div className="structured-extras-row" key={row.id}>
                  <input
                    value={row.label}
                    placeholder={t('字段')}
                    aria-label={t('字段')}
                    onChange={(event) =>
                      setRows(
                        rows.map((entry) =>
                          entry.id === row.id
                            ? { ...entry, label: event.target.value }
                            : entry,
                        ),
                      )
                    }
                  />
                  <input
                    value={row.value}
                    placeholder={t('值')}
                    aria-label={t('值')}
                    onChange={(event) =>
                      setRows(
                        rows.map((entry) =>
                          entry.id === row.id
                            ? { ...entry, value: event.target.value }
                            : entry,
                        ),
                      )
                    }
                  />
                  <select
                    className="structured-row-type"
                    aria-label={t('字段类型')}
                    value={row.type ?? 'text'}
                    onChange={(event) =>
                      setRows(
                        rows.map((entry) =>
                          entry.id === row.id
                            ? {
                                ...entry,
                                type: event.target.value as SheetRow['type'],
                              }
                            : entry,
                        ),
                      )
                    }
                  >
                    <option value="text">{t('单行文本')}</option>
                    <option value="longtext">{t('多行文本')}</option>
                    <option value="number">{t('数字')}</option>
                    <option value="select">{t('下拉选择')}</option>
                    <option value="boolean">{t('勾选')}</option>
                    <option value="image">{t('图片')}</option>
                  </select>
                  <button
                    type="button"
                    className="structured-icon-button danger"
                    title={t('删除字段')}
                    onClick={() =>
                      setRows(rows.filter((entry) => entry.id !== row.id))
                    }
                  >
                    <Trash2 size={12} />
                  </button>
                  {row.type === 'select' && (
                    <input
                      className="structured-extras-options"
                      value={(row.options ?? []).join(', ')}
                      placeholder={t('选项，用逗号分隔，例如：S, A, B')}
                      aria-label={t('下拉选项')}
                      onChange={(event) =>
                        setRows(
                          rows.map((entry) =>
                            entry.id === row.id
                              ? {
                                  ...entry,
                                  options: event.target.value
                                    .split(/[,，]/)
                                    .map((option) => option.trim())
                                    .filter(Boolean),
                                }
                              : entry,
                          ),
                        )
                      }
                    />
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      );
    },
    validate: () => {
      return sections.flatMap<StructuredError>((section) => {
        const errors: StructuredError[] = [];
        if (!section.label.trim()) {
          errors.push({
            itemId: section.id,
            field: 'label',
            message: t('分区标题不能为空'),
          });
        }
        for (const row of section.rows ?? []) {
          if (!row.label.trim() && row.value.trim()) {
            errors.push({
              itemId: section.id,
              message: t('「{name}」里有字段没写名称', {
                name: section.label || t('未命名分区'),
              }),
            });
            break;
          }
        }
        return errors;
      });
    },
  };
}

const DIAGRAM_META: Record<
  string,
  { title: string; subtitle: string }
> = {
  loop: {
    title: '玩法 / 经济循环编辑器',
    subtitle: '探索、战斗、获取、成长与再出发',
  },
  relationship: {
    title: '阵营 / 角色关系编辑器',
    subtitle: '阵营、角色、盟友、敌对与雇佣',
  },
  architecture: {
    title: '架构图编辑器',
    subtitle: '模块、服务与依赖方向',
  },
  statemachine: {
    title: '状态机编辑器',
    subtitle: '状态、事件与转移条件',
  },
  erd: {
    title: '数据模型编辑器',
    subtitle: '实体、字段与一对多 / 多对多关系',
  },
  outline: {
    title: '故事大纲编辑器',
    subtitle: '开端、发展、高潮与结局',
  },
  storyboard: {
    title: '分镜板编辑器',
    subtitle: '镜头顺序、转场与情绪节奏',
  },
  branch: {
    title: '剧情分支编辑器',
    subtitle: '选择、条件与多结局',
  },
  userflow: {
    title: '用户流程编辑器',
    subtitle: '页面、操作与跳转路径',
  },
  componenttree: {
    title: '组件树编辑器',
    subtitle: '界面层级、组件划分与嵌套',
  },
};

function glossarySpec(data: StructuredData): StructuredSpec {
  const terms = readTerms(data);
  return {
    title: t('术语表编辑器'),
    subtitle: t('名词、缩写、定义与禁用写法'),
    typeClass: 'type-game',
    topFields: titleField,
    items: terms,
    itemsKey: 'terms',
    itemLabel: (item) => (item as GlossaryTerm).term || t('未命名术语'),
    itemMeta: (item) => (item as GlossaryTerm).abbr || t('无缩写'),
    itemSearch: (item) => {
      const term = item as GlossaryTerm;
      return [term.term, term.abbr, term.definition, term.banned]
        .filter(Boolean)
        .join(' ');
    },
    addLabel: t('添加术语'),
    emptyLabel: t('还没有术语'),
    createItem: () => createTerm(terms.length),
    renderFields: (item, update) => {
      const term = item as GlossaryTerm;
      return (
        <>
          <StructuredField label={t('术语全称')}>
            <input
              data-field="term"
              value={term.term}
              placeholder={t('例如：生命值')}
              onChange={(event) => update({ term: event.target.value })}
            />
          </StructuredField>
          <StructuredField label={t('标准缩写')}>
            <input
              data-field="abbr"
              value={term.abbr ?? ''}
              placeholder={t('例如：HP')}
              onChange={(event) => update({ abbr: event.target.value })}
            />
          </StructuredField>
          <StructuredField label={t('准确定义')}>
            <textarea
              data-field="definition"
              rows={4}
              value={term.definition}
              placeholder={t('一句话说清它是什么、什么时候用')}
              onChange={(event) => update({ definition: event.target.value })}
            />
          </StructuredField>
          <StructuredField label={t('禁用词 / 易混淆词')}>
            <input
              data-field="banned"
              value={term.banned ?? ''}
              placeholder={t('例如：禁止写成「血量」')}
              onChange={(event) => update({ banned: event.target.value })}
            />
          </StructuredField>
        </>
      );
    },
    removeItem: (value, itemId) => ({
      ...value,
      terms: readTerms(value).filter((term) => term.id !== itemId),
    }),
  };
}

function storyboardSpec(data: StructuredData): StructuredSpec {
  const frames = readFrames(data);
  return {
    title: t('分镜板编辑器'),
    subtitle: t('镜头顺序、景别、时长与声音'),
    typeClass: 'type-game',
    topFields: titleField,
    items: frames,
    itemsKey: 'frames',
    itemLabel: (item) => (item as StoryboardFrame).title || t('未命名镜头'),
    itemMeta: (item) => {
      const frame = item as StoryboardFrame;
      return `${frame.shotSize ?? '—'} · ${frame.seconds ?? 0}s`;
    },
    itemSearch: (item) => {
      const frame = item as StoryboardFrame;
      return [
        frame.title,
        frame.shotSize,
        frame.cameraMove,
        frame.dialogue,
        frame.sound,
        frame.note,
      ]
        .filter(Boolean)
        .join(' ');
    },
    addLabel: t('添加镜头'),
    emptyLabel: t('还没有镜头'),
    createItem: () => createFrame(frames.length),
    renderFields: (item, update) => {
      const frame = item as StoryboardFrame;
      return (
        <>
          <StructuredField label={t('镜头标题')}>
            <input
              data-field="title"
              value={frame.title}
              placeholder={t('例如：镜头 01 · 全景')}
              onChange={(event) => update({ title: event.target.value })}
            />
          </StructuredField>
          <StructuredFieldsRow>
            <StructuredField label={t('景别')}>
              <select
                data-field="shotSize"
                value={frame.shotSize ?? ''}
                onChange={(event) => update({ shotSize: event.target.value })}
              >
                <option value="">{t('未设置')}</option>
                {SHOT_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {t(size)}
                  </option>
                ))}
              </select>
            </StructuredField>
            <StructuredField label={t('运镜')}>
              <select
                data-field="cameraMove"
                value={frame.cameraMove ?? ''}
                onChange={(event) => update({ cameraMove: event.target.value })}
              >
                <option value="">{t('未设置')}</option>
                {CAMERA_MOVES.map((move) => (
                  <option key={move} value={move}>
                    {t(move)}
                  </option>
                ))}
              </select>
            </StructuredField>
          </StructuredFieldsRow>
          <StructuredField label={t('预计时长（秒）')}>
            <input
              data-field="seconds"
              className="number"
              type="number"
              min={0}
              step={0.5}
              value={frame.seconds ?? 0}
              onChange={(event) =>
                update({ seconds: Number(event.target.value) || 0 })
              }
            />
          </StructuredField>
          <StructuredField label={t('台词 / 画外音')}>
            <textarea
              data-field="dialogue"
              rows={2}
              value={frame.dialogue ?? ''}
              onChange={(event) => update({ dialogue: event.target.value })}
            />
          </StructuredField>
          <StructuredField label={t('音效 / BGM')}>
            <input
              data-field="sound"
              value={frame.sound ?? ''}
              onChange={(event) => update({ sound: event.target.value })}
            />
          </StructuredField>
          <StructuredField label={t('备注')}>
            <textarea
              data-field="note"
              rows={2}
              value={frame.note ?? ''}
              onChange={(event) => update({ note: event.target.value })}
            />
          </StructuredField>
        </>
      );
    },
    renderExtras: (value) => {
      const board = value as unknown as { frames?: StoryboardFrame[] };
      const list = readFrames(board);
      return (
        <div className="structured-extras">
          <p className="structured-hint">
            {t('共 {count} 个镜头 · {seconds}', {
              count: list.length,
              seconds: `${totalSeconds(list).toFixed(1)} 秒`,
            })}
          </p>
          <p className="structured-hint">
            {t('分镜板不靠连线表示顺序：拖动卡片或点左右箭头调整。')}
          </p>
        </div>
      );
    },
  };
}

function diagramSpec(nodeType: string, data: StructuredData): StructuredSpec {
  const diagram = data as unknown as DiagramData;
  const diagramItems = diagram.items ?? [];
  const meta = DIAGRAM_META[nodeType] ?? {
    title: '关系图编辑器',
    subtitle: '节点、关系与位置',
  };
  const itemName = (id: string) =>
    diagramItems.find((item) => item.id === id)?.label || t('未命名');
  return {
    title: t(meta.title),
    subtitle: t(meta.subtitle),
    typeClass: 'type-game',
    topFields: titleField,
    dragItems: true,
    items: diagramItems,
    itemsKey: 'items',
    itemLabel: (item) => (item as DiagramData['items'][number]).label || t('未命名节点'),
    itemMeta: (item) => {
      const entry = item as DiagramData['items'][number];
      return `${kindLabel(DIAGRAM_KINDS, entry.kind)} · ${entry.x}, ${entry.y}%`;
    },
    itemSearch: (item) => {
      const entry = item as DiagramData['items'][number];
      return `${entry.label} ${entry.kind}`;
    },
    addLabel: t('添加节点'),
    emptyLabel: t('还没有节点'),
    createItem: () => ({
      id: `diagram-${crypto.randomUUID()}`,
      label: t('新节点'),
      x: 50,
      y: 50,
      kind: 'default',
    }),
    renderFields: (item, update) => {
      const entry = item as DiagramData['items'][number];
      return (
        <>
          <StructuredField label={t('节点名称')}>
            <input
              data-field="label"
              value={entry.label}
              placeholder={t('名称')}
              onChange={(event) => update({ label: event.target.value })}
            />
          </StructuredField>
          <StructuredField label={t('类型')}>
            <select
              data-field="kind"
              value={entry.kind}
              onChange={(event) => update({ kind: event.target.value })}
            >
              {DIAGRAM_KINDS.map((kind) => (
                <option key={kind.id} value={kind.id}>
                  {t(kind.label)}
                </option>
              ))}
            </select>
          </StructuredField>
          <StructuredField label={t('节点颜色')}>
            <div className="swatches">
              {SERIES_COLORS.map((color) => (
                <button
                  type="button"
                  key={color}
                  className={`swatch ${entry.color === color ? 'active' : ''}`}
                  style={{ background: color }}
                  title={color}
                  aria-label={color}
                  onClick={() => update({ color })}
                />
              ))}
              <button
                type="button"
                className="swatch swatch-clear"
                title={t('恢复默认颜色')}
                aria-label={t('恢复默认颜色')}
                onClick={() => update({ color: undefined })}
              >
                ×
              </button>
            </div>
          </StructuredField>
          <StructuredFieldsRow>
            <StructuredField label={t('横向位置 %')}>
              <input
                data-field="x"
                className="number"
                type="number"
                min={0}
                max={100}
                value={entry.x}
                onChange={(event) =>
                  update({ x: Number(event.target.value) || 0 })
                }
              />
            </StructuredField>
            <StructuredField label={t('纵向位置 %')}>
              <input
                data-field="y"
                className="number"
                type="number"
                min={0}
                max={100}
                value={entry.y}
                onChange={(event) =>
                  update({ y: Number(event.target.value) || 0 })
                }
              />
            </StructuredField>
          </StructuredFieldsRow>
          {(entry.kind === 'decision' || entry.kind === 'merge') && (
            <StructuredField label={t('判定条件')}>
              <input
                data-field="condition"
                value={entry.condition ?? ''}
                placeholder={t('例如：好感度 > 50 / 持有仓库钥匙')}
                onChange={(event) =>
                  update({ condition: event.target.value })
                }
              />
            </StructuredField>
          )}
          <StructuredField label={t('备注')}>
            <textarea
              rows={3}
              value={entry.note ?? ''}
              placeholder={t('这个节点的一句话说明（可选）')}
              onChange={(event) => update({ note: event.target.value })}
            />
          </StructuredField>
          <p className="structured-hint">
            {t('X / Y 是 0–100 的百分比；关系在下方单独维护。')}
          </p>
        </>
      );
    },
    removeItem: (value, itemId) => {
      const current = value as unknown as DiagramData;
      return {
        ...value,
        items: (current.items ?? []).filter((item) => item.id !== itemId),
        links: (current.links ?? []).filter(
          (link) => link.from !== itemId && link.to !== itemId,
        ),
      };
    },
    renderExtras: (value, update) => {
      const current = value as unknown as DiagramData;
      return (
        <div className="structured-extras">
          {addExtrasRow(t('关系'), (current.links ?? []).length, () => {
            const from = current.items?.[0]?.id;
            const to = current.items?.[1]?.id;
            if (!from || !to) return;
            update({
              links: [
                ...(current.links ?? []),
                {
                  id: `link-${crypto.randomUUID()}`,
                  from,
                  to,
                  label: t('关系'),
                },
              ],
            });
          })}
          <div className="structured-extras-list">
            {(current.links ?? []).map((link) => (
              <div className="structured-link-row" key={link.id}>
                <select
                  value={link.from}
                  onChange={(event) =>
                    update({
                      links: (current.links ?? []).map((entry) =>
                        entry.id === link.id
                          ? { ...entry, from: event.target.value }
                          : entry,
                      ),
                    })
                  }
                >
                  {(current.items ?? []).map((item) => (
                    <option key={item.id} value={item.id}>
                      {itemName(item.id)}
                    </option>
                  ))}
                </select>
                <span>→</span>
                <select
                  value={link.to}
                  onChange={(event) =>
                    update({
                      links: (current.links ?? []).map((entry) =>
                        entry.id === link.id
                          ? { ...entry, to: event.target.value }
                          : entry,
                      ),
                    })
                  }
                >
                  {(current.items ?? []).map((item) => (
                    <option key={item.id} value={item.id}>
                      {itemName(item.id)}
                    </option>
                  ))}
                </select>
                <input
                  value={link.label ?? ''}
                  placeholder={t('关系名')}
                  onChange={(event) =>
                    update({
                      links: current.links.map((entry) =>
                        entry.id === link.id
                          ? { ...entry, label: event.target.value }
                          : entry,
                      ),
                    })
                  }
                />
                <button
                  type="button"
                  className="structured-icon-button danger"
                  title={t('删除关系')}
                  onClick={() =>
                    update({
                      links: (current.links ?? []).filter(
                        (entry) => entry.id !== link.id,
                      ),
                    })
                  }
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        </div>
      );
    },
    validate: (value) => {
      const current = value as unknown as DiagramData;
      const errors: StructuredError[] = [];
      const ids = new Set<string>();
      for (const item of current.items ?? []) {
        if (!item.label.trim()) {
          errors.push({
            itemId: item.id,
            field: 'label',
            message: t('节点名称不能为空'),
          });
        }
        if (ids.has(item.id)) {
          errors.push({
            itemId: item.id,
            message: t('节点 id 重复'),
          });
        }
        ids.add(item.id);
        if (item.x < 0 || item.x > 100) {
          errors.push({
            itemId: item.id,
            field: 'x',
            message: t('横向位置需要在 0–100 之间'),
          });
        }
        if (item.y < 0 || item.y > 100) {
          errors.push({
            itemId: item.id,
            field: 'y',
            message: t('纵向位置需要在 0–100 之间'),
          });
        }
      }
      for (const link of current.links ?? []) {
        if (!ids.has(link.from) || !ids.has(link.to)) {
          errors.push({
            message: t('有一条关系指向了不存在的节点'),
          });
        }
      }
      return errors;
    },
  };
}

export function buildStructuredSpec(
  type: string | undefined,
  data: StructuredData,
  context?: SpecContext,
): StructuredSpec | null {
  switch (type) {
    case 'flow':
      return flowSpec(data);
    case 'dialogue':
      return dialogueSpec(data);
    case 'skilltree':
      return skillSpec(data);
    case 'worldmap':
      return mapSpec(data);
    case 'timeline':
      return timelineSpec(data);
    case 'loop':
    case 'relationship':
    case 'architecture':
    case 'statemachine':
    case 'erd':
    case 'userflow':
    case 'componenttree':
    case 'outline':
    case 'branch':
      return diagramSpec(type, data);
    case 'storyboard':
      return storyboardSpec(data);
    case 'glossary':
      return glossarySpec(data);
    case 'character':
    case 'quest':
    case 'item':
    case 'userstory':
    case 'api':
    case 'testcase':
    case 'custom':
    case 'terrain':
    case 'building':
    case 'scene':
    case 'foreshadow':
    case 'shot':
    case 'question':
    case 'campaign':
    case 'npc':
    case 'clue':
      return sheetSpec(type, data, context);
    default:
      return null;
  }
}
