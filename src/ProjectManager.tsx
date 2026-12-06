import { useEffect, useState } from 'react';
import {
  Check,
  Folder,
  FolderOpen,
  FolderPlus,
  Loader2,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { GameProject } from './lib/project';
import {
  SAMPLE_FOLDER,
  SAMPLE_TITLE,
  displayProjectName,
} from './lib/sample';
import { useI18n } from './lib/i18n';

type ProjectManagerProps = {
  projects: GameProject[];
  activeId: string | null;
  /** 项目 id → 最近打开时间；用来排序并显示“最近打开”。 */
  recentAt?: Record<string, number>;
  busy: boolean;
  onAddFolder: () => void;
  onCreateProject: () => void;
  onSelect: (id: string) => void;
  onReauthorize: (id: string) => void;
  onRemove: (id: string) => void;
  onGenerate: (id: string) => void;
  onClose: () => void;
};

export function ProjectManager({
  projects,
  activeId,
  recentAt,
  busy,
  onAddFolder,
  onCreateProject,
  onSelect,
  onReauthorize,
  onRemove,
  onGenerate,
  onClose,
}: ProjectManagerProps) {
  const { lang, t } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const sample = projects.find((project) => project.name === SAMPLE_FOLDER) ?? null;

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const recentLabel = (openedAt: number): string => {
    const diff = Math.max(0, now - openedAt);
    if (diff < 60_000) return t('刚刚');
    if (diff < 3_600_000) {
      return t('{n} 分钟前', { n: Math.floor(diff / 60_000) });
    }
    if (diff < 86_400_000) {
      return t('{n} 小时前', { n: Math.floor(diff / 3_600_000) });
    }
    if (diff < 7 * 86_400_000) {
      return t('{n} 天前', { n: Math.floor(diff / 86_400_000) });
    }
    return new Date(openedAt).toLocaleDateString(
      lang === 'zh' ? 'zh-CN' : 'en-US',
      { month: 'short', day: 'numeric' },
    );
  };

  return (
    <div
      className="manager-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="project-manager" role="dialog" aria-label={t('项目管理')}>
        <header className="manager-head">
          <div>
            <strong>{t('项目管理')}</strong>
            <span>
              {t(
                '一个文件夹 = 一个独立项目，各自一张画布，资源原地读取不复制。',
              )}
            </span>
          </div>
          <button className="icon-button" onClick={onClose} title={t('关闭项目管理')}>
            <X size={16} />
          </button>
        </header>

        <div className="manager-body">
          <div className="sample-card">
            <div className="sample-mark">
              <Sparkles size={18} />
            </div>
            <div className="sample-copy">
              <strong>{SAMPLE_TITLE}</strong>
              <span className="sample-folder">{SAMPLE_FOLDER}</span>
              <p>
                {t(
                  '用游戏手记设计游戏手记。产品愿景、交互、视觉、架构、桌面化计划，以及品牌模型、主题音乐和氛围参考，都放在这个文件夹里。',
                )}
              </p>
            </div>
            <div className="sample-actions">
              {!sample ? (
                <button className="primary-button" onClick={onAddFolder} disabled={busy}>
                  {busy ? (
                    <Loader2 size={14} className="spin" />
                  ) : (
                    <FolderOpen size={14} />
                  )}
                  {t('接入示例文件夹')}
                </button>
              ) : !sample.authorized ? (
                <button
                  className="primary-button"
                  onClick={() => onReauthorize(sample.id)}
                  disabled={busy}
                >
                  {busy ? (
                    <Loader2 size={14} className="spin" />
                  ) : (
                    <ShieldAlert size={14} />
                  )}
                  {t('重新授权')}
                </button>
              ) : (
                <button
                  className="primary-button"
                  onClick={() => onGenerate(sample.id)}
                  disabled={busy}
                >
                  {busy ? (
                    <Loader2 size={14} className="spin" />
                  ) : (
                    <Sparkles size={14} />
                  )}
                  {t('生成示例画布')}
                </button>
              )}
              {!sample && (
                <small>{t('选择仓库里的 examples/gamenote-design 文件夹')}</small>
              )}
            </div>
          </div>

          <button
            className="manager-create"
            onClick={onCreateProject}
            disabled={busy}
          >
            <span className="manager-create-icon">
              <FolderPlus size={18} />
            </span>
            <span className="manager-create-copy">
              <strong>{t('新建设计项目')}</strong>
              <small>
                {t(
                  '先选父文件夹，游戏手记会在里面新建同名子文件夹并写入空白画布。',
                )}
              </small>
            </span>
            <span className="manager-create-action">{t('开始')}</span>
          </button>

          <div className="manager-section-title">
            <span>{t('已接入的项目')}</span>
            <em>{projects.length}</em>
          </div>

          <div className="manager-list">
            {projects.map((project) => {
              const active = project.id === activeId;
              return (
                <article
                  key={project.id}
                  className={`manager-item ${active ? 'active' : ''} ${
                    project.authorized ? '' : 'locked'
                  }`}
                >
                  <div className="manager-item-icon">
                    {project.authorized ? (
                      <FolderOpen size={18} />
                    ) : (
                      <ShieldAlert size={18} />
                    )}
                  </div>
                  <div className="manager-item-main">
                    <div className="manager-item-title">
                      <strong title={displayProjectName(project)}>
                        {displayProjectName(project)}
                      </strong>
                      {active && (
                        <span className="manager-active">
                          <Check size={10} /> {t('当前')}
                        </span>
                      )}
                      {!project.authorized && (
                        <span className="manager-locked">{t('待授权')}</span>
                      )}
                      {recentAt?.[project.id] !== undefined && (
                        <span
                          className="manager-recent"
                          title={new Date(recentAt[project.id]).toLocaleString()}
                        >
                          {t('最近打开')} · {recentLabel(recentAt[project.id])}
                        </span>
                      )}
                    </div>
                    <span className="manager-item-path">
                      <Folder size={11} />
                      {project.name}
                    </span>
                    <span className="manager-item-meta">
                      {project.authorized
                        ? t('{count} 个文件 · 忽略 {ignored} 个编译/缓存项', {
                            count: project.fileCount,
                            ignored: project.ignoredCount,
                          })
                        : t('浏览器已收回读取权限')}
                    </span>
                  </div>
                  <div className="manager-item-actions">
                    {project.authorized ? (
                      <>
                        {!active && (
                          <button
                            className="mini-button"
                            onClick={() => onSelect(project.id)}
                          >
                            {t('切换到此项目')}
                          </button>
                        )}
                        <button
                          className="mini-button accent"
                          onClick={() => onGenerate(project.id)}
                          disabled={busy}
                        >
                          <Sparkles size={11} />
                          {t('生成画布')}
                        </button>
                      </>
                    ) : (
                      <button
                        className="mini-button"
                        onClick={() => onReauthorize(project.id)}
                        disabled={busy}
                      >
                        <RefreshCw size={11} />
                        {t('重新授权')}
                      </button>
                    )}
                    <button
                      className="mini-button danger"
                      onClick={() => onRemove(project.id)}
                      title={t('断开这个文件夹')}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </article>
              );
            })}

            <button className="manager-add" onClick={onAddFolder} disabled={busy}>
              {busy ? (
                <Loader2 size={16} className="spin" />
              ) : (
                <FolderPlus size={16} />
              )}
              {t('添加另一个项目文件夹')}
            </button>
          </div>

          <p className="manager-foot">
            {t(
              '每个项目的画布与子画布分别保存在本地，互不合并。文件夹句柄保存在本地 IndexedDB，下次打开会尝试恢复并查询读取权限。',
            )}
          </p>
        </div>
      </section>
    </div>
  );
}
