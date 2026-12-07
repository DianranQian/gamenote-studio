import { Fragment, useMemo, useState } from 'react';
import {
  Box,
  ChevronDown,
  ChevronRight,
  File,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  Eraser,
  LayoutTemplate,
  Loader2,
  Map,
  Music,
  Pencil,
  Plus,
  Settings2,
  ShieldAlert,
  Trash2,
  Video,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import {
  ASSET_MIME,
  encodeAssetRef,
  type AssetKind,
  type GameProject,
  type ProjectEntry,
  type ProjectFile,
} from './lib/project';
import { displayProjectName } from './lib/sample';
import { useI18n } from './lib/i18n';

const KIND_ICONS: Record<AssetKind, LucideIcon> = {
  image: ImageIcon,
  model: Box,
  markdown: FileText,
  code: FileCode2,
  audio: Music,
  video: Video,
  level: Map,
  canvas: LayoutTemplate,
  other: File,
};

type ProjectPanelProps = {
  projects: GameProject[];
  activeId: string | null;
  busy: boolean;
  onAddFolder: () => void;
  onCreateProject: () => void;
  onSelect: (id: string) => void;
  onReauthorize: (id: string) => void;
  onRemove: (id: string) => void;
  onManage: () => void;
  onAdd: (projectId: string, file: ProjectFile) => void;
  onOpenCanvas: (projectId: string, file: ProjectFile) => void;
  onDeleteEntry?: (projectId: string, entry: ProjectEntry) => void;
  onRenameEntry?: (
    projectId: string,
    entry: ProjectEntry,
    nextPath: string,
  ) => void;
  onClose: () => void;
  onCleanupUnused?: () => void;
  onImportFolder?: () => void;
  unusedPaths?: Set<string>;
};

function filterEntries(entries: ProjectEntry[], query: string): ProjectEntry[] {
  if (!query) return entries;
  const result: ProjectEntry[] = [];

  for (const entry of entries) {
    if (entry.kind === 'file') {
      if (entry.name.toLowerCase().includes(query)) result.push(entry);
      continue;
    }
    const children = filterEntries(entry.children, query);
    if (children.length) result.push({ ...entry, children });
  }

  return result;
}

function TreeRow({
  projectId,
  entry,
  depth,
  query,
  onAdd,
  onOpenCanvas,
  onDeleteEntry,
  onRenameEntry,
  unusedPaths,
}: {
  projectId: string;
  entry: ProjectEntry;
  depth: number;
  query: string;
  onAdd: (projectId: string, file: ProjectFile) => void;
  onOpenCanvas: (projectId: string, file: ProjectFile) => void;
  onDeleteEntry?: (projectId: string, entry: ProjectEntry) => void;
  onRenameEntry?: (
    projectId: string,
    entry: ProjectEntry,
    nextPath: string,
  ) => void;
  unusedPaths?: Set<string>;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(depth === 0);

  /** 改名和移动是同一个操作：输入新的相对路径。 */
  const askRename = (event: React.MouseEvent) => {
    event.stopPropagation();
    if (!onRenameEntry) return;
    const next = window.prompt(t('新路径（相对项目根目录）：'), entry.path);
    if (next !== null) onRenameEntry(projectId, entry, next);
  };

  const actions = (
    <span className="asset-actions">
      {onRenameEntry && (
        <button
          type="button"
          className="asset-action"
          title={t('改名或移动')}
          onClick={askRename}
        >
          <Pencil size={11} />
        </button>
      )}
      {onDeleteEntry && (
        <button
          type="button"
          className="asset-action asset-delete"
          title={t('删除')}
          onClick={(event) => {
            event.stopPropagation();
            onDeleteEntry(projectId, entry);
          }}
        >
          <Trash2 size={11} />
        </button>
      )}
    </span>
  );

  if (entry.kind === 'folder') {
    const expanded = query ? true : open;
    return (
      <>
        <div
          className="asset-row folder"
          style={{ paddingLeft: 8 + depth * 12 }}
          onClick={() => setOpen((value) => !value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              setOpen((value) => !value);
            }
          }}
          role="button"
          tabIndex={0}
          title={entry.path}
        >
          {expanded ? (
            <ChevronDown size={13} className="asset-chevron" />
          ) : (
            <ChevronRight size={13} className="asset-chevron" />
          )}
          {expanded ? <FolderOpen size={14} /> : <Folder size={14} />}
          <span>{entry.name}</span>
          <span className="asset-tail">
            <small>{entry.children.length}</small>
            {actions}
          </span>
        </div>
        {expanded &&
          entry.children.map((child) => (
            <TreeRow
              key={child.path}
              projectId={projectId}
              entry={child}
              depth={depth + 1}
              query={query}
              onAdd={onAdd}
              onOpenCanvas={onOpenCanvas}
              onDeleteEntry={onDeleteEntry}
              onRenameEntry={onRenameEntry}
              unusedPaths={unusedPaths}
            />
          ))}
      </>
    );
  }

  if (entry.assetKind === 'canvas') {
    return (
      <div
        className="asset-row file canvas-asset"
        style={{ paddingLeft: 8 + depth * 12 + 15 }}
        onDoubleClick={() => onOpenCanvas(projectId, entry)}
        title={`${entry.path}\n${t('双击打开这张画布')}`}
      >
        <LayoutTemplate size={14} className="asset-kind kind-canvas" />
        <span>{entry.name}</span>
        <span className="asset-tail">
          <small>{t('画布')}</small>
          {actions}
        </span>
      </div>
    );
  }

  const Icon = KIND_ICONS[entry.assetKind];
  const unused = unusedPaths?.has(entry.path) ?? false;

  return (
    <div
      className={`asset-row file ${unused ? 'is-unused' : ''}`}
      style={{ paddingLeft: 8 + depth * 12 + 15 }}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(
          ASSET_MIME,
          encodeAssetRef({ projectId, path: entry.path }),
        );
        event.dataTransfer.effectAllowed = 'copy';
      }}
      onDoubleClick={() => onAdd(projectId, entry)}
      title={`${entry.path}\n${t('拖到画布，或双击放到画布中央')}`}
    >
      <Icon size={14} className={`asset-kind kind-${entry.assetKind}`} />
      <span>{entry.name}</span>
      <span className="asset-tail">
        {unused && <small className="asset-unused">{t('未使用')}</small>}
        {actions}
      </span>
    </div>
  );
}

export function ProjectPanel({
  projects,
  activeId,
  busy,
  onAddFolder,
  onCreateProject,
  onSelect,
  onReauthorize,
  onRemove,
  onManage,
  onAdd,
  onOpenCanvas,
  onDeleteEntry,
  onRenameEntry,
  onClose,
  onCleanupUnused,
  onImportFolder,
  unusedPaths,
}: ProjectPanelProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const normalized = query.trim().toLowerCase();
  const active = projects.find((project) => project.id === activeId) ?? null;
  const entries = useMemo(
    () => filterEntries(active?.entries ?? [], normalized),
    [active, normalized],
  );

  return (
    <aside className="project-panel">
      <div className="project-head">
        <strong>{t('资源库')}</strong>
        <div className="project-head-actions">
          <button
            className="icon-button slim"
            onClick={onManage}
            title={t('项目管理')}
          >
            <Settings2 size={14} />
          </button>
          <button
            className="icon-button slim"
            onClick={onAddFolder}
            disabled={busy}
            title={t('接入一个外置文件夹')}
          >
            {busy ? (
              <Loader2 size={14} className="spin" />
            ) : (
              <Plus size={15} />
            )}
          </button>
          <button
            className="icon-button slim"
            onClick={onClose}
            title={t('收起资源面板')}
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {!projects.length ? (
        <div className="project-empty">
          <span className="project-empty-icon">
            <FolderPlus size={26} />
          </span>
          <strong>{t('接入外置文件夹')}</strong>
          <p>
            {t(
              '把游戏工程、代码仓库或参考素材文件夹接进来，当成资源库直接读取。不复制文件，也不改动工程。',
            )}
          </p>
          <div className="project-empty-actions">
            <button
              className="primary-button"
              onClick={onCreateProject}
              disabled={busy}
            >
              <FolderPlus size={14} />
              {t('新建设计项目')}
            </button>
            <button
              className="ghost-button"
              onClick={onAddFolder}
              disabled={busy}
            >
              {busy ? (
                <Loader2 size={14} className="spin" />
              ) : (
                <FolderOpen size={14} />
              )}
              {busy ? t('正在读取…') : t('添加已有文件夹')}
            </button>
          </div>
          <small>
            {t(
              '可以接入多个文件夹，每个文件夹是独立项目、独立画布；下次打开会记住它们，读取权限由浏览器确认。',
            )}
          </small>
        </div>
      ) : (
        <>
          <div className="folder-tabs">
            <div className="folder-tabs-label">
              <span>{t('项目')}</span>
              <small>
                {t('{count} 个 · 各自独立画布', { count: projects.length })}
              </small>
            </div>
            {projects.map((project, index) => {
              const isActive = project.id === activeId;
              return (
                <Fragment key={project.id}>
                  {index > 0 && <span className="folder-tab-sep" />}
                  <div
                    className={`folder-tab ${isActive ? 'active' : ''} ${
                      project.authorized ? '' : 'locked'
                    }`}
                  >
                  <button
                    className="folder-tab-main"
                    onClick={() =>
                      project.authorized
                        ? onSelect(project.id)
                        : onReauthorize(project.id)
                    }
                    title={
                      project.authorized
                        ? displayProjectName(project)
                        : t('「{name}」需要重新授权读取', {
                            name: displayProjectName(project),
                          })
                    }
                  >
                    {project.authorized ? (
                      <FolderOpen size={13} />
                    ) : (
                      <ShieldAlert size={13} />
                    )}
                    <span>{displayProjectName(project)}</span>
                    {!project.authorized && <em>{t('重新授权')}</em>}
                  </button>
                  <button
                    className="folder-tab-remove"
                    onClick={() => onRemove(project.id)}
                    title={t('断开这个文件夹')}
                  >
                    <X size={11} />
                  </button>
                  </div>
                </Fragment>
              );
            })}
          </div>

          {active ? (
            <>
              <div className="project-meta">
                <strong title={displayProjectName(active)}>
                  {displayProjectName(active)}
                </strong>
                <span className="project-folder-name">{active.name}</span>
                <span>
                  {active.authorized
                    ? t('{count} 个文件 · 已忽略 {ignored} 个编译/缓存项', {
                        count: active.fileCount,
                        ignored: active.ignoredCount,
                      })
                    : t('浏览器需要你重新确认读取权限')}
                </span>
                {active.truncated && <em>{t('文件较多，仅读取了前 8000 个')}</em>}
              </div>

              {active.authorized ? (
                <>
                  <div className="project-search-row">
                    <input
                      className="project-search"
                      placeholder={t('搜索资源…')}
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                    />
                    {onImportFolder && (
                      <button
                        className="icon-button slim"
                        onClick={onImportFolder}
                        title={t('导入文件夹到项目')}
                      >
                        <FolderPlus size={13} />
                      </button>
                    )}
                    {onCleanupUnused && (
                      <button
                        className="icon-button slim"
                        onClick={onCleanupUnused}
                        title={t('清理未使用资源')}
                      >
                        <Eraser size={13} />
                      </button>
                    )}
                  </div>

                  <div className="asset-tree">
                    {entries.map((entry) => (
                      <TreeRow
                        key={entry.path}
                        projectId={active.id}
                        entry={entry}
                        depth={0}
                        query={normalized}
                        onAdd={onAdd}
                        onOpenCanvas={onOpenCanvas}
                        onDeleteEntry={onDeleteEntry}
                        onRenameEntry={onRenameEntry}
                        unusedPaths={unusedPaths}
                      />
                    ))}
                    {!entries.length && (
                      <p className="asset-empty">{t('没有匹配的资源')}</p>
                    )}
                  </div>

                  <div className="project-foot">
                    {t('这是「{name}」的资源 · 拖到画布或双击居中', {
                      name: displayProjectName(active),
                    })}
                  </div>
                </>
              ) : (
                <div className="project-locked">
                  <ShieldAlert size={24} />
                  <p>{t('浏览器已收回这个文件夹的读取权限。')}</p>
                  <button
                    className="primary-button"
                    onClick={() => onReauthorize(active.id)}
                    disabled={busy}
                  >
                    {busy ? (
                      <Loader2 size={14} className="spin" />
                    ) : (
                      <FolderOpen size={14} />
                    )}
                    {t('重新授权')}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="project-empty compact">
              <p>{t('选择上面的文件夹查看资源。')}</p>
            </div>
          )}
        </>
      )}
    </aside>
  );
}
