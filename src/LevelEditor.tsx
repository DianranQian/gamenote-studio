import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  Download,
  Eraser,
  FolderOpen,
  Grid3x3,
  PaintBucket,
  Redo2,
  Trash2,
  Upload,
  Undo2,
} from 'lucide-react';
import type { AppNode, Level2DData } from './types';
import { AiDraftPanel } from './AiDraftPanel';
import { EditorShell } from './EditorShell';
import type { AiConfig } from './lib/ai';
import { useI18n } from './lib/i18n';
import {
  charForRole,
  floodFillRows,
  LEVEL_ROLE_META,
  normalizeLevel,
  resizeRows,
  roleColor,
  roleForChar,
} from './lib/level';

type LevelEditorProps = {
  node: AppNode;
  aiConfig: AiConfig;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  active?: boolean;
};

type Tool = 'brush' | 'eraser' | 'fill';

type Snapshot = {
  rows: string[];
  legend: Record<string, string>;
};

type Cell = { x: number; y: number };

const MAX_HISTORY = 60;

function clampSize(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

export function LevelEditor({
  node,
  aiConfig,
  onChange,
  onClose,
  active = true,
}: LevelEditorProps) {
  const { t } = useI18n();
  const data = node.data as Level2DData;
  const ref = data.ref;

  const initial = useMemo(
    () => normalizeLevel(data.rows, data.legend),
    // 只在打开某个节点时初始化一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [node.id],
  );
  const initialKey = useMemo(
    () =>
      JSON.stringify({
        label: data.label,
        rows: initial.rows,
        legend: initial.legend,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [node.id],
  );

  const [rows, setRows] = useState(initial.rows);
  const [legend, setLegend] = useState(initial.legend);
  const [label, setLabel] = useState(data.label || t('2D 关卡'));
  const [tool, setTool] = useState<Tool>('brush');
  const [role, setRole] = useState('canvas');
  const [paintChar, setPaintChar] = useState('.');
  const [hover, setHover] = useState<Cell | null>(null);
  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [aiOpen, setAiOpen] = useState(false);

  const gridRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const paintingRef = useRef(false);
  const width = rows[0]?.length ?? 0;
  const height = rows.length;

  const [widthDraft, setWidthDraft] = useState(String(width));
  const [heightDraft, setHeightDraft] = useState(String(height));
  useEffect(() => setWidthDraft(String(width)), [width]);
  useEffect(() => setHeightDraft(String(height)), [height]);

  const dirty = useMemo(
    () => JSON.stringify({ label, rows, legend }) !== initialKey,
    [label, rows, legend, initialKey],
  );

  const draftNode = useMemo(
    () =>
      ({
        ...node,
        data: { ...node.data, label, rows, legend },
      }) as AppNode,
    [label, legend, node, rows],
  );

  const pushHistory = useCallback(() => {
    setPast((current) => [
      ...current.slice(-(MAX_HISTORY - 1)),
      { rows, legend },
    ]);
    setFuture([]);
  }, [rows, legend]);

  const undo = useCallback(() => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setPast(past.slice(0, -1));
    setFuture([...future, { rows, legend }]);
    setRows(previous.rows);
    setLegend(previous.legend);
  }, [past, future, rows, legend]);

  const redo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[future.length - 1];
    setFuture(future.slice(0, -1));
    setPast([...past, { rows, legend }]);
    setRows(next.rows);
    setLegend(next.legend);
  }, [past, future, rows, legend]);

  const chooseRole = useCallback(
    (nextRole: string) => {
      const char = charForRole(nextRole, legend);
      setRole(nextRole);
      setPaintChar(char);
      setLegend((current) =>
        current[char] === nextRole
          ? current
          : { ...current, [char]: nextRole },
      );
      setTool('brush');
    },
    [legend],
  );

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose, t]);

  const save = useCallback(() => {
    onChange(node.id, {
      label: label.trim() || t('2D 关卡'),
      rows,
      legend,
    });
    onClose();
  }, [legend, label, node.id, onChange, onClose, rows, t]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (typing) return;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      }
      if (event.key.toLowerCase() === 'b') setTool('brush');
      if (event.key.toLowerCase() === 'e') setTool('eraser');
      if (event.key.toLowerCase() === 'g') setTool('fill');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, redo, undo]);

  const cellFromEvent = (event: React.PointerEvent): Cell | null => {
    const grid = gridRef.current;
    if (!grid) return null;
    const rect = grid.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    const x = Math.floor(((event.clientX - rect.left) / rect.width) * width);
    const y = Math.floor(((event.clientY - rect.top) / rect.height) * height);
    if (x < 0 || y < 0 || x >= width || y >= height) return null;
    return { x, y };
  };

  const onPointerDown = (event: React.PointerEvent) => {
    const cell = cellFromEvent(event);
    if (!cell) return;
    event.preventDefault();

    if (event.altKey) {
      const char = rows[cell.y]?.[cell.x] ?? ' ';
      const picked = roleForChar(char, legend);
      if (picked) {
        setRole(picked);
        setPaintChar(char);
        setTool('brush');
      }
      return;
    }

    gridRef.current?.setPointerCapture(event.pointerId);
    pushHistory();

    if (tool === 'fill') {
      setRows((current) => floodFillRows(current, cell.x, cell.y, paintChar));
      return;
    }

    paintingRef.current = true;
    const char = tool === 'eraser' ? ' ' : paintChar;
    setRows((current) =>
      current.map((row, y) =>
        y === cell.y ? `${row.slice(0, cell.x)}${char}${row.slice(cell.x + 1)}` : row,
      ),
    );
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const cell = cellFromEvent(event);
    setHover(cell);
    if (!paintingRef.current || !cell || tool === 'fill') return;
    const char = tool === 'eraser' ? ' ' : paintChar;
    setRows((current) => {
      if (current[cell.y]?.[cell.x] === char) return current;
      return current.map((row, y) =>
        y === cell.y ? `${row.slice(0, cell.x)}${char}${row.slice(cell.x + 1)}` : row,
      );
    });
  };

  const endStroke = (event: React.PointerEvent) => {
    paintingRef.current = false;
    gridRef.current?.releasePointerCapture?.(event.pointerId);
  };

  const applySize = () => {
    const nextWidth = clampSize(Number(widthDraft), 4, 80);
    const nextHeight = clampSize(Number(heightDraft), 4, 60);
    if (nextWidth === width && nextHeight === height) return;
    pushHistory();
    setRows((current) => resizeRows(current, nextWidth, nextHeight, ' '));
  };

  const clearMap = () => {
    if (!window.confirm(t('清空整张地图？'))) return;
    pushHistory();
    setRows((current) => current.map((row) => ' '.repeat(row.length)));
  };

  /** 导入 .glevel.json：和项目里的关卡文件同一种格式，导出后能原样读回来。 */
  const importLevel = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as {
        name?: unknown;
        rows?: unknown;
        legend?: unknown;
      };
      const rawRows = Array.isArray(parsed.rows)
        ? parsed.rows.filter((row): row is string => typeof row === 'string')
        : [];
      if (!rawRows.length) throw new Error(t('关卡文件里没有 rows 数组'));
      if (dirty && !window.confirm(t('导入会替换当前关卡，继续吗？'))) return;
      const rawLegend: Record<string, string> = {};
      if (parsed.legend && typeof parsed.legend === 'object') {
        for (const [key, value] of Object.entries(parsed.legend)) {
          if (typeof value === 'string') rawLegend[key] = value;
        }
      }
      pushHistory();
      const next = normalizeLevel(rawRows, rawLegend);
      setRows(next.rows);
      setLegend(next.legend);
      setWidthDraft(String(next.rows[0]?.length ?? 0));
      setHeightDraft(String(next.rows.length));
      if (typeof parsed.name === 'string' && parsed.name.trim()) {
        setLabel(parsed.name.trim());
      }
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : t('关卡文件读取失败'),
      );
    }
  };

  const exportLevel = () => {
    const payload = {
      name: label.trim() || t('2D 关卡'),
      width,
      height,
      legend,
      rows,
    };
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${(label || 'level').replace(/[\\/:*?"<>|]+/g, '-')}.glevel.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const tools: { id: Tool; label: string; icon: typeof Brush; key: string }[] = [
    { id: 'brush', label: t('画笔'), icon: Brush, key: 'B' },
    { id: 'eraser', label: t('橡皮'), icon: Eraser, key: 'E' },
    { id: 'fill', label: t('填充'), icon: PaintBucket, key: 'G' },
  ];

  return (
    <EditorShell
      title={t('2D 关卡编辑器')}
      icon={<Grid3x3 size={15} />}
      typeClass="type-level"
      ariaLabel={t('2D 关卡编辑器')}
      source={
        ref?.path ? (
          <>
            <FolderOpen size={10} />
            {ref.path}
          </>
        ) : undefined
      }
      sourceTitle={ref?.path}
      onClose={close}
      onSave={save}
      saveLabel={t('保存关卡')}
      footerHint={t('空格子会被渲染器忽略 · 保存后写回节点数据')}
      dirty={dirty}
      active={active}
      bodyClassName="level-editor-body"
      onOpenAi={() => setAiOpen((value) => !value)}
      ai={
        aiOpen ? (
          <AiDraftPanel
            node={draftNode}
            config={aiConfig}
            onClose={() => setAiOpen(false)}
            onApply={(proposal) => {
              if (proposal.format !== 'json' || !proposal.data) return;
              const proposedRows = Array.isArray(proposal.data.rows)
                ? proposal.data.rows.filter(
                    (row): row is string => typeof row === 'string',
                  )
                : [];
              if (!proposedRows.length) return;
              const proposedLegend =
                proposal.data.legend &&
                typeof proposal.data.legend === 'object' &&
                !Array.isArray(proposal.data.legend)
                  ? (proposal.data.legend as Record<string, string>)
                  : legend;
              pushHistory();
              const next = normalizeLevel(proposedRows, proposedLegend);
              setRows(next.rows);
              setLegend(next.legend);
              if (
                typeof proposal.data.label === 'string' &&
                proposal.data.label.trim()
              ) {
                setLabel(proposal.data.label.trim());
              }
            }}
          />
        ) : undefined
      }
    >
          <aside className="level-editor-side">
            <label className="level-name">
              <span>{t('关卡名称')}</span>
              <input
                value={label}
                onChange={(event) => setLabel(event.target.value)}
                placeholder={t('2D 关卡')}
              />
            </label>

            <div className="level-tool-row">
              {tools.map((entry) => {
                const Icon = entry.icon;
                return (
                  <button
                    key={entry.id}
                    className={`level-tool ${tool === entry.id ? 'active' : ''}`}
                    onClick={() => setTool(entry.id)}
                    title={`${entry.label} (${entry.key})`}
                  >
                    <Icon size={14} />
                    {entry.label}
                  </button>
                );
              })}
            </div>

            <div className="level-tool-row level-history-row">
              <button
                className="level-tool"
                onClick={undo}
                disabled={past.length === 0}
                title={t('撤销')}
              >
                <Undo2 size={14} />
              </button>
              <button
                className="level-tool"
                onClick={redo}
                disabled={future.length === 0}
                title={t('重做')}
              >
                <Redo2 size={14} />
              </button>
              <button
                className="level-tool"
                onClick={clearMap}
                title={t('清空整张地图')}
              >
                <Trash2 size={14} />
                {t('清空')}
              </button>
              <button
                className="level-tool"
                onClick={() => fileRef.current?.click()}
                title={t('导入 .glevel.json')}
              >
                <Upload size={14} />
                {t('导入')}
              </button>
              <button
                className="level-tool"
                onClick={exportLevel}
                title={t('导出 .glevel.json')}
              >
                <Download size={14} />
                {t('导出')}
              </button>
            </div>

            <div className="level-palette">
              <span className="level-side-title">{t('调色板')}</span>
              {LEVEL_ROLE_META.map((item) => {
                const active = role === item.role;
                return (
                  <button
                    key={item.role}
                    className={`level-palette-item ${active ? 'active' : ''}`}
                    onClick={() => chooseRole(item.role)}
                  >
                    <span
                      className="level-swatch"
                      style={{ background: item.color }}
                    />
                    <span className="level-palette-label">{t(item.label)}</span>
                    <code>{charForRole(item.role, legend)}</code>
                  </button>
                );
              })}
            </div>

            <div className="level-size">
              <span className="level-side-title">{t('地图尺寸')}</span>
              <label>
                <span>{t('宽')}</span>
                <input
                  type="number"
                  min={4}
                  max={80}
                  value={widthDraft}
                  onChange={(event) => setWidthDraft(event.target.value)}
                  onBlur={applySize}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                  }}
                />
              </label>
              <label>
                <span>{t('高')}</span>
                <input
                  type="number"
                  min={4}
                  max={60}
                  value={heightDraft}
                  onChange={(event) => setHeightDraft(event.target.value)}
                  onBlur={applySize}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') event.currentTarget.blur();
                  }}
                />
              </label>
              <small>{t('{width} × {height} 格', { width, height })}</small>
            </div>

            <p className="level-hint">
              {t('拖动涂格子 · Alt 点击吸取角色 · 双击节点重新打开')}
            </p>
          </aside>

          <main className="level-editor-main">
            <div className="level-grid-meta">
              <span>
                {hover
                  ? t('坐标 {x}, {y}', {
                      x: hover.x + 1,
                      y: hover.y + 1,
                    })
                  : t('把鼠标移到格子上查看坐标')}
              </span>
              <span>
                {t('{width} × {height}', { width, height })}
              </span>
            </div>
            <div className="level-grid-wrap">
              <div
                ref={gridRef}
                className={`level-grid tool-${tool}`}
                style={{
                  gridTemplateColumns: `repeat(${width}, 1fr)`,
                  aspectRatio: `${width} / ${height}`,
                }}
                onPointerDown={onPointerDown}
                onPointerMove={onPointerMove}
                onPointerUp={endStroke}
                onPointerCancel={endStroke}
                onPointerLeave={() => {
                  paintingRef.current = false;
                  setHover(null);
                }}
              >
                {rows.map((row, y) =>
                  [...row].map((char, x) => {
                    const cellRole = roleForChar(char, legend);
                    return (
                      <div
                        key={`${x}-${y}`}
                        className={`level-cell ${
                          cellRole ? `role-${cellRole}` : 'is-empty'
                        } ${
                          hover?.x === x && hover?.y === y ? 'is-hover' : ''
                        }`}
                        style={
                          cellRole
                            ? { background: roleColor(cellRole) }
                            : undefined
                        }
                      />
                    );
                  }),
                )}
              </div>
            </div>
          </main>
          <input
            ref={fileRef}
            type="file"
            accept=".json,.glevel.json,application/json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void importLevel(file);
            }}
          />
    </EditorShell>
  );
}
