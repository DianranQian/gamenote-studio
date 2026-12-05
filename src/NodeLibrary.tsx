import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import {
  NODE_BY_KIND,
  NODE_CATALOG,
  NODE_CATEGORIES,
  type NodeCatalogItem,
} from './node-catalog';
import type { NodeKind } from './types';

type Filter = (typeof NODE_CATEGORIES)[number]['id'];

type Props = {
  open: boolean;
  activeKind: NodeKind | null;
  recentKinds: NodeKind[];
  onPick: (kind: NodeKind) => void;
  onClose: () => void;
};

export function NodeLibrary({
  open,
  activeKind,
  recentKinds,
  onPick,
  onClose,
}: Props) {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');

  const items = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    const recent = recentKinds
      .map((kind) => NODE_BY_KIND.get(kind))
      .filter((item): item is NodeCatalogItem => Boolean(item));

    const source =
      filter === 'recent'
        ? recent
        : filter === 'all'
          ? NODE_CATALOG
          : NODE_CATALOG.filter((item) => item.category === filter);

    if (!keyword) return source;
    return source.filter((item) =>
      [item.label, item.shortLabel, item.description, item.kind]
        .join(' ')
        .toLowerCase()
        .includes(keyword),
    );
  }, [filter, query, recentKinds]);

  if (!open) return null;

  return (
    <aside className="node-library" aria-label="节点库">
      <header className="node-library-head">
        <div>
          <strong>节点库</strong>
          <span>{NODE_CATALOG.length} 种节点</span>
        </div>
        <button
          type="button"
          className="icon-button"
          onClick={onClose}
          title="关闭节点库（Esc）"
        >
          <X size={15} />
        </button>
      </header>

      <label className="node-library-search">
        <Search size={14} />
        <input
          value={query}
          placeholder="搜索节点，如 角色、接口、状态"
          onChange={(event) => setQuery(event.target.value)}
          autoFocus
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            title="清空搜索"
          >
            <X size={12} />
          </button>
        )}
      </label>

      <div className="node-library-tabs" role="tablist">
        {NODE_CATEGORIES.map((category) => (
          <button
            type="button"
            role="tab"
            aria-selected={filter === category.id}
            key={category.id}
            className={`node-library-tab ${
              filter === category.id ? 'active' : ''
            }`}
            onClick={() => setFilter(category.id)}
          >
            {category.label}
          </button>
        ))}
      </div>

      <div className="node-library-list">
        {items.length === 0 && (
          <p className="node-library-empty">
            没有匹配的节点，换个关键词试试。
          </p>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <button
              type="button"
              key={item.kind}
              className={`node-library-item ${
                activeKind === item.kind ? 'active' : ''
              }`}
              onClick={() => onPick(item.kind)}
              title={`${item.description}（快捷键 ${item.shortcut}）`}
            >
              <span
                className="node-library-icon"
                style={{ ['--node-accent' as string]: item.accent }}
              >
                <Icon size={17} />
              </span>
              <span className="node-library-text">
                <strong>
                  {item.label}
                  <kbd>{item.shortcut}</kbd>
                </strong>
                <small>{item.description}</small>
              </span>
            </button>
          );
        })}
      </div>

      <footer className="node-library-foot">
        点选节点后，到画布上点击放置。
      </footer>
    </aside>
  );
}
