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
  Diamond,
  LayoutGrid,
  MousePointer2,
  Plus,
  Square,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { FlowData, FlowLink, FlowStep, FlowStepKind } from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 流程图画布：平移缩放、自由拖拽、手动连线、判断分支                    */
/* ------------------------------------------------------------------ */

const PAD = 40;
const HEADER = 36;
const GRID = 20;

const NODE_SIZE: Record<FlowStepKind, { width: number; height: number }> = {
  start: { width: 150, height: 46 },
  step: { width: 184, height: 62 },
  decision: { width: 156, height: 100 },
  end: { width: 150, height: 46 },
};

const KIND_LABEL: Record<FlowStepKind, string> = {
  start: '开始',
  step: '步骤',
  decision: '判断',
  end: '结束',
};

type View = { x: number; y: number; scale: number };
type Port = 'top' | 'right' | 'bottom' | 'left';

type Positioned = {
  step: FlowStep;
  index: number;
  x: number;
  y: number;
};

type EdgeRef = { from: string; to: string; index: number; label: string };

type Selection =
  | { kind: 'node'; id: string }
  | { kind: 'edge'; from: string; to: string; index: number }
  | null;

function clampScale(value: number): number {
  return Math.min(2.2, Math.max(0.3, value));
}

function defaultPosition(index: number): { x: number; y: number } {
  return { x: PAD + 80, y: PAD + HEADER + index * 112 };
}

function sizeOf(kind: FlowStepKind) {
  return NODE_SIZE[kind] ?? NODE_SIZE.step;
}

/** 旧数据没有 next 时，沿用“连到下一条”的线性流程。 */
function effectiveNext(
  steps: FlowStep[],
  index: number,
  step: FlowStep,
): FlowLink[] {
  if (Array.isArray(step.next)) return step.next;
  const following = steps[index + 1];
  return following ? [{ to: following.id }] : [];
}

function portPoint(
  position: { x: number; y: number },
  kind: FlowStepKind,
  port: Port,
): { x: number; y: number } {
  const size = sizeOf(kind);
  const cx = position.x + size.width / 2;
  const cy = position.y + size.height / 2;
  if (port === 'top') return { x: cx, y: position.y };
  if (port === 'bottom') return { x: cx, y: position.y + size.height };
  if (port === 'left') return { x: position.x, y: cy };
  return { x: position.x + size.width, y: cy };
}

export function FlowCanvas({
  data,
  onChange,
}: {
  data: FlowData;
  onChange: (patch: Partial<FlowData>) => void;
}) {
  const steps = useMemo(
    () => (Array.isArray(data.steps) ? data.steps : []),
    [data.steps],
  );
  const viewportRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const viewRef = useRef(view);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [selection, setSelection] = useState<Selection>(null);
  const [editing, setEditing] = useState<
    | { kind: 'node'; id: string; value: string }
    | { kind: 'edge'; from: string; index: number; value: string }
    | null
  >(null);
  const [linking, setLinking] = useState<{
    fromId: string;
    port: Port;
    point: { x: number; y: number };
  } | null>(null);
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({
    x: null,
    y: null,
  });
  const stopInteraction = useRef<(() => void) | null>(null);
  const stepsRef = useRef(steps);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    stepsRef.current = steps;
  }, [steps]);

  useEffect(
    () => () => {
      stopInteraction.current?.();
    },
    [],
  );

  const positioned = useMemo<Positioned[]>(
    () =>
      steps.map((step, index) => {
        const fallback = defaultPosition(index);
        return {
          step,
          index,
          x: typeof step.x === 'number' ? step.x : fallback.x,
          y: typeof step.y === 'number' ? step.y : fallback.y,
        };
      }),
    [steps],
  );

  const byId = useMemo(
    () => new Map(positioned.map((entry) => [entry.step.id, entry])),
    [positioned],
  );

  const edges = useMemo<EdgeRef[]>(() => {
    const list: EdgeRef[] = [];
    steps.forEach((step, index) => {
      effectiveNext(steps, index, step).forEach((link, linkIndex) => {
        if (!byId.has(link.to)) return;
        list.push({
          from: step.id,
          to: link.to,
          index: linkIndex,
          label: link.label ?? '',
        });
      });
    });
    return list;
  }, [byId, steps]);

  const worldWidth =
    Math.max(640, ...positioned.map((entry) => entry.x + sizeOf(entry.step.kind).width + PAD));
  const worldHeight =
    Math.max(420, ...positioned.map((entry) => entry.y + sizeOf(entry.step.kind).height + PAD));

  /* ----------------------------- 视图 ----------------------------- */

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
      return { scale, x: sx - worldX * scale, y: sy - worldY * scale };
    });
  }, []);

  const fitView = useCallback(() => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect?.width || !rect?.height) return;
    const scale = clampScale(
      Math.min((rect.width - 24) / worldWidth, (rect.height - 24) / worldHeight, 1.3),
    );
    setView({
      scale,
      x: (rect.width - worldWidth * scale) / 2,
      y: (rect.height - worldHeight * scale) / 2,
    });
  }, [worldHeight, worldWidth]);

  useEffect(() => {
    fitView();
    // 打开编辑器时适配一次，之后交给用户。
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

  /* ----------------------------- 拖动节点 ----------------------------- */

  const onNodePointerDown = useCallback(
    (event: ReactPointerEvent, entry: Positioned) => {
      if (event.button !== 0 || spaceHeld) {
        if (event.button === 1 || spaceHeld) startPan(event);
        return;
      }
      event.stopPropagation();
      setSelection({ kind: 'node', id: entry.step.id });
      const start = toWorld(event.clientX, event.clientY);
      const origin = { x: entry.x, y: entry.y };
      const size = sizeOf(entry.step.kind);
      const others = positioned.filter((item) => item.step.id !== entry.step.id);
      let moved = false;

      const move = (moveEvent: PointerEvent) => {
        const point = toWorld(moveEvent.clientX, moveEvent.clientY);
        if (!moved && Math.hypot(point.x - start.x, point.y - start.y) < 4) {
          return;
        }
        moved = true;
        let x = origin.x + point.x - start.x;
        let y = origin.y + point.y - start.y;

        // 对齐辅助线：边缘和中心互相吸附。
        const xLines = others.flatMap((item) => {
          const width = sizeOf(item.step.kind).width;
          return [item.x, item.x + width / 2, item.x + width];
        });
        const yLines = others.flatMap((item) => {
          const height = sizeOf(item.step.kind).height;
          return [item.y, item.y + height / 2, item.y + height];
        });
        // 先在所有候选线里找出最小偏移，最后只吸附一次，避免连续叠加。
        const ownXs = [x, x + size.width / 2, x + size.width];
        const ownYs = [y, y + size.height / 2, y + size.height];
        let guideX: number | null = null;
        let guideY: number | null = null;
        let bestX = 7;
        let snapX = 0;
        for (const line of xLines) {
          for (const own of ownXs) {
            const delta = line - own;
            if (Math.abs(delta) < bestX) {
              bestX = Math.abs(delta);
              guideX = line;
              snapX = delta;
            }
          }
        }
        let bestY = 7;
        let snapY = 0;
        for (const line of yLines) {
          for (const own of ownYs) {
            const delta = line - own;
            if (Math.abs(delta) < bestY) {
              bestY = Math.abs(delta);
              guideY = line;
              snapY = delta;
            }
          }
        }
        x += snapX;
        y += snapY;
        setGuides({ x: guideX, y: guideY });
        onChange({
          steps: stepsRef.current.map((step) =>
            step.id === entry.step.id
              ? { ...step, x: Math.round(x), y: Math.round(y) }
              : step,
          ),
        });
      };

      const up = () => {
        setGuides({ x: null, y: null });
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
    [onChange, positioned, spaceHeld, startPan, toWorld],
  );

  /* ----------------------------- 连线 ----------------------------- */

  const onPortPointerDown = useCallback(
    (
      event: ReactPointerEvent,
      entry: Positioned,
      port: Port,
    ) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      setSelection({ kind: 'node', id: entry.step.id });
      setLinking({
        fromId: entry.step.id,
        port,
        point: portPoint(entry, entry.step.kind, port),
      });

      const move = (moveEvent: PointerEvent) => {
        setLinking({
          fromId: entry.step.id,
          port,
          point: toWorld(moveEvent.clientX, moveEvent.clientY),
        });
      };
      const up = (upEvent: PointerEvent) => {
        const hit = document
          .elementFromPoint(upEvent.clientX, upEvent.clientY)
          ?.closest('[data-flow-id]') as HTMLElement | null;
        const targetId = hit?.dataset.flowId;
        if (targetId && targetId !== entry.step.id) {
          const current = stepsRef.current;
          const index = current.findIndex((step) => step.id === entry.step.id);
          const source = current[index];
          if (source) {
            const existing = effectiveNext(current, index, source);
            if (!existing.some((link) => link.to === targetId)) {
              const label =
                source.kind === 'decision'
                  ? !existing.some((link) => link.label === t('是'))
                    ? t('是')
                    : !existing.some((link) => link.label === t('否'))
                      ? t('否')
                      : ''
                  : '';
              onChange({
                steps: current.map((step) =>
                  step.id === source.id
                    ? {
                        ...step,
                        next: [...existing, { to: targetId, label }],
                      }
                    : step,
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
    [onChange, toWorld],
  );

  /* ----------------------------- 删除 / 标签 ----------------------------- */

  const removeSelection = useCallback(() => {
    const current = stepsRef.current;
    if (!selection) return;
    if (selection.kind === 'node') {
      onChange({
        steps: current
          .filter((step) => step.id !== selection.id)
          .map((step) => ({
            ...step,
            next: (step.next ?? []).filter(
              (link) => link.to !== selection.id,
            ),
          })),
      });
      setSelection(null);
      return;
    }
    const index = current.findIndex((step) => step.id === selection.from);
    const source = current[index];
    if (!source) return;
    const next = effectiveNext(current, index, source).filter(
      (_link, linkIndex) => linkIndex !== selection.index,
    );
    onChange({
      steps: current.map((step) =>
        step.id === source.id ? { ...step, next } : step,
      ),
    });
    setSelection(null);
  }, [onChange, selection]);

  const updateEdgeLabel = useCallback(
    (label: string) => {
      if (selection?.kind !== 'edge') return;
      const current = stepsRef.current;
      const index = current.findIndex((step) => step.id === selection.from);
      const source = current[index];
      if (!source) return;
      const next = effectiveNext(current, index, source).map((link, linkIndex) =>
        linkIndex === selection.index ? { ...link, label } : link,
      );
      onChange({
        steps: current.map((step) =>
          step.id === source.id ? { ...step, next } : step,
        ),
      });
    },
    [onChange, selection],
  );

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        if (!selection) return;
        event.preventDefault();
        removeSelection();
      }
      if (event.key === 'Escape') setSelection(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [removeSelection, selection]);

  /** 按拓扑层级整理成倒树枝：分支并排，汇合回到同一层。 */
  const autoLayout = useCallback(() => {
    const current = stepsRef.current;
    if (!current.length) return;
    const known = new Set(current.map((step) => step.id));
    const edges = current.flatMap((step, index) =>
      effectiveNext(current, index, step)
        .filter((link) => known.has(link.to))
        .map((link) => ({ from: step.id, to: link.to })),
    );
    const indegree = new Map(current.map((step) => [step.id, 0]));
    for (const edge of edges) {
      indegree.set(edge.to, (indegree.get(edge.to) ?? 0) + 1);
    }
    const level = new Map<string, number>();
    const queue = current
      .filter((step) => (indegree.get(step.id) ?? 0) === 0)
      .map((step) => step.id);
    queue.forEach((id) => level.set(id, 0));
    while (queue.length) {
      const id = queue.shift()!;
      for (const edge of edges.filter((entry) => entry.from === id)) {
        indegree.set(edge.to, (indegree.get(edge.to) ?? 1) - 1);
        level.set(
          edge.to,
          Math.max(level.get(edge.to) ?? 0, (level.get(id) ?? 0) + 1),
        );
        if ((indegree.get(edge.to) ?? 0) <= 0) queue.push(edge.to);
      }
    }
    let fallback = Math.max(0, ...level.values()) + 1;
    for (const step of current) {
      if (level.has(step.id)) continue;
      level.set(step.id, fallback);
      fallback += 1;
    }
    const groups = new Map<number, FlowStep[]>();
    for (const step of current) {
      const depth = level.get(step.id) ?? 0;
      groups.set(depth, [...(groups.get(depth) ?? []), step]);
    }
    const widest = Math.max(...[...groups.values()].map((list) => list.length));
    const next = new Map<string, { x: number; y: number }>();
    for (const [depth, list] of [...groups].sort((a, b) => a[0] - b[0])) {
      list.sort(
        (a, b) =>
          (a.y ?? 0) - (b.y ?? 0) || (a.x ?? 0) - (b.x ?? 0),
      );
      const startX = PAD + ((widest - list.length) * 250) / 2;
      list.forEach((step, index) => {
        next.set(step.id, {
          x: startX + index * 250,
          y: PAD + HEADER + depth * 140,
        });
      });
    }
    onChange({
      steps: current.map((step) => ({ ...step, ...next.get(step.id) })),
    });
  }, [onChange]);

  const addStep = useCallback(
    (kind: FlowStepKind) => {
      const rect = viewportRef.current?.getBoundingClientRect();
      const center = rect
        ? toWorld(rect.left + rect.width / 2, rect.top + rect.height / 2)
        : { x: PAD + 200, y: PAD + 200 };
      const size = sizeOf(kind);
      const step: FlowStep = {
        id: `flow-${crypto.randomUUID()}`,
        label: kind === 'decision' ? t('新判断') : t('新步骤'),
        kind,
        x: Math.round(center.x - size.width / 2),
        y: Math.round(center.y - size.height / 2),
      };
      onChange({ steps: [...stepsRef.current, step] });
      setSelection({ kind: 'node', id: step.id });
    },
    [onChange, toWorld],
  );

  const selectedEdge = useMemo(() => {
    if (selection?.kind !== 'edge') return null;
    return (
      edges.find(
        (edge) =>
          edge.from === selection.from &&
          edge.to === selection.to &&
          edge.index === selection.index,
      ) ?? null
    );
  }, [edges, selection]);

  const commitNode = (id: string) => {
    if (editing?.kind !== 'node' || editing.id !== id) return;
    onChange({
      steps: steps.map((step) =>
        step.id === id ? { ...step, label: editing.value } : step,
      ),
    });
    setEditing(null);
  };

  const commitEdge = (from: string, index: number) => {
    if (editing?.kind !== 'edge') return;
    const currentSteps = steps;
    const sourceIndex = currentSteps.findIndex((step) => step.id === from);
    const source = currentSteps[sourceIndex];
    if (!source) return;
    const next = effectiveNext(currentSteps, sourceIndex, source).map(
      (link, linkIndex) =>
        linkIndex === index ? { ...link, label: editing.value } : link,
    );
    onChange({
      steps: currentSteps.map((step) =>
        step.id === from ? { ...step, next } : step,
      ),
    });
    setEditing(null);
  };

  const inlineInput = (
    value: string,
    onValue: (value: string) => void,
    onCommit: () => void,
  ) => (
    <input
      className="canvas-inline-input"
      autoFocus
      value={value}
      onChange={(event) => onValue(event.target.value)}
      onBlur={onCommit}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          onCommit();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          setEditing(null);
        }
      }}
    />
  );

  const renderEdge = (edge: EdgeRef) => {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) return null;
    const fromSize = sizeOf(from.step.kind);
    const toSize = sizeOf(to.step.kind);
    const source = {
      x: from.x + fromSize.width,
      y: from.y + fromSize.height / 2,
    };
    const target = { x: to.x, y: to.y + toSize.height / 2 };
    // 从右边出发、左边进入；目标在左边时绕一段再回来。
    const stub = 16;
    const midX = (source.x + stub + target.x) / 2;
    const d =
      target.x >= source.x
        ? `M ${source.x} ${source.y} H ${midX} V ${target.y} H ${target.x}`
        : `M ${source.x} ${source.y} H ${source.x + stub} V ${target.y} H ${target.x}`;
    const active =
      selection?.kind === 'edge' &&
      selection.from === edge.from &&
      selection.to === edge.to &&
      selection.index === edge.index;
    return (
      <g key={`${edge.from}->${edge.to}#${edge.index}`}>
        <path
          d={d}
          className="flow-canvas-link-hit"
          data-edge-from={edge.from}
          data-edge-to={edge.to}
          onPointerDown={(event) => {
            event.stopPropagation();
            setSelection({
              kind: 'edge',
              from: edge.from,
              to: edge.to,
              index: edge.index,
            });
          }}
        />
        <path
          d={d}
          className={`flow-canvas-link ${active ? 'is-active' : ''}`}
          markerEnd={`url(#${active ? 'flow-arrow-active' : 'flow-arrow'})`}
        />
        {editing?.kind === 'edge' &&
        editing.from === edge.from &&
        editing.index === edge.index ? (
          <foreignObject
            x={midX - 60}
            y={(source.y + target.y) / 2 - 11}
            width={120}
            height={24}
          >
            {inlineInput(
              editing.value,
              (value) =>
                setEditing({ kind: 'edge', from: edge.from, index: edge.index, value }),
              () => commitEdge(edge.from, edge.index),
            )}
          </foreignObject>
        ) : (
          edge.label && (
            <g
              className="flow-edge-label-group"
              transform={`translate(${midX} ${(source.y + target.y) / 2})`}
              onPointerDown={(event) => event.stopPropagation()}
              onDoubleClick={(event) => {
                event.stopPropagation();
                setEditing({
                  kind: 'edge',
                  from: edge.from,
                  index: edge.index,
                  value: edge.label,
                });
              }}
            >
              <rect
                x={-Math.max(24, edge.label.length * 5 + 8)}
                y={-8}
                width={Math.max(48, edge.label.length * 10 + 16)}
                height={16}
                rx={8}
              />
              <text textAnchor="middle" dy={3}>
                {edge.label}
              </text>
            </g>
          )
        )}
      </g>
    );
  };

  return (
    <div className="design-canvas">
      <div className="design-canvas-toolbar">
        <button type="button" onClick={() => addStep('step')} title={t('添加步骤')}>
          <Plus size={13} />
          <Square size={12} />
          {t('步骤')}
        </button>
        <button
          type="button"
          onClick={() => addStep('decision')}
          title={t('添加判断节点')}
        >
          <Plus size={13} />
          <Diamond size={12} />
          {t('判断')}
        </button>
        <button
          type="button"
          onClick={autoLayout}
          title={t('按连线自动排成倒树枝')}
        >
          <LayoutGrid size={12} />
          {t('自动整理')}
        </button>
        {selectedEdge && (
          <span className="flow-edge-editor">
            <input
              value={selectedEdge.label}
              placeholder={t('分支文字')}
              onChange={(event) => updateEdgeLabel(event.target.value)}
            />
            <button
              type="button"
              onClick={removeSelection}
              title={t('删除这条连线')}
            >
              <Trash2 size={12} />
            </button>
          </span>
        )}
        <span className="design-canvas-divider" />
        <button
          type="button"
          onClick={() =>
            zoomAt(
              1 / 1.2,
              (viewportRef.current?.clientWidth ?? 0) / 2,
              (viewportRef.current?.clientHeight ?? 0) / 2,
            )
          }
          title={t('缩小')}
        >
          <ZoomOut size={13} />
        </button>
        <span className="design-zoom-value">{Math.round(view.scale * 100)}%</span>
        <button
          type="button"
          onClick={() =>
            zoomAt(
              1.2,
              (viewportRef.current?.clientWidth ?? 0) / 2,
              (viewportRef.current?.clientHeight ?? 0) / 2,
            )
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
          {t('空格 / 中键平移 · Ctrl+滚轮缩放 · 从节点边缘圆点拖线')}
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
          backgroundSize: `${GRID * view.scale}px ${GRID * view.scale}px`,
          backgroundPosition: `${view.x}px ${view.y}px`,
        }}
      >
        <div
          className="design-canvas-world flow-canvas-world"
          style={{
            width: worldWidth,
            height: worldHeight,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        >
          <svg className="flow-canvas-links" width={worldWidth} height={worldHeight}>
            <defs>
              <marker
                id="flow-arrow"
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
                id="flow-arrow-active"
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
            {edges.map(renderEdge)}
            {linking &&
              (() => {
                const source = byId.get(linking.fromId);
                if (!source) return null;
                const from = portPoint(source, source.step.kind, linking.port);
                const stub = 16;
                const midX = (from.x + stub + linking.point.x) / 2;
                return (
                  <path
                    className="flow-canvas-link is-draft"
                    d={`M ${from.x} ${from.y} H ${midX} V ${linking.point.y} H ${linking.point.x}`}
                  />
                );
              })()}
          </svg>

          {guides.x !== null && (
            <span
              className="flow-guide flow-guide-x"
              style={{ left: guides.x, height: worldHeight }}
            />
          )}
          {guides.y !== null && (
            <span
              className="flow-guide flow-guide-y"
              style={{ top: guides.y, width: worldWidth }}
            />
          )}

          {positioned.map((entry) => {
            const size = sizeOf(entry.step.kind);
            const selected =
              selection?.kind === 'node' && selection.id === entry.step.id;
            return (
              <div
                key={entry.step.id}
                data-flow-id={entry.step.id}
                data-flow-kind={entry.step.kind}
                className={`flow-canvas-node kind-${entry.step.kind} ${
                  selected ? 'is-selected' : ''
                }`}
                style={{
                  left: entry.x,
                  top: entry.y,
                  width: size.width,
                  height: size.height,
                }}
                onPointerDown={(event) => onNodePointerDown(event, entry)}
              >
                {entry.step.kind === 'decision' && (
                  <svg
                    className="flow-diamond"
                    viewBox={`0 0 ${size.width} ${size.height}`}
                    preserveAspectRatio="none"
                  >
                    <polygon
                      points={`${size.width / 2},1 ${size.width - 1},${size.height / 2} ${size.width / 2},${size.height - 1} 1,${size.height / 2}`}
                    />
                  </svg>
                )}
                <span className="flow-canvas-kind">
                  {t(KIND_LABEL[entry.step.kind])}
                </span>
                {editing?.kind === 'node' && editing.id === entry.step.id ? (
                  inlineInput(
                    editing.value,
                    (value) =>
                      setEditing({ kind: 'node', id: entry.step.id, value }),
                    () => commitNode(entry.step.id),
                  )
                ) : (
                  <strong
                    onDoubleClick={(event) => {
                      event.stopPropagation();
                      setEditing({
                        kind: 'node',
                        id: entry.step.id,
                        value: entry.step.label,
                      });
                    }}
                  >
                    {entry.step.label || t('未命名步骤')}
                  </strong>
                )}
                {entry.step.note && <small>{entry.step.note}</small>}
                {(['top', 'right', 'bottom', 'left'] as Port[]).map((port) => (
                  <span
                    key={port}
                    className={`flow-port port-${port}`}
                    title={t('拖到另一个节点建立连线')}
                    onPointerDown={(event) =>
                      onPortPointerDown(event, entry, port)
                    }
                  />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
