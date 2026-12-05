import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Folder,
  FolderOpen,
  LayoutTemplate,
  Loader2,
  Plus,
  Search,
} from 'lucide-react';
import {
  countCanvases,
  filterCanvasTree,
  type CanvasTreeItem,
} from './lib/canvas-index';
import { useI18n } from './lib/i18n';

type TreeProps = {
  items: CanvasTreeItem[];
  currentPath: string;
  dirtyPaths: Record<string, boolean>;
  onOpen: (path: string) => void;
  depth?: number;
  compact?: boolean;
};

export function CanvasTreeRows({
  items,
  currentPath,
  dirtyPaths,
  onOpen,
  depth = 0,
  compact = false,
}: TreeProps) {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  if (!items.length) {
    return (
      <p className={`canvas-tree-empty ${compact ? 'is-compact' : ''}`}>
        {t('还没有画布')}
      </p>
    );
  }

  return (
    <>
      {items.map((item) => {
        const hasChildren = item.children.length > 0;
        const isCollapsed = collapsed[item.key] === true;
        const isCurrent = item.path === currentPath;
        const isDirty = item.path ? dirtyPaths[item.path] === true : false;

        if (!item.path) {
          return (
            <div key={item.key} className="canvas-tree-group">
              <button
                className="canvas-tree-folder"
                style={{ paddingLeft: 8 + depth * 14 }}
                onClick={() =>
                  setCollapsed((current) => ({
                    ...current,
                    [item.key]: !isCollapsed,
                  }))
                }
                title={item.title}
              >
                {isCollapsed ? (
                  <ChevronRight size={12} />
                ) : (
                  <ChevronDown size={12} />
                )}
                {isCollapsed ? (
                  <Folder size={13} />
                ) : (
                  <FolderOpen size={13} />
                )}
                <span>{item.title}</span>
                <small>{countCanvases(item.children)}</small>
              </button>
              {!isCollapsed && (
                <CanvasTreeRows
                  items={item.children}
                  currentPath={currentPath}
                  dirtyPaths={dirtyPaths}
                  onOpen={onOpen}
                  depth={depth + 1}
                  compact={compact}
                />
              )}
            </div>
          );
        }

        return (
          <div key={item.key} className="canvas-tree-node">
            <div
              className={`canvas-tree-row ${isCurrent ? 'active' : ''} ${
                compact ? 'is-compact' : ''
              }`}
              style={{ paddingLeft: 8 + depth * 14 }}
            >
              {hasChildren ? (
                <button
                  className="canvas-tree-toggle"
                  onClick={(event) => {
                    event.stopPropagation();
                    setCollapsed((current) => ({
                      ...current,
                      [item.key]: !isCollapsed,
                    }));
                  }}
                  title={isCollapsed ? t('展开子画布') : t('收起子画布')}
                >
                  {isCollapsed ? (
                    <ChevronRight size={12} />
                  ) : (
                    <ChevronDown size={12} />
                  )}
                </button>
              ) : (
                <span className="canvas-tree-toggle is-empty" />
              )}
              <button
                className="canvas-tree-main"
                onClick={() => item.path && onOpen(item.path)}
                title={`${item.title}\n${item.path}`}
              >
                <LayoutTemplate size={13} className="canvas-tree-icon" />
                <span className="canvas-tree-title">{item.title}</span>
                {item.isEntry && (
                  <em className="canvas-tree-badge">{t('总览')}</em>
                )}
                {isDirty && (
                  <i
                    className="canvas-tree-dirty"
                    title={t('有未写入项目文件的改动')}
                  />
                )}
                {!compact && (
                  <small className="canvas-tree-count">
                    {t('{nodes} 节点 · {edges} 连线', {
                      nodes: item.nodeCount,
                      edges: item.edgeCount,
                    })}
                  </small>
                )}
              </button>
            </div>
            {hasChildren && !isCollapsed && (
              <CanvasTreeRows
                items={item.children}
                currentPath={currentPath}
                dirtyPaths={dirtyPaths}
                onOpen={onOpen}
                depth={depth + 1}
                compact={compact}
              />
            )}
          </div>
        );
      })}
    </>
  );
}

type PopoverProps = {
  tree: CanvasTreeItem[];
  currentPath: string;
  currentTitle: string;
  dirtyPaths: Record<string, boolean>;
  loading: boolean;
  onOpen: (path: string) => void;
  onCreate: () => void;
  onClose: () => void;
};

export function CanvasSwitcherPopover({
  tree,
  currentPath,
  currentTitle,
  dirtyPaths,
  loading,
  onOpen,
  onCreate,
  onClose,
}: PopoverProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const filtered = useMemo(
    () => filterCanvasTree(tree, query),
    [tree, query],
  );
  const total = countCanvases(tree);

  return (
    <div className="canvas-menu" role="dialog" aria-label={t('切换画布')}>
      <header className="canvas-menu-head">
        <div>
          <strong>{t('画布')}</strong>
          <span title={currentPath}>{currentTitle}</span>
        </div>
        <small>
          {loading ? (
            <>
              <Loader2 size={11} className="spin" />
              {t('正在读取画布…')}
            </>
          ) : (
            t('共 {count} 张', { count: total })
          )}
        </small>
      </header>
      <label className="canvas-menu-search">
        <Search size={13} />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t('搜索画布…')}
          autoFocus
        />
      </label>
      <div className="canvas-menu-list">
        <CanvasTreeRows
          items={filtered}
          currentPath={currentPath}
          dirtyPaths={dirtyPaths}
          onOpen={(path) => {
            onOpen(path);
            onClose();
          }}
        />
        {!filtered.length && (
          <p className="canvas-tree-empty">{t('没有匹配的画布')}</p>
        )}
      </div>
      <footer className="canvas-menu-foot">
        <button
          className="primary-button"
          onClick={() => {
            onClose();
            onCreate();
          }}
        >
          <Plus size={13} />
          {t('新建画布')}
        </button>
        <small>
          {t('顶层画布平级；在画布上放「子画布」节点可以继续往下分层。')}
        </small>
      </footer>
    </div>
  );
}
