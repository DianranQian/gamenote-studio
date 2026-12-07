import { useMemo, useRef, useState } from 'react';
import { Network, X, ZoomIn, ZoomOut } from 'lucide-react';
import { useI18n } from './lib/i18n';
import {
  layoutGraph,
  moduleColor,
  type GraphEdgeInput,
  type GraphNodeInput,
} from './lib/graph-layout';

export type GraphPanelProps = {
  nodes: GraphNodeInput[];
  edges: GraphEdgeInput[];
  /** 点节点 → 跳到画布上的对应节点。 */
  onOpenNode: (id: string) => void;
  onClose: () => void;
};

const WORLD_W = 1600;
const WORLD_H = 1000;

export function GraphPanel({ nodes, edges, onOpenNode, onClose }: GraphPanelProps) {
  const { t } = useI18n();
  const [zoom, setZoom] = useState(0.6);
  const [hovered, setHovered] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const frameRef = useRef<HTMLDivElement>(null);

  const modules = useMemo(() => {
    const seen = new Map<string, number>();
    for (const node of nodes) {
      const key = node.module ?? '';
      seen.set(key, (seen.get(key) ?? 0) + 1);
    }
    return [...seen.entries()].sort((a, b) => b[1] - a[1]);
  }, [nodes]);

  const visibleNodes = useMemo(
    () => (filter === 'all' ? nodes : nodes.filter((node) => node.module === filter)),
    [filter, nodes],
  );
  const visibleIds = useMemo(
    () => new Set(visibleNodes.map((node) => node.id)),
    [visibleNodes],
  );
  const visibleEdges = useMemo(
    () =>
      edges.filter(
        (edge) => visibleIds.has(edge.source) && visibleIds.has(edge.target),
      ),
    [edges, visibleIds],
  );

  const layout = useMemo(
    () => layoutGraph(visibleNodes, visibleEdges, { width: WORLD_W, height: WORLD_H }),
    [visibleNodes, visibleEdges],
  );

  const byId = useMemo(
    () => new Map(layout.nodes.map((node) => [node.id, node])),
    [layout.nodes],
  );

  /** 悬停时高亮相连的连线，其余淡出。 */
  const neighbours = useMemo(() => {
    if (!hovered) return null;
    const set = new Set<string>([hovered]);
    for (const edge of layout.edges) {
      if (edge.source === hovered) set.add(edge.target);
      if (edge.target === hovered) set.add(edge.source);
    }
    return set;
  }, [hovered, layout.edges]);

  return (
    <div
      className="settings-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="settings-panel graph-panel"
        role="dialog"
        aria-label={t('关系图谱')}
      >
        <header className="settings-head">
          <div>
            <strong>
              <Network size={16} />
              {t('关系图谱')}
            </strong>
            <span>
              {t('当前画布的引用与连线，孤立节点也会显示出来。')}
            </span>
          </div>
          <button className="icon-button" onClick={onClose} title={t('关闭关系图谱')}>
            <X size={16} />
          </button>
        </header>

        <div className="graph-toolbar">
          <div className="graph-filters">
            <button
              className={`graph-filter ${filter === 'all' ? 'active' : ''}`}
              onClick={() => setFilter('all')}
            >
              {t('全部')}
              <em>{nodes.length}</em>
            </button>
            {modules.map(([moduleId, count]) => (
              <button
                key={moduleId || 'none'}
                className={`graph-filter ${filter === moduleId ? 'active' : ''}`}
                onClick={() => setFilter(moduleId)}
              >
                <i style={{ background: moduleColor(moduleId) }} />
                {moduleId || t('未知模块')}
                <em>{count}</em>
              </button>
            ))}
          </div>
          <div className="graph-zoom">
            <button
              className="icon-button"
              title={t('缩小')}
              onClick={() => setZoom((value) => Math.max(0.25, value - 0.1))}
            >
              <ZoomOut size={14} />
            </button>
            <span>{Math.round(zoom * 100)}%</span>
            <button
              className="icon-button"
              title={t('放大')}
              onClick={() => setZoom((value) => Math.min(1.6, value + 0.1))}
            >
              <ZoomIn size={14} />
            </button>
          </div>
        </div>

        <div className="graph-stage" ref={frameRef}>
          {layout.nodes.length === 0 ? (
            <p className="graph-empty">
              {t('这张画布还没有节点。先在画布上放几个，再回来看关系。')}
            </p>
          ) : (
            <div
              className="graph-world"
              style={{
                width: WORLD_W,
                height: WORLD_H,
                transform: `translate(-50%, -50%) scale(${zoom})`,
              }}
            >
              <svg
                className="graph-edges"
                width={WORLD_W}
                height={WORLD_H}
                aria-hidden
              >
                {layout.edges.map((edge, index) => {
                  const from = byId.get(edge.source);
                  const to = byId.get(edge.target);
                  if (!from || !to) return null;
                  const active =
                    !neighbours ||
                    (neighbours.has(edge.source) && neighbours.has(edge.target));
                  return (
                    <line
                      key={`${edge.source}-${edge.target}-${index}`}
                      x1={from.x}
                      y1={from.y}
                      x2={to.x}
                      y2={to.y}
                      className={`graph-edge kind-${edge.kind} ${
                        active ? '' : 'is-dim'
                      }`}
                    />
                  );
                })}
              </svg>
              {layout.nodes.map((node) => {
                const active = !neighbours || neighbours.has(node.id);
                return (
                  <button
                    key={node.id}
                    className={`graph-node ${active ? '' : 'is-dim'} ${
                      node.id === hovered ? 'is-hovered' : ''
                    }`}
                    style={{
                      left: node.x,
                      top: node.y,
                      ['--graph-color' as string]: moduleColor(node.module),
                    }}
                    title={node.label}
                    onMouseEnter={() => setHovered(node.id)}
                    onMouseLeave={() => setHovered(null)}
                    onClick={() => onOpenNode(node.id)}
                  >
                    <span className="graph-node-label">{node.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <footer className="graph-foot">
          <span>
            {t('{count} 个节点 · {edges} 条关系', {
              count: layout.nodes.length,
              edges: layout.edges.length,
            })}
          </span>
          {layout.isolated > 0 && (
            <span className="graph-warn">
              {t('{count} 个孤立节点', { count: layout.isolated })}
            </span>
          )}
          <button className="ghost-button" onClick={onClose}>
            {t('返回画布')}
          </button>
        </footer>
      </section>
    </div>
  );
}
