/* ------------------------------------------------------------------ */
/* 拖动对齐                                                            */
/*                                                                     */
/* 纯几何：拿被拖节点的矩形和其它节点比较，                           */
/* 左 / 中 / 右、上 / 中 / 下距离在阈值内就算对齐，并给出吸附偏移和     */
/* 辅助线的位置。UI 只负责画线和应用偏移。                              */
/* ------------------------------------------------------------------ */

export type AlignRect = { x: number; y: number; w: number; h: number };

export type Alignment = {
  /** 吸附需要的位移（画布坐标）。 */
  dx: number;
  dy: number;
  vertical: { x: number; from: number; to: number } | null;
  horizontal: { y: number; from: number; to: number } | null;
};

/**
 * 找最近的对齐目标。
 * 没有任何一条边 / 中线在阈值内时返回 null。
 */
export function findAlignment(
  own: AlignRect,
  others: AlignRect[],
  threshold = 6,
): Alignment | null {
  const ownXs = [own.x, own.x + own.w / 2, own.x + own.w];
  const ownYs = [own.y, own.y + own.h / 2, own.y + own.h];

  let bestX: { delta: number; line: number; other: AlignRect } | null = null;
  let bestY: { delta: number; line: number; other: AlignRect } | null = null;

  for (const other of others) {
    for (const ox of [other.x, other.x + other.w / 2, other.x + other.w]) {
      for (const x of ownXs) {
        const delta = ox - x;
        if (Math.abs(delta) > threshold) continue;
        if (!bestX || Math.abs(delta) < Math.abs(bestX.delta)) {
          bestX = { delta, line: ox, other };
        }
      }
    }
    for (const oy of [other.y, other.y + other.h / 2, other.y + other.h]) {
      for (const y of ownYs) {
        const delta = oy - y;
        if (Math.abs(delta) > threshold) continue;
        if (!bestY || Math.abs(delta) < Math.abs(bestY.delta)) {
          bestY = { delta, line: oy, other };
        }
      }
    }
  }

  if (!bestX && !bestY) return null;

  return {
    dx: bestX?.delta ?? 0,
    dy: bestY?.delta ?? 0,
    vertical: bestX
      ? {
          x: bestX.line,
          from: Math.min(own.y, bestX.other.y),
          to: Math.max(own.y + own.h, bestX.other.y + bestX.other.h),
        }
      : null,
    horizontal: bestY
      ? {
          y: bestY.line,
          from: Math.min(own.x, bestY.other.x),
          to: Math.max(own.x + own.w, bestY.other.x + bestY.other.w),
        }
      : null,
  };
}
