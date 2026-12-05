import {
  memo,
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  Handle,
  NodeResizer,
  Position,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import {
  Blocks,
  BookUser,
  Braces,
  Database,
  FlaskConical,
  GanttChart,
  ListTree,
  Map as MapIcon,
  MessageSquare,
  Network,
  Package,
  RefreshCw,
  Route,
  ScrollText,
  Share2,
  Sigma,
  Table2,
  ToggleLeft,
  UserRound,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import type {
  DataTableNode,
  DiagramData,
  DialogueNode,
  FlowNode,
  FormulaData,
  SheetData,
  SkillTreeNode,
  TimelineNode,
  WorldMapNode,
} from './types';
import { useBoardEditor } from './board-editor-nav';
import { useDiagramEdit } from './diagram-edit-nav';
import { translate as t } from './lib/i18n';

const TONES = ['#cf755e', '#e2a94a', '#7d9d62', '#7fa9b8', '#a27f9b'];

/* ------------------------------------------------------------------ */
/* 共用外壳                                                             */
/* ------------------------------------------------------------------ */

type BoardFrameProps = {
  id: string;
  kind: string;
  icon: LucideIcon;
  title: string;
  badge: string;
  selected: boolean;
  draggable: boolean;
  hint: string;
  children: ReactNode;
};

function BoardFrame({
  id,
  kind,
  icon: Icon,
  title,
  badge,
  selected,
  draggable,
  hint,
  children,
}: BoardFrameProps) {
  const openEditor = useBoardEditor();

  const open = () => openEditor(id);

  return (
    <div
      className={`node-card game-node game-${kind} ${
        selected ? 'is-selected' : ''
      }`}
      onDoubleClick={(event) => {
        event.preventDefault();
        event.stopPropagation();
        if ((event.target as HTMLElement).closest('button')) return;
        open();
      }}
      title={hint}
    >
      <NodeResizer
        minWidth={300}
        minHeight={220}
        isVisible={selected && draggable !== false}
        color="#cf755e"
      />
      <Handle type="target" position={Position.Left} className="port" />
      <div className="node-head">
        <Icon size={14} />
        <span>{title}</span>
        <span className="node-badge">{badge}</span>
        <button
          className="node-action nodrag"
          onClick={(event) => {
            event.stopPropagation();
            open();
          }}
          title={t('编辑这个设计节点')}
        >
          {t('设计')}
        </button>
      </div>
      <div className="game-node-body">{children}</div>
      <Handle type="source" position={Position.Right} className="port" />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 流程图                                                               */
/* ------------------------------------------------------------------ */

export const FlowNodeView = memo(function FlowNodeView({
  id,
  data,
  selected,
  draggable,
}: NodeProps<FlowNode>) {
  return (
    <BoardFrame
      id={id}
      kind="flow"
      icon={Workflow}
      title={data.title || t('流程图')}
      badge={t('{count} 步', { count: data.steps.length })}
      selected={selected}
      draggable={draggable}
      hint={t('双击打开流程图编辑器')}
    >
      <div className="flow-preview">
        {data.steps.map((step, index) => (
          <div className="flow-item" key={step.id}>
            {index > 0 && (
              <span className="flow-link">
                <i />
                <em>{step.kind === 'decision' ? t('条件') : ''}</em>
              </span>
            )}
            <div className={`flow-step kind-${step.kind}`}>
              <span className="flow-kind">
                {step.kind === 'start'
                  ? t('开始')
                  : step.kind === 'end'
                    ? t('结束')
                    : step.kind === 'decision'
                      ? t('判断')
                      : t('步骤')}
              </span>
              <strong>{step.label || t('未命名步骤')}</strong>
              {step.note && <small>{step.note}</small>}
            </div>
            {step.kind === 'decision' && (
              <div className="flow-branches">
                <span>{t('是')}</span>
                <span>{t('否')}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </BoardFrame>
  );
});

/* ------------------------------------------------------------------ */
/* 对话 / 剧情                                                          */
/* ------------------------------------------------------------------ */

export const DialogueNodeView = memo(function DialogueNodeView({
  id,
  data,
  selected,
  draggable,
}: NodeProps<DialogueNode>) {
  return (
    <BoardFrame
      id={id}
      kind="dialogue"
      icon={MessageSquare}
      title={data.title || t('对话剧情')}
      badge={t('{count} 句', { count: data.lines.length })}
      selected={selected}
      draggable={draggable}
      hint={t('双击打开对话编辑器')}
    >
      <div className="dialogue-preview">
        {data.lines.map((line, index) => (
          <div
            className={`dialogue-line ${index % 2 ? 'is-reply' : ''}`}
            key={line.id}
          >
            <span className="dialogue-speaker">{line.speaker || t('旁白')}</span>
            <p>{line.text || '……'}</p>
          </div>
        ))}
        {data.choices.length > 0 && (
          <div className="dialogue-choices">
            {data.choices.map((choice, index) => (
              <span key={`${choice}-${index}`}>{choice || t('选项')}</span>
            ))}
          </div>
        )}
      </div>
    </BoardFrame>
  );
});

/* ------------------------------------------------------------------ */
/* 技能树 / 科技树                                                       */
/* ------------------------------------------------------------------ */

export const SkillTreeNodeView = memo(function SkillTreeNodeView({
  id,
  data,
  selected,
  draggable,
}: NodeProps<SkillTreeNode>) {
  const tiers = [...new Set(data.skills.map((skill) => skill.tier))].sort(
    (a, b) => a - b,
  );
  const maxTier = tiers[tiers.length - 1] ?? 0;

  return (
    <BoardFrame
      id={id}
      kind="skilltree"
      icon={Network}
      title={data.title || t('技能树')}
      badge={t('{count} 技能', { count: data.skills.length })}
      selected={selected}
      draggable={draggable}
      hint={t('双击打开技能树编辑器')}
    >
      <div className="skill-preview" style={{ ['--tier-count' as string]: Math.max(tiers.length, 1) }}>
        {tiers.map((tier) => (
          <div className="skill-tier" key={tier}>
            <span className="skill-tier-label">
              {tier === 0 ? t('起点') : t('第 {n} 层', { n: tier + 1 })}
              {tier === maxTier && tiers.length > 1 ? ` · ${t('终极')}` : ''}
            </span>
            <div className="skill-tier-list">
              {data.skills
                .filter((skill) => skill.tier === tier)
                .map((skill, index) => (
                  <div
                    className="skill-chip"
                    key={skill.id}
                    style={{
                      ['--skill-tone' as string]:
                        TONES[(tier + index) % TONES.length],
                    }}
                  >
                    <strong>{skill.name || t('新技能')}</strong>
                    <small>{skill.cost || '—'}</small>
                  </div>
                ))}
            </div>
          </div>
        ))}
      </div>
    </BoardFrame>
  );
});

/* ------------------------------------------------------------------ */
/* 世界 / 区域地图                                                      */
/* ------------------------------------------------------------------ */

const REGION_LABELS: Record<string, string> = {
  city: '城镇',
  dungeon: '副本',
  field: '区域',
  poi: '地点',
};

export const WorldMapNodeView = memo(function WorldMapNodeView({
  id,
  data,
  selected,
  draggable,
}: NodeProps<WorldMapNode>) {
  return (
    <BoardFrame
      id={id}
      kind="worldmap"
      icon={MapIcon}
      title={data.title || t('世界地图')}
      badge={t('{count} 地点', { count: data.regions.length })}
      selected={selected}
      draggable={draggable}
      hint={t('双击打开地图编辑器')}
    >
      <div className="world-preview">
        <svg
          className="world-terrain"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
        >
          <path d="M0 72 C14 58 22 64 34 52 C46 40 55 48 66 38 C78 28 88 34 100 24 L100 100 L0 100 Z" />
          <path d="M0 30 C12 24 20 32 32 26 C44 20 54 28 66 22 L66 0 L0 0 Z" />
        </svg>
        <span className="world-grid" />
        {data.regions.map((region, index) => (
          <div
            className={`world-pin kind-${region.kind}`}
            key={region.id}
            style={{
              left: `${Math.min(94, Math.max(6, region.x))}%`,
              top: `${Math.min(90, Math.max(8, region.y))}%`,
              ['--pin-tone' as string]: TONES[index % TONES.length],
            }}
          >
            <i />
            <strong>{region.name || t('未命名')}</strong>
            <small>{t(REGION_LABELS[region.kind] ?? '地点')}</small>
          </div>
        ))}
      </div>
    </BoardFrame>
  );
});

/* ------------------------------------------------------------------ */
/* 数据表                                                               */
/* ------------------------------------------------------------------ */

export const DataTableNodeView = memo(function DataTableNodeView({
  id,
  data,
  selected,
  draggable,
}: NodeProps<DataTableNode>) {
  return (
    <BoardFrame
      id={id}
      kind="datatable"
      icon={Table2}
      title={data.title || t('数据表')}
      badge={t('{count} 行', { count: data.rows.length })}
      selected={selected}
      draggable={draggable}
      hint={t('双击打开数据表编辑器')}
    >
      <div className="table-preview">
        <table>
          <thead>
            <tr>
              {data.columns.map((column, index) => (
                <th key={`${column}-${index}`}>{column || t('第 {n} 列', { n: index + 1 })}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.rows.slice(0, 8).map((row, rowIndex) => (
              <tr key={rowIndex}>
                {data.columns.map((_column, columnIndex) => (
                  <td key={columnIndex}>{row[columnIndex] || '—'}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {data.rows.length > 8 && (
          <span className="table-more">{t('还有 {count} 行', { count: data.rows.length - 8 })}</span>
        )}
      </div>
    </BoardFrame>
  );
});

/* ------------------------------------------------------------------ */
/* 时间线 / 进度                                                        */
/* ------------------------------------------------------------------ */

export const TimelineNodeView = memo(function TimelineNodeView({
  id,
  data,
  selected,
  draggable,
}: NodeProps<TimelineNode>) {
  const maxEnd = Math.max(
    1,
    ...data.phases.map((phase) => Math.max(phase.start, phase.end)),
  );

  return (
    <BoardFrame
      id={id}
      kind="timeline"
      icon={GanttChart}
      title={data.title || t('时间线')}
      badge={t('{count} 阶段', { count: data.phases.length })}
      selected={selected}
      draggable={draggable}
      hint={t('双击打开时间线编辑器')}
    >
      <div className="timeline-preview">
        <div className="timeline-axis">
          <span>0</span>
          <span>
            {Math.round(maxEnd / 2)} {data.unit}
          </span>
          <span>
            {maxEnd} {data.unit}
          </span>
        </div>
        {data.phases.map((phase, index) => {
          const start = Math.max(0, Math.min(phase.start, phase.end));
          const end = Math.max(phase.start, phase.end);
          const left = (start / maxEnd) * 100;
          const width = Math.max(3, ((end - start) / maxEnd) * 100);
          const progress = Math.min(100, Math.max(0, phase.progress));
          const tone = phase.tone ?? TONES[index % TONES.length];
          return (
            <div className="timeline-row" key={phase.id}>
              <span className="timeline-name">{phase.name || t('阶段')}</span>
              <div className="timeline-track">
                <div
                  className="timeline-bar"
                  style={{
                    left: `${left}%`,
                    width: `${width}%`,
                    ['--bar-tone' as string]: tone,
                  }}
                >
                  <i style={{ width: `${progress}%` }} />
                  <em>{progress}%</em>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </BoardFrame>
  );
});

/* ------------------------------------------------------------------ */
/* 角色 / 任务 / 物品 / 用户故事 / API / 测试用例                       */
/* ------------------------------------------------------------------ */

const SHEET_META: Record<
  string,
  { icon: LucideIcon; badge: string; hint: string }
> = {
  character: {
    icon: UserRound,
    badge: '角色',
    hint: '双击编辑角色、敌人或 Boss 的属性与关系',
  },
  quest: {
    icon: ScrollText,
    badge: '任务',
    hint: '双击编辑任务目标、奖励与前置条件',
  },
  item: {
    icon: Package,
    badge: '物品',
    hint: '双击编辑装备、道具的数值与合成',
  },
  userstory: {
    icon: BookUser,
    badge: '故事',
    hint: '双击编辑用户故事与验收条件',
  },
  api: {
    icon: Braces,
    badge: 'API',
    hint: '双击编辑接口方法、参数与响应',
  },
  testcase: {
    icon: FlaskConical,
    badge: '测试',
    hint: '双击编辑测试步骤与预期结果',
  },
  custom: {
    icon: Blocks,
    badge: '模组',
    hint: '双击编辑自定义模组的名称、字段与分区',
  },
};

export const SheetNodeView = memo(function SheetNodeView({
  id,
  type,
  data,
  selected,
  draggable,
}: NodeProps<Node<SheetData>>) {
  const meta = SHEET_META[type ?? 'character'] ?? SHEET_META.character;
  const badge =
    type === 'custom' ? data.badge?.trim() || meta.badge : meta.badge;
  const glyph = (data.title || badge).trim().slice(0, 1);

  return (
    <BoardFrame
      id={id}
      kind={`sheet sheet-${type}`}
      icon={meta.icon}
      title={data.title || t(badge)}
      badge={t(badge)}
      selected={selected}
      draggable={draggable}
      hint={t(meta.hint)}
    >
      <div
        className="sheet-preview"
        style={{ ['--sheet-accent' as string]: data.accent }}
      >
        <div className="sheet-top">
          <span className="sheet-glyph">{glyph}</span>
          <div className="sheet-top-text">
            <strong>{data.subtitle || badge}</strong>
            {data.tags.length > 0 && (
              <div className="sheet-tags">
                {data.tags.slice(0, 4).map((tag, index) => (
                  <span key={`${tag}-${index}`}>{tag}</span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="sheet-sections">
          {data.sections.slice(0, 4).map((section) => (
            <section className="sheet-section" key={section.id}>
              <h4>{section.label}</h4>
              {section.rows.length > 0 && (
                <div className="sheet-rows">
                  {section.rows.slice(0, 5).map((row) => (
                    <div className="sheet-row" key={row.id}>
                      <span>{row.label}</span>
                      <strong>{row.value || '—'}</strong>
                    </div>
                  ))}
                </div>
              )}
              {section.body && <p>{section.body}</p>}
            </section>
          ))}
        </div>
      </div>
    </BoardFrame>
  );
});

/* ------------------------------------------------------------------ */
/* 关系 / 循环 / 架构 / 状态机 / ERD / 用户流程 / 组件树                  */
/* ------------------------------------------------------------------ */

const DIAGRAM_META: Record<
  string,
  { icon: LucideIcon; badge: string; fallback: string; hint: string }
> = {
  loop: {
    icon: RefreshCw,
    badge: '循环',
    fallback: '玩法循环',
    hint: '双击编辑循环步骤与关系',
  },
  relationship: {
    icon: Share2,
    badge: '关系',
    fallback: '关系图',
    hint: '双击编辑阵营、角色与关系',
  },
  architecture: {
    icon: Blocks,
    badge: '架构',
    fallback: '架构图',
    hint: '双击编辑模块与服务依赖',
  },
  statemachine: {
    icon: ToggleLeft,
    badge: '状态',
    fallback: '状态机',
    hint: '双击编辑状态与转移条件',
  },
  erd: {
    icon: Database,
    badge: 'ERD',
    fallback: '数据模型',
    hint: '双击编辑实体与关系',
  },
  userflow: {
    icon: Route,
    badge: '流程',
    fallback: '用户流程',
    hint: '双击编辑页面与操作路径',
  },
  componenttree: {
    icon: ListTree,
    badge: '组件',
    fallback: '组件树',
    hint: '双击编辑组件层级',
  },
};

const clampPosition = (value: number) =>
  Math.min(97, Math.max(3, Math.round(value * 10) / 10));

export const DiagramNodeView = memo(function DiagramNodeView({
  id,
  type,
  data,
  selected,
  draggable,
}: NodeProps<Node<DiagramData>>) {
  const meta = DIAGRAM_META[type ?? 'loop'] ?? DIAGRAM_META.loop;
  const byId = new Map(data.items.map((item) => [item.id, item]));
  const edit = useDiagramEdit();
  const editRef = useRef(edit);
  editRef.current = edit;
  const previewRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    itemId: string;
    startX: number;
    startY: number;
    pointerX: number;
    pointerY: number;
  } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);

  const beginDrag = (
    event: ReactPointerEvent<HTMLDivElement>,
    item: DiagramData['items'][number],
  ) => {
    if (!edit) return;
    event.preventDefault();
    event.stopPropagation();
    dragRef.current = {
      itemId: item.id,
      startX: item.x,
      startY: item.y,
      pointerX: event.clientX,
      pointerY: event.clientY,
    };
    setDragId(item.id);
    try {
      event.currentTarget.setPointerCapture(event.pointerId);
    } catch {
      // 合成事件或非活跃指针没有 capture，窗口监听仍然能接管拖动。
    }
  };

  useEffect(() => {
    if (!dragId) return;
    const handleMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      const rect = previewRef.current?.getBoundingClientRect();
      const api = editRef.current;
      if (!api || !drag || !rect || !rect.width || !rect.height) return;
      event.preventDefault();
      const dx = ((event.clientX - drag.pointerX) / rect.width) * 100;
      const dy = ((event.clientY - drag.pointerY) / rect.height) * 100;
      api.onMoveItem(
        id,
        drag.itemId,
        clampPosition(drag.startX + dx),
        clampPosition(drag.startY + dy),
      );
    };
    const handleUp = () => {
      dragRef.current = null;
      setDragId(null);
    };
    window.addEventListener('pointermove', handleMove);
    window.addEventListener('pointerup', handleUp);
    window.addEventListener('pointercancel', handleUp);
    return () => {
      window.removeEventListener('pointermove', handleMove);
      window.removeEventListener('pointerup', handleUp);
      window.removeEventListener('pointercancel', handleUp);
    };
  }, [dragId, id]);

  return (
    <BoardFrame
      id={id}
      kind={`diagram diagram-${type}`}
      icon={meta.icon}
      title={data.title || t(meta.fallback)}
      badge={t(meta.badge)}
      selected={selected}
      draggable={draggable}
      hint={t(meta.hint)}
    >
      <div
        className={`diagram-preview diagram-style-${type}`}
        ref={previewRef}
      >
        <svg
          className="diagram-links"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
        >
          {data.links.map((link) => {
            const from = byId.get(link.from);
            const to = byId.get(link.to);
            if (!from || !to) return null;
            return (
              <line
                key={link.id}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
        </svg>

        {data.links.map((link) => {
          const from = byId.get(link.from);
          const to = byId.get(link.to);
          if (!from || !to || !link.label) return null;
          return (
            <span
              className="diagram-link-label"
              key={`label-${link.id}`}
              style={{
                left: `${(from.x + to.x) / 2}%`,
                top: `${(from.y + to.y) / 2}%`,
              }}
            >
              {link.label}
            </span>
          );
        })}

        {data.items.map((item) => (
          <div
            className={`diagram-item kind-${item.kind} ${
              edit ? 'is-editable' : ''
            } ${dragId === item.id ? 'is-dragging' : ''}`}
            key={item.id}
            style={{ left: `${item.x}%`, top: `${item.y}%` }}
            onPointerDown={(event) => beginDrag(event, item)}
            title={edit ? t('拖动调整位置') : undefined}
          >
            <strong>{item.label || t('未命名')}</strong>
            {item.note && <small>{item.note}</small>}
          </div>
        ))}
      </div>
    </BoardFrame>
  );
});

/* ------------------------------------------------------------------ */
/* 战斗公式 / 数值曲线                                                  */
/* ------------------------------------------------------------------ */

export const FormulaNodeView = memo(function FormulaNodeView({
  id,
  data,
  selected,
  draggable,
}: NodeProps<Node<FormulaData>>) {
  const values = data.values.length ? data.values : [0];
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = max - min || 1;
  const points = values
    .map((value, index) => {
      const x = values.length === 1 ? 50 : (index / (values.length - 1)) * 100;
      const y = 56 - ((value - min) / range) * 48;
      return `${x.toFixed(2)},${y.toFixed(2)}`;
    })
    .join(' ');
  const area = `0,60 ${points} 100,60`;

  return (
    <BoardFrame
      id={id}
      kind="diagram formula"
      icon={Sigma}
      title={data.title || t('数值曲线')}
      badge={t('{count} 点', { count: values.length })}
      selected={selected}
      draggable={draggable}
      hint={t('双击编辑公式与曲线数值')}
    >
      <div className="formula-preview">
        <code className="formula-line">
          {data.formula || 'damage = attack × multiplier'}
        </code>
        <div className="formula-chart">
          <svg viewBox="0 0 100 60" preserveAspectRatio="none" aria-hidden>
            <defs>
              <linearGradient
                id={`formula-fill-${id}`}
                x1="0"
                y1="0"
                x2="0"
                y2="1"
              >
                <stop offset="0%" stopColor="#cf755e" stopOpacity="0.32" />
                <stop offset="100%" stopColor="#cf755e" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {[14, 30, 46].map((y) => (
              <line
                key={y}
                x1="0"
                y1={y}
                x2="100"
                y2={y}
                className="formula-grid"
                vectorEffect="non-scaling-stroke"
              />
            ))}
            <polygon points={area} fill={`url(#formula-fill-${id})`} />
            <polyline
              points={points}
              className="formula-line-path"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
          <span className="formula-y-label">{data.yLabel}</span>
          <span className="formula-x-label">{data.xLabel}</span>
        </div>
        <div className="formula-values">
          <span>0</span>
          <span>{t('峰值 {max}', { max })}</span>
          <span>{data.xLabel} →</span>
        </div>
      </div>
    </BoardFrame>
  );
});
