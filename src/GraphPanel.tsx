import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Minimize2,
  Network,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useI18n } from './lib/i18n';
import {
  layoutGraph,
  moduleColor,
  type GraphEdgeInput,
  type GraphNodeInput,
} from './lib/graph-layout';
import { DOMAIN_MODULES } from './lib/domain-modules';

export type GraphPanelProps = {
  nodes: GraphNodeInput[];
  edges: GraphEdgeInput[];
  /** 点节点 → 跳到画布上的对应节点。 */
  onOpenNode: (id: string) => void;
  onClose: () => void;
};

export function GraphPanel({ nodes, edges, onOpenNode, onClose }: GraphPanelProps) {
  const { t } = useI18n();
  // null 表示「自动贴合面板」，用户按过缩放键后才变成固定倍数。
  const [zoomOverride, setZoomOverride] = useState<number | null>(null);
  const [maximized, setMaximized] = useState(false);
  // 画布平移：拖空白处移动整张图，滚轮围绕指针缩放。
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);
  const panStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    panX: number;
    panY: number;
  } | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>('all');
  // 用户拖过的节点位置；没拖过就跟随自动布局。
  const [dragged, setDragged] = useState<
    Record<string, { x: number; y: number }>
  >({});
  const [dragging, setDragging] = useState<string | null>(null);
  // 拖动过就不算点击，避免松手时误跳到画布。
  const movedRef = useRef(false);
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    nodeX: number;
    nodeY: number;
  } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  // 舞台有多大就画多大，别让图缩在一个角落里或者被裁掉。
  const [stage, setStage] = useState({ width: 900, height: 480 });

  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    const measure = () => {
      const { width, height } = element.getBoundingClientRect();
      if (width > 120 && height > 120) {
        setStage({ width, height });
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  const moduleName = useMemo(() => {
    const map = new Map<string, string>();
    for (const module of DOMAIN_MODULES) map.set(module.id, module.name);
    return map;
  }, []);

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
    () => layoutGraph(visibleNodes, visibleEdges, stage),
    [visibleNodes, visibleEdges, stage],
  );

  // 显示位置 = 自动布局 + 用户拖动过的偏移。
  const placedNodes = useMemo(
    () =>
      layout.nodes.map((node) => ({
        ...node,
        ...(dragged[node.id] ?? {}),
      })),
    [layout.nodes, dragged],
  );

  const byId = useMemo(
    () => new Map(placedNodes.map((node) => [node.id, node])),
    [placedNodes],
  );

  /** 让图刚好填满舞台：节点少就放大，节点多就缩小，但不超过 1.4 倍。 */
  const fitZoom = useMemo(() => {
    if (layout.nodes.length === 0) return 1;
    const xs = layout.nodes.map((node) => node.x);
    const ys = layout.nodes.map((node) => node.y);
    const spanX = Math.max(...xs) - Math.min(...xs) + 160;
    const spanY = Math.max(...ys) - Math.min(...ys) + 80;
    const fit = Math.min(stage.width / spanX, stage.height / spanY);
    return Math.max(0.45, Math.min(1.4, fit));
  }, [layout.nodes, stage]);

  const zoom = zoomOverride ?? fitZoom;

  /** 按比例缩放，保留用户手动缩放的倍数。 */
  const zoomBy = (factor: number) => {
    setZoomOverride((current) => {
      const base = current ?? fitZoom;
      return Math.max(0.25, Math.min(2.5, base * factor));
    });
  };

  /**
   * 围绕指针缩放：指针下的那个点保持不动。
   * 屏幕坐标 = 舞台中心 + 平移 + 缩放 × 图坐标，解出新的平移量。
   */
  const zoomAt = (factor: number, clientX: number, clientY: number) => {
    const rect = frameRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const base = zoomOverride ?? fitZoom;
    const next = Math.max(0.25, Math.min(2.5, base * factor));
    const ratio = next / base;
    setZoomOverride(next);
    setPan((current) => ({
      x: dx * (1 - ratio) + ratio * current.x,
      y: dy * (1 - ratio) + ratio * current.y,
    }));
  };

  const startDrag = (
    event: React.PointerEvent<HTMLButtonElement>,
    node: { id: string; x: number; y: number },
  ) => {
    // 只响应主键，滚轮和右键交给面板本身。
    if (event.button !== 0) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    movedRef.current = false;
    dragStartRef.current = {
      pointerX: event.clientX,
      pointerY: event.clientY,
      nodeX: node.x,
      nodeY: node.y,
    };
    setDragging(node.id);
  };

  const moveDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const start = dragStartRef.current;
    if (!start || !dragging) return;
    // 舞台是缩放过的：屏幕位移要除以缩放才是图里的位移。
    const dx = (event.clientX - start.pointerX) / zoom;
    const dy = (event.clientY - start.pointerY) / zoom;
    if (Math.abs(dx) + Math.abs(dy) > 3) movedRef.current = true;
    setDragged((current) => ({
      ...current,
      [dragging]: {
        x: Math.min(Math.max(start.nodeX + dx, 40), stage.width - 40),
        y: Math.min(Math.max(start.nodeY + dy, 20), stage.height - 20),
      },
    }));
  };

  const endDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    dragStartRef.current = null;
    setDragging(null);
  };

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
        className={`settings-panel graph-panel ${
          maximized ? 'is-maximized' : ''
        }`}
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
          <div className="graph-head-actions">
            <button
              className="icon-button"
              onClick={() => setMaximized((value) => !value)}
              title={maximized ? t('还原窗口') : t('放大窗口')}
              aria-label={maximized ? t('还原窗口') : t('放大窗口')}
            >
              {maximized ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
            </button>
            <button className="icon-button" onClick={onClose} title={t('关闭关系图谱')}>
              <X size={16} />
            </button>
          </div>
        </header>

        <div className="graph-toolbar">
          <div className="graph-filters">
            <button
              className={`graph-filter ${filter === 'all' ? 'active' : ''}`}
              onClick={() => {
                setFilter('all');
                setZoomOverride(null);
              }}
            >
              {t('全部')}
              <em>{nodes.length}</em>
            </button>
            {modules.map(([moduleId, count]) => (
              <button
                key={moduleId || 'none'}
                className={`graph-filter ${filter === moduleId ? 'active' : ''}`}
                onClick={() => {
                  setFilter(moduleId);
                  setZoomOverride(null);
                }}
              >
                <i style={{ background: moduleColor(moduleId) }} />
                {moduleName.get(moduleId) ?? t('未知模块')}
                <em>{count}</em>
              </button>
            ))}
          </div>
          <div className="graph-zoom">
            <button
              className="icon-button"
              title={t('缩小')}
              onClick={() => zoomBy(0.85)}
            >
              <ZoomOut size={14} />
            </button>
            <button
              className="graph-zoom-value"
              title={t('恢复到自适应大小')}
              onClick={() => {
                setZoomOverride(null);
                setPan({ x: 0, y: 0 });
              }}
            >
              {Math.round(zoom * 100)}%
            </button>
            <button
              className="icon-button"
              title={t('放大')}
              onClick={() => zoomBy(1.15)}
            >
              <ZoomIn size={14} />
            </button>
          </div>
        </div>

        <div
          className={`graph-stage ${panning ? 'is-panning' : ''}`}
          ref={frameRef}
          title={t('滚轮缩放 · 中键拖动平移 · 拖动节点调整位置')}
          onWheel={(event) => {
            // 画布本身不滚动，滚轮直接缩放；节点再多也能看清。
            zoomAt(event.deltaY < 0 ? 1.1 : 0.9, event.clientX, event.clientY);
          }}
          onPointerDown={(event) => {
            // 中键随时平移；左键只在空白处平移，落在节点上交给节点拖动。
            if (event.button !== 0 && event.button !== 1) return;
            if (
              event.button === 0 &&
              (event.target as HTMLElement).closest('.graph-node')
            ) {
              return;
            }
            // 阻止中键的自动滚动 / 粘贴默认行为。
            if (event.button === 1) event.preventDefault();
            event.currentTarget.setPointerCapture(event.pointerId);
            panStartRef.current = {
              pointerX: event.clientX,
              pointerY: event.clientY,
              panX: pan.x,
              panY: pan.y,
            };
            setPanning(true);
          }}
          onPointerMove={(event) => {
            const start = panStartRef.current;
            if (!start) return;
            setPan({
              x: start.panX + event.clientX - start.pointerX,
              y: start.panY + event.clientY - start.pointerY,
            });
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
            panStartRef.current = null;
            setPanning(false);
          }}
          onPointerCancel={() => {
            panStartRef.current = null;
            setPanning(false);
          }}
          onMouseDown={(event) => {
            if (event.button === 1) event.preventDefault();
          }}
          onAuxClick={(event) => {
            if (event.button === 1) event.preventDefault();
          }}
        >
          {layout.nodes.length === 0 ? (
            <p className="graph-empty">
              {t('这张画布还没有节点。先在画布上放几个，再回来看关系。')}
            </p>
          ) : (
            <div
              className="graph-world"
              style={{
                width: stage.width,
                height: stage.height,
                transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${zoom})`,
              }}
            >
              <svg
                className="graph-edges"
                width={stage.width}
                height={stage.height}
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
              {placedNodes.map((node) => {
                const active = !neighbours || neighbours.has(node.id);
                return (
                  <button
                    key={node.id}
                    className={`graph-node ${active ? '' : 'is-dim'} ${
                      node.id === hovered ? 'is-hovered' : ''
                    } ${node.id === dragging ? 'is-dragging' : ''}`}
                    style={{
                      left: node.x,
                      top: node.y,
                      ['--graph-color' as string]: moduleColor(node.module),
                    }}
                    title={node.label}
                    onMouseEnter={() => setHovered(node.id)}
                    onMouseLeave={() => setHovered(null)}
                    onPointerDown={(event) => startDrag(event, node)}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onClick={() => {
                      if (movedRef.current) {
                        movedRef.current = false;
                        return;
                      }
                      onOpenNode(node.id);
                    }}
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
