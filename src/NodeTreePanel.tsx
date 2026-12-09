import { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Frame,
  LayoutPanelLeft,
  Network,
} from 'lucide-react';
import type { AppNode } from './types';
import { nodeDisplayName } from './lib/node-text';
import { NODE_BY_KIND } from './node-catalog';
import { PackIcon } from './pack-icons';
import { buildNodeTree, type NodeTreeItem } from './lib/node-tree';
import { translate, useI18n } from './lib/i18n';

/** 每一级缩进的宽度；辅助线的横线长度也按它算。 */
const TREE_INDENT = 18;

/**
 * 树里显示的节点名。
 *
 * 和画布卡片用同一套 nodeDisplayName：Markdown 取一级标题、媒体取文件名、
 * 卡片取标题。后缀一律剥掉——树里不该出现 .md / .json 这类存储细节。
 */
function treeLabel(node: AppNode): string {
  if (node.type === 'group') {
    const label = String(
      (node.data as Record<string, unknown>).label ?? '',
    ).trim();
    // 分组自动命名是「分组 · 3」，对树来说就是没有名字。
    if (!label || /^(分组|Group) · \d+$/.test(label)) return translate('分组');
    return label;
  }
  const name = nodeDisplayName(node);
  return name.replace(/\.(md|markdown|json|txt|gnote)$/i, '');
}

function NodeTypeIcon({ node }: { node: AppNode }) {
  if (node.type === 'group') {
    return <Frame size={13} className="node-tree-icon is-group" />;
  }
  if (node.type === 'canvas') {
    return <LayoutPanelLeft size={13} className="node-tree-icon is-canvas" />;
  }
  const entry = node.type ? NODE_BY_KIND.get(node.type as never) : undefined;
  if (entry) {
    const Icon = entry.icon;
    return (
      <Icon
        size={13}
        className="node-tree-icon"
        style={{ color: entry.accent }}
      />
    );
  }
  const packName = (node.data as { packIcon?: string } | undefined)?.packIcon;
  return <PackIcon name={packName} size={13} />;
}

type NodeRelation = { id: string; direction: 'out' | 'in' };

type NodeTreePanelProps = {
  nodes: AppNode[];
  /** 已隐藏（折叠 / 手动隐藏）的节点 id，树里标灰。 */
  hiddenIds: Set<string>;
  selectedIds: Set<string>;
  onSelect: (id: string) => void;
  onFocus: (id: string) => void;
  onReparent: (id: string, groupId: string | null) => void;
  /** 节点之间的关系（画布连线 + 引用），在树里以「关联」子行显示。 */
  edges?: { source: string; target: string }[];
  /** 打开完整的关系图谱。 */
  onOpenGraph?: () => void;
  embedded?: boolean;
};

const DRAG_MIME = 'application/x-gamenote-node';

/**
 * 节点树：当前画布内部的层级，只认 parentId。
 *
 * 和「画布树」（管画布文档）与「资源库」（管物理文件）分开：
 * 这里不出现任何路径、后缀，只有节点、分组和层级。
 *
 * 视觉上按 Godot 场景树的方式画：每深一级缩进一段，
 * 祖先用竖向虚线贯穿，父级在末行用 └─ 收口。
 */
export function NodeTreePanel({
  nodes,
  hiddenIds,
  selectedIds,
  onSelect,
  onFocus,
  onReparent,
  edges = [],
  onOpenGraph,
  embedded = false,
}: NodeTreePanelProps) {
  const { t } = useI18n();
  const tree = useMemo(() => buildNodeTree(nodes), [nodes]);
  const byId = useMemo(
    () => new Map(nodes.map((node) => [node.id, node])),
    [nodes],
  );
  /**
   * 每个节点直接相连的节点。
   *
   * 树只能表达「归属」，连线表达「关系」，两者是不同维度。
   * 同一对节点有多条线时只留一行，方向优先显示「→」。
   */
  const relations = useMemo(() => {
    const map = new Map<string, Map<string, NodeRelation>>();
    const add = (id: string, other: string, direction: 'out' | 'in') => {
      if (id === other || !byId.has(id) || !byId.has(other)) return;
      if (!map.has(id)) map.set(id, new Map());
      const bucket = map.get(id)!;
      const existing = bucket.get(other);
      if (!existing || direction === 'out') {
        bucket.set(other, { id: other, direction });
      }
    };
    for (const edge of edges) {
      add(edge.source, edge.target, 'out');
      add(edge.target, edge.source, 'in');
    }
    return new Map(
      [...map.entries()].map(([id, bucket]) => [
        id,
        [...bucket.values()].sort((a, b) =>
          a.direction === b.direction ? 0 : a.direction === 'out' ? -1 : 1,
        ),
      ]),
    );
  }, [edges, byId]);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [folded, setFolded] = useState(false);
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  const draggingRef = useRef<string | null>(null);

  /**
   * 递归渲染。
   *
   * `guides` 每一位表示该层祖先「后面还有没有兄弟」：
   * 有就画贯穿的竖线（├），没有就在最后一行收口（└）。
   */
  const rows = (
    items: NodeTreeItem[],
    depth: number,
    guides: boolean[],
  ): React.ReactNode =>
    items.map((item, index) => {
      const { node, children, isGroup } = item;
      const hasChildren = children.length > 0;
      const isCollapsed = collapsed[node.id] === true;
      const selected = selectedIds.has(node.id);
      const hidden = hiddenIds.has(node.id);
      const isLast = index === items.length - 1;
      // 已经是直接父子关系的节点不再重复出现在「关联」里。
      const related = (relations.get(node.id) ?? []).filter((relation) => {
        const other = byId.get(relation.id);
        if (!other) return false;
        return other.parentId !== node.id && other.id !== node.parentId;
      });

      return (
        <div key={node.id} className="node-tree-branch">
          <div
            className={`node-tree-row ${selected ? 'active' : ''} ${
              hidden ? 'is-hidden' : ''
            } ${dropTarget === node.id ? 'is-drop-target' : ''}`}
            style={{ paddingLeft: depth * TREE_INDENT }}
            draggable
            onDragStart={(event) => {
              draggingRef.current = node.id;
              event.dataTransfer.effectAllowed = 'move';
              event.dataTransfer.setData(DRAG_MIME, node.id);
            }}
            onDragEnd={() => {
              draggingRef.current = null;
              setDropTarget(null);
            }}
            onDragOver={(event) => {
              if (!isGroup) return;
              if (!event.dataTransfer.types.includes(DRAG_MIME)) return;
              // 必须 stopPropagation：树主体的「拖到空白处 = 移出分组」
              // 也在监听 dragover，冒泡过去会把这次拖拽当成移出。
              event.preventDefault();
              event.stopPropagation();
              event.dataTransfer.dropEffect = 'move';
              setDropTarget(node.id);
            }}
            onDragLeave={() =>
              setDropTarget((current) => (current === node.id ? null : current))
            }
            onDrop={(event) => {
              if (!isGroup) return;
              event.preventDefault();
              event.stopPropagation();
              setDropTarget(null);
              const id =
                event.dataTransfer.getData(DRAG_MIME) || draggingRef.current;
              if (id && id !== node.id) onReparent(id, node.id);
            }}
            onClick={() => onSelect(node.id)}
            onDoubleClick={() => onFocus(node.id)}
            title={t('单击选中 · 双击定位 · 拖进分组改层级')}
          >
            {depth > 0 && (
              <span className="node-tree-guides" aria-hidden>
                {guides.map((continues, level) => {
                  const isParentLevel = level === depth - 1;
                  if (!continues && !isParentLevel) return null;
                  const shape = isParentLevel
                    ? continues
                      ? 'is-elbow'
                      : 'is-last'
                    : 'is-through';
                  return (
                    <i
                      key={level}
                      className={`node-tree-guide ${shape}`}
                      style={{ left: level * TREE_INDENT + 7 }}
                    />
                  );
                })}
              </span>
            )}

            <div
              className={`node-tree-item ${hasChildren ? 'is-parent' : ''}`}
              role="treeitem"
              aria-level={depth + 1}
              aria-selected={selected}
              aria-expanded={hasChildren ? !isCollapsed : undefined}
            >
              {hasChildren ? (
                <button
                  type="button"
                  className="node-tree-toggle"
                  aria-label={isCollapsed ? t('展开子节点') : t('收起子节点')}
                  onClick={(event) => {
                    event.stopPropagation();
                    setCollapsed((current) => ({
                      ...current,
                      [node.id]: !isCollapsed,
                    }));
                  }}
                  title={isCollapsed ? t('展开子节点') : t('收起子节点')}
                >
                  {isCollapsed ? (
                    <ChevronRight size={12} />
                  ) : (
                    <ChevronDown size={12} />
                  )}
                </button>
              ) : (
                <span className="node-tree-toggle is-empty" />
              )}
              <NodeTypeIcon node={node} />
              <span className="node-tree-name">{treeLabel(node)}</span>
              {isGroup && hasChildren && (
                <small className="node-tree-count">{children.length}</small>
              )}
            </div>
          </div>

          {hasChildren &&
            !isCollapsed &&
            rows(children, depth + 1, [...guides, !isLast])}

          {related.length > 0 && !isCollapsed && (
            <div
              className="node-tree-related"
              style={{ marginLeft: depth * TREE_INDENT + 21 }}
            >
              {related.map((relation) => {
                const other = byId.get(relation.id);
                if (!other) return null;
                return (
                  <button
                    key={`${relation.direction}-${other.id}`}
                    type="button"
                    className="node-tree-related-row"
                    onClick={() => onSelect(other.id)}
                    onDoubleClick={() => onFocus(other.id)}
                    title={t('关联节点：单击选中 · 双击定位')}
                  >
                    <span
                      className={`node-tree-related-arrow is-${relation.direction}`}
                      aria-hidden
                    >
                      {relation.direction === 'out' ? '→' : '←'}
                    </span>
                    <NodeTypeIcon node={other} />
                    <span className="node-tree-name">{treeLabel(other)}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      );
    });

  return (
    <section className={`node-tree-panel ${embedded ? 'is-embedded' : ''}`}>
      <div className={`panel-head ${embedded ? 'is-section' : ''}`}>
        {embedded ? (
          <button
            className="panel-collapse"
            onClick={() => setFolded((value) => !value)}
            title={folded ? t('展开节点') : t('收起节点')}
          >
            {folded ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
            <strong>{t('节点')}</strong>
          </button>
        ) : (
          <span className="panel-title">
            <strong>{t('节点')}</strong>
          </span>
        )}
        <small>{t('{count} 个', { count: nodes.length })}</small>
        <div className="panel-head-actions">
          {onOpenGraph ? (
            <button
              type="button"
              className="node-tree-graph-button"
              title={t('关系图谱')}
              aria-label={t('关系图谱')}
              onClick={onOpenGraph}
            >
              <Network size={12} />
            </button>
          ) : (
            <Network size={12} className="panel-watermark" aria-hidden />
          )}
        </div>
      </div>

      {!folded && (
        <div
          className="node-tree-body"
          role="tree"
          aria-label={t('节点')}
          // 拖到空白处 = 移出分组，回到画布根层。
          onDragOver={(event) => {
            if (!event.dataTransfer.types.includes(DRAG_MIME)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'move';
          }}
          onDrop={(event) => {
            event.preventDefault();
            const id =
              event.dataTransfer.getData(DRAG_MIME) || draggingRef.current;
            if (id) onReparent(id, null);
          }}
        >
          {!tree.length ? (
            <p className="node-tree-empty">{t('当前画布还没有节点')}</p>
          ) : (
            rows(tree, 0, [])
          )}
        </div>
      )}
    </section>
  );
}
