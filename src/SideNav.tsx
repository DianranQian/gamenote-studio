import { useState } from 'react';
import { ChevronLeft, FolderOpen, LayoutTemplate } from 'lucide-react';
import type { AppNode } from './types';
import type { CanvasTreeItem } from './lib/canvas-index';
import { CanvasPanel } from './CanvasPanel';
import { NodeTreePanel } from './NodeTreePanel';
import { ProjectPanel } from './ProjectPanel';
import type {
  GameProject,
  ProjectEntry,
  ProjectFile,
} from './lib/project';
import { useI18n } from './lib/i18n';

export type NavTab = 'scene' | 'files';

type SideNavProps = {
  tab: NavTab;
  onTab: (tab: NavTab) => void;
  onCollapse: () => void;
  /** 场景页：顶部画布树。 */
  canvasTree: CanvasTreeItem[];
  currentCanvasPath: string;
  canvasDirty: Record<string, boolean>;
  canvasLoading: boolean;
  onOpenCanvas: (path: string) => void;
  onCreateCanvas: () => void;
  onRenameCanvas: (path: string, name: string) => void;
  /** 场景页：下半部节点树。 */
  nodes: AppNode[];
  hiddenIds: Set<string>;
  selectedIds: Set<string>;
  onSelectNode: (id: string) => void;
  onFocusNode: (id: string) => void;
  onReparentNode: (id: string, groupId: string | null) => void;
  /** 节点之间的关系（画布连线 + 引用），在树里以「关联」子行显示。 */
  edges: { source: string; target: string }[];
  /** 打开完整的关系图谱。 */
  onOpenGraph: () => void;
  /** 资源页：物理文件。 */
  projects: GameProject[];
  activeProjectId: string | null;
  busy: boolean;
  onAddFolder: () => void;
  onCreateProject: () => void;
  onReauthorize: (id: string) => void;
  onManage: () => void;
  onRefresh: () => void | Promise<void>;
  onAddFile: (projectId: string, file: ProjectFile) => void;
  onOpenCanvasFile: (projectId: string, file: ProjectFile) => void;
  onDeleteEntry: (projectId: string, entry: ProjectEntry) => void;
  onRenameEntry: (projectId: string, entry: ProjectEntry, name: string) => void;
  onMoveEntry: (projectId: string, sourcePath: string, folder: string) => void;
  onCreateFolder: (projectId: string, folder: string, name: string) => void;
  onCleanupUnused: () => void;
  onImportFolder: () => void;
  unusedPaths: Set<string>;
};

/**
 * 左侧导航区。
 *
 * 一个容器、两个页签：
 * - 场景：上面是画布树（有哪些画布），下面是节点树（当前画布的层级）。
 * - 资源：项目文件夹里的真实文件，改名 / 移动 / 新建文件夹都在这里。
 *
 * 三件事彻底分开：画布是文档、节点是内容、文件是存储。
 */
export function SideNav({
  tab,
  onTab,
  onCollapse,
  canvasTree,
  currentCanvasPath,
  canvasDirty,
  canvasLoading,
  onOpenCanvas,
  onCreateCanvas,
  onRenameCanvas,
  nodes,
  hiddenIds,
  selectedIds,
  onSelectNode,
  onFocusNode,
  onReparentNode,
  edges,
  onOpenGraph,
  projects,
  activeProjectId,
  busy,
  onAddFolder,
  onCreateProject,
  onReauthorize,
  onManage,
  onRefresh,
  onAddFile,
  onOpenCanvasFile,
  onDeleteEntry,
  onRenameEntry,
  onMoveEntry,
  onCreateFolder,
  onCleanupUnused,
  onImportFolder,
  unusedPaths,
}: SideNavProps) {
  const { t } = useI18n();
  // 两个分区各自能折叠，节点多的时候把画布树收起来看节点。
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  return (
    <aside className="side-nav" aria-label={t('导航区')}>
      <div className="side-nav-tabs" role="tablist">
        <button
          role="tab"
          aria-selected={tab === 'scene'}
          className={`side-nav-tab ${tab === 'scene' ? 'active' : ''}`}
          onClick={() => onTab('scene')}
          title={t('场景：画布与节点层级')}
        >
          <LayoutTemplate size={13} />
          {t('场景')}
        </button>
        <button
          role="tab"
          aria-selected={tab === 'files'}
          className={`side-nav-tab ${tab === 'files' ? 'active' : ''}`}
          onClick={() => onTab('files')}
          title={t('资源：项目文件夹里的真实文件')}
        >
          <FolderOpen size={13} />
          {t('资源')}
        </button>
        <button
          className="side-nav-collapse"
          onClick={onCollapse}
          title={t('收起导航区')}
          aria-label={t('收起导航区')}
        >
          <ChevronLeft size={14} />
        </button>
      </div>

      {tab === 'scene' ? (
        <div className="side-nav-scene">
          <div
            className={`side-section is-canvases ${
              collapsed.canvases ? 'is-collapsed' : ''
            }`}
          >
            <CanvasPanel
              tree={canvasTree}
              currentPath={currentCanvasPath}
              dirtyPaths={canvasDirty}
              loading={canvasLoading}
              onOpen={onOpenCanvas}
              onCreate={onCreateCanvas}
              onRename={onRenameCanvas}
              collapsed={collapsed.canvases === true}
              onToggle={() =>
                setCollapsed((current) => ({
                  ...current,
                  canvases: !current.canvases,
                }))
              }
            />
          </div>
          <div className="side-section is-nodes">
            <NodeTreePanel
              nodes={nodes}
              hiddenIds={hiddenIds}
              selectedIds={selectedIds}
              onSelect={onSelectNode}
              onFocus={onFocusNode}
              onReparent={onReparentNode}
              edges={edges}
              onOpenGraph={onOpenGraph}
            />
          </div>
        </div>
      ) : (
        <ProjectPanel
          projects={projects}
          activeId={activeProjectId}
          busy={busy}
          onAddFolder={onAddFolder}
          onCreateProject={onCreateProject}
          onReauthorize={onReauthorize}
          onManage={onManage}
          onRefresh={onRefresh}
          onAdd={onAddFile}
          onOpenCanvas={onOpenCanvasFile}
          onDeleteEntry={onDeleteEntry}
          onRenameEntry={onRenameEntry}
          onMoveEntry={onMoveEntry}
          onCreateFolder={onCreateFolder}
          onClose={onCollapse}
          onCleanupUnused={onCleanupUnused}
          onImportFolder={onImportFolder}
          unusedPaths={unusedPaths}
          embedded
        />
      )}
    </aside>
  );
}
