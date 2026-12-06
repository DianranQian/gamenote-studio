import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalSpaceBetween,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalSpaceBetween,
  ArrowDown,
  ArrowUp,
  Copy,
  LayoutDashboard,
  Maximize,
  Redo2,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react';
import type {
  UiData,
  UiElement,
  UiElementKind,
  UiLayoutMode,
  UiNode,
  UiTemplate,
} from './types';
import {
  UiElementStage,
  type UiResizeHandle,
} from './ui-wireframe';
import { useUiStageScale, type UiStageView } from './lib/ui-stage';
import {
  UI_ACCENTS,
  UI_ELEMENT_KINDS,
  UI_STAGE,
  UI_TEMPLATES,
  createUiElement,
  measureUiElements,
  normalizeUiElements,
  templateElements,
  uiChildren,
  uiDescendantIds,
  uiTreeOrder,
} from './lib/ui-elements';
import { useEditorDraft } from './lib/editor-draft';
import { translate as t } from './lib/i18n';
import { EditorShell } from './EditorShell';

type UiEditorProps = {
  node: UiNode;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  active?: boolean;
};

type UiDraft = {
  title: string;
  device: 'desktop' | 'mobile';
  template: UiTemplate;
  accent: string;
  elements: UiElement[];
};

type UiPreset = {
  id: string;
  name: string;
  device: 'desktop' | 'mobile';
  elements: UiElement[];
};

const PRESETS_KEY = 'gamenote-studio.ui-presets';

function loadPresets(): UiPreset[] {
  try {
    const raw = localStorage.getItem(PRESETS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is UiPreset =>
          !!item &&
          typeof item === 'object' &&
          typeof (item as UiPreset).id === 'string' &&
          typeof (item as UiPreset).name === 'string',
      )
      .map((item) => ({
        ...item,
        device: item.device === 'mobile' ? 'mobile' : 'desktop',
        elements: normalizeUiElements(item.elements),
      }));
  } catch {
    return [];
  }
}

function savePresets(presets: UiPreset[]) {
  try {
    localStorage.setItem(PRESETS_KEY, JSON.stringify(presets));
  } catch {
    // 存不下就算了，不影响编辑器本身。
  }
}

/** 复制元素树并重新生成 id，粘贴 / 套用预设时不会和现有元素冲突。 */
function cloneElements(
  elements: UiElement[],
  rootIds: string[],
): { copies: UiElement[]; rootIdMap: Map<string, string> } {
  const wanted = new Set<string>();
  const byId = new Map(elements.map((element) => [element.id, element]));
  const collect = (id: string) => {
    if (wanted.has(id) || !byId.has(id)) return;
    wanted.add(id);
    for (const element of elements) {
      if (element.parentId === id) collect(element.id);
    }
  };
  rootIds.forEach(collect);

  const idMap = new Map<string, string>();
  for (const id of wanted) idMap.set(id, `ui-${crypto.randomUUID()}`);
  const copies: UiElement[] = [];
  for (const element of elements) {
    if (!wanted.has(element.id)) continue;
    copies.push({
      ...element,
      id: idMap.get(element.id)!,
      parentId: element.parentId
        ? idMap.get(element.parentId) ?? element.parentId
        : undefined,
      style: { ...element.style },
    });
  }
  return {
    copies,
    rootIdMap: new Map(
      rootIds.map((id) => [id, idMap.get(id) ?? id]),
    ),
  };
}

function Field({
  label,
  children,
  inline = false,
}: {
  label: string;
  children: ReactNode;
  inline?: boolean;
}) {
  return (
    <div className={`ui-prop-field ${inline ? 'inline' : ''}`}>
      <span>{label}</span>
      {children}
    </div>
  );
}

function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
}) {
  return (
    <input
      type="number"
      className="ui-number"
      value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
      min={min}
      max={max}
      step={step}
      onChange={(event) => {
        const next = Number(event.target.value);
        if (!Number.isFinite(next)) return;
        onChange(
          Math.min(max ?? Number.POSITIVE_INFINITY, Math.max(min ?? 0, next)),
        );
      }}
    />
  );
}

function ColorInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <span className="ui-color">
      <input
        type="color"
        value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#ffffff'}
        onChange={(event) => onChange(event.target.value)}
      />
      <input
        type="text"
        value={value}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
    </span>
  );
}

function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="ui-segment">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={value === option.value ? 'active' : ''}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function UiEditor({
  node,
  onChange,
  onClose,
  active = true,
}: UiEditorProps) {
  const data = node.data as UiData;
  const initial = useMemo<UiDraft>(() => {
    const device = data.device === 'mobile' ? 'mobile' : 'desktop';
    const template = data.template ?? 'workspace';
    const savedElements = normalizeUiElements(data.elements);
    return {
      title: typeof data.title === 'string' ? data.title : '',
      device,
      template,
      accent: typeof data.accent === 'string' ? data.accent : UI_ACCENTS[0],
      // 旧节点打开时先按模板生成元素树；只有点保存才会写回，
      // 这样编辑器里永远是可自由编辑的元素，而不是固定贴图。
      elements:
        savedElements.length > 0
          ? savedElements
          : templateElements(template, device),
    };
  },
    // 只在节点打开时初始化一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [node.id],
  );

  const {
    draft,
    dirty,
    canUndo,
    canRedo,
    update,
    undo,
    redo,
    replace,
  } = useEditorDraft<UiDraft>(initial, { coalesceMs: 450 });

  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    initial.elements[0] ? [initial.elements[0].id] : [],
  );
  const selectedRef = useRef<string[]>(selectedIds);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const dropTargetIdRef = useRef<string | null>(null);
  const [draggedIds, setDraggedIds] = useState<string[]>([]);
  const [presetName, setPresetName] = useState('');
  const [presets, setPresets] = useState<UiPreset[]>(loadPresets);
  const viewportRef = useRef<HTMLDivElement>(null);
  const stage = UI_STAGE[draft.device];
  const view = useUiStageScale(viewportRef, stage);
  const viewRef = useRef<UiStageView>(view);
  const draftRef = useRef(draft);
  useEffect(() => {
    viewRef.current = view;
    draftRef.current = draft;
  }, [view, draft]);
  const stopInteractionRef = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      stopInteractionRef.current?.();
    },
    [],
  );

  const select = useCallback((ids: string[]) => {
    selectedRef.current = ids;
    setSelectedIds(ids);
  }, []);

  const byId = useMemo(
    () => new Map(draft.elements.map((element) => [element.id, element])),
    [draft.elements],
  );
  const activeElement =
    selectedIds.length > 0 ? byId.get(selectedIds[selectedIds.length - 1]) : undefined;

  const toDesign = useCallback((clientX: number, clientY: number) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    const current = viewRef.current;
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - current.x) / current.scale,
      y: (clientY - rect.top - current.y) / current.scale,
    };
  }, []);

  const patchElement = useCallback(
    (id: string, patch: Partial<UiElement>) => {
      update((current) => ({
        ...current,
        elements: current.elements.map((element) =>
          element.id === id ? { ...element, ...patch } : element,
        ),
      }));
    },
    [update],
  );

  const patchStyle = useCallback(
    (ids: string[], patch: Partial<UiElement['style']>) => {
      const wanted = new Set(ids);
      update((current) => ({
        ...current,
        elements: current.elements.map((element) =>
          wanted.has(element.id)
            ? { ...element, style: { ...element.style, ...patch } }
            : element,
        ),
      }));
    },
    [update],
  );

  const removeSelected = useCallback(() => {
    if (!selectedRef.current.length) return;
    const removed = new Set<string>();
    for (const id of selectedRef.current) {
      removed.add(id);
      for (const child of uiDescendantIds(draftRef.current.elements, id)) {
        removed.add(child);
      }
    }
    update((current) => ({
      ...current,
      elements: current.elements.filter((element) => !removed.has(element.id)),
    }));
    select([]);
  }, [select, update]);

  const duplicateSelected = useCallback(() => {
    if (!selectedRef.current.length) return;
    const { copies, rootIdMap } = cloneElements(
      draftRef.current.elements,
      selectedRef.current,
    );
    const offset = 18;
    update((current) => ({
      ...current,
      elements: [
        ...current.elements,
        ...copies.map((element) =>
          element.parentId
            ? element
            : { ...element, x: element.x + offset, y: element.y + offset },
        ),
      ],
    }));
    select([...rootIdMap.values()]);
  }, [select, update]);

  const addElement = useCallback(
    (kind: UiElementKind) => {
      const selected = selectedRef.current
        .map((id) => draftRef.current.elements.find((element) => element.id === id))
        .filter((element): element is UiElement => Boolean(element));
      const frame = selected.find((element) => element.kind === 'frame');
      const parentId = frame?.id ?? selected[0]?.parentId ?? undefined;
      const siblings = uiChildren(draftRef.current.elements, parentId ?? null);
      const element = createUiElement(kind, {
        parentId,
        x: 24 + siblings.length * 14,
        y: 24 + siblings.length * 14,
      });
      update((current) => ({
        ...current,
        elements: [...current.elements, element],
      }));
      select([element.id]);
    },
    [select, update],
  );

  const reorderSelected = useCallback(
    (direction: -1 | 1) => {
      const id = selectedRef.current[0];
      if (!id) return;
      update((current) => {
        const index = current.elements.findIndex((element) => element.id === id);
        const next = index + direction;
        if (index < 0 || next < 0 || next >= current.elements.length) {
          return current;
        }
        const elements = [...current.elements];
        const [moved] = elements.splice(index, 1);
        elements.splice(next, 0, moved);
        return { ...current, elements };
      });
    },
    [update],
  );

  const alignSelected = useCallback(
    (
      mode:
        | 'left'
        | 'center'
        | 'right'
        | 'top'
        | 'middle'
        | 'bottom'
        | 'distribute-x'
        | 'distribute-y',
    ) => {
      const ids = new Set(selectedRef.current);
      if (ids.size < 2) return;
      update((current) => {
        const targets = current.elements.filter((element) => ids.has(element.id));
        const parentId = targets[0]?.parentId ?? null;
        if (targets.some((element) => (element.parentId ?? null) !== parentId)) {
          return current;
        }
        const left = Math.min(...targets.map((element) => element.x));
        const right = Math.max(...targets.map((element) => element.x + element.width));
        const top = Math.min(...targets.map((element) => element.y));
        const bottom = Math.max(...targets.map((element) => element.y + element.height));
        const center = (left + right) / 2;
        const middle = (top + bottom) / 2;
        const sortedX = [...targets].sort((a, b) => a.x - b.x);
        const sortedY = [...targets].sort((a, b) => a.y - b.y);
        const totalWidth = targets.reduce((sum, element) => sum + element.width, 0);
        const totalHeight = targets.reduce((sum, element) => sum + element.height, 0);

        const next = new Map<string, { x: number; y: number }>();
        if (mode === 'distribute-x') {
          const gap = (right - left - totalWidth) / Math.max(1, targets.length - 1);
          let cursor = left;
          for (const element of sortedX) {
            next.set(element.id, { x: cursor, y: element.y });
            cursor += element.width + gap;
          }
        } else if (mode === 'distribute-y') {
          const gap = (bottom - top - totalHeight) / Math.max(1, targets.length - 1);
          let cursor = top;
          for (const element of sortedY) {
            next.set(element.id, { x: element.x, y: cursor });
            cursor += element.height + gap;
          }
        } else {
          for (const element of targets) {
            next.set(element.id, {
              x:
                mode === 'left'
                  ? left
                  : mode === 'center'
                    ? center - element.width / 2
                    : mode === 'right'
                      ? right - element.width
                      : element.x,
              y:
                mode === 'top'
                  ? top
                  : mode === 'middle'
                    ? middle - element.height / 2
                    : mode === 'bottom'
                      ? bottom - element.height
                      : element.y,
            });
          }
        }
        return {
          ...current,
          elements: current.elements.map((element) => {
            const position = next.get(element.id);
            return position
              ? { ...element, x: Math.round(position.x), y: Math.round(position.y) }
              : element;
          }),
        };
      });
    },
    [update],
  );

  /* ---------------------------- 拖拽 / 缩放 ---------------------------- */

  const beginInteraction = useCallback(
    (onMove: (event: PointerEvent) => void, onUp: (event: PointerEvent) => void) => {
      stopInteractionRef.current?.();
      const move = (event: PointerEvent) => onMove(event);
      const up = (event: PointerEvent) => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        stopInteractionRef.current = null;
        onUp(event);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      stopInteractionRef.current = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
    },
    [],
  );

  const onElementPointerDown = useCallback(
    (event: ReactPointerEvent, element: UiElement) => {
      if (event.button !== 0) return;
      const additive = event.shiftKey || event.ctrlKey || event.metaKey;
      const current = selectedRef.current;
      const next = additive
        ? current.includes(element.id)
          ? current.filter((id) => id !== element.id)
          : [...current, element.id]
        : current.includes(element.id)
          ? current
          : [element.id];
      select(next);

      const elements = draftRef.current.elements;
      const elementById = new Map(elements.map((entry) => [entry.id, entry]));
      const origins = new Map<string, { x: number; y: number }>();
      for (const id of next) {
        const entry = elementById.get(id);
        if (!entry) continue;
        const parent = entry.parentId
          ? elementById.get(entry.parentId)
          : undefined;
        if (!parent || parent.layout === 'free') {
          origins.set(id, { x: entry.x, y: entry.y });
        }
      }
      const start = toDesign(event.clientX, event.clientY);
      let moved = false;
      setDraggedIds(next);

      beginInteraction(
        (moveEvent) => {
          const point = toDesign(moveEvent.clientX, moveEvent.clientY);
          const dx = point.x - start.x;
          const dy = point.y - start.y;
          if (Math.abs(dx) + Math.abs(dy) > 2) moved = true;
          if (origins.size) {
            update((currentDraft) => ({
              ...currentDraft,
              elements: currentDraft.elements.map((entry) => {
                const origin = origins.get(entry.id);
                if (!origin) return entry;
                return {
                  ...entry,
                  x: Math.round(origin.x + dx),
                  y: Math.round(origin.y + dy),
                };
              }),
            }));
          }
          const hit = document.elementFromPoint(
            moveEvent.clientX,
            moveEvent.clientY,
          ) as HTMLElement | null;
          const target = findFrameAncestor(
            hit,
            draftRef.current.elements,
            new Set(next),
          );
          dropTargetIdRef.current = target;
          setDropTargetId(target);
        },
        () => {
          const target = dropTargetIdRef.current;
          if (moved && target) {
            const dragged = new Set(next);
            const topLevel = next.filter((id) => {
              const entry = elementById.get(id);
              return entry ? !entry.parentId || !dragged.has(entry.parentId) : false;
            });
            update((currentDraft) => ({
              ...currentDraft,
              elements: currentDraft.elements.map((entry) =>
                topLevel.includes(entry.id)
                  ? {
                      ...entry,
                      parentId: target,
                      x: 24,
                      y: 24 + topLevel.indexOf(entry.id) * 16,
                    }
                  : entry,
              ),
            }));
          }
          setDraggedIds([]);
          dropTargetIdRef.current = null;
          setDropTargetId(null);
        },
      );
    },
    [beginInteraction, select, toDesign, update],
  );


  const onResizeStart = useCallback(
    (
      event: ReactPointerEvent,
      element: UiElement,
      handle: UiResizeHandle,
    ) => {
      const start = toDesign(event.clientX, event.clientY);
      const rect = {
        x: element.x,
        y: element.y,
        width: element.width,
        height: element.height,
      };
      select([element.id]);
      beginInteraction(
        (moveEvent) => {
          const point = toDesign(moveEvent.clientX, moveEvent.clientY);
          const dx = point.x - start.x;
          const dy = point.y - start.y;
          let { x, y, width, height } = rect;
          if (handle.includes('e')) width = rect.width + dx;
          if (handle.includes('s')) height = rect.height + dy;
          if (handle.includes('w')) {
            width = rect.width - dx;
            x = rect.x + dx;
          }
          if (handle.includes('n')) {
            height = rect.height - dy;
            y = rect.y + dy;
          }
          if (width < 16) {
            if (handle.includes('w')) x = rect.x + rect.width - 16;
            width = 16;
          }
          if (height < 12) {
            if (handle.includes('n')) y = rect.y + rect.height - 12;
            height = 12;
          }
          patchElement(element.id, {
            x: Math.round(x),
            y: Math.round(y),
            width: Math.round(width),
            height: Math.round(height),
          });
        },
        () => undefined,
      );
    },
    [beginInteraction, patchElement, select, toDesign],
  );

  /* ------------------------------ 快捷键 ------------------------------ */

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (
        target?.closest('input, textarea, select, [contenteditable="true"]')
      ) {
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'd') {
        event.preventDefault();
        duplicateSelected();
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        removeSelected();
        return;
      }
      if (event.key.startsWith('Arrow')) {
        if (!selectedRef.current.length) return;
        event.preventDefault();
        const step = event.shiftKey ? 10 : 1;
        const dx =
          event.key === 'ArrowLeft' ? -step : event.key === 'ArrowRight' ? step : 0;
        const dy =
          event.key === 'ArrowUp' ? -step : event.key === 'ArrowDown' ? step : 0;
        const ids = new Set(selectedRef.current);
        update((current) => ({
          ...current,
          elements: current.elements.map((element) =>
            ids.has(element.id)
              ? { ...element, x: element.x + dx, y: element.y + dy }
              : element,
          ),
        }));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, duplicateSelected, redo, removeSelected, undo, update]);

  /* ------------------------------ 保存 ------------------------------ */

  const save = useCallback(() => {
    onChange(node.id, {
      title: draft.title,
      device: draft.device,
      template: draft.template,
      accent: draft.accent,
      elements: draft.elements,
    });
    onClose();
  }, [draft, node.id, onChange, onClose]);

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose]);

  /* ------------------------------ 预设 ------------------------------ */

  const applyPreset = useCallback(
    (preset: UiPreset) => {
      const elements = normalizeUiElements(preset.elements);
      const { copies } = cloneElements(
        elements,
        elements.filter((element) => !element.parentId).map((element) => element.id),
      );
      update((current) => ({
        ...current,
        device: preset.device,
        elements: copies,
      }));
      select([]);
    },
    [select, update],
  );

  const savePreset = useCallback(() => {
    const name = presetName.trim() || draft.title.trim();
    if (!name || !draft.elements.length) return;
    const next: UiPreset[] = [
      ...presets,
      {
        id: `preset-${crypto.randomUUID()}`,
        name,
        device: draft.device,
        elements: draft.elements.map((element) => ({
          ...element,
          style: { ...element.style },
        })),
      },
    ].slice(-12);
    setPresets(next);
    savePresets(next);
    setPresetName('');
  }, [draft.device, draft.elements, draft.title, presetName, presets]);


  /** 元素缩放到当前舞台：切换设备后超出画面时一键适配。 */
  const fitToStage = useCallback(() => {
    update((current) => {
      const stageSize = UI_STAGE[current.device];
      const bounds = measureUiElements(current.elements);
      if (!bounds) return current;
      const margin = 16;
      const factor = Math.min(
        (stageSize.width - margin * 2) / Math.max(1, bounds.width),
        (stageSize.height - margin * 2) / Math.max(1, bounds.height),
        1,
      );
      const fits =
        factor >= 0.999 &&
        bounds.x >= margin &&
        bounds.y >= margin &&
        bounds.x + bounds.width <= stageSize.width - margin &&
        bounds.y + bounds.height <= stageSize.height - margin;
      if (fits) return current;
      return {
        ...current,
        elements: current.elements.map((element) => {
          const root = !element.parentId;
          return {
            ...element,
            x: Math.round(
              (root ? element.x - bounds.x : element.x) * factor +
                (root ? margin : 0),
            ),
            y: Math.round(
              (root ? element.y - bounds.y : element.y) * factor +
                (root ? margin : 0),
            ),
            width: Math.max(8, Math.round(element.width * factor)),
            height: Math.max(4, Math.round(element.height * factor)),
            style: {
              ...element.style,
              fontSize: Math.max(
                6,
                Math.round(element.style.fontSize * factor * 10) / 10,
              ),
              padding: Math.round(element.style.padding * factor),
              gap: Math.round(element.style.gap * factor),
              radius: Math.round(element.style.radius * factor),
            },
          };
        }),
      };
    });
  }, [update]);

  const tree = uiTreeOrder(draft.elements);
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const draggedSet = useMemo(() => new Set(draggedIds), [draggedIds]);

  return (
    <EditorShell
      title={t('UI 布局设计器')}
      icon={<LayoutDashboard size={15} />}
      typeClass="type-ui"
      ariaLabel={t('UI 布局设计器')}
      source={`${draft.device === 'mobile' ? t('手机界面') : t('桌面界面')} · ${
        UI_TEMPLATES.find((item) => item.id === draft.template)
          ? t(UI_TEMPLATES.find((item) => item.id === draft.template)!.label)
          : ''
      } · ${t('{count} 个元素', { count: draft.elements.length })}`}
      panelClassName="ui-editor"
      bodyClassName="ui-editor-workbench"
      onClose={close}
      onSave={save}
      saveLabel={t('保存')}
      closeTitle={t('关闭设计器')}
      active={active}
      dirty={dirty}
      footerHint={t(
        '拖拽移动 · 边角缩放 · Shift 多选 · 拖进容器可嵌套 · Ctrl/Cmd+Z 撤销',
      )}
    >
      {/* 左栏：图层 + 页面设置 */}
      <aside className="ui-side ui-side-left">
        <div className="ui-side-head">
          <strong>{t('图层')}</strong>
          <span>{draft.elements.length}</span>
        </div>
        <div className="ui-layer-list">
          {tree.length === 0 && (
            <p className="ui-empty-hint">
              {t('还没有元素。先在上方工具栏添加，或从模板生成。')}
            </p>
          )}
          {tree.map(({ element, depth }) => (
            <div
              key={element.id}
              className={`ui-layer-row ${
                selectedSet.has(element.id) ? 'active' : ''
              }`}
              style={{ paddingLeft: 8 + depth * 13 }}
              onClick={(event) => {
                if (event.shiftKey) {
                  select(
                    selectedRef.current.includes(element.id)
                      ? selectedRef.current.filter((id) => id !== element.id)
                      : [...selectedRef.current, element.id],
                  );
                } else {
                  select([element.id]);
                }
              }}
            >
              <span className="ui-layer-glyph">
                {UI_ELEMENT_KINDS.find((entry) => entry.kind === element.kind)
                  ?.glyph ?? '▭'}
              </span>
              <span className="ui-layer-name">{element.name}</span>
            </div>
          ))}
        </div>

        <div className="ui-side-section">
          <div className="ui-side-head">
            <strong>{t('页面')}</strong>
          </div>
          <Field label={t('界面名称')}>
            <input
              className="ui-text"
              value={draft.title}
              onChange={(event) => update({ title: event.target.value })}
            />
          </Field>
          <Field label={t('设备')}>
            <Segmented
              value={draft.device}
              options={[
                { value: 'desktop', label: t('桌面') },
                { value: 'mobile', label: t('手机') },
              ]}
              onChange={(device) => update({ device })}
            />
          </Field>
          <Field label={t('主色')}>
            <div className="swatches">
              {UI_ACCENTS.map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`swatch ${draft.accent === color ? 'active' : ''}`}
                  style={{ background: color }}
                  onClick={() => update({ accent: color })}
                  title={color}
                />
              ))}
            </div>
          </Field>
          <Field label={t('布局模板')}>
            <div className="ui-template-list compact">
              {UI_TEMPLATES.map((template) => (
                <button
                  key={template.id}
                  type="button"
                  className={`ui-template ${
                    draft.template === template.id ? 'active' : ''
                  }`}
                  onClick={() => {
                    if (
                      !window.confirm(
                        t('用模板替换当前元素？这一步可以用 Ctrl/Cmd+Z 撤销。'),
                      )
                    ) {
                      return;
                    }
                    replace({
                      ...draft,
                      template: template.id,
                      elements: templateElements(template.id, draft.device),
                    });
                    select([]);
                  }}
                >
                  <strong>{t(template.label)}</strong>
                  <small>{t(template.hint)}</small>
                </button>
              ))}
            </div>
          </Field>
          <div className="ui-preset">
            <input
              className="ui-text"
              value={presetName}
              placeholder={t('我的组件名称')}
              onChange={(event) => setPresetName(event.target.value)}
            />
            <button
              type="button"
              className="ghost-button"
              onClick={savePreset}
              disabled={!draft.elements.length}
              title={t('把当前元素保存为可复用组件')}
            >
              <Save size={13} />
              {t('存为组件')}
            </button>
          </div>
          {presets.length > 0 && (
            <div className="ui-preset-list">
              {presets.map((preset) => (
                <div key={preset.id} className="ui-preset-row">
                  <button
                    type="button"
                    className="ui-preset-apply"
                    onClick={() => applyPreset(preset)}
                    title={t('套用这个组件')}
                  >
                    {preset.name}
                  </button>
                  <button
                    type="button"
                    className="ui-mini"
                    onClick={() => {
                      const next = presets.filter((item) => item.id !== preset.id);
                      setPresets(next);
                      savePresets(next);
                    }}
                    title={t('删除组件')}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </aside>

      {/* 中间：工具栏 + 舞台 */}
      <main className="ui-stage-panel">
        <div className="ui-stage-toolbar">
          {UI_ELEMENT_KINDS.map((entry) => (
            <button
              key={entry.kind}
              type="button"
              className="ui-add-button"
              onClick={() => addElement(entry.kind)}
              title={t('添加{label}', { label: t(entry.label) })}
            >
              <span aria-hidden>{entry.glyph}</span>
              {t(entry.label)}
            </button>
          ))}
        </div>
        <div className="ui-stage-frame">
          <UiElementStage
            elements={draft.elements}
            device={draft.device}
            selectedIds={selectedSet}
            draggedIds={draggedSet}
            editable
            dropTargetId={dropTargetId}
            onElementPointerDown={onElementPointerDown}
            onResizeStart={onResizeStart}
            onStagePointerDown={() => select([])}
            viewportRef={viewportRef}
            view={view}
          />
        </div>
        <div className="ui-stage-foot">
          <span>
            {stage.width} × {stage.height} · {Math.round(view.scale * 100)}%
          </span>
          <span className="ui-stage-foot-actions">
            <button
              type="button"
              className="ghost-button small"
              onClick={fitToStage}
              title={t('把元素整体缩放到当前舞台内')}
            >
              <Maximize size={12} />
              {t('适配舞台')}
            </button>
            {selectedIds.length > 0
              ? t('已选 {count} 个元素', { count: selectedIds.length })
              : t('拖拽移动 · 边角缩放')}
          </span>
        </div>
      </main>

      {/* 右栏：属性 */}
      <aside className="ui-side ui-side-right">
        <div className="ui-side-head">
          <strong>{t('属性')}</strong>
          <span>
            <button
              type="button"
              className="ui-mini"
              onClick={undo}
              disabled={!canUndo}
              title={t('撤销')}
            >
              <Undo2 size={12} />
            </button>
            <button
              type="button"
              className="ui-mini"
              onClick={redo}
              disabled={!canRedo}
              title={t('重做')}
            >
              <Redo2 size={12} />
            </button>
          </span>
        </div>

        {selectedIds.length >= 2 && (
          <div className="ui-side-section">
            <div className="ui-side-head">
              <strong>{t('对齐 {count} 个元素', { count: selectedIds.length })}</strong>
            </div>
            <div className="ui-align-grid">
              <button type="button" onClick={() => alignSelected('left')} title={t('左对齐')}>
                <AlignStartVertical size={14} />
              </button>
              <button type="button" onClick={() => alignSelected('center')} title={t('水平居中')}>
                <AlignCenterVertical size={14} />
              </button>
              <button type="button" onClick={() => alignSelected('right')} title={t('右对齐')}>
                <AlignEndVertical size={14} />
              </button>
              <button type="button" onClick={() => alignSelected('top')} title={t('顶部对齐')}>
                <AlignStartHorizontal size={14} />
              </button>
              <button type="button" onClick={() => alignSelected('middle')} title={t('垂直居中')}>
                <AlignCenterHorizontal size={14} />
              </button>
              <button type="button" onClick={() => alignSelected('bottom')} title={t('底部对齐')}>
                <AlignEndHorizontal size={14} />
              </button>
              <button type="button" onClick={() => alignSelected('distribute-x')} title={t('水平等距')}>
                <AlignHorizontalSpaceBetween size={14} />
              </button>
              <button type="button" onClick={() => alignSelected('distribute-y')} title={t('垂直等距')}>
                <AlignVerticalSpaceBetween size={14} />
              </button>
            </div>
          </div>
        )}

        {!activeElement && (
          <p className="ui-empty-hint">
            {t('选中画布上的元素，或直接在舞台里拖动、缩放。')}
          </p>
        )}

        {activeElement && (
          <>
            <div className="ui-side-section">
              <div className="ui-side-head">
                <strong>{t('元素')}</strong>
                <span>
                  <button
                    type="button"
                    className="ui-mini"
                    onClick={duplicateSelected}
                    title={t('复制')}
                  >
                    <Copy size={12} />
                  </button>
                  <button
                    type="button"
                    className="ui-mini"
                    onClick={removeSelected}
                    title={t('删除')}
                  >
                    <Trash2 size={12} />
                  </button>
                </span>
              </div>
              <Field label={t('名称')}>
                <input
                  className="ui-text"
                  value={activeElement.name}
                  onChange={(event) =>
                    patchElement(activeElement.id, { name: event.target.value })
                  }
                />
              </Field>
              <Field label={t('文本')}>
                <input
                  className="ui-text"
                  value={activeElement.text}
                  placeholder={t('元素里显示的文字')}
                  onChange={(event) =>
                    patchElement(activeElement.id, { text: event.target.value })
                  }
                />
              </Field>
              <Field label={t('父级')}>
                <select
                  className="ui-select"
                  value={activeElement.parentId ?? ''}
                  onChange={(event) => {
                    const parentId = event.target.value || undefined;
                    if (
                      parentId &&
                      (parentId === activeElement.id ||
                        uiDescendantIds(draft.elements, activeElement.id).has(
                          parentId,
                        ))
                    ) {
                      return;
                    }
                    if (parentId) {
                      const parent = byId.get(parentId);
                      if (!parent || parent.kind !== 'frame') return;
                    }
                    patchElement(activeElement.id, { parentId });
                  }}
                >
                  <option value="">{t('舞台根层')}</option>
                  {draft.elements
                    .filter((element) => element.kind === 'frame')
                    .map((element) => (
                      <option key={element.id} value={element.id}>
                        {element.name}
                      </option>
                    ))}
                </select>
              </Field>
              <div className="ui-prop-row">
                <button
                  type="button"
                  className="ghost-button small"
                  onClick={() => reorderSelected(1)}
                  title={t('上移一层')}
                >
                  <ArrowUp size={12} />
                  {t('上移')}
                </button>
                <button
                  type="button"
                  className="ghost-button small"
                  onClick={() => reorderSelected(-1)}
                  title={t('下移一层')}
                >
                  <ArrowDown size={12} />
                  {t('下移')}
                </button>
              </div>
            </div>

            <div className="ui-side-section">
              <div className="ui-side-head">
                <strong>{t('布局')}</strong>
              </div>
              <Field label={t('子元素排列')}>
                <Segmented<UiLayoutMode>
                  value={activeElement.layout}
                  options={[
                    { value: 'free', label: t('自由') },
                    { value: 'row', label: t('横排') },
                    { value: 'column', label: t('竖排') },
                  ]}
                  onChange={(layout) =>
                    patchElement(activeElement.id, { layout })
                  }
                />
              </Field>
              <div className="ui-prop-grid">
                <Field label="X">
                  <NumberInput
                    value={activeElement.x}
                    min={-10000}
                    onChange={(x) => patchElement(activeElement.id, { x })}
                  />
                </Field>
                <Field label="Y">
                  <NumberInput
                    value={activeElement.y}
                    min={-10000}
                    onChange={(y) => patchElement(activeElement.id, { y })}
                  />
                </Field>
                <Field label={t('宽')}>
                  <NumberInput
                    value={activeElement.width}
                    min={16}
                    onChange={(width) =>
                      patchElement(activeElement.id, { width })
                    }
                  />
                </Field>
                <Field label={t('高')}>
                  <NumberInput
                    value={activeElement.height}
                    min={12}
                    onChange={(height) =>
                      patchElement(activeElement.id, { height })
                    }
                  />
                </Field>
                <Field label={t('内边距')}>
                  <NumberInput
                    value={activeElement.style.padding}
                    onChange={(padding) =>
                      patchStyle([activeElement.id], { padding })
                    }
                  />
                </Field>
                <Field label={t('间距')}>
                  <NumberInput
                    value={activeElement.style.gap}
                    onChange={(gap) =>
                      patchStyle([activeElement.id], { gap })
                    }
                  />
                </Field>
              </div>
            </div>

            <div className="ui-side-section">
              <div className="ui-side-head">
                <strong>{t('外观')}</strong>
              </div>
              <Field label={t('背景色')}>
                <ColorInput
                  value={activeElement.style.background}
                  onChange={(background) =>
                    patchStyle(selectedIds, { background })
                  }
                />
              </Field>
              <Field label={t('文字颜色')}>
                <ColorInput
                  value={activeElement.style.color}
                  onChange={(color) => patchStyle(selectedIds, { color })}
                />
              </Field>
              <Field label={t('边框颜色')}>
                <ColorInput
                  value={activeElement.style.borderColor}
                  onChange={(borderColor) =>
                    patchStyle(selectedIds, { borderColor })
                  }
                />
              </Field>
              <div className="ui-prop-grid">
                <Field label={t('边框')}>
                  <NumberInput
                    value={activeElement.style.borderWidth}
                    max={12}
                    onChange={(borderWidth) =>
                      patchStyle(selectedIds, { borderWidth })
                    }
                  />
                </Field>
                <Field label={t('圆角')}>
                  <NumberInput
                    value={activeElement.style.radius}
                    max={80}
                    onChange={(radius) =>
                      patchStyle(selectedIds, { radius })
                    }
                  />
                </Field>
              </div>
              <Field label={t('不透明度')}>
                <input
                  type="range"
                  min={0.05}
                  max={1}
                  step={0.05}
                  value={activeElement.style.opacity}
                  onChange={(event) =>
                    patchStyle(selectedIds, {
                      opacity: Number(event.target.value),
                    })
                  }
                />
              </Field>
            </div>

            <div className="ui-side-section">
              <div className="ui-side-head">
                <strong>{t('文字')}</strong>
              </div>
              <div className="ui-prop-grid">
                <Field label={t('字号')}>
                  <NumberInput
                    value={activeElement.style.fontSize}
                    min={6}
                    max={96}
                    onChange={(fontSize) =>
                      patchStyle(selectedIds, { fontSize })
                    }
                  />
                </Field>
                <Field label={t('字重')}>
                  <select
                    className="ui-select"
                    value={activeElement.style.fontWeight}
                    onChange={(event) =>
                      patchStyle(selectedIds, {
                        fontWeight: Number(event.target.value),
                      })
                    }
                  >
                    {[400, 500, 600, 700].map((weight) => (
                      <option key={weight} value={weight}>
                        {weight}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label={t('对齐')}>
                <Segmented<'left' | 'center' | 'right'>
                  value={activeElement.style.align}
                  options={[
                    { value: 'left', label: t('左') },
                    { value: 'center', label: t('中') },
                    { value: 'right', label: t('右') },
                  ]}
                  onChange={(align) => patchStyle(selectedIds, { align })}
                />
              </Field>
            </div>
          </>
        )}

        <div className="ui-side-section ui-side-foot">
          <button
            type="button"
            className="ghost-button"
            onClick={() => {
              if (!window.confirm(t('恢复到最后保存的版本？')) ) return;
              replace({
                ...initial,
                elements: initial.elements.map((element) => ({
                  ...element,
                  style: { ...element.style },
                })),
              });
              select([]);
            }}
            disabled={!dirty}
          >
            <RotateCcw size={13} />
            {t('重置修改')}
          </button>
          <p className="ui-shortcuts">
            {t(
              'Delete 删除 · Ctrl/Cmd+D 复制 · 方向键微调（Shift 10px）',
            )}
          </p>
        </div>
      </aside>
    </EditorShell>
  );
}

/** 从命中的 DOM 往上找最近的容器元素，跳过正在拖动的那一批。 */
function findFrameAncestor(
  hit: HTMLElement | null,
  elements: UiElement[],
  dragged: Set<string>,
): string | null {
  const byId = new Map(elements.map((element) => [element.id, element]));
  let node = hit?.closest('[data-ui-id]') as HTMLElement | null;
  let id = node?.dataset.uiId;
  let guard = 0;
  const draggedParents = new Set(
    [...dragged]
      .map((draggedId) => byId.get(draggedId)?.parentId)
      .filter((parentId): parentId is string => Boolean(parentId)),
  );
  // 不能把元素拖进自己的后代，否则父子关系会成环、整棵子树从画布上消失。
  const forbidden = new Set(dragged);
  for (const draggedId of dragged) {
    for (const child of uiDescendantIds(elements, draggedId)) {
      forbidden.add(child);
    }
  }
  while (id && guard < 64) {
    if (!forbidden.has(id)) {
      const element = byId.get(id);
      if (element?.kind === 'frame') {
        if (
          dragged.size === 1 &&
          draggedParents.has(element.id) &&
          !dragged.has(element.id)
        ) {
          // 指针还在原来的父级里，不算“拖进新容器”。
          return null;
        }
        return element.id;
      }
    }
    id = byId.get(id)?.parentId;
    guard += 1;
  }
  return null;
}

