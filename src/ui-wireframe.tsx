import type { CSSProperties } from 'react';
import type { UiData, UiTemplate } from './types';
import { translate as t } from './lib/i18n';

export const UI_TEMPLATES: { id: UiTemplate; label: string; hint: string }[] = [
  { id: 'workspace', label: '工作台', hint: '侧栏 + 卡片 + 图表' },
  { id: 'dashboard', label: '仪表盘', hint: '指标卡与数据列表' },
  { id: 'list', label: '列表页', hint: '搜索、筛选、列表' },
  { id: 'auth', label: '登录页', hint: '居中的登录卡片' },
  { id: 'settings', label: '设置页', hint: '分组设置与开关' },
];

export const UI_ACCENTS = ['#cf755e', '#e2a94a', '#7d9d62', '#7fa9b8', '#a27f9b'];

export function UiWireframe({ data }: { data: UiData }) {
  const style = { '--ui-accent': data.accent } as CSSProperties;

  return (
    <div className={`ui-window device-${data.device}`} style={style}>
      <div className="ui-window-bar">
        <span className="ui-dots">
          <i />
          <i />
          <i />
        </span>
        <span className="ui-window-title">{data.title || t('新界面')}</span>
        <span className="ui-window-size">
          {data.device === 'mobile' ? '390 × 844' : '1440 × 900'}
        </span>
      </div>

      <div className={`ui-wire template-${data.template}`}>
        {data.template !== 'auth' && (
          <aside className="wire-sidebar">
            <span className="wire-logo" />
            <span className="wire-nav active" />
            <span className="wire-nav" />
            <span className="wire-nav" />
            <span className="wire-nav" />
            <span className="wire-nav short" />
          </aside>
        )}

        <div className="wire-content">
          {data.template !== 'auth' && (
            <div className="wire-topbar">
              <span className="wire-page-title" />
              <span className="wire-search" />
              <span className="wire-avatar" />
            </div>
          )}

          {data.template === 'workspace' && (
            <>
              <div className="wire-grid">
                <span />
                <span />
                <span />
              </div>
              <div className="wire-panel wire-chart">
                <i style={{ height: '34%' }} />
                <i style={{ height: '58%' }} />
                <i style={{ height: '44%' }} />
                <i style={{ height: '72%' }} />
                <i style={{ height: '52%' }} />
                <i style={{ height: '86%' }} />
              </div>
              <div className="wire-rows">
                <span />
                <span />
              </div>
            </>
          )}

          {data.template === 'dashboard' && (
            <>
              <div className="wire-metrics">
                <span />
                <span />
                <span />
                <span />
              </div>
              <div className="wire-panel wire-chart">
                <i style={{ height: '48%' }} />
                <i style={{ height: '70%' }} />
                <i style={{ height: '40%' }} />
                <i style={{ height: '84%' }} />
                <i style={{ height: '62%' }} />
                <i style={{ height: '92%' }} />
                <i style={{ height: '56%' }} />
              </div>
              <div className="wire-rows">
                <span />
                <span />
                <span />
              </div>
            </>
          )}

          {data.template === 'list' && (
            <>
              <div className="wire-toolbar">
                <span className="wire-search wide" />
                <span className="wire-button" />
              </div>
              <div className="wire-list">
                <span />
                <span />
                <span />
                <span />
                <span />
              </div>
            </>
          )}

          {data.template === 'auth' && (
            <div className="wire-auth">
              <span className="wire-auth-logo" />
              <strong>{data.title || t('新界面')}</strong>
              <span className="wire-input" />
              <span className="wire-input" />
              <span className="wire-button accent" />
              <small>{t('建立账号 · 找回密码')}</small>
            </div>
          )}

          {data.template === 'settings' && (
            <>
              <div className="wire-settings">
                {[0, 1, 2, 3].map((row) => (
                  <div key={row} className="wire-setting-row">
                    <span />
                    <i className="wire-toggle" />
                  </div>
                ))}
              </div>
              <div className="wire-panel wire-note">
                <span />
                <span />
                <span />
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
