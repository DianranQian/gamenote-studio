import { useEffect, useMemo, useRef, useState } from 'react';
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
  RefreshCw,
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
  onReauthorize: (id: string) => void;
  onManage: () => void;
  /** 重新扫描当前项目文件夹（外部新建的文件靠它才能看见）。 */
  onRefresh?: () => void | Promise<void>;
  onAdd: (projectId: string, file: ProjectFile) => void;
  onOpenCanvas: (projectId: string, file: ProjectFile) => void;
  onDeleteEntry?: (projectId: string, entry: ProjectEntry) => void;
  /** 改名：传新的文件名（不含目录），由上层拼回原目录。 */
  onRenameEntry?: (projectId: string, entry: ProjectEntry, name: string) => void;
  /** 移动到某个目录（'' 表示项目根）。 */
  onMoveEntry?: (projectId: string, sourcePath: string, folder: string) => void;
  /** 在某个目录下新建文件夹（'' 表示项目根）。 */
  onCreateFolder?: (projectId: string, folder: string, name: string) => void;
  onClose: () => void;
  onCleanupUnused?: () => void;
  onImportFolder?: () => void;
  unusedPaths?: Set<string>;
  /** 嵌在左侧导航区时不再画自己的外框，只保留内容。 */
  embedded?: boolean;
};

/**
 * 资源库里显示的名字。
 *
 * 画布的 .gnote.json 后缀由软件维护：列表里只显示前缀，
 * 改名时也只改前缀，避免用户删掉后缀把文件弄坏。
 */
function displayEntryName(entry: ProjectEntry): string {
  if (entry.kind === 'file' && entry.assetKind === 'canvas') {
    return entry.name.replace(/\.gnote\.json$/i, '');
  }
  return entry.name;
}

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

/** 新建文件夹 / 改名共用的输入弹窗。 */
function NameDialog({
  title,
  hint,
  label,
  placeholder,
  initial,
  confirmLabel,
  onCancel,
  onConfirm,
}: {
  title: string;
  hint: string;
  label: string;
  placeholder: string;
  initial: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: (value: string) => void;
}) {
  const { t } = useI18n();
  const [value, setValue] = useState(initial);

  return (
    <div
      className="prompt-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onCancel();
      }}
    >
      <form
        className="prompt-dialog"
        role="dialog"
        aria-label={title}
        onSubmit={(event) => {
          event.preventDefault();
          if (value.trim()) onConfirm(value.trim());
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            onCancel();
          }
        }}
      >
        <header>
          <Pencil size={14} />
          <strong>{title}</strong>
        </header>
        <p>{hint}</p>
        <input
          className="prompt-input"
          autoFocus
          aria-label={label}
          placeholder={placeholder}
          value={value}
          onChange={(event) => setValue(event.target.value)}
        />
        <div className="prompt-actions">
          <button type="button" className="ghost-button" onClick={onCancel}>
            {t('取消')}
          </button>
          <button
            type="submit"
            className="primary-button"
            disabled={!value.trim()}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
}

/** 资源库内部拖动用的 MIME（和拖到画布的 ASSET_MIME 区分开）。 */
const ENTRY_MIME = 'application/x-gamenote-entry';

/** 目录树里的「移到哪里」：文件夹行，或项目根。 */
type DropZone = { projectId: string; folderPath: string };

function TreeRow({
  projectId,
  entry,
  depth,
  query,
  onAdd,
  onOpenCanvas,
  onDeleteEntry,
  onRenameEntry,
  onMoveEntry,
  onCreateSubfolder,
  onRequestRename,
  inlineRenamePath,
  inlineRenameSeq,
  onBeginInlineRename,
  onEndInlineRename,
  unusedPaths,
  dropZone,
  onDragTarget,
}: {
  projectId: string;
  entry: ProjectEntry;
  depth: number;
  query: string;
  onAdd: (projectId: string, file: ProjectFile) => void;
  onOpenCanvas: (projectId: string, file: ProjectFile) => void;
  onDeleteEntry?: (projectId: string, entry: ProjectEntry) => void;
  onRenameEntry?: (projectId: string, entry: ProjectEntry, name: string) => void;
  onMoveEntry?: (
    projectId: string,
    sourcePath: string,
    folderPath: string,
  ) => void;
  onCreateSubfolder?: (folderPath: string) => void;
  /** 请求弹出改名弹窗（铅笔按钮）。 */
  onRequestRename?: (projectId: string, entry: ProjectEntry) => void;
  /** 整棵树里哪一行正在就地改名（按路径判断，子行也能正确拿到）。 */
  inlineRenamePath?: string | null;
  /** 每次进入编辑自增，用来重新聚焦。 */
  inlineRenameSeq?: number;
  onBeginInlineRename?: (path: string) => void;
  onEndInlineRename?: () => void;
  unusedPaths?: Set<string>;
  /** 当前被拖到的目标目录；用来画虚线框。 */
  dropZone?: DropZone | null;
  onDragTarget?: (zone: DropZone | null) => void;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState(depth === 0);
  // 就地改名由上层控制：双击文件名时只让这一行进入编辑状态。
  const renaming = inlineRenamePath === entry.path;
  const inputRef = useRef<HTMLInputElement | null>(null);
  /*
   * 草稿带上是第几次进入编辑（seq）。
   * 序号对不上就说明是上一次残留的草稿，直接显示磁盘上的真名：
   * 这样 Esc 取消后输入框卸载触发的 blur 不会把「取消」当成「确认改名」。
   */
  const [draft, setDraft] = useState<{ seq: number; name: string } | null>(
    null,
  );
  const shownName = displayEntryName(entry);
  const draftName =
    draft && draft.seq === inlineRenameSeq ? draft.name : shownName;

  useEffect(() => {
    if (renaming) inputRef.current?.select();
  }, [renaming, inlineRenameSeq]);

  const commitRename = () => {
    const next = draftName.trim();
    setDraft(null);
    onEndInlineRename?.();
    if (!next || next === shownName) return;
    onRenameEntry?.(projectId, entry, next);
  };

  const cancelRename = () => {
    setDraft(null);
    onEndInlineRename?.();
  };

  const actions = (
    <span className="asset-actions">
      {entry.kind === 'folder' && onCreateSubfolder && (
        <button
          type="button"
          className="asset-action"
          title={t('在此新建文件夹')}
          onClick={(event) => {
            event.stopPropagation();
            onCreateSubfolder(entry.path);
          }}
        >
          <FolderPlus size={11} />
        </button>
      )}
      {onRenameEntry && (
        <button
          type="button"
          className="asset-action"
          title={t('改名')}
          onClick={(event) => {
            event.stopPropagation();
            onRequestRename?.(projectId, entry);
          }}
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

  /**
   * 文件名与就地改名输入框。
   *
   * 文件名始终保留在 DOM 里（改名时只把文字藏起来），
   * 这样 Esc / 失焦之后 span 仍是同一个节点，
   * 不会出现「改完一次双击就失效」的怪状态。
   */
  const nameField = (
    <>
      <span
        className={`asset-name ${renaming ? 'is-hidden' : ''}`}
        onDoubleClick={(event) => {
          // 双击文件名直接改名，不打开/预览。
          if (!onRenameEntry) return;
          event.stopPropagation();
          onBeginInlineRename?.(entry.path);
        }}
        title={onRenameEntry ? t('双击改名') : shownName}
      >
        {shownName}
      </span>
      {renaming && (
        <input
          ref={inputRef}
          className="asset-rename-input"
          value={draftName}
          aria-label={t('新名称')}
          onChange={(event) =>
            setDraft({ seq: inlineRenameSeq ?? 0, name: event.target.value })
          }
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
          // 点别处等于确认；Escape 已经先把状态清掉了，不会走到这里。
          onBlur={commitRename}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Enter') {
              event.preventDefault();
              commitRename();
            } else if (event.key === 'Escape') {
              event.preventDefault();
              cancelRename();
            }
          }}
        />
      )}
    </>
  );

  /** 拖到这一行时，把它当作「移进这个目录」。 */
  const dropProps = (folderPath: string) => ({
    onDragOver: (event: React.DragEvent) => {
      if (!event.dataTransfer.types.includes(ENTRY_MIME)) return;
      event.preventDefault();
      event.stopPropagation();
      event.dataTransfer.dropEffect = 'move';
      onDragTarget?.({ projectId, folderPath });
    },
    onDragLeave: (event: React.DragEvent) => {
      if (!event.dataTransfer.types.includes(ENTRY_MIME)) return;
      event.stopPropagation();
      onDragTarget?.(null);
    },
    onDrop: (event: React.DragEvent) => {
      if (!event.dataTransfer.types.includes(ENTRY_MIME)) return;
      event.preventDefault();
      event.stopPropagation();
      onDragTarget?.(null);
      const raw = event.dataTransfer.getData(ENTRY_MIME);
      if (!raw) return;
      try {
        const payload = JSON.parse(raw) as { projectId?: string; path?: string };
        if (!payload.path) return;
        onMoveEntry?.(payload.projectId ?? projectId, payload.path, folderPath);
      } catch {
        // 拖拽数据坏了就当没发生。
      }
    },
  });

  const isDropTarget =
    dropZone?.projectId === projectId && dropZone.folderPath === entry.path;

  if (entry.kind === 'folder') {
    const expanded = query ? true : open;
    return (
      <>
        <div
          className={`asset-row folder ${isDropTarget ? 'is-drop-target' : ''}`}
          style={{ paddingLeft: 8 + depth * 12 }}
          onClick={() => setOpen((value) => !value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              setOpen((value) => !value);
            } else if (event.key === ' ') {
              event.preventDefault();
              setOpen((value) => !value);
            } else if (event.key === 'F2' && onRenameEntry) {
              event.preventDefault();
              onRequestRename?.(projectId, entry);
            }
          }}
          role="button"
          tabIndex={0}
          title={entry.path}
          {...dropProps(entry.path)}
        >
          {expanded ? (
            <ChevronDown size={13} className="asset-chevron" />
          ) : (
            <ChevronRight size={13} className="asset-chevron" />
          )}
          {expanded ? <FolderOpen size={14} /> : <Folder size={14} />}
          {nameField}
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
              onMoveEntry={onMoveEntry}
              onCreateSubfolder={onCreateSubfolder}
              onRequestRename={onRequestRename}
              inlineRenamePath={inlineRenamePath}
              inlineRenameSeq={inlineRenameSeq}
              onBeginInlineRename={onBeginInlineRename}
              onEndInlineRename={onEndInlineRename}
              unusedPaths={unusedPaths}
              dropZone={dropZone}
              onDragTarget={onDragTarget}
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
        {nameField}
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
      draggable={!renaming}
      onDragStart={(event) => {
        // 资源库内部移动用它自己的 MIME；拖到画布仍走 ASSET_MIME。
        event.dataTransfer.setData(
          ENTRY_MIME,
          JSON.stringify({ projectId, path: entry.path }),
        );
        event.dataTransfer.setData(
          ASSET_MIME,
          encodeAssetRef({ projectId, path: entry.path }),
        );
        event.dataTransfer.effectAllowed = 'copyMove';
        onDragTarget?.(null);
      }}
      onDoubleClick={() => {
        if (renaming) return;
        onAdd(projectId, entry);
      }}
      title={`${entry.path}\n${t('拖到画布，或双击放到画布中央')}`}
    >
      <Icon size={14} className={`asset-kind kind-${entry.assetKind}`} />
      {nameField}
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
  onReauthorize,
  onManage,
  onRefresh,
  onAdd,
  onOpenCanvas,
  onDeleteEntry,
  onRenameEntry,
  onMoveEntry,
  onCreateFolder,
  onClose,
  onCleanupUnused,
  onImportFolder,
  unusedPaths,
  embedded = false,
}: ProjectPanelProps) {
  const { t } = useI18n();
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [dropZone, setDropZone] = useState<DropZone | null>(null);
  const [folderPrompt, setFolderPrompt] = useState<{
    folder: string;
  } | null>(null);
  // 铅笔按钮走弹窗；双击文件名走就地输入（都在这里统一管理）。
  const [renamePrompt, setRenamePrompt] = useState<{
    projectId: string;
    entry: ProjectEntry;
  } | null>(null);
  // seq 让「同一个文件再双击一次」也能重新进入编辑态。
  const [inlineRename, setInlineRename] = useState<{
    path: string;
    seq: number;
  } | null>(null);
  const normalized = query.trim().toLowerCase();
  const active = projects.find((project) => project.id === activeId) ?? null;
  const entries = useMemo(
    () => filterEntries(active?.entries ?? [], normalized),
    [active, normalized],
  );

  return (
    <aside className={`project-panel ${embedded ? 'is-embedded' : ''}`}>
      {/*
       * 嵌在导航区时，页签本身已经写了「资源」，
       * 这里不再重复标题和外框，只留一排文件操作。
       */}
      <div className={`project-head ${embedded ? 'is-embedded' : ''}`}>
        {!embedded && <strong>{t('资源库')}</strong>}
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
          {!embedded && (
            <button
              className="icon-button slim"
              onClick={onClose}
              title={t('收起资源面板')}
            >
              <X size={15} />
            </button>
          )}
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
          {active ? (
            <>
              {active.authorized ? (
                <>
                  <div className="project-search-row">
                    <input
                      className="project-search"
                      placeholder={t('搜索资源…')}
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                    />
                    {onRefresh && (
                      <button
                        className="icon-button slim"
                        onClick={() => {
                          if (refreshing) return;
                          setRefreshing(true);
                          void Promise.resolve(onRefresh()).finally(() =>
                            setRefreshing(false),
                          );
                        }}
                        disabled={refreshing}
                        title={t('刷新资源库（重新扫描文件夹）')}
                      >
                        <RefreshCw
                          size={13}
                          className={refreshing ? 'spin' : ''}
                        />
                      </button>
                    )}
                    {onCreateFolder && (
                      <button
                        className="icon-button slim"
                        onClick={() => setFolderPrompt({ folder: '' })}
                        title={t('在项目根目录新建文件夹')}
                      >
                        <FolderPlus size={13} />
                      </button>
                    )}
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

                  <div
                    className={`asset-tree ${
                      dropZone?.projectId === active.id &&
                      dropZone.folderPath === ''
                        ? 'is-drop-target'
                        : ''
                    }`}
                    onDragOver={(event) => {
                      if (!event.dataTransfer.types.includes(ENTRY_MIME)) return;
                      // 文件夹行会先 stopPropagation，能走到这里就是落在空白处 → 根目录。
                      event.preventDefault();
                      event.dataTransfer.dropEffect = 'move';
                      setDropZone({ projectId: active.id, folderPath: '' });
                    }}
                    onDragLeave={(event) => {
                      if (event.target !== event.currentTarget) return;
                      setDropZone(null);
                    }}
                    onDrop={(event) => {
                      if (!event.dataTransfer.types.includes(ENTRY_MIME)) return;
                      event.preventDefault();
                      const raw = event.dataTransfer.getData(ENTRY_MIME);
                      setDropZone(null);
                      if (!raw) return;
                      try {
                        const payload = JSON.parse(raw) as {
                          projectId?: string;
                          path?: string;
                        };
                        if (!payload.path) return;
                        onMoveEntry?.(
                          payload.projectId ?? active.id,
                          payload.path,
                          '',
                        );
                      } catch {
                        // 数据坏了就忽略。
                      }
                    }}
                  >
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
                        onMoveEntry={onMoveEntry}
                        onCreateSubfolder={(folder) =>
                          setFolderPrompt({ folder })
                        }
                        onRequestRename={(pid, item) =>
                          setRenamePrompt({ projectId: pid, entry: item })
                        }
                        inlineRenamePath={inlineRename?.path ?? null}
                        inlineRenameSeq={inlineRename?.seq ?? 0}
                        onBeginInlineRename={(path) =>
                          setInlineRename((prev) => ({
                            path,
                            seq: (prev?.seq ?? 0) + 1,
                          }))
                        }
                        onEndInlineRename={() => setInlineRename(null)}
                        unusedPaths={unusedPaths}
                        dropZone={dropZone}
                        onDragTarget={setDropZone}
                      />
                    ))}
                    {!entries.length && (
                      <p className="asset-empty">{t('没有匹配的资源')}</p>
                    )}
                  </div>

                  {active.truncated && (
                    <p className="asset-notice">
                      {t('文件较多，仅读取了前 8000 个')}
                    </p>
                  )}

                  <div className="project-foot">
                    {t('{count} 个文件 · 这是「{name}」的资源 · 拖到画布或双击居中', {
                      count: active.fileCount,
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
              <p>{t('从顶栏的项目菜单选择一个项目。')}</p>
            </div>
          )}
        </>
      )}

      {renamePrompt && (
        <NameDialog
          title={t('改名')}
          hint={t('只改文件名，所在的文件夹不变。')}
          label={t('名称')}
          placeholder={displayEntryName(renamePrompt.entry)}
          initial={displayEntryName(renamePrompt.entry)}
          confirmLabel={t('改名')}
          onCancel={() => setRenamePrompt(null)}
          onConfirm={(value) => {
            const target = renamePrompt;
            setRenamePrompt(null);
            onRenameEntry?.(target.projectId, target.entry, value);
          }}
        />
      )}

      {folderPrompt && active && (
        <NameDialog
          title={t('新建文件夹')}
          hint={t(
            '会在「{name}」里新建一个文件夹，之后可以把文件拖进去。',
            { name: displayProjectName(active) },
          )}
          label={t('文件夹名称')}
          placeholder={t('例如 docs')}
          initial=""
          confirmLabel={t('创建')}
          onCancel={() => setFolderPrompt(null)}
          onConfirm={(value) => {
            const folder = folderPrompt.folder;
            setFolderPrompt(null);
            onCreateFolder?.(active.id, folder, value);
          }}
        />
      )}
    </aside>
  );
}
