import { useEffect, useMemo, useRef, useState } from 'react';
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
  /** 传了才允许就地改名；只改文件名，不含后缀。 */
  onRename?: (path: string, name: string) => void;
  depth?: number;
  compact?: boolean;
};

export function CanvasTreeRows({
  items,
  currentPath,
  dirtyPaths,
  onOpen,
  onRename,
  depth = 0,
  compact = false,
}: TreeProps) {
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  // 就地改名：同一时间只有一行在编辑；seq 让重复双击也能重新聚焦。
  const [renaming, setRenaming] = useState<{
    path: string;
    seq: number;
  } | null>(null);
  const [draft, setDraft] = useState<{ seq: number; name: string } | null>(
    null,
  );
  const inputRef = useRef<HTMLInputElement | null>(null);
  // Esc 取消后输入框卸载会触发 blur，不能把「取消」当成「确认改名」。
  const cancelledRef = useRef(false);
  useEffect(() => {
    if (renaming) inputRef.current?.select();
  }, [renaming]);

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

        const isRenaming = renaming?.path === item.path;
        const draftName =
          draft && draft.seq === renaming?.seq ? draft.name : item.title;
        const commitRename = () => {
          // Esc 之后的失焦不能当成确认。
          if (cancelledRef.current) {
            cancelledRef.current = false;
            return;
          }
          setRenaming(null);
          setDraft(null);
          const next = draftName.trim();
          if (!next || next === item.title || !item.path) return;
          onRename?.(item.path, next);
        };
        const cancelRename = () => {
          cancelledRef.current = true;
          setRenaming(null);
          setDraft(null);
        };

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
                onDoubleClick={(event) => {
                  if (!onRename || !item.path || item.isEntry) return;
                  event.preventDefault();
                  event.stopPropagation();
                  const seq = renaming ? renaming.seq + 1 : 1;
                  setDraft({ seq, name: item.title });
                  setRenaming({ path: item.path, seq });
                }}
                title={
                  onRename && !item.isEntry
                    ? `${item.title}\n${item.path}\n${t('双击改名')}`
                    : `${item.title}\n${item.path}`
                }
              >
                <LayoutTemplate size={13} className="canvas-tree-icon" />
                {isRenaming ? (
                  <input
                    ref={inputRef}
                    className="canvas-tree-rename"
                    value={draftName}
                    onClick={(event) => event.stopPropagation()}
                    onChange={(event) =>
                      setDraft({
                        seq: renaming?.seq ?? 0,
                        name: event.target.value,
                      })
                    }
                    onBlur={commitRename}
                    onKeyDown={(event) => {
                      event.stopPropagation();
                      if (event.key === 'Enter') {
                        event.preventDefault();
                        commitRename();
                      } else if (event.key === 'Escape') {
                        event.preventDefault();
                        cancelRename();
                      }
                    }}
                  />
                ) : (
                  <span className="canvas-tree-title">{item.title}</span>
                )}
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
                onRename={onRename}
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
