import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  FileDown,
  FileText,
  FileUp,
  GripVertical,
  LayoutGrid,
  Plus,
  Redo2,
  Search,
  Share2,
  Shapes,
  Trash2,
  Undo2,
} from 'lucide-react';
import dagre from '@dagrejs/dagre';
import YAML from 'yaml';
import type { AiConfig } from './lib/ai';
import type {
  DiagramData,
  FlowData,
  GameBoardNode,
  GlossaryData,
  SheetData,
  SkillTreeData,
  StoryboardData,
  TimelineData,
  WorldMapData,
} from './types';
import { EditorShell } from './EditorShell';
import { useEditorDraft } from './lib/editor-draft';
import { translate as t } from './lib/i18n';
import { AiDraftPanel } from './AiDraftPanel';
import { BuildPreview } from './BoardEditor';
import { SkillTreeCanvas } from './SkillTreeCanvas';
import { FlowCanvas } from './FlowCanvas';
import { DiagramCanvas } from './DiagramCanvas';
import { ProfileCanvas } from './ProfileCanvas';
import { QuestionCanvas } from './QuestionCanvas';
import { SceneCanvas } from './SceneCanvas';
import { ForeshadowCanvas } from './ForeshadowCanvas';
import { ShotCanvas } from './ShotCanvas';
import { StoryboardCanvas } from './StoryboardCanvas';
import { GlossaryCanvas } from './GlossaryCanvas';
import { CampaignCanvas } from './CampaignCanvas';
import { ClueCanvas } from './ClueCanvas';
import { TimelineCanvas } from './TimelineCanvas';
import { TestCaseCanvas } from './TestCaseCanvas';
import { WorldMapCanvas } from './WorldMapCanvas';
import { CharacterCanvas } from './CharacterCanvas';
import { QuestCanvas } from './QuestCanvas';
import { ItemCanvas } from './ItemCanvas';
import { DiagramEditContext } from './diagram-edit-nav';
import { buildStructuredSpec } from './structured-specs';
import type {
  StructuredData,
  StructuredError,
  StructuredItem,
} from './structured-shared';

type StructuredEditorProps = {
  node: GameBoardNode;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  active?: boolean;
  aiConfig: AiConfig;
  /** 同画布里的其它节点，用于任务前置、接取 NPC、合成材料等关联。 */
  related?: { id: string; type?: string; label: string }[];
  onOpenRelated?: (id: string) => void;
};

const TEXT_ENTRY = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/** 这些结构化图在预览区改用可交互画布。 */
const DIAGRAM_CANVAS_TYPES = new Set([
  'loop',
  'relationship',
  'architecture',
  'statemachine',
  'erd',
  'userflow',
  'componenttree',
  'outline',
  'branch',
]);

/** 用通用档案卡预览的分区型节点。 */
const PROFILE_CANVAS_TYPES = new Set(['question', 'npc', 'custom']);

/** 这些卡片有头像 / 立绘槽位。 */
const AVATAR_TYPES = new Set(['npc', 'campaign']);

export function StructuredEditor({
  node,
  onChange,
  onClose,
  active = true,
  aiConfig,
  related = [],
  onOpenRelated,
}: StructuredEditorProps) {
  const initial = useMemo(
    () => JSON.parse(JSON.stringify(node.data)) as StructuredData,
    // 只在打开某个节点时初始化一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [node.id],
  );
  const initialSpec = useMemo(
    () => buildStructuredSpec(node.type, initial, { related, onOpenRelated }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [node.id, node.type],
  );
  const [selectedId, setSelectedId] = useState(
    () => initialSpec?.items[0]?.id ?? '',
  );
  const [query, setQuery] = useState('');
  const [errors, setErrors] = useState<StructuredError[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const fieldsRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const { draft, dirty, canUndo, canRedo, update, replace, undo, redo } =
    useEditorDraft(initial);

  const spec = useMemo(
    () => buildStructuredSpec(node.type, draft, { related, onOpenRelated }),
    [draft, node.type, related, onOpenRelated],
  );

  const draftNode = useMemo(
    () => ({ ...node, data: draft } as GameBoardNode),
    [draft, node],
  );

  const items = useMemo(() => spec?.items ?? [], [spec]);
  const selected =
    items.find((item) => item.id === selectedId) ?? items[0] ?? null;
  const selectedIndex = selected
    ? items.findIndex((item) => item.id === selected.id)
    : -1;

  const filteredItems = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    if (!keyword || !spec) return items;
    return items.filter((item) =>
      [
        spec.itemLabel(item),
        spec.itemMeta?.(item) ?? '',
        spec.itemSearch?.(item) ?? '',
      ]
        .join(' ')
        .toLowerCase()
        .includes(keyword),
    );
  }, [items, query, spec]);

  const edit = useCallback(
    (patch: StructuredData) => {
      setErrors([]);
      update(patch);
    },
    [update],
  );

  const setItems = useCallback(
    (next: StructuredItem[]) => {
      if (!spec) return;
      edit({ [spec.itemsKey]: next });
    },
    [edit, spec],
  );

  const updateItem = useCallback(
    (id: string, patch: StructuredData) => {
      if (!spec) return;
      setItems(
        spec.items.map((item) =>
          item.id === id ? { ...item, ...patch } : item,
        ),
      );
    },
    [setItems, spec],
  );

  const addItem = useCallback(() => {
    if (!spec) return;
    const item = spec.createItem();
    setItems([...spec.items, item]);
    setSelectedId(item.id);
    setQuery('');
  }, [setItems, spec]);

  const removeItem = useCallback(
    (id: string) => {
      if (!spec) return;
      const index = spec.items.findIndex((item) => item.id === id);
      const remaining = spec.items.filter((item) => item.id !== id);
      if (spec.removeItem) edit(spec.removeItem(draft, id));
      else setItems(remaining);
      const next = remaining[Math.min(index, remaining.length - 1)];
      setSelectedId(next?.id ?? '');
    },
    [draft, edit, setItems, spec],
  );

  const moveItem = useCallback(
    (fromId: string, toId: string) => {
      if (!spec || fromId === toId) return;
      const from = spec.items.findIndex((item) => item.id === fromId);
      const to = spec.items.findIndex((item) => item.id === toId);
      if (from < 0 || to < 0) return;
      const next = [...spec.items];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      setItems(next);
    },
    [setItems, spec],
  );

  const moveSelected = useCallback(
    (delta: number) => {
      if (!spec || !selected) return;
      const target = spec.items[selectedIndex + delta];
      if (!target) return;
      moveItem(selected.id, target.id);
    },
    [moveItem, selected, selectedIndex, spec],
  );

  const focusError = useCallback((error: StructuredError) => {
    if (error.itemId) setSelectedId(error.itemId);
    if (!error.field) return;
    window.setTimeout(() => {
      fieldsRef.current
        ?.querySelector<HTMLElement>(`[data-field="${error.field}"]`)
        ?.focus();
    }, 30);
  }, []);

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose]);

  const save = useCallback(() => {
    const nextErrors = spec?.validate?.(draft) ?? [];
    if (nextErrors.length) {
      setErrors(nextErrors);
      const first = nextErrors[0];
      if (first.itemId) setSelectedId(first.itemId);
      window.setTimeout(() => {
        fieldsRef.current
          ?.querySelector<HTMLElement>(`[data-field="${first.field ?? ''}"]`)
          ?.focus();
      }, 30);
      return;
    }
    onChange(node.id, draft);
    onClose();
  }, [draft, node.id, onChange, onClose, spec]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        (target && TEXT_ENTRY.has(target.tagName)) ||
        target?.isContentEditable;
      if (typing) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, redo, undo]);

  const onListKeyDown = useCallback(
    (event: ReactKeyboardEvent<HTMLDivElement>) => {
      const target = event.target as HTMLElement;
      if (TEXT_ENTRY.has(target.tagName)) return;
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (event.altKey) {
          moveSelected(event.key === 'ArrowDown' ? 1 : -1);
          return;
        }
        const index = filteredItems.findIndex(
          (item) => item.id === selected?.id,
        );
        const delta = event.key === 'ArrowDown' ? 1 : -1;
        const next =
          filteredItems[
            Math.min(
              filteredItems.length - 1,
              Math.max(0, (index < 0 ? 0 : index) + delta),
            )
          ];
        if (next) setSelectedId(next.id);
        return;
      }
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selected
      ) {
        event.preventDefault();
        removeItem(selected.id);
        return;
      }
      if (
        !event.metaKey &&
        !event.ctrlKey &&
        !event.altKey &&
        (event.key === 'n' || event.key === 'N')
      ) {
        event.preventDefault();
        addItem();
      }
    },
    [addItem, filteredItems, moveSelected, removeItem, selected],
  );

  if (!spec) return null;

  const exportYaml = () => {
    const text = YAML.stringify(draft);
    const blob = new Blob([text], { type: 'application/x-yaml' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${spec.title || 'node'}.yaml`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importYaml = async (file: File) => {
    try {
      const parsed = YAML.parse(await file.text()) as StructuredData;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        setErrors([{ message: t('YAML 顶层需要是一个对象') }]);
        return;
      }
      replace(parsed);
      setErrors([]);
    } catch (error) {
      setErrors([
        {
          message: t('YAML 解析失败：{reason}', {
            reason: error instanceof Error ? error.message : String(error),
          }),
        },
      ]);
    }
  };

  const autoLayout = () => {
    if (!spec?.dragItems || items.length === 0) return;
    const links =
      (draft as { links?: { from: string; to: string }[] }).links ?? [];
    const graph = new dagre.graphlib.Graph();
    graph.setGraph({
      rankdir: 'TB',
      nodesep: 36,
      ranksep: 54,
      marginx: 0,
      marginy: 0,
    });
    graph.setDefaultEdgeLabel(() => ({}));
    for (const item of items) {
      graph.setNode(item.id, { width: 120, height: 46 });
    }
    for (const link of links) {
      if (graph.hasNode(link.from) && graph.hasNode(link.to)) {
        graph.setEdge(link.from, link.to);
      }
    }
    dagre.layout(graph);
    const points = items.map((item) => {
      const point = graph.node(item.id) as { x: number; y: number };
      return { id: item.id, x: point.x, y: point.y };
    });
    const xs = points.map((point) => point.x);
    const ys = points.map((point) => point.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const norm = (value: number, min: number, max: number) =>
      max - min < 0.001
        ? 50
        : Math.round((12 + ((value - min) / (max - min)) * 76) * 10) / 10;
    setItems(
      items.map((item) => {
        const point = points.find((entry) => entry.id === item.id);
        if (!point) return item;
        return {
          ...item,
          x: norm(point.x, minX, maxX),
          y: norm(point.y, minY, maxY),
        };
      }),
    );
  };

  const exportMermaid = () => {
    if (!spec?.dragItems) return;
    const diagram = draft as unknown as DiagramData;
    const ids = new Map(
      diagram.items.map((item, index) => [item.id, `n${index}`]),
    );
    const clean = (value: string) =>
      value.replace(/"/g, "'").replace(/\r?\n/g, ' ').trim() || t('未命名');
    const lines = ['flowchart TB'];
    for (const item of diagram.items) {
      const id = ids.get(item.id)!;
      const label = clean(item.label);
      if (item.kind === 'start' || item.kind === 'end') {
        lines.push(`  ${id}(["${label}"])`);
      } else if (item.kind === 'decision') {
        lines.push(`  ${id}{"${label}"}`);
      } else {
        lines.push(`  ${id}["${label}"]`);
      }
    }
    for (const link of diagram.links ?? []) {
      const from = ids.get(link.from);
      const to = ids.get(link.to);
      if (!from || !to) continue;
      const label = link.label?.trim();
      lines.push(
        label
          ? `  ${from} -->|${clean(label)}| ${to}`
          : `  ${from} --> ${to}`,
      );
    }
    const text = `${lines.join('\n')}\n`;
    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${spec.title || 'diagram'}.mmd`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    void navigator.clipboard?.writeText(text).catch(() => undefined);
  };

  const exportMarkdown = () => {
    if (spec?.itemsKey !== 'sections') return;
    const sheet = draft as unknown as SheetData;
    const lines: string[] = [`# ${sheet.title || t('未命名')}`, ''];
    if (sheet.subtitle) lines.push(sheet.subtitle, '');
    if (sheet.tags?.length) lines.push(`${t('标签')}：${sheet.tags.join('、')}`, '');
    for (const section of sheet.sections ?? []) {
      lines.push(`## ${section.label || t('未命名分区')}`, '');
      if (section.body?.trim()) lines.push(section.body.trim(), '');
      const rows = (section.rows ?? []).filter(
        (row) => row.label.trim() || row.value.trim(),
      );
      if (rows.length) {
        lines.push(`| ${t('字段')} | ${t('内容')} |`, '| --- | --- |');
        for (const row of rows) {
          lines.push(
            `| ${row.label.replace(/\|/g, '\\|')} | ${row.value.replace(/\|/g, '\\|')} |`,
          );
        }
        lines.push('');
      }
    }
    const text = `${lines.join('\n').trimEnd()}\n`;
    const blob = new Blob([text], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sheet.title || spec.title || 'sheet'}.md`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <EditorShell
      title={spec.title}
      icon={<Shapes size={15} />}
      typeClass={spec.typeClass}
      ariaLabel={spec.title}
      source={`${spec.subtitle} · ${items.length} ${t('个条目')}`}
      panelClassName="text-editor"
      className="structured-editor"
      bodyClassName="structured-editor-body"
      onClose={close}
      onSave={save}
      saveLabel={t('保存')}
      footerHint={t(
        spec.dragItems
          ? '双击节点或连线改字 · 拖动节点改坐标 · 拖左侧排序 · Alt + ↑↓ 移动 · Ctrl/Cmd+Enter 保存'
          : '拖左侧排序 · 方向键切换 · Alt + ↑↓ 移动 · Delete 删除 · Ctrl/Cmd+Enter 保存',
      )}
      dirty={dirty}
      active={active}
      onOpenAi={() => setAiOpen((value) => !value)}
      ai={
        aiOpen ? (
          <AiDraftPanel
            node={draftNode}
            config={aiConfig}
            itemsKey={spec.itemsKey}
            itemLabel={(item) =>
              spec.itemLabel(item as StructuredItem)
            }
            onClose={() => setAiOpen(false)}
            onApply={(proposal) => {
              if (proposal.format !== 'json') return;
              if (proposal.data) replace(proposal.data);
            }}
            onApplyItems={(data) => replace(data)}
          />
        ) : undefined
      }
    >
      <aside className="structured-list">
        <header className="structured-list-head">
          <div>
            <strong>{t('条目')}</strong>
            <span>{items.length}</span>
          </div>
          <button
            type="button"
            className="structured-icon-button accent"
            onClick={addItem}
            title={spec.addLabel}
          >
            <Plus size={14} />
          </button>
        </header>

        <label className="structured-search">
          <Search size={13} />
          <input
            value={query}
            placeholder={t('搜索条目')}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        <div
          className="structured-items"
          role="listbox"
          tabIndex={0}
          aria-label={t('条目列表')}
          onKeyDown={onListKeyDown}
        >
          {filteredItems.length === 0 ? (
            <p className="structured-empty">
              {query.trim() ? t('没有匹配的条目') : spec.emptyLabel}
            </p>
          ) : (
            filteredItems.map((item) => {
              const activeItem = item.id === selected?.id;
              return (
                <div
                  key={item.id}
                  className={`structured-item ${
                    activeItem ? 'active' : ''
                  } ${dropTargetId === item.id ? 'drop-target' : ''}`}
                  draggable
                  onDragStart={(event) => {
                    setDraggingId(item.id);
                    event.dataTransfer.effectAllowed = 'move';
                    event.dataTransfer.setData('text/plain', item.id);
                  }}
                  onDragOver={(event) => {
                    event.preventDefault();
                    event.dataTransfer.dropEffect = 'move';
                    if (dropTargetId !== item.id) setDropTargetId(item.id);
                  }}
                  onDragLeave={() => {
                    if (dropTargetId === item.id) setDropTargetId(null);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    const from =
                      draggingId ??
                      event.dataTransfer.getData('text/plain');
                    if (from) moveItem(from, item.id);
                    setDraggingId(null);
                    setDropTargetId(null);
                  }}
                  onDragEnd={() => {
                    setDraggingId(null);
                    setDropTargetId(null);
                  }}
                >
                  <button
                    type="button"
                    className="structured-item-main"
                    role="option"
                    aria-selected={activeItem}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <GripVertical size={13} className="structured-grip" />
                    <span className="structured-item-text">
                      <strong>{spec.itemLabel(item)}</strong>
                      {spec.itemMeta && <small>{spec.itemMeta(item)}</small>}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="structured-icon-button danger structured-item-remove"
                    title={t('删除条目')}
                    onClick={(event) => {
                      event.stopPropagation();
                      removeItem(item.id);
                    }}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              );
            })
          )}
        </div>

        <footer className="structured-list-foot">
          <button
            type="button"
            className="structured-icon-button"
            onClick={undo}
            disabled={!canUndo}
            title={t('撤销')}
          >
            <Undo2 size={13} />
          </button>
          <button
            type="button"
            className="structured-icon-button"
            onClick={redo}
            disabled={!canRedo}
            title={t('重做')}
          >
            <Redo2 size={13} />
          </button>
          <span>
            {selectedIndex >= 0 ? selectedIndex + 1 : 0} / {items.length}
          </span>
        </footer>
      </aside>

      <div
        className={`board-editor-stage structured-preview ${
          spec.dragItems ? 'is-draggable' : ''
        }`.trim()}
      >
        {draftNode.type === 'skilltree' ? (
          <SkillTreeCanvas
            data={draft as unknown as SkillTreeData}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'flow' ? (
          <FlowCanvas
            data={draft as unknown as FlowData}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'timeline' ? (
          <TimelineCanvas
            data={draft as unknown as TimelineData}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'worldmap' ? (
          <WorldMapCanvas
            data={draft as unknown as WorldMapData}
            selectedId={selectedId}
            onSelect={setSelectedId}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'character' ? (
          <CharacterCanvas
            data={draft as unknown as SheetData}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'quest' ? (
          <QuestCanvas
            data={draft as unknown as SheetData}
            nodeId={node.id}
            related={related}
            onOpenRelated={onOpenRelated}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'item' ? (
          <ItemCanvas
            data={draft as unknown as SheetData}
            related={related}
            onOpenRelated={onOpenRelated}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'testcase' ? (
          <TestCaseCanvas
            data={draft as unknown as SheetData}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'clue' ? (
          <ClueCanvas
            data={draft as unknown as SheetData}
            related={related}
            onOpenRelated={onOpenRelated}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'campaign' ? (
          <CampaignCanvas
            data={draft as unknown as SheetData}
            related={related}
            onOpenRelated={onOpenRelated}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'glossary' ? (
          <GlossaryCanvas
            data={draft as unknown as GlossaryData}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'storyboard' ? (
          <StoryboardCanvas
            data={draft as unknown as StoryboardData}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'shot' ? (
          <ShotCanvas
            data={draft as unknown as SheetData}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'foreshadow' ? (
          <ForeshadowCanvas
            data={draft as unknown as SheetData}
            related={related}
            onOpenRelated={onOpenRelated}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'scene' ? (
          <SceneCanvas
            data={draft as unknown as SheetData}
            related={related}
            onOpenRelated={onOpenRelated}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : draftNode.type === 'question' ? (
          <QuestionCanvas
            data={draft as unknown as SheetData}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : PROFILE_CANVAS_TYPES.has(draftNode.type ?? '') ? (
          <ProfileCanvas
            data={draft as unknown as SheetData}
            variant={draftNode.type ?? 'generic'}
            withAvatar={AVATAR_TYPES.has(draftNode.type ?? '')}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : DIAGRAM_CANVAS_TYPES.has(draftNode.type ?? '') ? (
          <DiagramCanvas
            data={draft as unknown as DiagramData}
            nodeType={draftNode.type ?? ''}
            related={related}
            onOpenRelated={onOpenRelated}
            onChange={(patch) => edit(patch as StructuredData)}
          />
        ) : (
          <DiagramEditContext.Provider
            value={{
              onMoveItem: (_nodeId, itemId, x, y) => {
                if (!spec.dragItems) return;
                updateItem(itemId, { x, y });
              },
            }}
          >
            <BuildPreview node={draftNode} />
          </DiagramEditContext.Provider>
        )}
      </div>

      <aside className="structured-fields" ref={fieldsRef}>
        <header className="structured-fields-head">
          <div>
            <strong>
              {selected ? spec.itemLabel(selected) : t('未选择条目')}
            </strong>
            <span>{selected ? spec.itemMeta?.(selected) : spec.emptyLabel}</span>
          </div>
          <div className="structured-fields-actions">
            {spec.dragItems && (
              <button
                type="button"
                className="structured-icon-button"
                onClick={autoLayout}
                title={t('自动排布节点')}
              >
                <LayoutGrid size={13} />
              </button>
            )}
            {spec.dragItems && (
              <button
                type="button"
                className="structured-icon-button"
                onClick={exportMermaid}
                title={t('导出 Mermaid 并复制到剪贴板')}
              >
                <Share2 size={13} />
              </button>
            )}
            {spec.itemsKey === 'sections' && (
              <button
                type="button"
                className="structured-icon-button"
                onClick={exportMarkdown}
                title={t('导出 Markdown 表格')}
              >
                <FileText size={13} />
              </button>
            )}
            <button
              type="button"
              className="structured-icon-button"
              onClick={exportYaml}
              title={t('导出为 YAML')}
            >
              <FileDown size={13} />
            </button>
            <button
              type="button"
              className="structured-icon-button"
              onClick={() => importRef.current?.click()}
              title={t('从 YAML 导入')}
            >
              <FileUp size={13} />
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".yaml,.yml,application/x-yaml,text/yaml"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                if (file) void importYaml(file);
              }}
            />
            <button
              type="button"
              className="structured-icon-button"
              onClick={() => moveSelected(-1)}
              disabled={selectedIndex <= 0}
              title={t('上移条目')}
            >
              <ArrowUp size={13} />
            </button>
            <button
              type="button"
              className="structured-icon-button"
              onClick={() => moveSelected(1)}
              disabled={selectedIndex < 0 || selectedIndex >= items.length - 1}
              title={t('下移条目')}
            >
              <ArrowDown size={13} />
            </button>
            <button
              type="button"
              className="structured-icon-button danger"
              onClick={() => selected && removeItem(selected.id)}
              disabled={!selected}
              title={t('删除条目')}
            >
              <Trash2 size={13} />
            </button>
          </div>
        </header>

        {errors.length > 0 && (
          <div className="structured-errors" role="alert">
            <strong>
              {t('保存前还有 {count} 个问题', { count: errors.length })}
            </strong>
            <ul>
              {errors.map((error, index) => (
                <li key={`${error.itemId ?? 'global'}-${index}`}>
                  <button type="button" onClick={() => focusError(error)}>
                    {error.message}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        {spec.topFields && (
          <section className="structured-group">
            <span className="structured-group-title">{t('节点信息')}</span>
            {spec.topFields(draft, edit)}
          </section>
        )}

        <section className="structured-group">
          <span className="structured-group-title">{t('当前条目')}</span>
          {selected ? (
            spec.renderFields(
              selected,
              (patch) => updateItem(selected.id, patch),
              { items },
            )
          ) : (
            <p className="structured-empty">{spec.emptyLabel}</p>
          )}
        </section>

        {spec.renderExtras && (
          <section className="structured-group">
            <span className="structured-group-title">{t('其他')}</span>
            {spec.renderExtras(draft, edit, { items, selected })}
          </section>
        )}
      </aside>
    </EditorShell>
  );
}
