import { useEffect, useState } from 'react';
import {
  Boxes,
  Download,
  FileJson,
  GitBranch,
  History,
  Languages,
  Layers,
  ListOrdered,
  Lock,
  Palette,
  RefreshCw,
  Rows3,
  Settings2,
  Sparkles,
  Spline,
  X,
} from 'lucide-react';
import type { EdgeArrow, EdgeShape, EdgeVisual } from './edge-style';
import type { MindLayout } from './types';
import { useI18n } from './lib/i18n';
import {
  OLLAMA_DEFAULT_URL,
  OPENAI_DEFAULT_URL,
  testAiConnection,
  type AiConfig,
} from './lib/ai';
import {
  UI_DENSITIES,
  UI_THEMES,
  type UiDensity,
  type UiTheme,
} from './lib/ui-prefs';
import { desktopAppInfo, desktopOpenExternal } from './lib/desktop';
import {
  packText,
  type LoadedNodePacks,
} from './lib/node-packs';
import {
  DOMAIN_MODULES,
  MODULE_KINDS,
  PLANNED_MODULES,
  type ModuleId,
} from './lib/domain-modules';
import {
  DEFAULT_UPDATE_SOURCE,
  UPDATE_CHANNELS,
  type UpdatePrefs,
} from './lib/update-prefs';

type SettingsPanelProps = {
  onClose: () => void;
  contentFilesEnabled: boolean;
  onToggleContentFiles: () => void;
  fileBackedCount: number;
  inlineCount: number;
  layoutLocked: boolean;
  onToggleLayoutLock: () => void;
  showIndex: boolean;
  onToggleShowIndex: () => void;
  mindLayout: MindLayout;
  onChangeMindLayout: (layout: MindLayout) => void;
  edgeVisual: EdgeVisual;
  onChangeEdgeVisual: (patch: Partial<EdgeVisual>) => void;
  onApplyEdgeVisualToAll: () => void;
  uiTheme: UiTheme;
  onChangeUiTheme: (theme: UiTheme) => void;
  uiDensity: UiDensity;
  onChangeUiDensity: (density: UiDensity) => void;
  aiConfig: AiConfig;
  onChangeAiConfig: (patch: Partial<AiConfig>) => void;
  updatePrefs: UpdatePrefs;
  onChangeUpdatePrefs: (patch: Partial<UpdatePrefs>) => void;
  nodePacks: LoadedNodePacks;
  packsBusy: boolean;
  onRescanPacks: () => void;
  /** 领域模块开关；只影响节点库，不影响已有节点。 */
  enabledModules: ModuleId[];
  onToggleModule: (moduleId: ModuleId) => void;
  /** 当前画布里被关掉模块的节点数量；用来说明数据还在。 */
  disabledNodeCounts: Record<ModuleId, number>;
  onRestoreAllModules: () => void;
  historySnapshots: { name: string; updatedAt: number }[];
  historyLoading: boolean;
  onRefreshHistory: () => void;
  onRestoreCanvasSnapshot: (name: string) => void;
};

const EDGE_SHAPES: { id: EdgeShape; label: string; path: string }[] = [
  { id: 'curve', label: '曲线', path: 'M2 14 C 10 2, 22 2, 30 14' },
  { id: 'step', label: '折线', path: 'M2 14 L12 14 L12 4 L30 4' },
  { id: 'straight', label: '直线', path: 'M2 14 L30 4' },
];

const EDGE_ARROWS: { id: EdgeArrow; label: string }[] = [
  { id: 'none', label: '无' },
  { id: 'end', label: '单向' },
  { id: 'both', label: '两端' },
];

const MIND_LAYOUTS: { id: MindLayout; label: string }[] = [
  { id: 'lr', label: '右向树' },
  { id: 'rl', label: '左向树' },
  { id: 'tb', label: '纵向树' },
  { id: 'radial', label: '放射状' },
];

function Toggle({
  checked,
  onChange,
  label,
  hint,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  hint?: string;
}) {
  return (
    <label className="setting-row">
      <span className="setting-copy">
        <strong>{label}</strong>
        {hint && <small>{hint}</small>}
      </span>
      <span className={`switch ${checked ? 'on' : ''}`}>
        <input
          type="checkbox"
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span className="switch-knob" />
      </span>
    </label>
  );
}

export function SettingsPanel({
  onClose,
  contentFilesEnabled,
  onToggleContentFiles,
  fileBackedCount,
  inlineCount,
  layoutLocked,
  onToggleLayoutLock,
  showIndex,
  onToggleShowIndex,
  mindLayout,
  onChangeMindLayout,
  edgeVisual,
  onChangeEdgeVisual,
  onApplyEdgeVisualToAll,
  uiTheme,
  onChangeUiTheme,
  uiDensity,
  onChangeUiDensity,
  aiConfig,
  onChangeAiConfig,
  updatePrefs,
  onChangeUpdatePrefs,
  nodePacks,
  packsBusy,
  onRescanPacks,
  enabledModules,
  onToggleModule,
  disabledNodeCounts,
  onRestoreAllModules,
  historySnapshots,
  historyLoading,
  onRefreshHistory,
  onRestoreCanvasSnapshot,
}: SettingsPanelProps) {
  const { lang, setLang, t } = useI18n();
  const [appVersion, setAppVersion] = useState('');
  const [testState, setTestState] = useState<{
    status: 'idle' | 'testing' | 'ok' | 'error';
    message?: string;
    models?: string[];
  }>({ status: 'idle' });

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  useEffect(() => {
    let cancelled = false;
    void desktopAppInfo().then((info) => {
      if (!cancelled && info) setAppVersion(info.version);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div
      className="settings-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="settings-panel"
        role="dialog"
        aria-label={t('设置')}
      >
        <header className="settings-head">
          <div>
            <strong>
              <Settings2 size={16} />
              {t('设置')}
            </strong>
            <span>{t('偏好保存在本机，不会写进项目。')}</span>
          </div>
          <button
            className="icon-button"
            onClick={onClose}
            title={t('关闭设置')}
          >
            <X size={16} />
          </button>
        </header>

        <div className="settings-body">
          <section className="setting-section">
            <header className="setting-section-head">
              <Languages size={15} />
              <div>
                <strong>{t('界面语言')}</strong>
                <small>{t('切换后立即生效，并保存在本机。')}</small>
              </div>
            </header>
            <div className="setting-segment">
              <button
                className={lang === 'zh' ? 'active' : ''}
                onClick={() => setLang('zh')}
              >
                中文
              </button>
              <button
                className={lang === 'en' ? 'active' : ''}
                onClick={() => setLang('en')}
              >
                English
              </button>
            </div>
          </section>

          <section className="setting-section">
            <header className="setting-section-head">
              <Palette size={15} />
              <div>
                <strong>{t('界面主题')}</strong>
                <small>{t('切换整体色调，立即生效并保存在本机。')}</small>
              </div>
            </header>

            <div className="setting-theme-grid">
              {UI_THEMES.map((theme) => (
                <button
                  key={theme.id}
                  className={`setting-theme ${
                    uiTheme === theme.id ? 'active' : ''
                  }`}
                  onClick={() => onChangeUiTheme(theme.id)}
                  title={t(theme.hint)}
                >
                  <span className="setting-theme-swatch" aria-hidden>
                    {theme.swatch.map((color) => (
                      <i key={color} style={{ background: color }} />
                    ))}
                  </span>
                  <span className="setting-theme-copy">
                    <strong>{t(theme.label)}</strong>
                    <small>{t(theme.hint)}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>

          <section className="setting-section">
            <header className="setting-section-head">
              <Rows3 size={15} />
              <div>
                <strong>{t('界面密度')}</strong>
                <small>
                  {t('紧凑模式会收窄顶栏和侧栏，给画布留出更多空间。')}
                </small>
              </div>
            </header>

            <div className="setting-segment">
              {UI_DENSITIES.map((density) => (
                <button
                  key={density.id}
                  className={uiDensity === density.id ? 'active' : ''}
                  onClick={() => onChangeUiDensity(density.id)}
                  title={t(density.hint)}
                >
                  {t(density.label)}
                </button>
              ))}
            </div>
          </section>

          <section className="setting-section">
            <header className="setting-section-head">
              <Layers size={15} />
              <div>
                <strong>{t('领域模块')}</strong>
                <small>
                  {t(
                    '决定节点库里出现哪些节点。关掉的模块不会删掉画布上已有的节点。',
                  )}
                </small>
              </div>
            </header>

            <div className="setting-module-list">
              {DOMAIN_MODULES.map((module) => {
                const on = enabledModules.includes(module.id);
                const hidden = disabledNodeCounts[module.id] ?? 0;
                return (
                  <label
                    key={module.id}
                    className={`setting-module ${on ? 'is-on' : ''}`}
                  >
                    <span className="setting-module-copy">
                      <strong>
                        {t(module.name)}
                        <em>{MODULE_KINDS[module.id].length}</em>
                      </strong>
                      <small>{t(module.summary)}</small>
                      {!on && hidden > 0 && (
                        <span className="setting-module-kept">
                          {t('画布里还有 {count} 个该模块的节点，数据已保留', {
                            count: hidden,
                          })}
                        </span>
                      )}
                    </span>
                    <span className={`switch ${on ? 'on' : ''}`}>
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() => onToggleModule(module.id)}
                      />
                      <span className="switch-knob" />
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="setting-row">
              <span className="setting-copy">
                <strong>
                  {PLANNED_MODULES.length
                    ? t('规划中的模块')
                    : t('模块开关')}
                </strong>
                <small>
                  {PLANNED_MODULES.length
                    ? PLANNED_MODULES.map((item) => item.name).join(' · ')
                    : t('关掉的模块只是不进节点库，画布上的节点和数据都还在。')}
                </small>
              </span>
              <button className="ghost-button" onClick={onRestoreAllModules}>
                <RefreshCw size={13} />
                {t('全部启用')}
              </button>
            </div>
          </section>

          <section className="setting-section">
            <header className="setting-section-head">
              <Boxes size={15} />
              <div>
                <strong>{t('节点包')}</strong>
                <small>
                  {t('从项目 packs/ 文件夹读取声明式节点，不联网安装。')}
                </small>
              </div>
            </header>

            {nodePacks.packs.length === 0 ? (
              <p className="setting-pack-empty">
                {nodePacks.hasPacksFolder
                  ? t('packs/ 里还没有可用的包。')
                  : t('当前项目没有 packs/ 文件夹。')}
              </p>
            ) : (
              <div className="setting-pack-list">
                {nodePacks.packs.map((pack) => (
                  <div className="setting-pack" key={pack.id}>
                    <div className="setting-pack-head">
                      <strong>{packText(pack.name, lang)}</strong>
                      <em>v{pack.version}</em>
                    </div>
                    <small>
                      {pack.id} ·{' '}
                      {t('{count} 种节点', { count: pack.nodes.length })}
                      {pack.author ? ` · ${pack.author}` : ''}
                      {pack.license ? ` · ${pack.license}` : ''}
                    </small>
                  </div>
                ))}
              </div>
            )}

            {nodePacks.lock.missing.length > 0 && (
              <p className="setting-pack-warning">
                {t('缺少锁文件里的包：{list}', {
                  list: nodePacks.lock.missing
                    .map((entry) => entry.id)
                    .join(', '),
                })}
              </p>
            )}
            {nodePacks.lock.mismatched.length > 0 && (
              <p className="setting-pack-warning">
                {t('锁文件记录的版本和实际不一致：{list}', {
                  list: nodePacks.lock.mismatched
                    .map((entry) => `${entry.id} ${entry.expected} → ${entry.actual}`)
                    .join(', '),
                })}
              </p>
            )}
            {nodePacks.issues.length > 0 && (
              <ul className="setting-pack-issues">
                {nodePacks.issues.slice(0, 4).map((issue, index) => (
                  <li
                    className={issue.level === 'error' ? 'is-error' : ''}
                    key={`${issue.dir}:${index}`}
                  >
                    <code>{issue.dir}</code> {issue.message}
                  </li>
                ))}
              </ul>
            )}

            <div className="setting-row">
              <button
                className="ghost-button"
                onClick={onRescanPacks}
                disabled={packsBusy}
              >
                <RefreshCw
                  size={14}
                  className={packsBusy ? 'spin' : undefined}
                />
                {packsBusy ? t('正在扫描…') : t('重新扫描节点包')}
              </button>
            </div>
          </section>

          <section className="setting-section">
            <header className="setting-section-head">
              <Download size={15} />
              <div>
                <strong>{t('桌面与更新')}</strong>
                <small>
                  {t('先保存开关与发布源；真正的安装器更新后续接入。')}
                </small>
              </div>
            </header>

            <Toggle
              checked={updatePrefs.autoCheck}
              onChange={(value) =>
                onChangeUpdatePrefs({ autoCheck: value })
              }
              label={t('自动检查更新')}
              hint={t('保留给安装器更新；目前只记住偏好，不会联网检查。')}
            />

            <label className="setting-field">
              <span>{t('更新通道')}</span>
              <div className="setting-segment">
                {UPDATE_CHANNELS.map((channel) => (
                  <button
                    key={channel.id}
                    className={
                      updatePrefs.channel === channel.id ? 'active' : ''
                    }
                    onClick={() =>
                      onChangeUpdatePrefs({ channel: channel.id })
                    }
                    title={t(channel.hint)}
                  >
                    {t(channel.label)}
                  </button>
                ))}
              </div>
            </label>

            <label className="setting-field">
              <span>
                {t('发布源')}
                <em className="setting-inline-hint">
                  {t('默认 GitHub Releases')}
                </em>
              </span>
              <input
                className="setting-input"
                value={updatePrefs.source}
                spellCheck={false}
                onChange={(event) =>
                  onChangeUpdatePrefs({ source: event.target.value })
                }
              />
            </label>

            <div className="setting-row">
              <span className="setting-copy">
                <strong>{t('当前版本')}</strong>
                <small>
                  {appVersion ? `v${appVersion}` : t('浏览器版')}
                </small>
              </span>
              <button
                className="ghost-button"
                onClick={() => {
                  const url = /^https?:\/\//i.test(updatePrefs.source)
                    ? updatePrefs.source
                    : DEFAULT_UPDATE_SOURCE;
                  void desktopOpenExternal(url).then((opened) => {
                    if (!opened) window.open(url, '_blank', 'noopener');
                  });
                }}
              >
                {t('打开发布页')}
              </button>
            </div>
          </section>

          <section className="setting-section">
            <header className="setting-section-head">
              <FileJson size={15} />
              <div>
                <strong>{t('内容存储')}</strong>
                <small>
                  {t('决定节点内容写在画布文件里，还是独立成文件。')}
                </small>
              </div>
            </header>

            <Toggle
              checked={contentFilesEnabled}
              onChange={onToggleContentFiles}
              label={t('节点内容文件化')}
              hint={t(
                '开启后保存时写入 nodes/*.md 和 nodes/*.json，画布只保留布局与引用。',
              )}
            />

            <div className="setting-stats">
              <span>
                <em>{fileBackedCount}</em> {t('个节点写入文件')}
              </span>
              <span>
                <em>{inlineCount}</em> {t('个节点内联在画布')}
              </span>
            </div>

            <p className="setting-note">
              {t(
                '大体量节点建议文件化，便于 AI 读写和版本管理；小节点可以在检查器里单独设为内联。媒体节点始终只引用项目里的原文件。',
              )}
            </p>
          </section>

          <section className="setting-section">
            <header className="setting-section-head">
              <History size={15} />
              <div>
                <strong>{t('版本历史')}</strong>
                <small>
                  {t('每次覆盖画布前保留最近 5 份快照。')}
                </small>
              </div>
            </header>
            <div className="setting-row">
              <span className="setting-copy">
                <strong>{t('历史版本')}</strong>
                <small>
                  {t(
                    '快照在项目的 .gamenote/history/ 目录里，恢复前会先把当前画布另存一份。',
                  )}
                </small>
              </span>
              <button
                className="ghost-button"
                onClick={onRefreshHistory}
                disabled={historyLoading}
              >
                <RefreshCw
                  size={13}
                  className={historyLoading ? 'spin' : undefined}
                />
                {t('刷新')}
              </button>
            </div>
            {historyLoading ? (
              <p className="setting-note">{t('正在读取历史版本…')}</p>
            ) : historySnapshots.length === 0 ? (
              <p className="setting-note">{t('还没有可恢复的历史版本。')}</p>
            ) : (
              <div className="history-list">
                {historySnapshots.map((snapshot, index) => (
                  <div className="history-row" key={snapshot.name}>
                    <span className="history-copy">
                      <strong>
                        {index === 0
                          ? t('最新版本')
                          : new Date(snapshot.updatedAt).toLocaleString()}
                      </strong>
                      <small>{snapshot.name}</small>
                    </span>
                    <button
                      className="ghost-button small"
                      onClick={() => onRestoreCanvasSnapshot(snapshot.name)}
                    >
                      {t('恢复')}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="setting-section">
            <header className="setting-section-head">
              <Lock size={15} />
              <div>
                <strong>{t('画布')}</strong>
                <small>{t('布局、序号和思维导图的默认行为。')}</small>
              </div>
            </header>

            <Toggle
              checked={layoutLocked}
              onChange={onToggleLayoutLock}
              label={t('锁定布局')}
              hint={t(
                '固定所有节点的位置和尺寸，内容编辑与画布缩放仍然可用。',
              )}
            />
            <Toggle
              checked={showIndex}
              onChange={onToggleShowIndex}
              label={t('显示思维导图序号')}
              hint={t('在思维导图节点前显示层级编号。')}
            />

            <div className="setting-field">
              <span>
                <GitBranch size={13} />
                {t('思维导图默认形式')}
              </span>
              <div className="setting-segment">
                {MIND_LAYOUTS.map((item) => (
                  <button
                    key={item.id}
                    className={mindLayout === item.id ? 'active' : ''}
                    onClick={() => onChangeMindLayout(item.id)}
                  >
                    {t(item.label)}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="setting-section">
            <header className="setting-section-head">
              <Spline size={15} />
              <div>
                <strong>{t('连线')}</strong>
                <small>
                  {t('新连线的默认样式，也可以应用到当前全部连线。')}
                </small>
              </div>
            </header>

            <div className="setting-field">
              <span>{t('线型')}</span>
              <div className="setting-shape-row">
                {EDGE_SHAPES.map((shape) => (
                  <button
                    key={shape.id}
                    className={`setting-shape ${
                      edgeVisual.shape === shape.id ? 'active' : ''
                    }`}
                    onClick={() => onChangeEdgeVisual({ shape: shape.id })}
                    title={t(shape.label)}
                  >
                    <svg viewBox="0 0 32 18" aria-hidden>
                      <path d={shape.path} />
                    </svg>
                  </button>
                ))}
              </div>
            </div>

            <div className="setting-field">
              <span>{t('箭头')}</span>
              <div className="setting-segment">
                {EDGE_ARROWS.map((arrow) => (
                  <button
                    key={arrow.id}
                    className={edgeVisual.arrow === arrow.id ? 'active' : ''}
                    onClick={() => onChangeEdgeVisual({ arrow: arrow.id })}
                  >
                    {t(arrow.label)}
                  </button>
                ))}
              </div>
            </div>

            <Toggle
              checked={edgeVisual.dashed}
              onChange={(dashed) => onChangeEdgeVisual({ dashed })}
              label={t('默认虚线')}
            />

            <label className="setting-field setting-range">
              <span>
                <ListOrdered size={13} />
                {t('默认粗细')} · {edgeVisual.width}px
              </span>
              <input
                type="range"
                min={1}
                max={6}
                step={0.5}
                value={edgeVisual.width}
                onChange={(event) =>
                  onChangeEdgeVisual({ width: Number(event.target.value) })
                }
              />
            </label>

            <button
              className="ghost-button settings-apply"
              onClick={onApplyEdgeVisualToAll}
            >
              {t('应用到当前所有连线')}
            </button>
          </section>

          <section className="setting-section">
            <header className="setting-section-head">
              <Sparkles size={15} />
              <div>
                <strong>{t('AI 助手')}</strong>
                <small>
                  {t('接入本地 Ollama 或 OpenAI 兼容接口，读取节点内容并生成修改提案。')}
                </small>
              </div>
            </header>

            <label className="setting-field">
              <span>{t('服务商')}</span>
              <div className="setting-segment">
                {(
                  [
                    ['ollama', 'Ollama'],
                    ['openai', t('OpenAI 兼容')],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    className={aiConfig.provider === id ? 'active' : ''}
                    onClick={() => {
                      let baseUrl = aiConfig.baseUrl;
                      if (id === 'openai' && baseUrl === OLLAMA_DEFAULT_URL) {
                        baseUrl = OPENAI_DEFAULT_URL;
                      }
                      if (id === 'ollama' && baseUrl === OPENAI_DEFAULT_URL) {
                        baseUrl = OLLAMA_DEFAULT_URL;
                      }
                      onChangeAiConfig({ provider: id, baseUrl });
                      setTestState({ status: 'idle' });
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </label>

            <label className="setting-field">
              <span>
                {t('服务地址')}
                <em className="setting-inline-hint">
                  {aiConfig.provider === 'openai'
                    ? t('OpenAI 兼容地址，通常以 /v1 结尾')
                    : t('Ollama 默认地址')}
                </em>
              </span>
              <input
                className="setting-input"
                value={aiConfig.baseUrl}
                spellCheck={false}
                placeholder={
                  aiConfig.provider === 'openai'
                    ? OPENAI_DEFAULT_URL
                    : OLLAMA_DEFAULT_URL
                }
                onChange={(event) => {
                  onChangeAiConfig({ baseUrl: event.target.value });
                  setTestState({ status: 'idle' });
                }}
              />
            </label>

            <label className="setting-field">
              <span>{t('模型')}</span>
              <input
                className="setting-input"
                value={aiConfig.model}
                spellCheck={false}
                placeholder={
                  aiConfig.provider === 'openai' ? 'gpt-4o-mini' : 'llama3.1'
                }
                onChange={(event) => {
                  onChangeAiConfig({ model: event.target.value });
                  setTestState({ status: 'idle' });
                }}
              />
            </label>

            {aiConfig.provider === 'openai' && (
              <label className="setting-field">
                <span>
                  {t('API Key')}
                  <em className="setting-inline-hint">
                    {t('只保存在本机，不写进项目')}
                  </em>
                </span>
                <input
                  className="setting-input"
                  type="password"
                  value={aiConfig.apiKey}
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={t('本地服务可以留空')}
                  onChange={(event) =>
                    onChangeAiConfig({ apiKey: event.target.value })
                  }
                />
              </label>
            )}

            <label className="setting-range">
              <span>
                {t('温度')} · {aiConfig.temperature.toFixed(1)}
              </span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.1}
                value={aiConfig.temperature}
                onChange={(event) =>
                  onChangeAiConfig({ temperature: Number(event.target.value) })
                }
              />
              <small>{t('数值越低越稳定，越高越发散。')}</small>
            </label>

            <div className="setting-test-row">
              <button
                className="ghost-button"
                disabled={
                  testState.status === 'testing' ||
                  !aiConfig.baseUrl.trim() ||
                  !aiConfig.model.trim()
                }
                onClick={async () => {
                  setTestState({ status: 'testing' });
                  try {
                    const result = await testAiConnection(aiConfig);
                    setTestState({
                      status: 'ok',
                      message:
                        result.models.length > 0
                          ? t('连接成功，找到 {count} 个模型', {
                              count: result.models.length,
                            })
                          : t('连接成功'),
                      models: result.models,
                    });
                  } catch (caught) {
                    const code =
                      caught instanceof Error ? caught.message : 'AI_UNKNOWN';
                    const message =
                      code === 'AI_NOT_CONFIGURED'
                        ? t('请先填写服务地址和模型。')
                        : code === 'AI_NETWORK'
                          ? t('无法连接，请检查地址、代理或服务是否启动。')
                          : code.startsWith('AI_HTTP ')
                            ? `${t('连接失败')}：${code.slice(8)}`
                            : t('连接失败');
                    setTestState({ status: 'error', message });
                  }
                }}
              >
                {testState.status === 'testing'
                  ? t('正在测试…')
                  : t('测试连接')}
              </button>
              {testState.message && (
                <span
                  className={`setting-test-result ${testState.status}`}
                >
                  {testState.message}
                </span>
              )}
            </div>

            {testState.models && testState.models.length > 0 && (
              <label className="setting-field">
                <span>{t('发现的模型')}</span>
                <select
                  className="setting-input"
                  value={
                    testState.models.includes(aiConfig.model)
                      ? aiConfig.model
                      : ''
                  }
                  onChange={(event) => {
                    if (!event.target.value) return;
                    onChangeAiConfig({ model: event.target.value });
                  }}
                >
                  <option value="">{t('选择模型')}</option>
                  {testState.models.map((model) => (
                    <option key={model} value={model}>
                      {model}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <p className="setting-note">
              {t(
                '接入后会读取当前节点的内容，生成修改提案、预览差异，确认后再写回。API Key 只保存在本机设置里，不写进项目。',
              )}
            </p>
          </section>
        </div>
      </section>
    </div>
  );
}
