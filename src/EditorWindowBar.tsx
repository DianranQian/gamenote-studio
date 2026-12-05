import { LayoutGrid } from 'lucide-react';
import { useI18n } from './lib/i18n';

export type EditorWindowTab = {
  id: string;
  title: string;
  kind: string;
};

type EditorWindowBarProps = {
  tabs: EditorWindowTab[];
  activeId: string | null;
  onShowCanvas: () => void;
  onSelect: (id: string) => void;
};

/**
 * 窗口条：画布和打开中的编辑器各占一个“窗口”，点击切换。
 * 它独立于画布顶栏，因此编辑器全屏时仍然可见。
 */
export function EditorWindowBar({
  tabs,
  activeId,
  onShowCanvas,
  onSelect,
}: EditorWindowBarProps) {
  const { t } = useI18n();

  return (
    <nav className="window-bar" aria-label={t('窗口')}>
      <div className="window-bar-tabs">
        <button
          className={`window-tab window-canvas-tab ${activeId === null ? 'active' : ''}`}
          onClick={onShowCanvas}
          title={t('返回画布')}
        >
          <LayoutGrid size={13} />
          <span>{t('画布')}</span>
        </button>
        {tabs.map((tab) => (
          <button
            key={tab.id}
            className={`window-tab ${activeId === tab.id ? 'active' : ''}`}
            onClick={() => onSelect(tab.id)}
            title={tab.title}
          >
            <span className={`window-tab-dot type-${tab.kind}`} />
            <span className="window-tab-label">{tab.title}</span>
          </button>
        ))}
      </div>
      <span className="window-bar-hint">{t('画布预览 · 大窗口编辑')}</span>
    </nav>
  );
}
