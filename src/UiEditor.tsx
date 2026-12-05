import { useEffect, useRef } from 'react';
import { Check, LayoutDashboard, X } from 'lucide-react';
import type { UiData, UiNode } from './types';
import { UI_ACCENTS, UI_TEMPLATES, UiWireframe } from './ui-wireframe';
import { translate as t } from './lib/i18n';

type UiEditorProps = {
  node: UiNode;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
};

export function UiEditor({ node, onChange, onClose }: UiEditorProps) {
  const data = node.data as UiData;
  const template = UI_TEMPLATES.find((item) => item.id === data.template);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div
      className="editor-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="text-editor ui-editor"
        role="dialog"
        aria-label={t('UI 布局设计器')}
      >
        <header className="editor-head">
          <div className="editor-head-title">
            <span className="editor-type type-ui">
              <LayoutDashboard size={15} />
            </span>
            <div>
              <strong>{t('UI 布局设计器')}</strong>
              <span className="editor-source">
                {data.device === 'mobile' ? t('手机界面') : t('桌面界面')} ·{' '}
                {template ? t(template.label) : ''}
              </span>
            </div>
          </div>
          <button className="icon-button" onClick={onClose} title={t('关闭设计器')}>
            <X size={16} />
          </button>
        </header>

        <div className="ui-editor-body">
          <div className="ui-editor-stage">
            <UiWireframe data={data} />
          </div>

          <aside className="ui-editor-controls">
            <label className="ui-field">
              <span>{t('界面名称')}</span>
              <input
                value={data.title}
                onChange={(event) =>
                  onChange(node.id, { title: event.target.value })
                }
              />
            </label>

            <div className="ui-field">
              <span>{t('设备')}</span>
              <div className="ui-segment">
                <button
                  className={data.device === 'desktop' ? 'active' : ''}
                  onClick={() => onChange(node.id, { device: 'desktop' })}
                >
                  {t('桌面')}
                </button>
                <button
                  className={data.device === 'mobile' ? 'active' : ''}
                  onClick={() => onChange(node.id, { device: 'mobile' })}
                >
                  {t('手机')}
                </button>
              </div>
            </div>

            <div className="ui-field">
              <span>{t('布局模板')}</span>
              <div className="ui-template-list">
                {UI_TEMPLATES.map((template) => (
                  <button
                    key={template.id}
                    className={`ui-template ${
                      data.template === template.id ? 'active' : ''
                    }`}
                    onClick={() => onChange(node.id, { template: template.id })}
                  >
                    <strong>{t(template.label)}</strong>
                    <small>{t(template.hint)}</small>
                  </button>
                ))}
              </div>
            </div>

            <div className="ui-field">
              <span>{t('主色')}</span>
              <div className="swatches">
                {UI_ACCENTS.map((color) => (
                  <button
                    key={color}
                    className={`swatch ${
                      data.accent === color ? 'active' : ''
                    }`}
                    style={{ background: color }}
                    onClick={() => onChange(node.id, { accent: color })}
                    title={color}
                  />
                ))}
              </div>
            </div>

            <p className="ui-editor-hint">
              {t(
                '先搭出信息结构，再回到画布上补充流程、数据和设计说明。布局会随节点尺寸自动缩放。',
              )}
            </p>
          </aside>
        </div>

        <footer className="editor-foot">
          <span>{t('UI 布局节点 · 双击节点可再次打开')}</span>
          <span className="editor-foot-hint">{t('Esc 关闭')}</span>
          <button className="primary-button" onClick={onClose}>
            <Check size={14} />
            {t('完成')}
          </button>
        </footer>
      </section>
    </div>
  );
}
