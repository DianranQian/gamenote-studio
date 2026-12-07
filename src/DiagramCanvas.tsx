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
  MousePointer2,
  Plus,
  Trash2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { DiagramData, DiagramItem, DiagramLink } from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 关系 / 状态机 / 架构等结构化图的交互画布                              */
/* ------------------------------------------------------------------ */

const WORLD_W = 960;

/** 关联节点排序：设计对象优先，工具类节点靠后。 */
const REFERENCE_PRIORITY = new Set([
  'character',
  'npc',
  'scene',
  'quest',
  'item',
  'campaign',
  'clue',
  'shot',
  'branch',
  'outline',
]);

function referenceRank(type: string | undefined): number {
  return type && REFERENCE_PRIORITY.has(type) ? 0 : 1;
}
const WORLD_H = 600;
const NODE_W = 150;
const NODE_H = 54;
const GRID = 20;

type View = { x: number; y: number; scale: number };
type Port = 'top' | 'right' | 'bottom' | 'left';

type Selection =
  | { kind: 'item'; id: string }
  | { kind: 'link'; id: string }
  | null;

/** 关系词 → 视觉语气：敌对红、盟友绿、中立灰、警示橙。 */
function relationTone(label?: string): string {
  if (!label) return '';
  if (/敌对|敌|仇恨|战争|enemy|hostile|war/i.test(label)) return 'hostile';
  if (/盟友|同盟|联盟|友好|保护|ally|friend|protect/i.test(label)) return 'ally';
  if (/中立|neutral/i.test(label)) return 'neutral';
  if (/背叛|警惕|怀疑|betray|warn/i.test(label)) return 'warn';
  return '';
}

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function clampScale(value: number): number {
  return Math.min(2.2, Math.max(0.3, value));
}

function itemCenter(item: DiagramItem): { x: number; y: number } {
  return {
    x: (item.x / 100) * WORLD_W,
    y: (item.y / 100) * WORLD_H,
  };
}

/** 从矩形中心朝另一个点发射，返回与矩形边框的交点。 */
function borderPoint(
  center: { x: number; y: number },
  width: number,
  height: number,
  towards: { x: number; y: number },
): { x: number; y: number } {
  const dx = towards.x - center.x;
  const dy = towards.y - center.y;
  if (!dx && !dy) return center;
  const tx = dx ? width / 2 / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const ty = dy ? height / 2 / Math.abs(dy) : Number.POSITIVE_INFINITY;
  const t = Math.min(tx, ty);
  return { x: center.x + dx * t, y: center.y + dy * t };
}

function portPoint(
  item: DiagramItem,
  port: Port,
): { x: number; y: number } {
  const center = itemCenter(item);
  if (port === 'top') return { x: center.x, y: center.y - NODE_H / 2 };
  if (port === 'bottom') return { x: center.x, y: center.y + NODE_H / 2 };
  if (port === 'left') return { x: center.x - NODE_W / 2, y: center.y };
  return { x: center.x + NODE_W / 2, y: center.y };
}

export function DiagramCanvas({
  data,
  nodeType,
  onChange,
  related = [],
  onOpenRelated,
}: {
  data: DiagramData;
  nodeType: string;
  onChange: (patch: Partial<DiagramData>) => void;
  /** 画布上其它节点，用来把角色 / 场景挂到大纲节点上。 */
  related?: { id: string; type?: string; label: string }[];
  onOpenRelated?: (id: string) => void;
}) {
  const items = useMemo(
    () => (Array.isArray(data.items) ? data.items : []),
    [data.items],
  );
  const links = useMemo(
    () => (Array.isArray(data.links) ? data.links : []),
    [data.links],
  );
  const viewportRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const viewRef = useRef(view);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [selection, setSelection] = useState<Selection>(null);
  const [editing, setEditing] = useState<
    | { kind: 'node'; id: string; value: string }
    | { kind: 'link'; id: string; value: string }
    | { kind: 'condition'; id: string; value: string }
    | null
  >(null);
  // 正在为哪个节点挑选关联节点；null 表示没有打开选择器。
  const [associating, setAssociating] = useState<string | null>(null);
  const [linking, setLinking] = useState<{
    fromId: string;
    port: Port;
    point: { x: number; y: number };
  } | null>(null);
  const stopInteraction = useRef<(() => void) | null>(null);
  const dataRef = useRef({ items, links });

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    dataRef.current = { items, links };
  }, [items, links]);

  useEffect(
    () => () => {
      stopInteraction.current?.();
    },
    [],
  );

  const byId = useMemo(
    () => new Map(items.map((item) => [item.id, item])),
    [items],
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
      Math.min(rect.width / WORLD_W, rect.height / WORLD_H, 1.2),
    );
    setView({
      scale,
      x: (rect.width - WORLD_W * scale) / 2,
      y: (rect.height - WORLD_H * scale) / 2,
    });
  }, []);

  useEffect(() => {
    fitView();
    // 打开时适配一次，之后交给用户。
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

  const onItemPointerDown = useCallback(
    (event: ReactPointerEvent, item: DiagramItem) => {
      if (event.button !== 0 || spaceHeld) {
        if (event.button === 1 || spaceHeld) startPan(event);
        return;
      }
      event.stopPropagation();
      setSelection({ kind: 'item', id: item.id });
      const start = toWorld(event.clientX, event.clientY);
      const origin = itemCenter(item);
      let moved = false;
      const move = (moveEvent: PointerEvent) => {
        const point = toWorld(moveEvent.clientX, moveEvent.clientY);
        if (!moved && Math.hypot(point.x - start.x, point.y - start.y) < 4) {
          return;
        }
        moved = true;
        const centerX = origin.x + point.x - start.x;
        const centerY = origin.y + point.y - start.y;
        onChange({
          items: dataRef.current.items.map((entry) =>
            entry.id === item.id
              ? {
                  ...entry,
                  x: Math.round(clampPercent((centerX / WORLD_W) * 100) * 10) / 10,
                  y: Math.round(clampPercent((centerY / WORLD_H) * 100) * 10) / 10,
                }
              : entry,
          ),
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
    },
    [onChange, spaceHeld, startPan, toWorld],
  );

  const onPortPointerDown = useCallback(
    (event: ReactPointerEvent, item: DiagramItem, port: Port) => {
      if (event.button !== 0) return;
      event.stopPropagation();
      setSelection({ kind: 'item', id: item.id });
      setLinking({ fromId: item.id, port, point: portPoint(item, port) });
      const move = (moveEvent: PointerEvent) => {
        setLinking({
          fromId: item.id,
          port,
          point: toWorld(moveEvent.clientX, moveEvent.clientY),
        });
      };
      const up = (upEvent: PointerEvent) => {
        const hit = document
          .elementFromPoint(upEvent.clientX, upEvent.clientY)
          ?.closest('[data-diagram-id]') as HTMLElement | null;
        const targetId = hit?.dataset.diagramId;
        if (targetId) {
          const current = dataRef.current;
          const duplicate = current.links.some(
            (link) => link.from === item.id && link.to === targetId,
          );
          if (!duplicate) {
            const link: DiagramLink = {
              id: `link-${crypto.randomUUID()}`,
              from: item.id,
              to: targetId,
            };
            onChange({ links: [...current.links, link] });
            // 松手直接弹出标签气泡；不选中连线，避免同时出现两个输入框。
            setEditing({ kind: 'link', id: link.id, value: '' });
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

  const removeSelection = useCallback(() => {
    if (!selection) return;
    const current = dataRef.current;
    if (selection.kind === 'item') {
      onChange({
        items: current.items.filter((item) => item.id !== selection.id),
        links: current.links.filter(
          (link) => link.from !== selection.id && link.to !== selection.id,
        ),
      });
    } else {
      onChange({
        links: current.links.filter((link) => link.id !== selection.id),
      });
    }
    setSelection(null);
  }, [onChange, selection]);

  const updateLinkLabel = useCallback(
    (label: string) => {
      if (selection?.kind !== 'link') return;
      onChange({
        links: dataRef.current.links.map((link) =>
          link.id === selection.id ? { ...link, label } : link,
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

  const addItem = useCallback(() => {
    const rect = viewportRef.current?.getBoundingClientRect();
    const center = rect
      ? toWorld(rect.left + rect.width / 2, rect.top + rect.height / 2)
      : { x: WORLD_W / 2, y: WORLD_H / 2 };
    const item: DiagramItem = {
      id: `diagram-${crypto.randomUUID()}`,
      label: nodeType === 'statemachine' ? t('新状态') : t('新节点'),
      kind: 'default',
      x: Math.round(clampPercent((center.x / WORLD_W) * 100) * 10) / 10,
      y: Math.round(clampPercent((center.y / WORLD_H) * 100) * 10) / 10,
    };
    onChange({ items: [...dataRef.current.items, item] });
    setSelection({ kind: 'item', id: item.id });
  }, [nodeType, onChange, toWorld]);

  const selectedLink = useMemo(() => {
    if (selection?.kind !== 'link') return null;
    return links.find((link) => link.id === selection.id) ?? null;
  }, [links, selection]);

  const commitNode = (id: string) => {
    if (editing?.kind !== 'node' || editing.id !== id) return;
    onChange({
      items: items.map((item) =>
        item.id === id ? { ...item, label: editing.value } : item,
      ),
    });
    setEditing(null);
  };

  const commitCondition = (id: string) => {
    if (editing?.kind !== 'condition') return;
    onChange({
      items: items.map((item) =>
        item.id === id ? { ...item, condition: editing.value } : item,
      ),
    });
    setEditing(null);
  };

  const commitLink = (id: string) => {
    if (editing?.kind !== 'link') return;
    onChange({
      links: links.map((link) =>
        link.id === id ? { ...link, label: editing.value } : link,
      ),
    });
    setEditing(null);
  };

  const inlineInput = (
    value: string,
    onValue: (value: string) => void,
    onCommit: () => void,
    placeholder?: string,
  ) => (
    <input
      className="canvas-inline-input"
      autoFocus
      placeholder={placeholder}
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

  const renderLink = (link: DiagramLink) => {
    const from = byId.get(link.from);
    const to = byId.get(link.to);
    if (!from || !to) return null;
    const fromCenter = itemCenter(from);
    const toCenter = itemCenter(to);
    const active = selection?.kind === 'link' && selection.id === link.id;
    const tone = relationTone(link.label);
    const marker = active
      ? 'diagram-arrow-active'
      : tone
        ? `diagram-arrow-${tone}`
        : 'diagram-arrow';

    if (link.from === link.to) {
      const cx = fromCenter.x;
      const cy = fromCenter.y - NODE_H / 2;
      const d = `M ${cx - 14} ${cy} C ${cx - 58} ${cy - 62}, ${cx + 58} ${cy - 62}, ${cx + 14} ${cy}`;
      return (
        <g key={link.id}>
          <path
            d={d}
            className="diagram-canvas-link-hit"
            data-link-id={link.id}
            onPointerDown={(event) => {
              event.stopPropagation();
              setSelection({ kind: 'link', id: link.id });
            }}
          />
          <path
            d={d}
            className={`diagram-canvas-link ${active ? 'is-active' : ''} ${
              tone ? `tone-${tone}` : ''
            }`}
            markerEnd={`url(#${marker})`}
          />
          {editing?.kind === 'link' && editing.id === link.id ? (
            <foreignObject x={cx - 60} y={cy - 58} width={120} height={22}>
              {inlineInput(
                editing.value,
                (value) => setEditing({ kind: 'link', id: link.id, value }),
                () => commitLink(link.id),
                nodeType === 'statemachine' ? t('转移条件') : t('连线文字'),
              )}
            </foreignObject>
          ) : (
            link.label && (
              <g
                className="diagram-edge-label-group"
                transform={`translate(${cx} ${cy - 48})`}
                onPointerDown={(event) => event.stopPropagation()}
                onDoubleClick={(event) => {
                  event.stopPropagation();
                  setEditing({ kind: 'link', id: link.id, value: link.label ?? '' });
                }}
              >
                <rect
                  x={-Math.max(24, link.label.length * 5 + 8) / 2}
                  y={-8}
                  width={Math.max(48, link.label.length * 10 + 16)}
                  height={16}
                  rx={8}
                />
                <text textAnchor="middle" dy={3}>
                  {link.label}
                </text>
              </g>
            )
          )}
        </g>
      );
    }

    const start = borderPoint(fromCenter, NODE_W, NODE_H, toCenter);
    const end = borderPoint(toCenter, NODE_W, NODE_H, fromCenter);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const horizontal = Math.abs(dx) >= Math.abs(dy);
    const c1 = horizontal
      ? { x: start.x + dx * 0.45, y: start.y }
      : { x: start.x, y: start.y + dy * 0.45 };
    const c2 = horizontal
      ? { x: end.x - dx * 0.45, y: end.y }
      : { x: end.x, y: end.y - dy * 0.45 };
    // 双向关系上下错开，避免两条线完全重叠。
    const reverse = links.some(
      (other) =>
        other.id !== link.id &&
        other.from === link.to &&
        other.to === link.from,
    );
    if (reverse) {
      const length = Math.hypot(dx, dy) || 1;
      const nx = (-dy / length) * 22;
      const ny = (dx / length) * 22;
      c1.x += nx;
      c1.y += ny;
      c2.x += nx;
      c2.y += ny;
    }
    const d = `M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`;
    const labelX = (start.x + 3 * c1.x + 3 * c2.x + end.x) / 8;
    const labelY = (start.y + 3 * c1.y + 3 * c2.y + end.y) / 8;
    const width = Math.max(48, (link.label?.length ?? 0) * 10 + 16);

    return (
      <g key={link.id}>
        <path
          d={d}
          className="diagram-canvas-link-hit"
          data-link-id={link.id}
          onPointerDown={(event) => {
            event.stopPropagation();
            setSelection({ kind: 'link', id: link.id });
          }}
        />
        <path
          d={d}
          className={`diagram-canvas-link ${active ? 'is-active' : ''} ${
            tone ? `tone-${tone}` : ''
          }`}
          markerEnd={`url(#${marker})`}
        />
        {editing?.kind === 'link' && editing.id === link.id ? (
          <foreignObject x={labelX - 60} y={labelY - 11} width={120} height={22}>
            {inlineInput(
              editing.value,
              (value) => setEditing({ kind: 'link', id: link.id, value }),
              () => commitLink(link.id),
              items.find((item) => item.id === link.from)?.kind === 'decision'
                ? t('分支条件：是 / 否 / 持有钥匙…')
                : nodeType === 'statemachine'
                  ? t('转移条件')
                  : t('连线文字'),
            )}
          </foreignObject>
        ) : (
          link.label && (
            <g
              className="diagram-edge-label-group"
              transform={`translate(${labelX} ${labelY})`}
              onPointerDown={(event) => event.stopPropagation()}
              onDoubleClick={(event) => {
                event.stopPropagation();
                setEditing({ kind: 'link', id: link.id, value: link.label ?? '' });
              }}
            >
              <rect x={-width / 2} y={-8} width={width} height={16} rx={8} />
              <text textAnchor="middle" dy={3}>
                {link.label}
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
        <button type="button" onClick={addItem} title={t('添加节点')}>
          <Plus size={13} />
          {nodeType === 'statemachine' ? t('状态') : t('节点')}
        </button>
        {selectedLink && (
          <span className="flow-edge-editor">
            <input
              autoFocus
              value={selectedLink.label ?? ''}
              placeholder={
                nodeType === 'statemachine' ? t('转移条件') : t('连线文字')
              }
              onChange={(event) => updateLinkLabel(event.target.value)}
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
          {t('空格 / 中键平移 · Ctrl+滚轮缩放 · 从节点边缘圆点拉线 · 双击节点或连线改字')}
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
          className="design-canvas-world diagram-canvas-world"
          style={{
            width: WORLD_W,
            height: WORLD_H,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        >
          <svg className="diagram-canvas-links" width={WORLD_W} height={WORLD_H}>
            <defs>
              <marker
                id="diagram-arrow"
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
                id="diagram-arrow-active"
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
              {[
                ['hostile', '#c25d58'],
                ['ally', '#7d9d62'],
                ['neutral', '#9a8b7a'],
                ['warn', '#e2a94a'],
              ].map(([id, color]) => (
                <marker
                  key={id}
                  id={`diagram-arrow-${id}`}
                  viewBox="0 0 9 8"
                  refX="8"
                  refY="4"
                  markerWidth="8"
                  markerHeight="7"
                  markerUnits="userSpaceOnUse"
                  orient="auto"
                >
                  <path d="M0,0 L9,4 L0,8 Z" fill={color} />
                </marker>
              ))}
            </defs>
            {links.map(renderLink)}
            {linking &&
              (() => {
                const source = byId.get(linking.fromId);
                if (!source) return null;
                const start = portPoint(source, linking.port);
                const end = linking.point;
                const dx = end.x - start.x;
                const horizontal = Math.abs(dx) >= Math.abs(end.y - start.y);
                const c1 = horizontal
                  ? { x: start.x + dx * 0.45, y: start.y }
                  : { x: start.x, y: start.y + (end.y - start.y) * 0.45 };
                const c2 = horizontal
                  ? { x: end.x - dx * 0.45, y: end.y }
                  : { x: end.x, y: end.y - (end.y - start.y) * 0.45 };
                return (
                  <path
                    className="diagram-canvas-link is-draft"
                    d={`M ${start.x} ${start.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${end.x} ${end.y}`}
                  />
                );
              })()}
          </svg>

          {items.map((item) => {
            const center = itemCenter(item);
            const selected =
              selection?.kind === 'item' && selection.id === item.id;
            return (
              <div
                key={item.id}
                data-diagram-id={item.id}
                className={`diagram-canvas-node kind-${item.kind} ${
                  selected ? 'is-selected' : ''
                }`}
                style={{
                  left: center.x,
                  top: center.y,
                  width: NODE_W,
                  minHeight: NODE_H,
                  ...(item.color
                    ? {
                        borderColor: item.color,
                        background: `color-mix(in srgb, ${item.color} 10%, var(--surface-1))`,
                      }
                    : {}),
                }}
                onPointerDown={(event) => onItemPointerDown(event, item)}
                onDoubleClick={(event) => {
                  // 整个节点都能双击改名；按钮 / 端口 / 关联徽章除外。
                  const target = event.target as HTMLElement;
                  if (target.closest('button, .diagram-port, .diagram-node-refs')) {
                    return;
                  }
                  event.stopPropagation();
                  setEditing({ kind: 'node', id: item.id, value: item.label });
                }}
              >
                {editing?.kind === 'node' && editing.id === item.id ? (
                  inlineInput(
                    editing.value,
                    (value) => setEditing({ kind: 'node', id: item.id, value }),
                    () => commitNode(item.id),
                  )
                ) : (
                  <strong>{item.label || t('未命名')}</strong>
                )}
                {item.note && <small>{item.note}</small>}
                {(item.condition ||
                  item.kind === 'decision' ||
                  item.kind === 'merge') &&
                  (editing?.kind === 'condition' && editing.id === item.id ? (
                    inlineInput(
                      editing.value,
                      (value) =>
                        setEditing({ kind: 'condition', id: item.id, value }),
                      () => commitCondition(item.id),
                    )
                  ) : (
                    <small
                      className="diagram-node-condition"
                      title={t('双击修改判定条件')}
                      onDoubleClick={(event) => {
                        event.stopPropagation();
                        setEditing({
                          kind: 'condition',
                          id: item.id,
                          value: item.condition ?? '',
                        });
                      }}
                    >
                      {item.condition ||
                        (item.kind === 'decision'
                          ? t('双击设置判定条件')
                          : t('双击添加汇合说明'))}
                    </small>
                  ))}
                {(item.refs?.length ||
                  associating === item.id ||
                  related.length > 0) && (
                  <div
                    className="diagram-node-refs nodrag"
                    onPointerDown={(event) => event.stopPropagation()}
                  >
                    {(item.refs ?? []).map((id) => {
                      const target = related.find((entry) => entry.id === id);
                      return (
                        <span className="diagram-node-ref" key={id}>
                          <button
                            type="button"
                            title={t('打开「{name}」', {
                              name: target?.label ?? id,
                            })}
                            onClick={() => onOpenRelated?.(id)}
                          >
                            {target?.label ?? t('已关联')}
                          </button>
                          <button
                            type="button"
                            className="diagram-node-ref-remove"
                            title={t('取消关联')}
                            onClick={() =>
                              onChange({
                                items: items.map((entry) =>
                                  entry.id === item.id
                                    ? {
                                        ...entry,
                                        refs: (entry.refs ?? []).filter(
                                          (ref) => ref !== id,
                                        ),
                                      }
                                    : entry,
                                ),
                              })
                            }
                          >
                            ×
                          </button>
                        </span>
                      );
                    })}
                    {associating === item.id ? (
                      <div className="diagram-node-ref-picker">
                        {related.filter(
                          (entry) => !(item.refs ?? []).includes(entry.id),
                        ).length === 0 && (
                          <small>{t('画布上没有可关联的节点')}</small>
                        )}
                        {[...related]
                          .filter(
                            (entry) => !(item.refs ?? []).includes(entry.id),
                          )
                          // 角色 / 场景 / 任务优先，其余节点排在后面；列表可滚动。
                          .sort(
                            (a, b) =>
                              referenceRank(a.type) - referenceRank(b.type),
                          )
                          .map((entry) => (
                            <button
                              type="button"
                              key={entry.id}
                              onClick={() => {
                                onChange({
                                  items: items.map((candidate) =>
                                    candidate.id === item.id
                                      ? {
                                          ...candidate,
                                          refs: [
                                            ...(candidate.refs ?? []),
                                            entry.id,
                                          ],
                                        }
                                      : candidate,
                                  ),
                                });
                                setAssociating(null);
                              }}
                            >
                              {entry.label}
                            </button>
                          ))}
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="diagram-node-ref-add"
                        title={t('关联画布上的节点')}
                        onClick={() => setAssociating(item.id)}
                      >
                        +
                      </button>
                    )}
                  </div>
                )}
                {(['top', 'right', 'bottom', 'left'] as Port[]).map((port) => (
                  <span
                    key={port}
                    className={`diagram-port port-${port}`}
                    title={t('拖到另一个节点建立连线')}
                    onPointerDown={(event) =>
                      onPortPointerDown(event, item, port)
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
