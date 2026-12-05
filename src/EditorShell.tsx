import { useEffect, type ReactNode } from 'react';
import { Check, X } from 'lucide-react';
import { useI18n } from './lib/i18n';

export type EditorShellProps = {
  title: string;
  icon: ReactNode;
  /** 头部图标样式，例如 type-level / type-scene。 */
  typeClass: string;
  ariaLabel?: string;
  /** 头部标题下的一行来源或说明。 */
  source?: ReactNode;
  sourceTitle?: string;
  /** 面板额外 class，例如 scene-editor。 */
  className?: string;
  /** 面板基础 class，默认 level-editor。 */
  panelClassName?: string;
  /** 内容区 class，默认 level-editor-body。 */
  bodyClassName?: string;
  children: ReactNode;
  onClose: () => void;
  /** 不传时只显示关闭按钮，适合即时保存的编辑器。 */
  onSave?: () => void;
  saveLabel?: string;
  cancelLabel?: string;
  showCancel?: boolean;
  closeTitle?: string;
  footerHint?: ReactNode;
  dirty?: boolean;
  /** 只有一个窗口是活动窗口；隐藏窗口不应响应全局快捷键。 */
  active?: boolean;
};

export function EditorShell({
  title,
  icon,
  typeClass,
  ariaLabel,
  source,
  sourceTitle,
  className,
  panelClassName = 'level-editor',
  bodyClassName = 'level-editor-body',
  children,
  onClose,
  onSave,
  saveLabel,
  cancelLabel,
  showCancel = true,
  closeTitle,
  footerHint,
  dirty = false,
  active = true,
}: EditorShellProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        if (!onSave) return;
        event.preventDefault();
        onSave();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, onClose, onSave]);

  return (
    <div
      className="editor-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className={`${panelClassName} ${className ?? ''}`.trim()}
        role="dialog"
        aria-label={ariaLabel ?? title}
      >
        <header className="editor-head">
          <div className="editor-head-title">
            <span className={`editor-type ${typeClass}`}>{icon}</span>
            <div>
              <strong>
                {title}
                {dirty && (
                  <span
                    className="editor-dirty"
                    title={t('有未保存的修改')}
                    aria-label={t('有未保存的修改')}
                  />
                )}
              </strong>
              {source && (
                <span className="editor-source" title={sourceTitle}>
                  {source}
                </span>
              )}
            </div>
          </div>
          <button
            className="icon-button"
            onClick={onClose}
            title={closeTitle ?? t('关闭编辑器')}
          >
            <X size={16} />
          </button>
        </header>

        <div className={bodyClassName}>{children}</div>

        <footer className="editor-foot">
          <span className="level-foot-hint">{footerHint}</span>
          <div className="level-foot-actions">
            {showCancel && (
              <button className="ghost-button" onClick={onClose}>
                {cancelLabel ?? t('取消')}
              </button>
            )}
            {onSave && (
              <button className="primary-button" onClick={onSave}>
                <Check size={14} />
                {saveLabel ?? t('保存')}
              </button>
            )}
          </div>
        </footer>
      </section>
    </div>
  );
}
