import type { Edge } from '@xyflow/react';

export type EdgeShape = 'curve' | 'step' | 'straight';
export type EdgeArrow = 'none' | 'end' | 'both';

export type EdgeVisual = {
  shape: EdgeShape;
  arrow: EdgeArrow;
  dashed: boolean;
  width: number;
};

export const DEFAULT_EDGE_VISUAL: EdgeVisual = {
  shape: 'curve',
  arrow: 'end',
  dashed: false,
  width: 2,
};

type EdgeLike = { data?: Edge['data'] };

export function readEdgeVisual(edge: EdgeLike): EdgeVisual {
  const data = edge.data as { edgeVisual?: Partial<EdgeVisual> } | undefined;
  const visual = data?.edgeVisual;
  if (!visual) return DEFAULT_EDGE_VISUAL;
  return {
    shape:
      visual.shape === 'step' || visual.shape === 'straight'
        ? visual.shape
        : 'curve',
    arrow:
      visual.arrow === 'none' || visual.arrow === 'both'
        ? visual.arrow
        : 'end',
    dashed: Boolean(visual.dashed),
    width:
      typeof visual.width === 'number' && Number.isFinite(visual.width)
        ? Math.min(6, Math.max(1, visual.width))
        : 2,
  };
}

export function withEdgeVisual(edge: Edge, visual: EdgeVisual): Edge {
  return {
    ...edge,
    type: 'floating',
    data: { ...edge.data, edgeVisual: visual },
  };
}

/** 成对双向连线的共享数据。 */
export type EdgePair = {
  /** 两条线各自向两侧弯开的距离。 */
  offset: number;
  /** 同一组双向线共享的 id。 */
  pairId?: string;
  /** 组内只有主边负责渲染中间的关系名。 */
  primary: boolean;
  /** 两条线中间显示的关系名，例如「盟友」「敌对」。 */
  label: string;
};

export const DEFAULT_PAIR_OFFSET = 18;

export function readEdgePair(edge: EdgeLike): EdgePair {
  const data = edge.data as
    | {
        pairOffset?: number;
        pairId?: string;
        pairPrimary?: boolean;
        pairLabel?: string;
      }
    | undefined;
  return {
    offset:
      typeof data?.pairOffset === 'number' && Number.isFinite(data.pairOffset)
        ? data.pairOffset
        : 0,
    pairId: typeof data?.pairId === 'string' ? data.pairId : undefined,
    primary: Boolean(data?.pairPrimary),
    label: typeof data?.pairLabel === 'string' ? data.pairLabel : '',
  };
}

export function writeEdgePair(
  edge: Edge,
  patch: Partial<{
    offset: number;
    pairId: string | undefined;
    primary: boolean;
    label: string;
  }>,
): Edge {
  const data: Record<string, unknown> = { ...edge.data };
  if (patch.offset !== undefined) data.pairOffset = patch.offset;
  if (patch.pairId !== undefined) data.pairId = patch.pairId;
  if (patch.primary !== undefined) data.pairPrimary = patch.primary;
  if (patch.label !== undefined) data.pairLabel = patch.label;
  return { ...edge, data };
}

