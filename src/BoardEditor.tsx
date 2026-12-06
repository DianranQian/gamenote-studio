import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Node, NodeProps } from '@xyflow/react';
import { evaluate } from 'mathjs';
import {
  ArrowDown,
  ArrowUp,
  Plus,
  Redo2,
  Trash2,
  Undo2,
} from 'lucide-react';
import type {
  DataTableData,
  DiagramData,
  DiagramItemKind,
  DialogueData,
  FlowData,
  FormulaData,
  GameBoardNode,
  SheetData,
  SkillTreeData,
  TimelineData,
  WorldMapData,
} from './types';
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
import { DiagramEditContext } from './diagram-edit-nav';
import { FormulaCanvas } from './FormulaCanvas';
import { translate as t } from './lib/i18n';
import { EditorShell } from './EditorShell';
import { useEditorDraft } from './lib/editor-draft';

type BoardEditorProps = {
  node: GameBoardNode;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  active?: boolean;
};

function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="board-field">
      <span>{label}</span>
      {children}
    </label>
  );
}

function RowTools({
  onUp,
  onDown,
  onRemove,
}: {
  onUp: () => void;
  onDown: () => void;
  onRemove: () => void;
}) {
  return (
    <div className="board-row-tools">
      <button type="button" onClick={onUp} title={t('上移')}>
        <ArrowUp size={12} />
      </button>
      <button type="button" onClick={onDown} title={t('下移')}>
        <ArrowDown size={12} />
      </button>
      <button
        type="button"
        className="danger"
        onClick={onRemove}
        title={t('删除这一行')}
      >
        <Trash2 size={12} />
      </button>
    </div>
  );
}

export function BuildPreview({ node }: { node: GameBoardNode }) {
  const shared = {
    id: node.id,
    selected: false,
    dragging: false,
    zIndex: 1,
    selectable: true,
    deletable: true,
    draggable: true,
    isConnectable: false,
    positionAbsoluteX: 0,
    positionAbsoluteY: 0,
    sourcePosition: undefined,
    targetPosition: undefined,
    dragHandle: undefined,
    parentId: undefined,
  } as const;

  switch (node.type) {
    case 'flow':
      return (
        <FlowNodeView
          {...shared}
          type="flow"
          data={node.data}
        />
      );
    case 'dialogue':
      return (
        <DialogueNodeView
          {...shared}
          type="dialogue"
          data={node.data}
        />
      );
    case 'skilltree':
      return (
        <SkillTreeNodeView
          {...shared}
          type="skilltree"
          data={node.data}
        />
      );
    case 'worldmap':
      return (
        <WorldMapNodeView
          {...shared}
          type="worldmap"
          data={node.data}
        />
      );
    case 'datatable':
      return (
        <DataTableNodeView
          {...shared}
          type="datatable"
          data={node.data}
        />
      );
    case 'timeline':
      return (
        <TimelineNodeView
          {...shared}
          type="timeline"
          data={node.data}
        />
      );
    case 'character':
    case 'quest':
    case 'item':
    case 'userstory':
    case 'api':
    case 'testcase':
    case 'custom':
      return (
        <SheetNodeView
          {...(shared as unknown as NodeProps<Node<SheetData>>)}
          type={node.type}
          data={node.data}
        />
      );
    case 'loop':
    case 'relationship':
    case 'architecture':
    case 'statemachine':
    case 'erd':
    case 'userflow':
    case 'componenttree':
      return (
        <DiagramNodeView
          {...(shared as unknown as NodeProps<Node<DiagramData>>)}
          type={node.type}
          data={node.data}
        />
      );
    case 'formula':
      return (
        <FormulaNodeView
          {...(shared as unknown as NodeProps<Node<FormulaData>>)}
          type="formula"
          data={node.data}
        />
      );
    default:
      return null;
  }
}

export function BoardEditor({
  node,
  onChange,
  onClose,
  active = true,
}: BoardEditorProps) {
  const initial = useMemo(
    () => JSON.parse(JSON.stringify(node.data)) as Record<string, unknown>,
    // 只在打开某个节点时初始化一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [node.id],
  );
  const {
    draft: draftData,
    dirty,
    canUndo,
    canRedo,
    update,
    undo,
    redo,
  } = useEditorDraft(initial);
  const draftNode = useMemo(
    () => ({ ...node, data: draftData } as GameBoardNode),
    [node, draftData],
  );

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) {
      return;
    }
    onClose();
  }, [dirty, onClose]);

  const save = useCallback(() => {
    onChange(node.id, draftData);
    onClose();
  }, [draftData, node.id, onChange, onClose]);

  const updateDraft = useCallback(
    (_id: string, patch: Record<string, unknown>) => {
      update(patch);
    },
    [update],
  );

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (typing) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, redo, undo]);

  return (
    <EditorShell
      title={titleFor(draftNode)}
      icon={t('设计')}
      typeClass="type-game"
      ariaLabel={t('游戏设计节点编辑器')}
      source={subtitleFor(draftNode)}
      panelClassName="text-editor"
      className="board-editor"
      bodyClassName="board-editor-body"
      onClose={close}
      onSave={save}
      saveLabel={t('保存')}
      footerHint={t('修改先留在草稿 · Ctrl/Cmd + Enter 保存')}
      dirty={dirty}
      active={active}
    >
      <div className="board-editor-stage">
        {draftNode.type === 'formula' ? (
          <FormulaCanvas
            data={draftData as unknown as FormulaData}
            onChange={(patch) => updateDraft(node.id, patch)}
          />
        ) : (
        <DiagramEditContext.Provider
          value={{
            onMoveItem: (nodeId, itemId, x, y) => {
              if (!('items' in draftData)) return;
              const data = draftData as DiagramData;
              updateDraft(nodeId, {
                items: data.items.map((item) =>
                  item.id === itemId ? { ...item, x, y } : item,
                ),
              });
            },
          }}
        >
          <BuildPreview node={draftNode} />
        </DiagramEditContext.Provider>
        )}
      </div>
      <aside className="board-editor-controls">
        <div className="board-editor-history">
          <button
            className="level-tool"
            onClick={undo}
            disabled={!canUndo}
            title={t('撤销')}
          >
            <Undo2 size={14} />
          </button>
          <button
            className="level-tool"
            onClick={redo}
            disabled={!canRedo}
            title={t('重做')}
          >
            <Redo2 size={14} />
          </button>
        </div>
        {renderForm(draftNode, updateDraft)}
      </aside>
    </EditorShell>
  );
}

function titleFor(node: GameBoardNode): string {
  switch (node.type) {
    case 'flow':
      return t('流程图编辑器');
    case 'dialogue':
      return t('对话剧情编辑器');
    case 'skilltree':
      return t('技能树编辑器');
    case 'worldmap':
      return t('世界地图编辑器');
    case 'datatable':
      return t('数据表编辑器');
    case 'timeline':
      return t('时间线编辑器');
    case 'character':
      return t('角色 / 敌人卡编辑器');
    case 'quest':
      return t('任务 / 关卡卡编辑器');
    case 'item':
      return t('物品 / 装备卡编辑器');
    case 'userstory':
      return t('用户故事编辑器');
    case 'api':
      return t('API 接口编辑器');
    case 'testcase':
      return t('测试用例编辑器');
    case 'loop':
      return t('玩法 / 经济循环编辑器');
    case 'relationship':
      return t('阵营 / 角色关系编辑器');
    case 'architecture':
      return t('架构图编辑器');
    case 'statemachine':
      return t('状态机编辑器');
    case 'erd':
      return t('数据模型编辑器');
    case 'userflow':
      return t('用户流程编辑器');
    case 'componenttree':
      return t('组件树编辑器');
    case 'formula':
      return t('数值曲线编辑器');
    case 'custom':
      return t('自定义模组编辑器');
    default:
      return t('设计节点编辑器');
  }
}

function subtitleFor(node: GameBoardNode): string {
  switch (node.type) {
    case 'flow':
      return t('任务、事件与判断分支');
    case 'dialogue':
      return t('NPC 台词、玩家选项与剧情节奏');
    case 'skilltree':
      return t('解锁层级、前置关系与消耗');
    case 'worldmap':
      return t('区域、城镇、副本与地点标记');
    case 'datatable':
      return t('数值、物品与敌人属性');
    case 'timeline':
      return t('阶段、里程碑与完成进度');
    case 'character':
      return t('属性、技能、掉落与关系');
    case 'quest':
      return t('目标、奖励、前置与状态');
    case 'item':
      return t('稀有度、数值与合成材料');
    case 'userstory':
      return t('角色、目标、价值与验收条件');
    case 'api':
      return t('方法、路径、参数、响应与鉴权');
    case 'testcase':
      return t('步骤、预期结果、环境与优先级');
    case 'loop':
      return t('探索、战斗、获取、成长与再出发');
    case 'relationship':
      return t('阵营、角色、盟友、敌对与雇佣');
    case 'architecture':
      return t('模块、服务与依赖方向');
    case 'statemachine':
      return t('状态、事件与转移条件');
    case 'erd':
      return t('实体、字段与一对多 / 多对多关系');
    case 'userflow':
      return t('页面、操作与跳转路径');
    case 'componenttree':
      return t('界面层级、组件划分与嵌套');
    case 'formula':
      return t('公式、成长曲线与关键数值');
    case 'custom':
      return t('自己定义节点类型、字段与分区');
    default:
      return '';
  }
}

function renderForm(
  node: GameBoardNode,
  onChange: (id: string, patch: Record<string, unknown>) => void,
) {
  switch (node.type) {
    case 'flow':
      return <FlowForm node={node} data={node.data} onChange={onChange} />;
    case 'dialogue':
      return (
        <DialogueForm node={node} data={node.data} onChange={onChange} />
      );
    case 'skilltree':
      return (
        <SkillForm node={node} data={node.data} onChange={onChange} />
      );
    case 'worldmap':
      return <MapForm node={node} data={node.data} onChange={onChange} />;
    case 'datatable':
      return <TableForm node={node} data={node.data} onChange={onChange} />;
    case 'timeline':
      return (
        <TimelineForm node={node} data={node.data} onChange={onChange} />
      );
    case 'character':
    case 'quest':
    case 'item':
    case 'userstory':
    case 'api':
    case 'testcase':
    case 'custom':
      return <SheetForm node={node} data={node.data} onChange={onChange} />;
    case 'loop':
    case 'relationship':
    case 'architecture':
    case 'statemachine':
    case 'erd':
    case 'userflow':
    case 'componenttree':
      return <DiagramForm node={node} data={node.data} onChange={onChange} />;
    case 'formula':
      return <FormulaForm node={node} data={node.data} onChange={onChange} />;
    default:
      return null;
  }
}

type FormProps<T> = {
  node: GameBoardNode;
  data: T;
  onChange: (id: string, patch: Record<string, unknown>) => void;
};

function TitleField({
  node,
  value,
  onChange,
}: {
  node: GameBoardNode;
  value: string;
  onChange: (id: string, patch: Record<string, unknown>) => void;
}) {
  return (
    <Field label={t('标题')}>
      <input
        value={value}
        onChange={(event) => onChange(node.id, { title: event.target.value })}
      />
    </Field>
  );
}

/* ------------------------------------------------------------------ */
/* 流程图表单                                                           */
/* ------------------------------------------------------------------ */

const FLOW_KINDS = [
  { id: 'start', label: '开始' },
  { id: 'step', label: '步骤' },
  { id: 'decision', label: '判断' },
  { id: 'end', label: '结束' },
];

function FlowForm({
  node,
  data,
  onChange,
}: FormProps<FlowData>) {
  const update = (steps: FlowData['steps']) => onChange(node.id, { steps });
  const move = (index: number, delta: number) => {
    const next = [...data.steps];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    update(next);
  };

  return (
    <>
      <TitleField node={node} value={data.title} onChange={onChange} />
      <div className="board-field">
        <span>{t('流程步骤 · {count}', { count: data.steps.length })}</span>
        <div className="board-rows">
          {data.steps.map((step, index) => (
            <div className="board-row" key={step.id}>
              <input
                value={step.label}
                placeholder={t('步骤名称')}
                onChange={(event) =>
                  update(
                    data.steps.map((item) =>
                      item.id === step.id
                        ? { ...item, label: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <select
                value={step.kind}
                onChange={(event) =>
                  update(
                    data.steps.map((item) =>
                      item.id === step.id
                        ? {
                            ...item,
                            kind: event.target.value as FlowData['steps'][number]['kind'],
                          }
                        : item,
                    ),
                  )
                }
              >
                {FLOW_KINDS.map((kind) => (
                  <option key={kind.id} value={kind.id}>
                    {t(kind.label)}
                  </option>
                ))}
              </select>
              <RowTools
                onUp={() => move(index, -1)}
                onDown={() => move(index, 1)}
                onRemove={() =>
                  update(data.steps.filter((item) => item.id !== step.id))
                }
              />
            </div>
          ))}
        </div>
        <button
          type="button"
          className="board-add"
          onClick={() =>
            update([
              ...data.steps,
              {
                id: `flow-${crypto.randomUUID()}`,
                label: t('新步骤'),
                kind: 'step',
              },
            ])
          }
        >
          <Plus size={13} /> {t('添加步骤')}
        </button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 对话表单                                                             */
/* ------------------------------------------------------------------ */

function DialogueForm({
  node,
  data,
  onChange,
}: FormProps<DialogueData>) {
  const updateLines = (lines: DialogueData['lines']) =>
    onChange(node.id, { lines });
  const updateChoices = (choices: string[]) =>
    onChange(node.id, { choices });

  return (
    <>
      <TitleField node={node} value={data.title} onChange={onChange} />
      <div className="board-field">
        <span>{t('台词 · {count}', { count: data.lines.length })}</span>
        <div className="board-rows">
          {data.lines.map((line, index) => (
            <div className="board-dialogue-row" key={line.id}>
              <input
                className="speaker"
                value={line.speaker}
                placeholder={t('说话人')}
                onChange={(event) =>
                  updateLines(
                    data.lines.map((item) =>
                      item.id === line.id
                        ? { ...item, speaker: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <textarea
                value={line.text}
                placeholder={t('台词内容')}
                rows={2}
                onChange={(event) =>
                  updateLines(
                    data.lines.map((item) =>
                      item.id === line.id
                        ? { ...item, text: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <RowTools
                onUp={() => {
                  if (index === 0) return;
                  const next = [...data.lines];
                  [next[index - 1], next[index]] = [next[index], next[index - 1]];
                  updateLines(next);
                }}
                onDown={() => {
                  if (index === data.lines.length - 1) return;
                  const next = [...data.lines];
                  [next[index], next[index + 1]] = [next[index + 1], next[index]];
                  updateLines(next);
                }}
                onRemove={() =>
                  updateLines(data.lines.filter((item) => item.id !== line.id))
                }
              />
            </div>
          ))}
        </div>
        <button
          type="button"
          className="board-add"
          onClick={() =>
            updateLines([
              ...data.lines,
              {
                id: `line-${crypto.randomUUID()}`,
                speaker: data.lines[data.lines.length - 1]?.speaker
                  ? t('旅人')
                  : t('旁白'),
                text: t('新的台词……'),
              },
            ])
          }
        >
          <Plus size={13} /> {t('添加台词')}
        </button>
      </div>

      <div className="board-field">
        <span>{t('玩家选项 · {count}', { count: data.choices.length })}</span>
        <div className="board-rows">
          {data.choices.map((choice, index) => (
            <div className="board-row" key={`${choice}-${index}`}>
              <input
                value={choice}
                placeholder={t('选项文本')}
                onChange={(event) => {
                  const next = [...data.choices];
                  next[index] = event.target.value;
                  updateChoices(next);
                }}
              />
              <button
                type="button"
                className="board-remove"
                onClick={() =>
                  updateChoices(data.choices.filter((_, i) => i !== index))
                }
                title={t('删除选项')}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="board-add"
          onClick={() => updateChoices([...data.choices, t('新选项')])}
        >
          <Plus size={13} /> {t('添加选项')}
        </button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 技能树表单                                                           */
/* ------------------------------------------------------------------ */

function SkillForm({
  node,
  data,
  onChange,
}: FormProps<SkillTreeData>) {
  const update = (skills: SkillTreeData['skills']) =>
    onChange(node.id, { skills });

  return (
    <>
      <TitleField node={node} value={data.title} onChange={onChange} />
      <div className="board-field">
        <span>{t('技能 · {count}', { count: data.skills.length })}</span>
        <div className="board-rows">
          {data.skills.map((skill) => (
            <div className="board-row" key={skill.id}>
              <input
                value={skill.name}
                placeholder={t('技能名')}
                onChange={(event) =>
                  update(
                    data.skills.map((item) =>
                      item.id === skill.id
                        ? { ...item, name: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <input
                className="number"
                type="number"
                min={0}
                max={12}
                value={skill.tier}
                title={t('层级，从 0 开始')}
                onChange={(event) =>
                  update(
                    data.skills.map((item) =>
                      item.id === skill.id
                        ? {
                            ...item,
                            tier: Number(event.target.value) || 0,
                          }
                        : item,
                    ),
                  )
                }
              />
              <input
                className="cost"
                value={skill.cost}
                placeholder={t('消耗')}
                onChange={(event) =>
                  update(
                    data.skills.map((item) =>
                      item.id === skill.id
                        ? { ...item, cost: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <button
                type="button"
                className="board-remove"
                onClick={() =>
                  update(data.skills.filter((item) => item.id !== skill.id))
                }
                title={t('删除技能')}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="board-add"
          onClick={() =>
            update([
              ...data.skills,
              {
                id: `skill-${crypto.randomUUID()}`,
                name: t('新技能'),
                tier: 1,
                cost: t('1 点'),
              },
            ])
          }
        >
          <Plus size={13} /> {t('添加技能')}
        </button>
        <p className="board-hint">
          {t('层级数字决定列位置，同一层的技能会并排显示。')}
        </p>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 世界地图表单                                                         */
/* ------------------------------------------------------------------ */

const REGION_KINDS = [
  { id: 'city', label: '城镇' },
  { id: 'field', label: '区域' },
  { id: 'dungeon', label: '副本' },
  { id: 'poi', label: '地点' },
];

function MapForm({
  node,
  data,
  onChange,
}: FormProps<WorldMapData>) {
  const update = (regions: WorldMapData['regions']) =>
    onChange(node.id, { regions });

  return (
    <>
      <TitleField node={node} value={data.title} onChange={onChange} />
      <div className="board-field">
        <span>{t('地点 · {count}', { count: data.regions.length })}</span>
        <div className="board-rows">
          {data.regions.map((region) => (
            <div className="board-row board-map-row" key={region.id}>
              <input
                value={region.name}
                placeholder={t('地点名')}
                onChange={(event) =>
                  update(
                    data.regions.map((item) =>
                      item.id === region.id
                        ? { ...item, name: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <select
                value={region.kind}
                onChange={(event) =>
                  update(
                    data.regions.map((item) =>
                      item.id === region.id
                        ? {
                            ...item,
                            kind: event.target
                              .value as WorldMapData['regions'][number]['kind'],
                          }
                        : item,
                    ),
                  )
                }
              >
                {REGION_KINDS.map((kind) => (
                  <option key={kind.id} value={kind.id}>
                    {t(kind.label)}
                  </option>
                ))}
              </select>
              <input
                className="number"
                type="number"
                min={0}
                max={100}
                value={region.x}
                title={t('横向位置 %')}
                onChange={(event) =>
                  update(
                    data.regions.map((item) =>
                      item.id === region.id
                        ? { ...item, x: Number(event.target.value) || 0 }
                        : item,
                    ),
                  )
                }
              />
              <input
                className="number"
                type="number"
                min={0}
                max={100}
                value={region.y}
                title={t('纵向位置 %')}
                onChange={(event) =>
                  update(
                    data.regions.map((item) =>
                      item.id === region.id
                        ? { ...item, y: Number(event.target.value) || 0 }
                        : item,
                    ),
                  )
                }
              />
              <button
                type="button"
                className="board-remove"
                onClick={() =>
                  update(data.regions.filter((item) => item.id !== region.id))
                }
                title={t('删除地点')}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="board-add"
          onClick={() =>
            update([
              ...data.regions,
              {
                id: `region-${crypto.randomUUID()}`,
                name: t('新地点'),
                kind: 'poi',
                x: 50,
                y: 50,
              },
            ])
          }
        >
          <Plus size={13} /> {t('添加地点')}
        </button>
        <p className="board-hint">
          {t('横向 / 纵向位置是 0–100 的百分比，决定地图上的落点。')}
        </p>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 数据表表单                                                           */
/* ------------------------------------------------------------------ */

function TableForm({
  node,
  data,
  onChange,
}: FormProps<DataTableData>) {
  const updateColumns = (columns: string[]) =>
    onChange(node.id, { columns });
  const updateRows = (rows: string[][]) => onChange(node.id, { rows });
  const updateCell = (rowIndex: number, columnIndex: number, value: string) => {
    const rows = data.rows.map((row, index) =>
      index === rowIndex
        ? row.map((cell, cellIndex) =>
            cellIndex === columnIndex ? value : cell,
          )
        : row,
    );
    updateRows(rows);
  };

  return (
    <>
      <TitleField node={node} value={data.title} onChange={onChange} />

      <div className="board-field">
        <span>{t('列 · {count}', { count: data.columns.length })}</span>
        <div className="board-rows">
          {data.columns.map((column, index) => (
            <div className="board-row" key={`column-${index}`}>
              <input
                value={column}
                placeholder={t('第 {n} 列', { n: index + 1 })}
                onChange={(event) => {
                  const columns = [...data.columns];
                  columns[index] = event.target.value;
                  updateColumns(columns);
                }}
              />
              <button
                type="button"
                className="board-remove"
                disabled={data.columns.length <= 1}
                onClick={() => {
                  updateColumns(data.columns.filter((_, i) => i !== index));
                  updateRows(
                    data.rows.map((row) =>
                      row.filter((_, i) => i !== index),
                    ),
                  );
                }}
                title={t('删除这一列')}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="board-add"
          onClick={() => {
            updateColumns([...data.columns, t('第 {n} 列', { n: data.columns.length + 1 })]);
            updateRows(data.rows.map((row) => [...row, '']));
          }}
        >
          <Plus size={13} /> {t('添加一列')}
        </button>
      </div>

      <div className="board-field">
        <span>{t('数据行 · {count}', { count: data.rows.length })}</span>
        <div className="board-table-wrap">
          <table className="board-table">
            <thead>
              <tr>
                <th />
                {data.columns.map((column, index) => (
                  <th key={`${column}-${index}`}>{column || '—'}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  <th>{rowIndex + 1}</th>
                  {data.columns.map((_column, columnIndex) => (
                    <td key={columnIndex}>
                      <input
                        value={row[columnIndex] ?? ''}
                        onChange={(event) =>
                          updateCell(
                            rowIndex,
                            columnIndex,
                            event.target.value,
                          )
                        }
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button
          type="button"
          className="board-add"
          onClick={() =>
            updateRows([
              ...data.rows,
              data.columns.map(() => ''),
            ])
          }
        >
          <Plus size={13} /> {t('添加一行')}
        </button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 时间线表单                                                           */
/* ------------------------------------------------------------------ */

function TimelineForm({
  node,
  data,
  onChange,
}: FormProps<TimelineData>) {
  const update = (phases: TimelineData['phases']) =>
    onChange(node.id, { phases });

  return (
    <>
      <TitleField node={node} value={data.title} onChange={onChange} />
      <Field label={t('时间单位')}>
        <input
          value={data.unit}
          onChange={(event) => onChange(node.id, { unit: event.target.value })}
        />
      </Field>
      <div className="board-field">
        <span>{t('阶段 · {count}', { count: data.phases.length })}</span>
        <div className="board-rows">
          {data.phases.map((phase) => (
            <div className="board-row board-timeline-row" key={phase.id}>
              <input
                value={phase.name}
                placeholder={t('阶段名')}
                onChange={(event) =>
                  update(
                    data.phases.map((item) =>
                      item.id === phase.id
                        ? { ...item, name: event.target.value }
                        : item,
                    ),
                  )
                }
              />
              <input
                className="number"
                type="number"
                min={0}
                value={phase.start}
                title={t('开始')}
                onChange={(event) =>
                  update(
                    data.phases.map((item) =>
                      item.id === phase.id
                        ? { ...item, start: Number(event.target.value) || 0 }
                        : item,
                    ),
                  )
                }
              />
              <input
                className="number"
                type="number"
                min={0}
                value={phase.end}
                title={t('结束')}
                onChange={(event) =>
                  update(
                    data.phases.map((item) =>
                      item.id === phase.id
                        ? { ...item, end: Number(event.target.value) || 0 }
                        : item,
                    ),
                  )
                }
              />
              <input
                className="number"
                type="number"
                min={0}
                max={100}
                value={phase.progress}
                title={t('进度 %')}
                onChange={(event) =>
                  update(
                    data.phases.map((item) =>
                      item.id === phase.id
                        ? {
                            ...item,
                            progress: Math.min(
                              100,
                              Math.max(0, Number(event.target.value) || 0),
                            ),
                          }
                        : item,
                    ),
                  )
                }
              />
              <button
                type="button"
                className="board-remove"
                onClick={() =>
                  update(data.phases.filter((item) => item.id !== phase.id))
                }
                title={t('删除阶段')}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="board-add"
          onClick={() =>
            update([
              ...data.phases,
              {
                id: `phase-${crypto.randomUUID()}`,
                name: t('新阶段'),
                start: 0,
                end: 4,
                progress: 0,
              },
            ])
          }
        >
          <Plus size={13} /> {t('添加阶段')}
        </button>
        <p className="board-hint">
          {t('数字依次是开始、结束、进度百分比。条形长度按最大值自动换算。')}
        </p>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 角色 / 任务 / 物品 / 用户故事 / API / 测试用例                       */
/* ------------------------------------------------------------------ */

const SHEET_ACCENTS = ['#cf755e', '#e2a94a', '#7d9d62', '#7fa9b8', '#a27f9b'];

function SheetForm({ node, data, onChange }: FormProps<SheetData>) {
  const update = (patch: Partial<SheetData>) => onChange(node.id, patch);

  const updateSection = (
    sectionId: string,
    patch: Partial<SheetData['sections'][number]>,
  ) =>
    update({
      sections: data.sections.map((section) =>
        section.id === sectionId ? { ...section, ...patch } : section,
      ),
    });

  return (
    <>
      <TitleField node={node} value={data.title} onChange={onChange} />
      {node.type === 'custom' && (
        <Field label={t('节点类型名称')}>
          <input
            value={data.badge ?? t('模组')}
            placeholder={t('例如：Boss 卡、系统说明、事件表')}
            onChange={(event) => update({ badge: event.target.value })}
          />
        </Field>
      )}
      <Field label={t('副标题')}>
        <input
          value={data.subtitle}
          placeholder={t('例如：角色 · Lv.1 / GET /api/levels')}
          onChange={(event) => update({ subtitle: event.target.value })}
        />
      </Field>
      <Field label={t('标签（用逗号分隔）')}>
        <input
          value={data.tags.join('、')}
          placeholder={t('近战、可操作、P1')}
          onChange={(event) =>
            update({
              tags: event.target.value.split(/[,，、]/).map((tag) => tag.trim()),
            })
          }
          onBlur={() =>
            update({ tags: data.tags.map((tag) => tag.trim()).filter(Boolean) })
          }
        />
      </Field>
      <div className="board-field">
        <span>{t('主色')}</span>
        <div className="swatches">
          {SHEET_ACCENTS.map((color) => (
            <button
              type="button"
              key={color}
              className={`swatch ${data.accent === color ? 'active' : ''}`}
              style={{ background: color }}
              onClick={() => update({ accent: color })}
              title={color}
            />
          ))}
        </div>
      </div>

      <div className="board-field">
        <span>{t('分区 · {count}', { count: data.sections.length })}</span>
        {data.sections.map((section) => (
          <div className="board-sheet-block" key={section.id}>
            <div className="board-sheet-head">
              <input
                value={section.label}
                placeholder={t('分区标题')}
                onChange={(event) =>
                  updateSection(section.id, { label: event.target.value })
                }
              />
              <button
                type="button"
                className="board-remove"
                onClick={() =>
                  update({
                    sections: data.sections.filter(
                      (item) => item.id !== section.id,
                    ),
                  })
                }
                title={t('删除分区')}
              >
                <Trash2 size={12} />
              </button>
            </div>
            <div className="board-rows">
              {section.rows.map((row) => (
                <div className="board-row" key={row.id}>
                  <input
                    value={row.label}
                    placeholder={t('字段')}
                    onChange={(event) =>
                      updateSection(section.id, {
                        rows: section.rows.map((item) =>
                          item.id === row.id
                            ? { ...item, label: event.target.value }
                            : item,
                        ),
                      })
                    }
                  />
                  <input
                    value={row.value}
                    placeholder={t('值')}
                    onChange={(event) =>
                      updateSection(section.id, {
                        rows: section.rows.map((item) =>
                          item.id === row.id
                            ? { ...item, value: event.target.value }
                            : item,
                        ),
                      })
                    }
                  />
                  <button
                    type="button"
                    className="board-remove"
                    onClick={() =>
                      updateSection(section.id, {
                        rows: section.rows.filter(
                          (item) => item.id !== row.id,
                        ),
                      })
                    }
                    title={t('删除字段')}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              className="board-add small"
              onClick={() =>
                updateSection(section.id, {
                  rows: [
                    ...section.rows,
                    {
                      id: `row-${crypto.randomUUID()}`,
                      label: t('新字段'),
                      value: '',
                    },
                  ],
                })
              }
            >
              <Plus size={11} /> {t('字段')}
            </button>
            <textarea
              className="board-section-note"
              value={section.body ?? ''}
              placeholder={t('这一区的补充说明（可选）')}
              rows={2}
              onChange={(event) =>
                updateSection(section.id, { body: event.target.value })
              }
            />
          </div>
        ))}
        <button
          type="button"
          className="board-add"
          onClick={() =>
            update({
              sections: [
                ...data.sections,
                {
                  id: `section-${crypto.randomUUID()}`,
                  label: t('新分区'),
                  rows: [],
                },
              ],
            })
          }
        >
          <Plus size={13} /> {t('添加分区')}
        </button>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 关系 / 循环 / 架构 / 状态机 / ERD / 用户流程 / 组件树                  */
/* ------------------------------------------------------------------ */

const DIAGRAM_KINDS: { id: DiagramItemKind; label: string }[] = [
  { id: 'default', label: '普通' },
  { id: 'start', label: '起点' },
  { id: 'end', label: '终点' },
  { id: 'decision', label: '判断' },
  { id: 'entity', label: '实体' },
  { id: 'service', label: '服务' },
  { id: 'screen', label: '页面' },
  { id: 'state', label: '状态' },
];

function DiagramForm({ node, data, onChange }: FormProps<DiagramData>) {
  const update = (patch: Partial<DiagramData>) => onChange(node.id, patch);
  const itemName = (id: string) =>
    data.items.find((item) => item.id === id)?.label || t('未命名');

  return (
    <>
      <TitleField node={node} value={data.title} onChange={onChange} />

      <div className="board-field">
        <span>{t('节点 · {count}', { count: data.items.length })}</span>
        <div className="board-rows">
          {data.items.map((item) => (
            <div className="board-row board-diagram-row" key={item.id}>
              <input
                value={item.label}
                placeholder={t('名称')}
                onChange={(event) =>
                  update({
                    items: data.items.map((entry) =>
                      entry.id === item.id
                        ? { ...entry, label: event.target.value }
                        : entry,
                    ),
                  })
                }
              />
              <select
                value={item.kind}
                onChange={(event) =>
                  update({
                    items: data.items.map((entry) =>
                      entry.id === item.id
                        ? {
                            ...entry,
                            kind: event.target.value as DiagramItemKind,
                          }
                        : entry,
                    ),
                  })
                }
              >
                {DIAGRAM_KINDS.map((kind) => (
                  <option key={kind.id} value={kind.id}>
                    {t(kind.label)}
                  </option>
                ))}
              </select>
              <input
                className="number"
                type="number"
                min={0}
                max={100}
                value={item.x}
                title={t('横向位置 %')}
                onChange={(event) =>
                  update({
                    items: data.items.map((entry) =>
                      entry.id === item.id
                        ? { ...entry, x: Number(event.target.value) || 0 }
                        : entry,
                    ),
                  })
                }
              />
              <input
                className="number"
                type="number"
                min={0}
                max={100}
                value={item.y}
                title={t('纵向位置 %')}
                onChange={(event) =>
                  update({
                    items: data.items.map((entry) =>
                      entry.id === item.id
                        ? { ...entry, y: Number(event.target.value) || 0 }
                        : entry,
                    ),
                  })
                }
              />
              <button
                type="button"
                className="board-remove"
                onClick={() =>
                  update({
                    items: data.items.filter((entry) => entry.id !== item.id),
                    links: data.links.filter(
                      (link) =>
                        link.from !== item.id && link.to !== item.id,
                    ),
                  })
                }
                title={t('删除节点')}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="board-add"
          onClick={() =>
            update({
              items: [
                ...data.items,
                {
                  id: `diagram-${crypto.randomUUID()}`,
                  label: t('新节点'),
                  x: 50,
                  y: 50,
                  kind: 'default',
                },
              ],
            })
          }
        >
          <Plus size={13} /> {t('添加节点')}
        </button>
      </div>

      <div className="board-field">
        <span>{t('关系 · {count}', { count: data.links.length })}</span>
        <div className="board-rows">
          {data.links.map((link) => (
            <div className="board-link-row" key={link.id}>
              <select
                value={link.from}
                onChange={(event) =>
                  update({
                    links: data.links.map((entry) =>
                      entry.id === link.id
                        ? { ...entry, from: event.target.value }
                        : entry,
                    ),
                  })
                }
              >
                {data.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {itemName(item.id)}
                  </option>
                ))}
              </select>
              <span className="board-link-arrow">→</span>
              <select
                value={link.to}
                onChange={(event) =>
                  update({
                    links: data.links.map((entry) =>
                      entry.id === link.id
                        ? { ...entry, to: event.target.value }
                        : entry,
                    ),
                  })
                }
              >
                {data.items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {itemName(item.id)}
                  </option>
                ))}
              </select>
              <input
                className="link-label"
                value={link.label ?? ''}
                placeholder={t('关系名')}
                onChange={(event) =>
                  update({
                    links: data.links.map((entry) =>
                      entry.id === link.id
                        ? { ...entry, label: event.target.value }
                        : entry,
                    ),
                  })
                }
              />
              <button
                type="button"
                className="board-remove"
                onClick={() =>
                  update({
                    links: data.links.filter(
                      (entry) => entry.id !== link.id,
                    ),
                  })
                }
                title={t('删除关系')}
              >
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          className="board-add"
          disabled={data.items.length < 2}
          onClick={() => {
            const from = data.items[0]?.id;
            const to = data.items[1]?.id;
            if (!from || !to) return;
            update({
              links: [
                ...data.links,
                {
                  id: `link-${crypto.randomUUID()}`,
                  from,
                  to,
                  label: t('关系'),
                },
              ],
            });
          }}
        >
          <Plus size={13} /> {t('添加关系')}
        </button>
        <p className="board-hint">
          {t('可以直接在左侧预览里拖动节点调整位置；X / Y 是 0–100 的百分比。')}
        </p>
      </div>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* 数值曲线                                                             */
/* ------------------------------------------------------------------ */

function FormulaForm({ node, data, onChange }: FormProps<FormulaData>) {
  const update = (patch: Partial<FormulaData>) => onChange(node.id, patch);
  const [sampleError, setSampleError] = useState('');

  const applyExpression = () => {
    const expression = (data.expression ?? '').trim();
    if (!expression) {
      setSampleError(t('先填一个包含 x 的表达式，例如 x * (1 - x / 100)'));
      return;
    }
    const count = Math.max(2, data.values.length || 8);
    const xMin = Number.isFinite(data.xMin) ? Number(data.xMin) : 0;
    const fallbackMax = count - 1;
    const xMax =
      Number.isFinite(data.xMax) && Number(data.xMax) > xMin
        ? Number(data.xMax)
        : fallbackMax;
    try {
      const values = Array.from({ length: count }, (_entry, index) => {
        const x = xMin + ((xMax - xMin) * index) / (count - 1);
        const result = evaluate(expression, { x });
        const value = Number(result);
        if (!Number.isFinite(value)) {
          throw new Error(t('x = {x} 时结果不是数字', { x }));
        }
        return Math.round(value * 1000) / 1000;
      });
      update({ values, xMin, xMax });
      setSampleError('');
    } catch (error) {
      setSampleError(
        error instanceof Error ? error.message : t('表达式无法求值'),
      );
    }
  };

  return (
    <>
      <TitleField node={node} value={data.title} onChange={onChange} />
      <Field label={t('公式')}>
        <textarea
          value={data.formula}
          rows={3}
          placeholder="damage = attack × (1 − defense / (defense + 100))"
          onChange={(event) => update({ formula: event.target.value })}
        />
      </Field>
      <Field label={t('可求值表达式（mathjs）')}>
        <input
          value={data.expression ?? ''}
          placeholder="x * (1 - x / 100)"
          onChange={(event) => update({ expression: event.target.value })}
        />
      </Field>
      <div className="board-row">
        <Field label={t('横轴最小值')}>
          <input
            className="number"
            type="number"
            value={data.xMin ?? 0}
            onChange={(event) => update({ xMin: Number(event.target.value) })}
          />
        </Field>
        <Field label={t('横轴最大值')}>
          <input
            className="number"
            type="number"
            value={data.xMax ?? Math.max(1, data.values.length - 1)}
            onChange={(event) => update({ xMax: Number(event.target.value) })}
          />
        </Field>
        <button type="button" className="board-add" onClick={applyExpression}>
          {t('求值并生成曲线')}
        </button>
      </div>
      {sampleError ? <p className="level-error">{sampleError}</p> : null}
      <div className="board-row">
        <Field label={t('横轴')}>
          <input
            value={data.xLabel}
            onChange={(event) => update({ xLabel: event.target.value })}
          />
        </Field>
        <Field label={t('纵轴')}>
          <input
            value={data.yLabel}
            onChange={(event) => update({ yLabel: event.target.value })}
          />
        </Field>
      </div>
      <div className="board-field">
        <span>{t('曲线数值 · {count}', { count: data.values.length })}</span>
        <div className="formula-value-grid">
          {data.values.map((value, index) => (
            <input
              key={index}
              className="number"
              type="number"
              value={value}
              title={t('第 {n} 个采样点', { n: index + 1 })}
              onChange={(event) => {
                const values = [...data.values];
                values[index] = Number(event.target.value) || 0;
                update({ values });
              }}
            />
          ))}
        </div>
        <div className="board-row">
          <button
            type="button"
            className="board-add"
            onClick={() => {
              const last = data.values[data.values.length - 1] ?? 0;
              update({ values: [...data.values, last + 10] });
            }}
          >
            <Plus size={13} /> {t('添加采样点')}
          </button>
          <button
            type="button"
            className="board-add"
            disabled={data.values.length <= 2}
            onClick={() => update({ values: data.values.slice(0, -1) })}
          >
            {t('删除末点')}
          </button>
        </div>
        <p className="board-hint">
          {t(
            '表达式按 mathjs 语法求值，x 会从横轴最小值到最大值等距采样；也可以直接改下面的采样点。',
          )}
        </p>
      </div>
    </>
  );
}
