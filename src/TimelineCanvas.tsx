import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { CalendarDays, Crosshair, Plus, ZoomIn, ZoomOut } from 'lucide-react';
import type { TimelineData, TimelinePhase } from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 时间线画布：拖拽 / 拉伸条形、缩放平移、今日线、依赖箭头、行排序        */
/* ------------------------------------------------------------------ */

const PAD = 28;
const HEADER = 34;
const ROW_H = 40;
const BAR_H = 20;
const UNIT_PX = 44;
const LABEL_W = 130;

type View = { x: number; y: number; scale: number };
type Drag =
  | {
      type: 'move' | 'start' | 'end';
      id: string;
      startX: number;
      origin: { start: number; end: number };
    }
  | { type: 'row'; id: string; startY: number }
  | { type: 'link'; from: string; point: { x: number; y: number } };

type Selection =
  | { kind: 'phase'; id: string }
  | { kind: 'link'; from: string; to: string }
  | null;

function clampScale(value: number): number {
  return Math.min(3, Math.max(0.35, value));
}

function unitMs(unit: string): number {
  const day = 86_400_000;
  if (unit.includes('月')) return day * 30.44;
  if (unit.includes('周') || unit.includes('星期')) return day * 7;
  if (unit.includes('年')) return day * 365;
  return day;
}

export function TimelineCanvas({
  data,
  onChange,
}: {
  data: TimelineData;
  onChange: (patch: Partial<TimelineData>) => void;
}) {
  const phases = useMemo(
    () => (Array.isArray(data.phases) ? data.phases : []),
    [data.phases],
  );
  const viewportRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const viewRef = useRef(view);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [selection, setSelection] = useState<Selection>(null);
  const [dragging, setDragging] = useState<Drag | null>(null);
  const [dropRow, setDropRow] = useState<number | null>(null);
  const stopInteraction = useRef<(() => void) | null>(null);
  const dataRef = useRef(data);
  const phaseRef = useRef(phases);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    dataRef.current = data;
    phaseRef.current = phases;
  }, [data, phases]);


  useEffect(
    () => () => {
      stopInteraction.current?.();
    },
    [],
  );

  const span = Math.max(
    6,
    ...phases.map((phase) => Math.max(phase.end, phase.start) + 2),
  );
  const worldWidth = LABEL_W + span * UNIT_PX + PAD;
  const worldHeight = HEADER + phases.length * ROW_H + PAD;

  const xForTime = useCallback(
    (time: number) => LABEL_W + time * UNIT_PX,
    [],
  );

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
      Math.min(
        (rect.width - 16) / worldWidth,
        (rect.height - 16) / worldHeight,
        1.4,
      ),
    );
    setView({
      scale,
      x: 8,
      y: Math.max(8, (rect.height - worldHeight * scale) / 2),
    });
  }, [worldHeight, worldWidth]);

  useEffect(() => {
    fitView();
    // 打开时适配一次。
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

  const updatePhase = useCallback(
    (id: string, patch: Partial<TimelinePhase>) => {
      onChange({
        phases: phaseRef.current.map((phase) =>
          phase.id === id ? { ...phase, ...patch } : phase,
        ),
      });
    },
    [onChange],
  );

  const onBarPointerDown = useCallback(
    (
      event: ReactPointerEvent,
      phase: TimelinePhase,
      type: 'move' | 'start' | 'end',
    ) => {
      if (event.button !== 0 || spaceHeld) {
        if (event.button === 1 || spaceHeld) startPan(event);
        return;
      }
      event.stopPropagation();
      setSelection({ kind: 'phase', id: phase.id });
      const drag: Drag = {
        type,
        id: phase.id,
        startX: event.clientX,
        origin: { start: phase.start, end: phase.end },
      };
      setDragging(drag);
      let last = drag.origin;
      const move = (moveEvent: PointerEvent) => {
        const scale = viewRef.current.scale;
        const delta = (moveEvent.clientX - drag.startX) / scale / UNIT_PX;
        const rounded = Math.round(delta * 2) / 2;
        if (type === 'move') {
          last = {
            start: Math.max(0, drag.origin.start + rounded),
            end: Math.max(0.5, drag.origin.end + rounded),
          };
        } else if (type === 'start') {
          last = {
            start: Math.max(
              0,
              Math.min(drag.origin.end - 0.5, drag.origin.start + rounded),
            ),
            end: drag.origin.end,
          };
        } else {
          last = {
            start: drag.origin.start,
            end: Math.max(
              drag.origin.start + 0.5,
              drag.origin.end + rounded,
            ),
          };
        }
        updatePhase(phase.id, last);
      };
      const up = () => {
        setDragging(null);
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
    [spaceHeld, startPan, updatePhase],
  );

  const onRowPointerDown = useCallback(
    (event: ReactPointerEvent, phase: TimelinePhase) => {
      if (event.button !== 0 || spaceHeld) return;
      event.stopPropagation();
      setSelection({ kind: 'phase', id: phase.id });
      const startY = event.clientY;
      const move = (moveEvent: PointerEvent) => {
        const scale = viewRef.current.scale;
        const delta = Math.round((moveEvent.clientY - startY) / scale / ROW_H);
        const from = phaseRef.current.findIndex(
          (entry) => entry.id === phase.id,
        );
        const to = Math.max(
          0,
          Math.min(phaseRef.current.length - 1, from + delta),
        );
        setDropRow(to);
        if (to === from) return;
        const next = [...phaseRef.current];
        const [moved] = next.splice(from, 1);
        next.splice(to, 0, moved);
        onChange({ phases: next });
      };
      const up = () => {
        setDropRow(null);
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
    [onChange, spaceHeld],
  );

  const onPortPointerDown = useCallback(
    (event: ReactPointerEvent, phase: TimelinePhase) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      setSelection({ kind: 'phase', id: phase.id });
      const point = toWorld(event.clientX, event.clientY);
      setDragging({ type: 'link', from: phase.id, point });
      const move = (moveEvent: PointerEvent) => {
        setDragging({
          type: 'link',
          from: phase.id,
          point: toWorld(moveEvent.clientX, moveEvent.clientY),
        });
      };
      const up = (upEvent: PointerEvent) => {
        const hit = document
          .elementFromPoint(upEvent.clientX, upEvent.clientY)
          ?.closest('[data-phase-id]') as HTMLElement | null;
        const targetId = hit?.dataset.phaseId;
        if (targetId && targetId !== phase.id) {
          const target = phaseRef.current.find(
            (entry) => entry.id === targetId,
          );
          if (target && !(target.deps ?? []).includes(phase.id)) {
            onChange({
              phases: phaseRef.current.map((entry) =>
                entry.id === targetId
                  ? { ...entry, deps: [...(entry.deps ?? []), phase.id] }
                  : entry,
              ),
            });
          }
        }
        setDragging(null);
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

  const removeSelection = useCallback(() => {
    if (!selection) return;
    if (selection.kind === 'phase') {
      onChange({
        phases: phaseRef.current
          .filter((phase) => phase.id !== selection.id)
          .map((phase) => ({
            ...phase,
            deps: (phase.deps ?? []).filter((id) => id !== selection.id),
          })),
      });
    } else {
      onChange({
        phases: phaseRef.current.map((phase) =>
          phase.id === selection.to
            ? {
                ...phase,
                deps: (phase.deps ?? []).filter(
                  (id) => id !== selection.from,
                ),
              }
            : phase,
        ),
      });
    }
    setSelection(null);
  }, [onChange, selection]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selection
      ) {
        event.preventDefault();
        removeSelection();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [removeSelection, selection]);

  const addPhase = useCallback(() => {
    const last = phaseRef.current[phaseRef.current.length - 1];
    const start = last ? last.end : 0;
    const phase: TimelinePhase = {
      id: `phase-${crypto.randomUUID()}`,
      name: t('新阶段'),
      start,
      end: start + 3,
      progress: 0,
    };
    onChange({ phases: [...phaseRef.current, phase] });
    setSelection({ kind: 'phase', id: phase.id });
  }, [onChange]);

  const originTime = data.origin ? Date.parse(data.origin) : Number.NaN;
  const todayPosition = () =>
    Number.isFinite(originTime)
      ? (Date.now() - originTime) / unitMs(data.unit || '天')
      : null;
  const todayLineRef = useRef<HTMLDivElement>(null);

  // 「今天」每分钟左右更新一次；直接改 DOM，避免把时间塞进渲染状态。
  useEffect(() => {
    const update = () => {
      const line = todayLineRef.current;
      if (!line) return;
      const today = todayPosition();
      if (today === null || today < 0) {
        line.style.display = 'none';
        return;
      }
      line.style.display = '';
      line.style.left = `${xForTime(today)}px`;
    };
    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.origin, data.unit, xForTime]);

  const centerOnToday = useCallback(() => {
    const today = todayPosition();
    if (today === null) return;
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect) return;
    const scale = viewRef.current.scale;
    setView((current) => ({
      ...current,
      x: rect.width / 2 - xForTime(today) * scale,
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.origin, data.unit, xForTime]);

  const byId = useMemo(
    () => new Map(phases.map((phase) => [phase.id, phase])),
    [phases],
  );
  const rowOf = useMemo(
    () => new Map(phases.map((phase, index) => [phase.id, index])),
    [phases],
  );

  return (
    <div className="timeline-canvas">
      <div className="design-canvas-toolbar">
        <button type="button" onClick={addPhase} title={t('添加阶段')}>
          <Plus size={13} />
          {t('阶段')}
        </button>
        <label className="timeline-origin">
          <CalendarDays size={12} />
          <span>{t('起始日期')}</span>
          <input
            type="date"
            value={data.origin?.slice(0, 10) ?? ''}
            onChange={(event) =>
              onChange({
                origin: event.target.value
                  ? new Date(event.target.value).toISOString()
                  : undefined,
              })
            }
          />
        </label>
        <button
          type="button"
          onClick={centerOnToday}
          disabled={!Number.isFinite(originTime)}
          title={t('跳到今天')}
        >
          {t('今天')}
        </button>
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
          {t('拖动条形改时间 · 拉两端改周期 · 右侧圆点连依赖 · 空格 / 中键平移')}
        </span>
      </div>

      <div
        ref={viewportRef}
        className={`design-canvas-viewport timeline-viewport ${
          spaceHeld ? 'is-panning' : ''
        }`}
        onPointerDown={(event) => {
          if (event.button === 1 || spaceHeld) {
            startPan(event);
            return;
          }
          setSelection(null);
        }}
      >
        <div
          className="design-canvas-world timeline-world"
          style={{
            width: worldWidth,
            height: worldHeight,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        >
          {Array.from({ length: Math.ceil(span) + 1 }, (_, index) => (
            <div
              key={index}
              className="timeline-tick"
              style={{ left: xForTime(index) }}
            >
              <span>{index}</span>
            </div>
          ))}

          {phases.map((phase, index) => {
            const y = HEADER + index * ROW_H;
            const selected =
              selection?.kind === 'phase' && selection.id === phase.id;
            return (
              <div
                key={phase.id}
                className={`timeline-row ${selected ? 'is-selected' : ''} ${
                  dropRow === index ? 'is-drop' : ''
                }`}
                style={{ top: y }}
              >
                <button
                  type="button"
                  className="timeline-row-label"
                  onPointerDown={(event) => onRowPointerDown(event, phase)}
                  title={t('拖动调整行顺序')}
                >
                  {phase.name || t('未命名阶段')}
                </button>
              </div>
            );
          })}

          <svg
            className="timeline-links"
            width={worldWidth}
            height={worldHeight}
          >
            <defs>
              <marker
                id="timeline-arrow"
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
                id="timeline-arrow-active"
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
            {phases.flatMap((phase) =>
              (phase.deps ?? []).map((from) => {
                const source = byId.get(from);
                if (!source) return null;
                const sourceRow = rowOf.get(from) ?? 0;
                const targetRow = rowOf.get(phase.id) ?? 0;
                const x1 = xForTime(source.end);
                const y1 = HEADER + sourceRow * ROW_H + ROW_H / 2;
                const x2 = xForTime(phase.start);
                const y2 = HEADER + targetRow * ROW_H + ROW_H / 2;
                const midX = Math.max(x1 + 18, (x1 + x2) / 2);
                const d = `M ${x1} ${y1} H ${midX} V ${y2} H ${x2}`;
                const active =
                  selection?.kind === 'link' &&
                  selection.from === from &&
                  selection.to === phase.id;
                return (
                  <g key={`${from}->${phase.id}`}>
                    <path
                      d={d}
                      className="timeline-link-hit"
                      onPointerDown={(event) => {
                        event.stopPropagation();
                        setSelection({
                          kind: 'link',
                          from,
                          to: phase.id,
                        });
                      }}
                    />
                    <path
                      d={d}
                      className={`timeline-link ${active ? 'is-active' : ''}`}
                      markerEnd={`url(#${active ? 'timeline-arrow-active' : 'timeline-arrow'})`}
                    />
                  </g>
                );
              }),
            )}
            {dragging?.type === 'link' &&
              (() => {
                const source = byId.get(dragging.from);
                if (!source) return null;
                const row = rowOf.get(dragging.from) ?? 0;
                const x1 = xForTime(source.end);
                const y1 = HEADER + row * ROW_H + ROW_H / 2;
                return (
                  <path
                    className="timeline-link is-draft"
                    d={`M ${x1} ${y1} L ${dragging.point.x} ${dragging.point.y}`}
                  />
                );
              })()}
          </svg>

          {phases.map((phase, index) => {
            const y = HEADER + index * ROW_H;
            const selected =
              selection?.kind === 'phase' && selection.id === phase.id;
            const width = Math.max(6, (phase.end - phase.start) * UNIT_PX);
            const progressWidth = width * Math.max(0, Math.min(1, phase.progress / 100));
            return (
              <div
                key={phase.id}
                data-phase-id={phase.id}
                className={`timeline-bar ${selected ? 'is-selected' : ''}`}
                style={{
                  left: xForTime(phase.start),
                  top: y + (ROW_H - BAR_H) / 2,
                  width,
                  height: BAR_H,
                }}
                onPointerDown={(event) => onBarPointerDown(event, phase, 'move')}
              >
                <span
                  className="timeline-bar-fill"
                  style={{ width: progressWidth }}
                />
                <span className="timeline-bar-text">
                  {phase.progress}%
                </span>
                {width < 42 && (
                  <em className="timeline-bar-outside">{phase.progress}%</em>
                )}
                <span
                  className="timeline-bar-handle at-start"
                  onPointerDown={(event) => onBarPointerDown(event, phase, 'start')}
                />
                <span
                  className="timeline-bar-handle at-end"
                  onPointerDown={(event) => onBarPointerDown(event, phase, 'end')}
                />
                <span
                  className="timeline-bar-port"
                  onPointerDown={(event) => onPortPointerDown(event, phase)}
                />
              </div>
            );
          })}

          <div
            ref={todayLineRef}
            className="timeline-today"
            style={{ display: 'none' }}
          >
            <span>{t('今天')}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
