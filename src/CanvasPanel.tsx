import { LayoutTemplate, Loader2, Plus, X } from 'lucide-react';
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
  onClose: () => void;
};

export function CanvasPanel({
  tree,
  currentPath,
  dirtyPaths,
  loading,
  onOpen,
  onCreate,
  onClose,
}: CanvasPanelProps) {
  const { t } = useI18n();

  return (
    <aside className="canvas-panel" aria-label={t('画布面板')}>
      <div className="canvas-panel-head">
        <span className="canvas-panel-title">
          <LayoutTemplate size={14} />
          <strong>{t('画布')}</strong>
        </span>
        <small>
          {loading ? (
            <Loader2 size={11} className="spin" />
          ) : (
            t('{count} 张', { count: countCanvases(tree) })
          )}
        </small>
        <div className="canvas-panel-actions">
          <button
            className="icon-button slim"
            onClick={onCreate}
            title={t('新建画布')}
          >
            <Plus size={13} />
          </button>
          <button
            className="icon-button slim"
            onClick={onClose}
            title={t('收起画布面板')}
          >
            <X size={14} />
          </button>
        </div>
      </div>

      <div className="canvas-panel-body">
        <CanvasTreeRows
          items={tree}
          currentPath={currentPath}
          dirtyPaths={dirtyPaths}
          onOpen={onOpen}
          compact
        />
      </div>

      <div className="canvas-panel-foot">
        {t('切换前会先保存当前画布；未保存点会显示在画布名旁边。')}
      </div>
    </aside>
  );
}
