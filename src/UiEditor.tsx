import { LayoutDashboard } from 'lucide-react';
import type { UiData, UiNode } from './types';
import { UI_ACCENTS, UI_TEMPLATES, UiWireframe } from './ui-wireframe';
import { translate as t } from './lib/i18n';
import { EditorShell } from './EditorShell';

type UiEditorProps = {
  node: UiNode;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  active?: boolean;
};

export function UiEditor({
  node,
  onChange,
  onClose,
  active = true,
}: UiEditorProps) {
  const data = node.data as UiData;
  const template = UI_TEMPLATES.find((item) => item.id === data.template);

  return (
    <EditorShell
      title={t('UI 布局设计器')}
      icon={<LayoutDashboard size={15} />}
      typeClass="type-ui"
      ariaLabel={t('UI 布局设计器')}
      source={`${data.device === 'mobile' ? t('手机界面') : t('桌面界面')} · ${
        template ? t(template.label) : ''
      }`}
      panelClassName="text-editor"
      className="ui-editor"
      bodyClassName="ui-editor-body"
      onClose={onClose}
      onSave={onClose}
      showCancel={false}
      saveLabel={t('完成')}
      closeTitle={t('关闭设计器')}
      active={active}
      footerHint={t('UI 布局节点 · 双击节点可再次打开')}
    >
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
    </EditorShell>
  );
}
