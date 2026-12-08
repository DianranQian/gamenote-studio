import { useEffect, useRef, useState } from 'react';
import {
  EdgeLabelRenderer,
  useInternalNode,
  useNodesStore,
  useReactFlow,
  type EdgeProps,
  type InternalNode,
} from '@xyflow/react';
import { readEdgePair, readEdgeVisual } from './edge-style';

type Point = { x: number; y: number };
type Rect = { x: number; y: number; width: number; height: number };

function centerOf(
  node: ReturnType<typeof useInternalNode> | undefined,
  fallback: Point,
): { center: Point; width: number; height: number } {
  if (!node) {
    return { center: fallback, width: 0, height: 0 };
  }
  const width = node.measured.width ?? 1;
  const height = node.measured.height ?? 1;
  return {
    center: {
      x: node.internals.positionAbsolute.x + width / 2,
      y: node.internals.positionAbsolute.y + height / 2,
    },
    width,
    height,
  };
}

// 从矩形中心朝另一个点发射，返回与矩形边框的交点。
function borderPoint(
  center: Point,
  width: number,
  height: number,
  towards: Point,
): Point {
  if (!width || !height) return center;
  const dx = towards.x - center.x;
  const dy = towards.y - center.y;
  if (!dx && !dy) return center;
  const tx = dx ? width / 2 / Math.abs(dx) : Number.POSITIVE_INFINITY;
  const ty = dy ? height / 2 / Math.abs(dy) : Number.POSITIVE_INFINITY;
  const t = Math.min(tx, ty);
  return { x: center.x + dx * t, y: center.y + dy * t };
}

type NodeLookup = Map<string, InternalNode>;

function pointInRect(point: Point, rect: Rect, pad = 0): boolean {
  return (
    point.x >= rect.x - pad &&
    point.x <= rect.x + rect.width + pad &&
    point.y >= rect.y - pad &&
    point.y <= rect.y + rect.height + pad
  );
}

/** 线段（起点在矩形内）第一次穿出矩形的点。 */
function segmentExit(from: Point, to: Point, rect: Rect): Point | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  let best = Number.POSITIVE_INFINITY;
  const consider = (t: number, x: number, y: number) => {
    if (t < 0 || t > 1 || t >= best) return;
    if (
      x >= rect.x - 0.5 &&
      x <= rect.x + rect.width + 0.5 &&
      y >= rect.y - 0.5 &&
      y <= rect.y + rect.height + 0.5
    ) {
      best = t;
    }
  };
  if (dx !== 0) {
    for (const edgeX of [rect.x, rect.x + rect.width]) {
      const t = (edgeX - from.x) / dx;
      consider(t, edgeX, from.y + dy * t);
    }
  }
  if (dy !== 0) {
    for (const edgeY of [rect.y, rect.y + rect.height]) {
      const t = (edgeY - from.y) / dy;
      consider(t, from.x + dx * t, edgeY);
    }
  }
  if (!Number.isFinite(best)) return null;
  return { x: from.x + dx * best, y: from.y + dy * best };
}

/**
 * 分组的矩形范围：子节点连到组外时，把线裁剪到分组边框，
 * 不让连线从内部卡片直接穿透虚线外框。
 */
function containerRect(
  node: { parentId?: string } | undefined,
  nodeLookup: NodeLookup,
): Rect | null {
  const parentId = node?.parentId;
  if (!parentId) return null;
  const parent = nodeLookup.get(parentId);
  if (!parent || parent.type !== 'group') return null;
  const width = parent.measured.width ?? 0;
  const height = parent.measured.height ?? 0;
  if (!width || !height) return null;
  return {
    x: parent.internals.positionAbsolute.x,
    y: parent.internals.positionAbsolute.y,
    width,
    height,
  };
}

export function FloatingEdge({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  data,
  label,
  selected,
}: EdgeProps) {
  const sourceNode = useInternalNode(source);
  const targetNode = useInternalNode(target);
  const { setEdges } = useReactFlow();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);
  // Esc 取消后输入框卸载会触发 blur，别让 blur 把取消当成确认。
  const cancelledRef = useRef(false);
  const labelText = typeof label === 'string' ? label : '';

  useEffect(() => {
    if (editing) inputRef.current?.select();
  }, [editing]);

  /** 双击连线（或已有标签）就地编辑；没有标签时也能新建一个。 */
  const beginEdit = () => {
    setDraft(labelText);
    setEditing(true);
  };

  const commitEdit = () => {
    if (cancelledRef.current) {
      cancelledRef.current = false;
      return;
    }
    const next = draft.trim();
    setEditing(false);
    setEdges((current) =>
      current.map((edge) =>
        edge.id === id ? { ...edge, label: next || undefined } : edge,
      ),
    );
  };

  const cancelEdit = () => {
    cancelledRef.current = true;
    setEditing(false);
    setDraft(labelText);
  };
  const nodeLookup = useNodesStore((state) => state.nodeLookup);
  const sourceInfo = centerOf(sourceNode, { x: sourceX, y: sourceY });
  const targetInfo = centerOf(targetNode, { x: targetX, y: targetY });

  let start = borderPoint(
    sourceInfo.center,
    sourceInfo.width,
    sourceInfo.height,
    targetInfo.center,
  );
  let end = borderPoint(
    targetInfo.center,
    targetInfo.width,
    targetInfo.height,
    sourceInfo.center,
  );

  /*
   * 分组封装：子节点连到组外时，连线在分组虚线边框处截断，
   * 视觉上从分组外框出发，而不是从内部卡片直接穿透出去。
   */
  const sameGroup =
    !!sourceNode?.parentId && sourceNode.parentId === targetNode?.parentId;
  if (!sameGroup) {
    const sourceGroup = containerRect(sourceNode, nodeLookup);
    if (sourceGroup && !pointInRect(targetInfo.center, sourceGroup)) {
      start = segmentExit(start, targetInfo.center, sourceGroup) ?? start;
    }
    const targetGroup = containerRect(targetNode, nodeLookup);
    if (targetGroup && !pointInRect(sourceInfo.center, targetGroup)) {
      end = segmentExit(end, sourceInfo.center, targetGroup) ?? end;
    }
  }

  const visual = readEdgeVisual({ data });
  const pair = readEdgePair({ data });
  const color = selected ? '#cf755e' : '#c9a077';
  const width = visual.width + (selected ? 0.8 : 0);

  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  const offset = pair.offset;

  let path = '';
  let labelX = (start.x + end.x) / 2;
  let labelY = (start.y + end.y) / 2;

  if (visual.shape === 'straight') {
    const sx = start.x + nx * offset;
    const sy = start.y + ny * offset;
    const ex = end.x + nx * offset;
    const ey = end.y + ny * offset;
    path = `M ${sx} ${sy} L ${ex} ${ey}`;
    labelX = (sx + ex) / 2;
    labelY = (sy + ey) / 2;
  } else if (visual.shape === 'step') {
    if (Math.abs(dx) >= Math.abs(dy)) {
      const midX = start.x + dx / 2 + offset * Math.sign(dx || 1);
      path = `M ${start.x} ${start.y} L ${midX} ${start.y} L ${midX} ${end.y} L ${end.x} ${end.y}`;
      labelX = midX;
      labelY = (start.y + end.y) / 2;
    } else {
      const midY = start.y + dy / 2 + offset * Math.sign(dy || 1);
      path = `M ${start.x} ${start.y} L ${start.x} ${midY} L ${end.x} ${midY} L ${end.x} ${end.y}`;
      labelX = (start.x + end.x) / 2;
      labelY = midY;
    }
  } else {
    const bend = Math.min(90, length * 0.16) + offset;
    const c1x = start.x + dx * 0.34 + nx * bend;
    const c1y = start.y + dy * 0.34 + ny * bend;
    const c2x = start.x + dx * 0.66 + nx * bend;
    const c2y = start.y + dy * 0.66 + ny * bend;
    path = `M ${start.x} ${start.y} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${end.x} ${end.y}`;
    labelX = (start.x + 3 * c1x + 3 * c2x + end.x) / 8;
    labelY = (start.y + 3 * c1y + 3 * c2y + end.y) / 8;
  }

  const pairX = (start.x + end.x) / 2;
  const pairY = (start.y + end.y) / 2;
  const pairLabel = pair.primary ? pair.label : '';

  const dash = visual.dashed ? `${width * 3} ${width * 3}` : undefined;
  const markerEnd =
    visual.arrow === 'end' || visual.arrow === 'both'
      ? `url(#gn-arrow-end-${id})`
      : undefined;
  const markerStart =
    visual.arrow === 'both' ? `url(#gn-arrow-start-${id})` : undefined;
  return (
    <>
      <defs>
        <marker
          id={`gn-arrow-end-${id}`}
          viewBox="0 0 9 8"
          refX="8"
          refY="4"
          markerWidth="9"
          markerHeight="8"
          markerUnits="userSpaceOnUse"
          orient="auto"
        >
          <path d="M0,0 L9,4 L0,8 Z" fill={color} />
        </marker>
        <marker
          id={`gn-arrow-start-${id}`}
          viewBox="0 0 9 8"
          refX="1"
          refY="4"
          markerWidth="9"
          markerHeight="8"
          markerUnits="userSpaceOnUse"
          orient="auto"
        >
          <path d="M9,0 L0,4 L9,8 Z" fill={color} />
        </marker>
      </defs>
      <path
        d={path}
        fill="none"
        stroke="transparent"
        strokeWidth={Math.max(18, width + 14)}
        style={{ cursor: 'pointer' }}
        onDoubleClick={beginEdit}
      />
      <path
        d={path}
        fill="none"
        stroke={color}
        strokeWidth={width}
        strokeDasharray={dash}
        strokeLinecap="round"
        strokeLinejoin="round"
        markerEnd={markerEnd}
        markerStart={markerStart}
        style={{ transition: 'stroke 0.15s ease' }}
        onDoubleClick={beginEdit}
      />
      {(labelText || editing) && (
        <EdgeLabelRenderer>
          <div
            className={`edge-label ${selected ? 'is-selected' : ''} ${
              editing ? 'is-editing' : ''
            }`}
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
            onDoubleClick={(event) => {
              event.stopPropagation();
              event.preventDefault();
              beginEdit();
            }}
          >
            {editing ? (
              <input
                ref={inputRef}
                className="edge-label-input nodrag nopan"
                value={draft}
                placeholder="关系…"
                onChange={(event) => setDraft(event.target.value)}
                onPointerDown={(event) => event.stopPropagation()}
                onDoubleClick={(event) => event.stopPropagation()}
                onKeyDown={(event) => {
                  event.stopPropagation();
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    commitEdit();
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    cancelEdit();
                  }
                }}
                onBlur={commitEdit}
              />
            ) : (
              labelText
            )}
          </div>
        </EdgeLabelRenderer>
      )}
      {pairLabel && (
        <EdgeLabelRenderer>
          <div
            className={`edge-pair-label ${selected ? 'is-selected' : ''}`}
            style={{
              transform: `translate(-50%, -50%) translate(${pairX}px, ${pairY}px)`,
            }}
          >
            {pairLabel}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}
