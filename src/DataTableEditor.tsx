import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileSpreadsheet,
  Plus,
  Redo2,
  Table2,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import Papa from 'papaparse';
import type { AppNode, DataTableData } from './types';
import { EditorShell } from './EditorShell';
import { useEditorDraft } from './lib/editor-draft';
import { translate as t } from './lib/i18n';

type DataTableEditorProps = {
  node: AppNode;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  active?: boolean;
  ai?: ReactNode;
  onOpenAi?: () => void;
};

type TableError = { message: string; column?: number };

const TEXT_ENTRY = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function normalizeTable(data: DataTableData): DataTableData {
  const columns = data.columns?.length
    ? data.columns
    : [t('第 {n} 列', { n: 1 })];
  const rows = (data.rows ?? []).map((row) =>
    columns.map((_column, index) => row[index] ?? ''),
  );
  return {
    ...data,
    title: typeof data.title === 'string' ? data.title : '',
    columns,
    rows,
  };
}

function validateTable(
  columns: string[],
  rows: string[][],
): TableError[] {
  const errors: TableError[] = [];
  const seen = new Map<string, number>();
  columns.forEach((column, index) => {
    const name = column.trim();
    if (!name) {
      errors.push({
        message: t('第 {n} 列的列名不能为空', { n: index + 1 }),
        column: index,
      });
      return;
    }
    const first = seen.get(name);
    if (first !== undefined) {
      errors.push({
        message: t('列名「{name}」重复（第 {a} 列和第 {b} 列）', {
          name,
          a: first + 1,
          b: index + 1,
        }),
        column: index,
      });
      return;
    }
    seen.set(name, index);
  });
  rows.forEach((row, index) => {
    if (row.length !== columns.length) {
      errors.push({
        message: t('第 {n} 行的列数不一致', { n: index + 1 }),
      });
    }
  });
  return errors;
}

/**
 * 数据表专用编辑器：表格本身就是编辑区。
 *
 * 键盘约定：
 * - Enter 到下一行同列；最后一行时新增一行。
 * - Tab / Shift + Tab 在单元格间移动；最后一格继续新增一行。
 */
export function DataTableEditor({
  node,
  onChange,
  onClose,
  active = true,
  ai,
  onOpenAi,
}: DataTableEditorProps) {
  const initial = useMemo(
    () =>
      normalizeTable(
        JSON.parse(JSON.stringify(node.data)) as DataTableData,
      ),
    // 只在这个节点打开时初始化一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [node.id],
  );
  const { draft, dirty, canUndo, canRedo, update, undo, redo } =
    useEditorDraft(initial);
  const [errors, setErrors] = useState<TableError[]>([]);
  const gridRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const columns = draft.columns;
  const rows = draft.rows;

  const change = useCallback(
    (patch: Partial<DataTableData>) => {
      setErrors([]);
      update(patch);
    },
    [update],
  );

  const focusColumn = useCallback((index: number) => {
    window.setTimeout(() => {
      gridRef.current
        ?.querySelector<HTMLInputElement>(
          `[data-col-header="${index}"]`,
        )
        ?.focus();
    }, 0);
  }, []);

  const focusCell = useCallback((row: number, column: number) => {
    window.setTimeout(() => {
      const input = gridRef.current?.querySelector<HTMLInputElement>(
        `[data-cell="${row}-${column}"]`,
      );
      input?.focus();
      input?.select();
    }, 0);
  }, []);

  const addRow = useCallback(() => {
    change({ rows: [...rows, columns.map(() => '')] });
  }, [change, columns, rows]);

  const addColumn = useCallback(() => {
    change({
      columns: [...columns, t('第 {n} 列', { n: columns.length + 1 })],
      rows: rows.map((row) => [...row, '']),
    });
  }, [change, columns, rows]);

  const removeColumn = useCallback(
    (index: number) => {
      if (columns.length <= 1) return;
      change({
        columns: columns.filter((_column, i) => i !== index),
        rows: rows.map((row) => row.filter((_cell, i) => i !== index)),
      });
    },
    [change, columns, rows],
  );

  const removeRow = useCallback(
    (index: number) => {
      change({ rows: rows.filter((_row, i) => i !== index) });
    },
    [change, rows],
  );

  const moveRow = useCallback(
    (index: number, delta: number) => {
      const target = index + delta;
      if (target < 0 || target >= rows.length) return;
      const next = [...rows];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      change({ rows: next });
    },
    [change, rows],
  );

  const setCell = useCallback(
    (rowIndex: number, columnIndex: number, value: string) => {
      change({
        rows: rows.map((row, r) =>
          r === rowIndex
            ? row.map((cell, c) => (c === columnIndex ? value : cell))
            : row,
        ),
      });
    },
    [change, rows],
  );

  const importTable = useCallback(
    async (file: File) => {
      const text = await file.text();
      const parsed = Papa.parse<string[]>(text, {
        skipEmptyLines: 'greedy',
      });
      if (parsed.errors.length) {
        const first = parsed.errors[0];
        setErrors([
          {
            message: t('第 {row} 行解析失败：{reason}', {
              row: (first.row ?? 0) + 1,
              reason: first.message,
            }),
          },
        ]);
      }
      const grid = parsed.data.map((row) =>
        row.map((cell) => String(cell ?? '').trim()),
      );
      if (!grid.length) {
        setErrors([{ message: t('文件里没有可用数据') }]);
        return;
      }
      const [header, ...body] = grid;
      const width = Math.max(
        1,
        header.length,
        ...body.map((row) => row.length),
      );
      const nextColumns = Array.from({ length: width }, (_entry, index) =>
        header[index]?.trim() || t('第 {n} 列', { n: index + 1 }),
      );
      const nextRows = body.map((row) =>
        nextColumns.map((_column, index) => row[index] ?? ''),
      );
      change({ columns: nextColumns, rows: nextRows });
    },
    [change],
  );

  const exportTable = useCallback(
    (delimiter: ',' | '\t') => {
      const content = Papa.unparse(
        { fields: columns, data: rows },
        { delimiter, newline: '\n' },
      );
      const safe = (draft.title || t('数据表'))
        .replace(/[\\/:*?"<>|]+/g, '-')
        .trim();
      const extension = delimiter === '\t' ? 'tsv' : 'csv';
      const blob = new Blob([content], {
        type: delimiter === '\t' ? 'text/tab-separated-values' : 'text/csv',
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safe || 'table'}.${extension}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    [columns, draft.title, rows],
  );

  const onCellKeyDown = useCallback(
    (
      event: ReactKeyboardEvent<HTMLInputElement>,
      rowIndex: number,
      columnIndex: number,
    ) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        if (rowIndex === rows.length - 1) addRow();
        focusCell(rowIndex + 1, columnIndex);
        return;
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        if (event.shiftKey) {
          if (columnIndex > 0) {
            focusCell(rowIndex, columnIndex - 1);
          } else if (rowIndex > 0) {
            focusCell(rowIndex - 1, columns.length - 1);
          }
          return;
        }
        if (columnIndex < columns.length - 1) {
          focusCell(rowIndex, columnIndex + 1);
        } else if (rowIndex < rows.length - 1) {
          focusCell(rowIndex + 1, 0);
        } else {
          addRow();
          focusCell(rowIndex + 1, 0);
        }
      }
    },
    [addRow, columns.length, focusCell, rows.length],
  );

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose]);

  const save = useCallback(() => {
    const next = normalizeTable(draft);
    const nextErrors = validateTable(next.columns, next.rows);
    if (nextErrors.length) {
      setErrors(nextErrors);
      const first = nextErrors.find((error) => error.column !== undefined);
      if (first?.column !== undefined) focusColumn(first.column);
      return;
    }
    onChange(node.id, next as unknown as Record<string, unknown>);
    onClose();
  }, [draft, focusColumn, node.id, onChange, onClose]);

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

  return (
    <EditorShell
      title={t('数据表编辑器')}
      icon={<Table2 size={15} />}
      typeClass="type-game"
      ariaLabel={t('数据表编辑器')}
      source={t('{columns} 列 × {rows} 行 · 表格单元格直接编辑', {
        columns: columns.length,
        rows: rows.length,
      })}
      panelClassName="text-editor"
      className="data-table-editor"
      bodyClassName="data-table-editor-body"
      onClose={close}
      onSave={save}
      saveLabel={t('保存')}
      footerHint={t(
        'Tab 换列 · Shift + Tab 返回 · Enter 换行并自动新增 · Ctrl/Cmd + Enter 保存',
      )}
      dirty={dirty}
      active={active}
      ai={ai}
      onOpenAi={onOpenAi}
    >
      <div className="data-table-toolbar">
        <label className="data-table-title">
          <span>{t('标题')}</span>
          <input
            value={draft.title}
            placeholder={t('数据表标题')}
            onChange={(event) => change({ title: event.target.value })}
          />
        </label>
        <div className="data-table-toolbar-actions">
          <button
            type="button"
            className="data-table-tool"
            onClick={undo}
            disabled={!canUndo}
            title={t('撤销')}
          >
            <Undo2 size={13} />
          </button>
          <button
            type="button"
            className="data-table-tool"
            onClick={redo}
            disabled={!canRedo}
            title={t('重做')}
          >
            <Redo2 size={13} />
          </button>
          <span className="data-table-divider" />
          <button type="button" className="data-table-add" onClick={addRow}>
            <Plus size={13} /> {t('添加一行')}
          </button>
          <button type="button" className="data-table-add" onClick={addColumn}>
            <Plus size={13} /> {t('添加一列')}
          </button>
          <span className="data-table-divider" />
          <button
            type="button"
            className="data-table-tool"
            onClick={() => importRef.current?.click()}
            title={t('从 CSV / TSV 导入，首行作为列名')}
          >
            <Upload size={13} />
          </button>
          <button
            type="button"
            className="data-table-tool"
            onClick={() => exportTable(',')}
            title={t('导出 CSV')}
          >
            <Download size={13} />
          </button>
          <button
            type="button"
            className="data-table-tool"
            onClick={() => exportTable('\t')}
            title={t('导出 TSV')}
          >
            <FileSpreadsheet size={13} />
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void importTable(file);
            }}
          />
        </div>
      </div>

      {errors.length > 0 && (
        <div className="structured-errors" role="alert">
          <strong>
            {t('保存前还有 {count} 个问题', { count: errors.length })}
          </strong>
          <ul>
            {errors.map((error, index) => (
              <li key={`${error.message}-${index}`}>
                <button
                  type="button"
                  onClick={() => {
                    if (error.column !== undefined) focusColumn(error.column);
                  }}
                >
                  {error.message}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="data-table-scroll" ref={gridRef}>
        <table className="data-table-grid">
          <thead>
            <tr>
              <th className="data-table-corner">#</th>
              {columns.map((column, columnIndex) => (
                <th className="data-table-column" key={columnIndex}>
                  <div className="data-table-column-inner">
                    <input
                      data-col-header={columnIndex}
                      value={column}
                      placeholder={t('第 {n} 列', { n: columnIndex + 1 })}
                      onChange={(event) => {
                        const next = [...columns];
                        next[columnIndex] = event.target.value;
                        change({ columns: next });
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') {
                          event.preventDefault();
                          focusCell(0, columnIndex);
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="data-table-remove"
                      disabled={columns.length <= 1}
                      onClick={() => removeColumn(columnIndex)}
                      title={t('删除这一列')}
                    >
                      <Trash2 size={11} />
                    </button>
                  </div>
                </th>
              ))}
              <th className="data-table-add-column">
                <button
                  type="button"
                  onClick={addColumn}
                  title={t('添加一列')}
                >
                  <Plus size={12} />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                <th className="data-table-row-head">
                  <span>{rowIndex + 1}</span>
                  <div className="data-table-row-actions">
                    <button
                      type="button"
                      disabled={rowIndex === 0}
                      onClick={() => moveRow(rowIndex, -1)}
                      title={t('上移这一行')}
                    >
                      <ArrowUp size={10} />
                    </button>
                    <button
                      type="button"
                      disabled={rowIndex === rows.length - 1}
                      onClick={() => moveRow(rowIndex, 1)}
                      title={t('下移这一行')}
                    >
                      <ArrowDown size={10} />
                    </button>
                    <button
                      type="button"
                      className="danger"
                      onClick={() => removeRow(rowIndex)}
                      title={t('删除这一行')}
                    >
                      <Trash2 size={10} />
                    </button>
                  </div>
                </th>
                {columns.map((_column, columnIndex) => (
                  <td key={columnIndex}>
                    <input
                      data-cell={`${rowIndex}-${columnIndex}`}
                      value={row[columnIndex] ?? ''}
                      onChange={(event) =>
                        setCell(rowIndex, columnIndex, event.target.value)
                      }
                      onKeyDown={(event) =>
                        onCellKeyDown(event, rowIndex, columnIndex)
                      }
                    />
                  </td>
                ))}
                <td className="data-table-row-tail" />
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="structured-empty">{t('还没有数据行')}</p>
        )}
      </div>
    </EditorShell>
  );
}
