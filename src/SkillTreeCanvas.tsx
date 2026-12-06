import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Crosshair,
  Minus,
  MousePointer2,
  Plus,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { SkillItem, SkillTreeData } from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 技能树画布：无限层级、平移缩放、拖拽排版、前置连线                     */
/* ------------------------------------------------------------------ */

const NODE_W = 172;
const NODE_H = 66;
const COL_W = 216;
const ROW_H = 86;
const PAD = 30;
const HEADER = 34;

type View = { x: number; y: number; scale: number };

type Selection =
  | { kind: 'skill'; id: string }
  | { kind: 'link'; id: string }
  | null;

function tierOf(skill: SkillItem): number {
  return Math.max(0, Math.round(skill.tier || 0));
}

function linkId(from: string, to: string): string {
  return `${from}->${to}`;
}

/** 从某个技能沿 requires 往上找所有祖先，用于阻止环。 */
function ancestorsOf(skills: SkillItem[], id: string): Set<string> {
  const byId = new Map(skills.map((skill) => [skill.id, skill]));
  const found = new Set<string>();
  const queue = [...(byId.get(id)?.requires ?? [])];
  while (queue.length) {
    const current = queue.pop();
    if (!current || found.has(current)) continue;
    found.add(current);
    queue.push(...(byId.get(current)?.requires ?? []));
  }
  return found;
}

function clampScale(value: number): number {
  return Math.min(2.2, Math.max(0.3, value));
}

export function SkillTreeCanvas({
  data,
  onChange,
}: {
  data: SkillTreeData;
  onChange: (patch: Partial<SkillTreeData>) => void;
}) {
  const skills = useMemo(
    () => (Array.isArray(data.skills) ? data.skills : []),
    [data.skills],
  );
  const viewportRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const viewRef = useRef(view);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [dropTier, setDropTier] = useState<number | null>(null);
  const [selection, setSelection] = useState<Selection>(null);
  const [editing, setEditing] = useState<{ id: string; value: string } | null>(
    null,
  );
  const [linking, setLinking] = useState<{
    fromId: string;
    point: { x: number; y: number };
  } | null>(null);
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef<number | null>(null);
  const stopInteraction = useRef<(() => void) | null>(null);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(
    () => () => {
      stopInteraction.current?.();
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    },
    [],
  );

  const notify = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 2600);
  }, []);

  const maxTier = skills.reduce((max, skill) => Math.max(max, tierOf(skill)), 0);
  const tierCount = Math.max(
    1,
    Number(data.tiers) || 0,
    maxTier + 1,
  );
  const perTier = useMemo(() => {
    const counts = new Map<number, number>();
    for (const skill of skills) {
      const tier = tierOf(skill);
      counts.set(tier, (counts.get(tier) ?? 0) + 1);
    }
    return counts;
  }, [skills]);
  const tallest = Math.max(1, ...perTier.values());
  const worldWidth = PAD * 2 + tierCount * COL_W;
  const worldHeight = Math.max(
    420,
    PAD * 2 + HEADER + tallest * ROW_H,
  );

  /** id → 舞台坐标；同层顺序就是 skills 数组里的顺序。 */
  const layout = useMemo(() => {
    const map = new Map<string, { x: number; y: number; index: number }>();
    const cursor = new Map<number, number>();
    for (const skill of skills) {
      const tier = tierOf(skill);
      const index = cursor.get(tier) ?? 0;
      cursor.set(tier, index + 1);
      map.set(skill.id, {
        x: PAD + tier * COL_W,
        y: PAD + HEADER + index * ROW_H,
        index,
      });
    }
    return map;
  }, [skills]);

  const byId = useMemo(
    () => new Map(skills.map((skill) => [skill.id, skill])),
    [skills],
  );

  const links = useMemo(() => {
    const list: { id: string; from: string; to: string }[] = [];
    for (const skill of skills) {
      for (const from of skill.requires ?? []) {
        if (byId.has(from)) {
          list.push({ id: linkId(from, skill.id), from, to: skill.id });
        }
      }
    }
    return list;
  }, [skills, byId]);

  /* ----------------------------- 视图变换 ----------------------------- */

  const toWorld = useCallback((clientX: number, clientY: number) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    const current = viewRef.current;
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - current.x) / current.scale,
      y: (clientY - rect.top - current.y) / current.scale,
    };
  }, []);

  const zoomAt = useCallback((factor: number, sx: number, sy: number) => {
    setView((current) => {
      const scale = clampScale(current.scale * factor);
      if (scale === current.scale) return current;
      const worldX = (sx - current.x) / current.scale;
      const worldY = (sy - current.y) / current.scale;
      return {
        scale,
        x: sx - worldX * scale,
        y: sy - worldY * scale,
      };
    });
  }, []);

  const fitView = useCallback(() => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return;
    const scale = clampScale(
      Math.min(
        (rect.width - 24) / worldWidth,
        (rect.height - 24) / worldHeight,
        1.3,
      ),
    );
    setView({
      scale,
      x: (rect.width - worldWidth * scale) / 2,
      y: (rect.height - worldHeight * scale) / 2,
    });
  }, [worldWidth, worldHeight]);

  useEffect(() => {
    fitView();
    // 打开编辑器时先适配一次；之后由用户自己平移缩放。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      if (event.ctrlKey || event.metaKey) {
        zoomAt(
          Math.exp(-event.deltaY * 0.0015),
          event.clientX - rect.left,
          event.clientY - rect.top,
        );
      } else {
        setView((current) => ({
          ...current,
          x: current.x - event.deltaX,
          y: current.y - event.deltaY,
        }));
      }
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.code === 'Space') setSpaceHeld(true);
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === 'Space') setSpaceHeld(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  /* ----------------------------- 平移 ----------------------------- */

  const startPan = useCallback((event: ReactPointerEvent) => {
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY };
    const origin = { ...viewRef.current };
    const move = (moveEvent: PointerEvent) => {
      setView({
        ...origin,
        x: origin.x + moveEvent.clientX - start.x,
        y: origin.y + moveEvent.clientY - start.y,
      });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      stopInteraction.current = null;
    };
    stopInteraction.current?.();
    stopInteraction.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }, []);

  /* ----------------------------- 拖拽节点 ----------------------------- */

  const onNodePointerDown = useCallback(
    (event: ReactPointerEvent, skill: SkillItem) => {
      if (event.button !== 0 || spaceHeld) {
        if (event.button === 1 || spaceHeld) startPan(event);
        return;
      }
      event.stopPropagation();
      setSelection({ kind: 'skill', id: skill.id });
      const start = toWorld(event.clientX, event.clientY);
      const base = skills;
      let moved = false;

      const move = (moveEvent: PointerEvent) => {
        const point = toWorld(moveEvent.clientX, moveEvent.clientY);
        if (
          !moved &&
          Math.hypot(point.x - start.x, point.y - start.y) < 4
        ) {
          return;
        }
        moved = true;
        const tier = Math.max(
          0,
          Math.round((point.x - PAD - NODE_W / 2) / COL_W),
        );
        setDropTier(tier);

        const without = base.filter((item) => item.id !== skill.id);
        const siblings = without.filter((item) => tierOf(item) === tier);
        let insertIndex = siblings.length;
        for (let index = 0; index < siblings.length; index += 1) {
          const centerY = PAD + HEADER + index * ROW_H + NODE_H / 2;
          if (point.y < centerY) {
            insertIndex = index;
            break;
          }
        }
        let arrayIndex: number;
        if (insertIndex === 0) {
          const first = siblings[0];
          arrayIndex = first ? without.indexOf(first) : without.length;
        } else {
          arrayIndex = without.indexOf(siblings[insertIndex - 1]) + 1;
        }
        const next = [...without];
        next.splice(arrayIndex, 0, { ...skill, tier });
        onChange({ skills: next });
      };

      const up = () => {
        setDropTier(null);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        stopInteraction.current = null;
      };
      stopInteraction.current?.();
      stopInteraction.current = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    },
    [onChange, skills, spaceHeld, startPan, toWorld],
  );

  /* ----------------------------- 连线 ----------------------------- */

  const onAnchorPointerDown = useCallback(
    (event: ReactPointerEvent, skill: SkillItem) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      setSelection({ kind: 'skill', id: skill.id });
      const point = toWorld(event.clientX, event.clientY);
      setLinking({ fromId: skill.id, point });

      const move = (moveEvent: PointerEvent) => {
        setLinking({
          fromId: skill.id,
          point: toWorld(moveEvent.clientX, moveEvent.clientY),
        });
      };
      const up = (upEvent: PointerEvent) => {
        const hit = document
          .elementFromPoint(upEvent.clientX, upEvent.clientY)
          ?.closest('[data-skill-id]') as HTMLElement | null;
        const targetId = hit?.dataset.skillId;
        if (targetId && targetId !== skill.id) {
          const target = skills.find((item) => item.id === targetId);
          if (target) {
            if ((target.requires ?? []).includes(skill.id)) {
              // 已经连过，静默忽略。
            } else if (
              ancestorsOf(skills, skill.id).has(targetId)
            ) {
              notify(t('这两条前置关系会形成环，已取消'));
            } else {
              onChange({
                skills: skills.map((item) =>
                  item.id === targetId
                    ? {
                        ...item,
                        requires: [...(item.requires ?? []), skill.id],
                      }
                    : item,
                ),
              });
            }
          }
        }
        setLinking(null);
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        stopInteraction.current = null;
      };
      stopInteraction.current?.();
      stopInteraction.current = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    },
    [notify, onChange, skills, toWorld],
  );

  /* ----------------------------- 编辑动作 ----------------------------- */

  const removeSkill = useCallback(
    (id: string) => {
      onChange({
        skills: skills
          .filter((skill) => skill.id !== id)
          .map((skill) => ({
            ...skill,
            requires: (skill.requires ?? []).filter((from) => from !== id),
          })),
      });
      setSelection(null);
    },
    [onChange, skills],
  );

  const removeLink = useCallback(
    (from: string, to: string) => {
      onChange({
        skills: skills.map((skill) =>
          skill.id === to
            ? {
                ...skill,
                requires: (skill.requires ?? []).filter(
                  (item) => item !== from,
                ),
              }
            : skill,
        ),
      });
      setSelection(null);
    },
    [onChange, skills],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }
      if (event.key !== 'Delete' && event.key !== 'Backspace') return;
      if (!selection) return;
      event.preventDefault();
      if (selection.kind === 'skill') removeSkill(selection.id);
      else {
        const [from, to] = selection.id.split('->');
        if (from && to) removeLink(from, to);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [removeLink, removeSkill, selection]);

  const commitName = (id: string) => {
    if (!editing || editing.id !== id) return;
    onChange({
      skills: skills.map((skill) =>
        skill.id === id ? { ...skill, name: editing.value } : skill,
      ),
    });
    setEditing(null);
  };

  const addSkill = useCallback(() => {
    const selected =
      selection?.kind === 'skill' ? byId.get(selection.id) : undefined;
    const tier = selected ? tierOf(selected) : 0;
    const skill: SkillItem = {
      id: `skill-${crypto.randomUUID()}`,
      name: t('新技能'),
      tier,
      cost: '1 点',
    };
    onChange({ skills: [...skills, skill] });
    setSelection({ kind: 'skill', id: skill.id });
  }, [byId, onChange, selection, skills]);

  const addTier = useCallback(() => {
    onChange({ tiers: tierCount + 1 });
  }, [onChange, tierCount]);

  const removeTier = useCallback(() => {
    if (tierCount <= 1) return;
    if ((perTier.get(tierCount - 1) ?? 0) > 0) {
      notify(t('最后一层还有技能，先移走再删层级'));
      return;
    }
    onChange({ tiers: tierCount - 1 });
  }, [notify, onChange, perTier, tierCount]);

  /* ------------------------------ 渲染 ------------------------------ */

  const nodePosition = (id: string) =>
    layout.get(id) ?? { x: PAD, y: PAD + HEADER, index: 0 };

  return (
    <div className="design-canvas">
      <div className="design-canvas-toolbar">
        <button type="button" onClick={addSkill} title={t('添加技能')}>
          <Plus size={13} />
          {t('技能')}
        </button>
        <button type="button" onClick={addTier} title={t('添加一层')}>
          <Plus size={13} />
          {t('层')}
        </button>
        <button
          type="button"
          onClick={removeTier}
          disabled={tierCount <= 1}
          title={t('删除最后一层')}
        >
          <Minus size={13} />
        </button>
        <span className="design-canvas-divider" />
        <button
          type="button"
          onClick={() =>
            zoomAt(1 / 1.2, (viewportRef.current?.clientWidth ?? 0) / 2, (viewportRef.current?.clientHeight ?? 0) / 2)
          }
          title={t('缩小')}
        >
          <ZoomOut size={13} />
        </button>
        <span className="design-zoom-value">{Math.round(view.scale * 100)}%</span>
        <button
          type="button"
          onClick={() =>
            zoomAt(1.2, (viewportRef.current?.clientWidth ?? 0) / 2, (viewportRef.current?.clientHeight ?? 0) / 2)
          }
          title={t('放大')}
        >
          <ZoomIn size={13} />
        </button>
        <button type="button" onClick={fitView} title={t('适配视图')}>
          <Crosshair size={13} />
        </button>
        <span className="design-canvas-hint">
          <MousePointer2 size={11} />
          {t('空格 / 中键平移 · Ctrl+滚轮缩放 · 右侧圆点拖出前置线')}
        </span>
      </div>

      <div
        ref={viewportRef}
        className={`design-canvas-viewport ${spaceHeld ? 'is-panning' : ''}`}
        onPointerDown={(event) => {
          if (event.button === 1 || spaceHeld) {
            startPan(event);
            return;
          }
          setSelection(null);
        }}
        style={{
          backgroundSize: `${22 * view.scale}px ${22 * view.scale}px`,
          backgroundPosition: `${view.x}px ${view.y}px`,
        }}
      >
        <div
          className="design-canvas-world"
          style={{
            width: worldWidth,
            height: worldHeight,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        >
          {Array.from({ length: tierCount }, (_, tier) => (
            <div
              key={tier}
              className={`skill-column ${dropTier === tier ? 'is-drop' : ''}`}
              style={{ left: PAD + tier * COL_W - 8, width: COL_W - 8 }}
            >
              <span>
                {tier === 0 ? t('起点') : t('第 {n} 层', { n: tier + 1 })}
              </span>
            </div>
          ))}

          <svg
            className="skill-links"
            width={worldWidth}
            height={worldHeight}
          >
            <defs>
              <marker
                id="skill-arrow"
                viewBox="0 0 9 8"
                refX="8"
                refY="4"
                markerWidth="8"
                markerHeight="7"
                markerUnits="userSpaceOnUse"
                orient="auto"
              >
                <path d="M0,0 L9,4 L0,8 Z" fill="#c9a077" />
              </marker>
              <marker
                id="skill-arrow-active"
                viewBox="0 0 9 8"
                refX="8"
                refY="4"
                markerWidth="8"
                markerHeight="7"
                markerUnits="userSpaceOnUse"
                orient="auto"
              >
                <path d="M0,0 L9,4 L0,8 Z" fill="#cf755e" />
              </marker>
            </defs>
            {links.map((link) => {
              const from = nodePosition(link.from);
              const to = nodePosition(link.to);
              const x1 = from.x + NODE_W;
              const y1 = from.y + NODE_H / 2;
              const x2 = to.x;
              const y2 = to.y + NODE_H / 2;
              const bend = Math.max(36, Math.abs(x2 - x1) * 0.45);
              const d = `M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`;
              const active = selection?.kind === 'link' && selection.id === link.id;
              return (
                <g key={link.id}>
                  <path
                    d={d}
                    className="skill-link-hit"
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      setSelection({ kind: 'link', id: link.id });
                    }}
                  />
                  <path
                    d={d}
                    className={`skill-link ${active ? 'is-active' : ''}`}
                    markerEnd={`url(#${active ? 'skill-arrow-active' : 'skill-arrow'})`}
                    style={{ pointerEvents: 'none' }}
                  />
                </g>
              );
            })}
            {linking &&
              (() => {
                const from = nodePosition(linking.fromId);
                const x1 = from.x + NODE_W;
                const y1 = from.y + NODE_H / 2;
                const x2 = linking.point.x;
                const y2 = linking.point.y;
                const bend = Math.max(30, Math.abs(x2 - x1) * 0.45);
                return (
                  <path
                    className="skill-link is-draft"
                    d={`M ${x1} ${y1} C ${x1 + bend} ${y1}, ${x2 - bend} ${y2}, ${x2} ${y2}`}
                  />
                );
              })()}
          </svg>

          {skills.map((skill) => {
            const position = nodePosition(skill.id);
            const selected =
              selection?.kind === 'skill' && selection.id === skill.id;
            const requires = (skill.requires ?? []).filter((id) =>
              byId.has(id),
            ).length;
            return (
              <div
                key={skill.id}
                data-skill-id={skill.id}
                data-tier={tierOf(skill)}
                className={`skill-node ${selected ? 'is-selected' : ''}`}
                style={{ left: position.x, top: position.y }}
                onPointerDown={(event) => onNodePointerDown(event, skill)}
              >
                <span className="skill-node-tier">
                  {tierOf(skill) === 0
                    ? t('起点')
                    : t('第 {n} 层', { n: tierOf(skill) + 1 })}
                </span>
                {editing?.id === skill.id ? (
                  <input
                    className="canvas-inline-input"
                    autoFocus
                    value={editing.value}
                    onChange={(event) =>
                      setEditing({ id: skill.id, value: event.target.value })
                    }
                    onBlur={() => commitName(skill.id)}
                    onKeyDown={(event) => {
                      event.stopPropagation();
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        commitName(skill.id);
                      } else if (event.key === 'Escape') {
                        event.preventDefault();
                        setEditing(null);
                      }
                    }}
                  />
                ) : (
                  <strong
                    onDoubleClick={(event) => {
                      event.stopPropagation();
                      setEditing({ id: skill.id, value: skill.name });
                    }}
                  >
                    {skill.name || t('新技能')}
                  </strong>
                )}
                <small>
                  {skill.cost || '—'}
                  {requires > 0 ? ` · ${t('{count} 个前置', { count: requires })}` : ''}
                </small>
                <span
                  className="skill-node-anchor"
                  title={t('拖到另一个技能，建立前置关系')}
                  onPointerDown={(event) => onAnchorPointerDown(event, skill)}
                />
              </div>
            );
          })}
        </div>

        {notice && <div className="design-canvas-notice">{notice}</div>}
      </div>
    </div>
  );
}
