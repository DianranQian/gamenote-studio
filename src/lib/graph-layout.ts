/* ------------------------------------------------------------------ */
/* 关系图谱布局                                                         */
/*                                                                     */
/* 输入「节点 + 边」，输出每个节点的位置。这里是纯函数，不碰 DOM，        */
/* 方便单测，也方便以后换布局算法（力导向 / 分层）。                    */
/* ------------------------------------------------------------------ */

export type GraphNodeInput = {
  id: string;
  label: string;
  /** 领域模块 id，用来分组着色。 */
  module?: string;
  type?: string;
};

export type GraphEdgeInput = {
  source: string;
  target: string;
  /** reference = 正文里的 [[引用]]，canvas = 画布连线。 */
  kind: 'reference' | 'canvas';
};

export type GraphNode = GraphNodeInput & { x: number; y: number };
export type GraphEdge = GraphEdgeInput;

export type GraphLayout = {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** 没有任何连线的节点数量，界面上用来说明「还有孤立节点」。 */
  isolated: number;
};

/**
 * 沿环状排布，再按连线做两步向心调整。
 *
 * 为什么不用力导向：几千节点时会抖，而且结果不稳定，
 * 用户在同一个项目里两次打开图谱会看到完全不同的形状。
 */
export function layoutGraph(
  nodeInputs: GraphNodeInput[],
  edgeInputs: GraphEdgeInput[],
  options: { width?: number; height?: number; iterations?: number } = {},
): GraphLayout {
  const width = options.width ?? 1600;
  const height = options.height ?? 1000;
  const iterations = options.iterations ?? 2;

  const ids = nodeInputs.map((node) => node.id);
  const idSet = new Set(ids);
  // 先过滤一次：指向不存在节点的连线不应该影响布局。
  const edges = edgeInputs.filter(
    (edge) => idSet.has(edge.source) && idSet.has(edge.target),
  );

  const count = nodeInputs.length;
  if (count === 0) return { nodes: [], edges, isolated: 0 };

  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.max(80, Math.min(width, height) / 2 - 90);
  const positions = new Map<string, { x: number; y: number }>();

  nodeInputs.forEach((node, index) => {
    const angle = (index / count) * Math.PI * 2 - Math.PI / 2;
    // 两圈错开，避免节点全部压在一个环上。
    const ring = index % 2 === 0 ? radius : radius * 0.62;
    positions.set(node.id, {
      x: cx + Math.cos(angle) * ring,
      y: cy + Math.sin(angle) * ring,
    });
  });

  if (edges.length && iterations > 0) {
    const neighbours = new Map<string, string[]>();
    for (const edge of edges) {
      const source = neighbours.get(edge.source) ?? [];
      source.push(edge.target);
      neighbours.set(edge.source, source);
      const target = neighbours.get(edge.target) ?? [];
      target.push(edge.source);
      neighbours.set(edge.target, target);
    }

    for (let step = 0; step < iterations; step += 1) {
      for (const node of nodeInputs) {
        const linked = neighbours.get(node.id);
        if (!linked?.length) continue;
        const point = positions.get(node.id)!;
        let sumX = 0;
        let sumY = 0;
        for (const id of linked) {
          const other = positions.get(id)!;
          sumX += other.x;
          sumY += other.y;
        }
        const pull = 0.28 / (step + 1);
        positions.set(node.id, {
          x: point.x + (sumX / linked.length - point.x) * pull,
          y: point.y + (sumY / linked.length - point.y) * pull,
        });
      }
    }
  }

  const degree = new Map<string, number>();
  for (const edge of edges) {
    degree.set(edge.source, (degree.get(edge.source) ?? 0) + 1);
    degree.set(edge.target, (degree.get(edge.target) ?? 0) + 1);
  }

  return {
    nodes: nodeInputs.map((node) => ({
      ...node,
      ...positions.get(node.id)!,
    })),
    edges,
    isolated: nodeInputs.filter((node) => !degree.get(node.id)).length,
  };
}

/** 按模块分组着色；未知模块用中性灰，不伪装成某个领域。 */
export const MODULE_COLORS: Record<string, string> = {
  core: '#c98f6a',
  media: '#7fa9b8',
  game: '#7d9d62',
  software: '#9a86c4',
  custom: '#c9a877',
};

export function moduleColor(moduleId: string | undefined): string {
  return (moduleId && MODULE_COLORS[moduleId]) || '#9a948c';
}
