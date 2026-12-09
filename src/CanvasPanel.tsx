import { ChevronDown, ChevronRight, Loader2, Plus } from 'lucide-react';
import { CanvasTreeRows } from './CanvasSwitcher';
import { countCanvases, type CanvasTreeItem } from './lib/canvas-index';
import { useI18n } from './lib/i18n';

type CanvasPanelProps = {
  tree: CanvasTreeItem[];
  currentPath: string;
  dirtyPaths: Record<string, boolean>;
  loading: boolean;
  onOpen: (path: string) => void;
  onCreate: () => void;
  /** 改名只改文件名；入口画布的固定文件名由上层拦掉。 */
  onRename?: (path: string, name: string) => void;
  /** 嵌在左侧导航里时，标题行自己做折叠，不再有独立边框。 */
  embedded?: boolean;
  collapsed?: boolean;
  onToggle?: () => void;
  onClose?: () => void;
};

/**
 * 画布树：只管「有几张画布、谁是谁的子画布」。
 *
 * 节点层级归节点树，物理文件归资源库；
 * 这里一个 .md / .json 后缀都不出现。
 */
export function CanvasPanel({
  tree,
  currentPath,
  dirtyPaths,
  loading,
  onOpen,
  onCreate,
  onRename,
  embedded = false,
  collapsed = false,
  onToggle,
  onClose,
}: CanvasPanelProps) {
  const { t } = useI18n();

  return (
    <section className={`canvas-panel ${embedded ? 'is-embedded' : ''}`}>
      <div className={`panel-head ${embedded ? 'is-section' : ''}`}>
        {embedded ? (
          <button
            className="panel-collapse"
            onClick={onToggle}
            title={collapsed ? t('展开画布') : t('收起画布')}
          >
            {collapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
            <strong>{t('画布')}</strong>
          </button>
        ) : (
          <span className="panel-title">
            <strong>{t('画布')}</strong>
          </span>
        )}
        <small>
          {loading ? (
            <Loader2 size={11} className="spin" />
          ) : (
            t('{count} 张', { count: countCanvases(tree) })
          )}
        </small>
        <div className="panel-head-actions">
          <button
            className="icon-button slim"
            onClick={onCreate}
            title={t('新建画布')}
          >
            <Plus size={13} />
          </button>
          {!embedded && onClose && (
            <button
              className="icon-button slim"
              onClick={onClose}
              title={t('收起画布面板')}
            >
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>

      {!collapsed && (
        <div className="canvas-panel-body">
          <CanvasTreeRows
            items={tree}
            currentPath={currentPath}
            dirtyPaths={dirtyPaths}
            onOpen={onOpen}
            onRename={onRename}
            compact
          />
        </div>
      )}
    </section>
  );
}
