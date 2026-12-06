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
  ArrowUpDown,
  Braces,
  ChevronDown,
  Copy,
  Download,
  FileSpreadsheet,
  Filter,
  Plus,
  Redo2,
  Search,
  SlidersHorizontal,
  Table2,
  Trash2,
  Undo2,
  Upload,
  X,
} from 'lucide-react';
import Papa from 'papaparse';
import { evaluate } from 'mathjs';
import type {
  AppNode,
  DataColumnMeta,
  DataColumnType,
  DataTableData,
} from './types';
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

type TableError = { message: string; column?: number; row?: number };
type FilterOp = 'contains' | 'equals' | 'gt' | 'lt';
type TableFilter = { column: number; op: FilterOp; value: string };

const TEXT_ENTRY = new Set(['INPUT', 'TEXTAREA', 'SELECT']);
const ROW_HEAD = 44;
const DEFAULT_COL_WIDTH = 160;

const COLUMN_TYPES: { id: DataColumnType; label: string }[] = [
  { id: 'text', label: '文本' },
  { id: 'int', label: '整数' },
  { id: 'float', label: '小数' },
  { id: 'bool', label: '布尔' },
  { id: 'enum', label: '枚举' },
];

const FILTER_OPS: { id: FilterOp; label: string }[] = [
  { id: 'contains', label: '包含' },
  { id: 'equals', label: '等于' },
  { id: 'gt', label: '大于' },
  { id: 'lt', label: '小于' },
];

const BOOL_VALUES = ['true', 'false'];

function normalizeTable(data: DataTableData): DataTableData {
  const columns = data.columns?.length
    ? data.columns
    : [t('第 {n} 列', { n: 1 })];
  const rows = (data.rows ?? []).map((row) =>
    columns.map((_column, index) => row[index] ?? ''),
  );
  const columnMeta = columns.map((_column, index) => ({
    type: 'text' as DataColumnType,
    ...(data.columnMeta?.[index] ?? {}),
  }));
  return {
    ...data,
    title: typeof data.title === 'string' ? data.title : '',
    columns,
    rows,
    columnMeta,
  };
}

function metaAt(meta: DataColumnMeta[], index: number): DataColumnMeta {
  return meta[index] ?? { type: 'text' };
}

/**
 * 求一个单元格的值。
 *
 * 公式列以 `=` 开头，用 `[列名]` 引用其它列；被引用的列如果也是公式，
 * 递归求值并用 seen 检测循环引用。
 */
function resolveCell(
  row: string[],
  columns: string[],
  meta: DataColumnMeta[],
  index: number,
  seen: Set<number> = new Set(),
): { value: string; error?: string } {
  if (index < 0 || index >= columns.length) return { value: '' };
  const columnMeta = metaAt(meta, index);
  const formula = columnMeta.formula?.trim();
  if (!formula) return { value: row[index] ?? '' };
  if (seen.has(index)) return { value: '#循环', error: t('公式循环引用') };

  const nextSeen = new Set(seen);
  nextSeen.add(index);
  let expression = formula.replace(/^=/, '');
  let unknown = '';
  expression = expression.replace(/\[([^\]]+)\]/g, (_match, rawName: string) => {
    const name = rawName.trim();
    const refIndex = columns.indexOf(name);
    if (refIndex < 0) {
      unknown = name;
      return '0';
    }
    const resolved = resolveCell(row, columns, meta, refIndex, nextSeen);
    const numeric = Number(resolved.value);
    if (
      resolved.value.trim() === '' ||
      !Number.isFinite(numeric)
    ) {
      return '0';
    }
    return `(${numeric})`;
  });
  if (unknown) {
    return { value: '#错误', error: t('公式引用了不存在的列「{name}」', { name: unknown }) };
  }
  if (!expression.trim()) return { value: '' };
  try {
    const result = evaluate(expression) as unknown;
    if (typeof result === 'number') {
      return {
        value: String(Math.round(result * 1000) / 1000),
      };
    }
    return { value: String(result) };
  } catch {
    return { value: '#错误', error: t('公式无法计算') };
  }
}

function cellIssue(value: string, meta: DataColumnMeta): string | null {
  if (value.trim() === '') return null;
  switch (meta.type) {
    case 'int':
      return /^-?\d+$/.test(value.trim()) ? null : t('需要整数');
    case 'float':
      return Number.isFinite(Number(value)) ? null : t('需要数字');
    case 'bool':
      return BOOL_VALUES.includes(value.trim().toLowerCase())
        ? null
        : t('需要布尔值');
    case 'enum':
      return !meta.enumValues?.length ||
        meta.enumValues.includes(value)
        ? null
        : t('不在枚举范围');
    default:
      return null;
  }
}

function validateTable(
  columns: string[],
  rows: string[][],
  meta: DataColumnMeta[],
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
    const columnMeta = metaAt(meta, index);
    if (columnMeta.type === 'enum' && !columnMeta.enumValues?.length) {
      errors.push({
        message: t('枚举列「{name}」还没有可选值', { name }),
        column: index,
      });
    }
  });
  rows.forEach((row, rowIndex) => {
    if (row.length !== columns.length) {
      errors.push({
        message: t('第 {n} 行的列数不一致', { n: rowIndex + 1 }),
        row: rowIndex,
      });
    }
    columns.forEach((_column, columnIndex) => {
      const columnMeta = metaAt(meta, columnIndex);
      if (columnMeta.formula) {
        const resolved = resolveCell(row, columns, meta, columnIndex);
        if (resolved.error) {
          errors.push({
            message: t('第 {row} 行第 {col} 列：{reason}', {
              row: rowIndex + 1,
              col: columnIndex + 1,
              reason: resolved.error,
            }),
            column: columnIndex,
            row: rowIndex,
          });
        }
        return;
      }
      const issue = cellIssue(row[columnIndex] ?? '', columnMeta);
      if (issue) {
        errors.push({
          message: t('第 {row} 行第 {col} 列：{reason}', {
            row: rowIndex + 1,
            col: columnIndex + 1,
            reason: issue,
          }),
          column: columnIndex,
          row: rowIndex,
        });
      }
    });
  });
  return errors;
}

/** Excel / 表格软件复制出来的多行多列文本；单格返回 null 交给浏览器默认粘贴。 */
function parseClipboardGrid(text: string): string[][] | null {
  if (!text.includes('\t') && !text.includes('\n')) return null;
  return text
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n$/, '')
    .split('\n')
    .map((line) => line.split('\t'));
}

/**
 * 数据表专用编辑器：表格本身就是编辑区。
 *
 * 键盘约定：
 * - Enter 到下一行同列；最后一行时新增一行。
 * - Tab / Shift + Tab 在单元格间移动；最后一格继续新增一行。
 * - 从 Excel 复制多格数据可以直接粘贴。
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
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<{ column: number; dir: 'asc' | 'desc' } | null>(
    null,
  );
  const [columnMenu, setColumnMenu] = useState<number | null>(null);
  const [filterOpen, setFilterOpen] = useState(false);
  const [filters, setFilters] = useState<TableFilter[]>([]);
  const [filterDraft, setFilterDraft] = useState<{
    column: number;
    op: FilterOp;
    value: string;
  }>({ column: 0, op: 'contains', value: '' });
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set());
  const [focusCell, setFocusCell] = useState<{
    row: number;
    column: number;
  } | null>(null);
  const [rowMenu, setRowMenu] = useState<{
    row: number;
    x: number;
    y: number;
  } | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const columns = draft.columns;
  const rows = draft.rows;
  const columnMeta = useMemo(
    () => columns.map((_column, index) => metaAt(draft.columnMeta ?? [], index)),
    [columns, draft.columnMeta],
  );

  const change = useCallback(
    (patch: Partial<DataTableData>) => {
      setErrors([]);
      update(patch);
    },
    [update],
  );

  const updateMeta = useCallback(
    (index: number, patch: Partial<DataColumnMeta>) => {
      change({
        columnMeta: columns.map((_column, columnIndex) =>
          columnIndex === index
            ? { ...metaAt(columnMeta, index), ...patch }
            : metaAt(columnMeta, columnIndex),
        ),
      });
    },
    [change, columnMeta, columns],
  );

  const resolvedRows = useMemo(
    () =>
      rows.map((row) =>
        columns.map((_column, index) =>
          resolveCell(row, columns, columnMeta, index),
        ),
      ),
    [columnMeta, columns, rows],
  );

  const columnWidth = useCallback(
    (index: number) => metaAt(columnMeta, index).width ?? DEFAULT_COL_WIDTH,
    [columnMeta],
  );

  const frozenOffsets = useMemo(() => {
    const offsets: number[] = [];
    let left = ROW_HEAD;
    columns.forEach((_column, index) => {
      offsets[index] = left;
      if (metaAt(columnMeta, index).frozen) left += columnWidth(index);
    });
    return offsets;
  }, [columnMeta, columnWidth, columns]);

  const focusColumn = useCallback((index: number) => {
    window.setTimeout(() => {
      gridRef.current
        ?.querySelector<HTMLInputElement>(`[data-col-header="${index}"]`)
        ?.focus();
    }, 0);
  }, []);

  const focusCellAt = useCallback((row: number, column: number) => {
    window.setTimeout(() => {
      const input = gridRef.current?.querySelector<HTMLElement>(
        `[data-cell="${row}-${column}"]`,
      );
      input?.focus();
      if (input instanceof HTMLInputElement) input.select();
    }, 0);
  }, []);

  const addRow = useCallback(() => {
    change({ rows: [...rows, columns.map(() => '')] });
  }, [change, columns, rows]);

  const addColumn = useCallback(() => {
    change({
      columns: [...columns, t('第 {n} 列', { n: columns.length + 1 })],
      rows: rows.map((row) => [...row, '']),
      columnMeta: [...columnMeta, { type: 'text' }],
    });
  }, [change, columnMeta, columns, rows]);

  const removeColumn = useCallback(
    (index: number) => {
      if (columns.length <= 1) return;
      change({
        columns: columns.filter((_column, i) => i !== index),
        rows: rows.map((row) => row.filter((_cell, i) => i !== index)),
        columnMeta: columnMeta.filter((_meta, i) => i !== index),
      });
      setColumnMenu(null);
    },
    [change, columnMeta, columns, rows],
  );

  const removeRow = useCallback(
    (index: number) => {
      change({ rows: rows.filter((_row, i) => i !== index) });
      setSelectedRows(new Set());
    },
    [change, rows],
  );

  const insertRowAt = useCallback(
    (index: number) => {
      const next = [...rows];
      next.splice(index, 0, columns.map(() => ''));
      change({ rows: next });
    },
    [change, columns, rows],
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

  const visibleRows = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return rows
      .map((row, index) => ({ row, index }))
      .filter(({ row }) => {
        if (
          keyword &&
          !row.some((cell) => cell.toLowerCase().includes(keyword))
        ) {
          return false;
        }
        return filters.every((filter) => {
          const cell = (row[filter.column] ?? '').trim();
          const value = filter.value.trim();
          if (filter.op === 'contains') {
            return cell.toLowerCase().includes(value.toLowerCase());
          }
          if (filter.op === 'equals') {
            return cell.toLowerCase() === value.toLowerCase();
          }
          const left = Number(cell);
          const right = Number(value);
          if (!Number.isFinite(left) || !Number.isFinite(right)) return false;
          return filter.op === 'gt' ? left > right : left < right;
        });
      });
  }, [filters, query, rows]);

  const duplicateRow = useCallback(
    (index: number) => {
      const next = [...rows];
      next.splice(index + 1, 0, [...(rows[index] ?? [])]);
      change({ rows: next });
    },
    [change, rows],
  );

  const removeSelectedRows = useCallback(() => {
    change({ rows: rows.filter((_row, index) => !selectedRows.has(index)) });
    setSelectedRows(new Set());
  }, [change, rows, selectedRows]);

  const duplicateSelectedRows = useCallback(() => {
    const next = [...rows];
    let offset = 0;
    [...selectedRows]
      .sort((a, b) => a - b)
      .forEach((index) => {
        next.splice(index + 1 + offset, 0, [...(rows[index] ?? [])]);
        offset += 1;
      });
    change({ rows: next });
    setSelectedRows(new Set());
  }, [change, rows, selectedRows]);

  const toggleRow = useCallback((index: number) => {
    setSelectedRows((current) => {
      const next = new Set(current);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  }, []);

  const sortByColumn = useCallback(
    (index: number) => {
      const dir =
        sort?.column === index && sort.dir === 'asc' ? 'desc' : 'asc';
      const meta = metaAt(columnMeta, index);
      const numeric = meta.type === 'int' || meta.type === 'float';
      const next = [...rows].sort((a, b) => {
        const left = (a[index] ?? '').trim();
        const right = (b[index] ?? '').trim();
        const leftNumber = Number(left);
        const rightNumber = Number(right);
        const bothNumeric =
          left !== '' &&
          right !== '' &&
          Number.isFinite(leftNumber) &&
          Number.isFinite(rightNumber);
        const result =
          numeric || bothNumeric
            ? (Number.isFinite(leftNumber) ? leftNumber : 0) -
              (Number.isFinite(rightNumber) ? rightNumber : 0)
            : left.localeCompare(right, 'zh-Hans-CN', {
                numeric: true,
                sensitivity: 'base',
              });
        return dir === 'asc' ? result : -result;
      });
      change({ rows: next });
      setSort({ column: index, dir });
    },
    [change, columnMeta, rows, sort],
  );

  const replaceGrid = useCallback(
    (nextColumns: string[], nextRows: string[][]) => {
      change({
        columns: nextColumns,
        rows: nextRows,
        columnMeta: nextColumns.map(() => ({ type: 'text' as DataColumnType })),
      });
      setSelectedRows(new Set());
    },
    [change],
  );

  const importTable = useCallback(
    async (file: File) => {
      const text = await file.text();
      const trimmed = text.trim();
      const looksJson =
        file.name.toLowerCase().endsWith('.json') ||
        trimmed.startsWith('[') ||
        trimmed.startsWith('{');

      if (looksJson) {
        try {
          const parsed = JSON.parse(trimmed) as unknown;
          if (Array.isArray(parsed)) {
            if (
              parsed.every(
                (entry) =>
                  entry &&
                  typeof entry === 'object' &&
                  !Array.isArray(entry),
              )
            ) {
              const objects = parsed as Record<string, unknown>[];
              const keys = Array.from(
                new Set(objects.flatMap((entry) => Object.keys(entry))),
              );
              const nextColumns = keys.length
                ? keys
                : [t('第 {n} 列', { n: 1 })];
              replaceGrid(
                nextColumns,
                objects.map((entry) =>
                  nextColumns.map((column) =>
                    entry[column] === undefined || entry[column] === null
                      ? ''
                      : String(entry[column]),
                  ),
                ),
              );
              return;
            }
            if (parsed.every((entry) => Array.isArray(entry))) {
              const grid = (parsed as unknown[][]).map((row) =>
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
              const nextColumns = Array.from(
                { length: width },
                (_entry, index) =>
                  header[index]?.trim() || t('第 {n} 列', { n: index + 1 }),
              );
              replaceGrid(
                nextColumns,
                body.map((row) =>
                  nextColumns.map((_column, index) => row[index] ?? ''),
                ),
              );
              return;
            }
          }
          if (
            parsed &&
            typeof parsed === 'object' &&
            Array.isArray((parsed as { columns?: unknown }).columns) &&
            Array.isArray((parsed as { rows?: unknown }).rows)
          ) {
            const source = parsed as { columns: unknown[]; rows: unknown[][] };
            const nextColumns = source.columns.map((column, index) =>
              String(column ?? '') || t('第 {n} 列', { n: index + 1 }),
            );
            replaceGrid(
              nextColumns,
              source.rows.map((row) =>
                nextColumns.map((_column, index) => String(row[index] ?? '')),
              ),
            );
            return;
          }
          setErrors([
            {
              message: t(
                'JSON 需要是对象数组、二维数组，或 { columns, rows } 结构',
              ),
            },
          ]);
          return;
        } catch (error) {
          setErrors([
            {
              message: t('JSON 解析失败：{reason}', {
                reason: error instanceof Error ? error.message : String(error),
              }),
            },
          ]);
          return;
        }
      }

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
      replaceGrid(
        nextColumns,
        body.map((row) =>
          nextColumns.map((_column, index) => row[index] ?? ''),
        ),
      );
    },
    [replaceGrid],
  );

  const download = useCallback(
    (content: string, extension: string, mime: string) => {
      const safe = (draft.title || t('数据表'))
        .replace(/[\\/:*?"<>|]+/g, '-')
        .trim();
      const blob = new Blob([content], { type: mime });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${safe || 'table'}.${extension}`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    [draft.title],
  );

  /** 导出时跳过被标记为隐藏的列，公式列导出计算结果。 */
  const exportData = useMemo(() => {
    const indices = columns
      .map((_column, index) => index)
      .filter((index) => !metaAt(columnMeta, index).hidden);
    return {
      columns: indices.map((index) => columns[index]),
      rows: resolvedRows.map((row) =>
        indices.map((index) => row[index]?.value ?? ''),
      ),
    };
  }, [columnMeta, columns, resolvedRows]);

  const exportTable = useCallback(
    (delimiter: ',' | '\t') => {
      const content = Papa.unparse(
        { fields: exportData.columns, data: exportData.rows },
        { delimiter, newline: '\n' },
      );
      download(
        content,
        delimiter === '\t' ? 'tsv' : 'csv',
        delimiter === '\t' ? 'text/tab-separated-values' : 'text/csv',
      );
    },
    [download, exportData],
  );

  const exportJson = useCallback(() => {
    const content = JSON.stringify(
      exportData.rows.map((row) =>
        Object.fromEntries(
          exportData.columns.map((column, index) => [column, row[index] ?? '']),
        ),
      ),
      null,
      2,
    );
    download(content, 'json', 'application/json');
  }, [download, exportData]);

  const onCellKeyDown = useCallback(
    (
      event: ReactKeyboardEvent<HTMLElement>,
      rowIndex: number,
      columnIndex: number,
    ) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        if (rowIndex === rows.length - 1) addRow();
        focusCellAt(rowIndex + 1, columnIndex);
        return;
      }
      if (event.key === 'Tab') {
        event.preventDefault();
        if (event.shiftKey) {
          if (columnIndex > 0) focusCellAt(rowIndex, columnIndex - 1);
          else if (rowIndex > 0) focusCellAt(rowIndex - 1, columns.length - 1);
          return;
        }
        if (columnIndex < columns.length - 1) {
          focusCellAt(rowIndex, columnIndex + 1);
        } else if (rowIndex < rows.length - 1) {
          focusCellAt(rowIndex + 1, 0);
        } else {
          addRow();
          focusCellAt(rowIndex + 1, 0);
        }
      }
    },
    [addRow, columns.length, focusCellAt, rows.length],
  );

  const pasteGrid = useCallback(
    (event: React.ClipboardEvent) => {
      if (!focusCell) return;
      const grid = parseClipboardGrid(
        event.clipboardData.getData('text/plain'),
      );
      if (!grid?.length) return;
      event.preventDefault();
      const nextColumns = [...columns];
      const nextMeta = [...columnMeta];
      const nextRows = rows.map((row) => [...row]);
      const neededColumns = focusCell.column + Math.max(...grid.map((row) => row.length));
      while (nextColumns.length < neededColumns) {
        nextColumns.push(t('第 {n} 列', { n: nextColumns.length + 1 }));
        nextMeta.push({ type: 'text' });
        for (const row of nextRows) row.push('');
      }
      grid.forEach((line, lineIndex) => {
        const rowIndex = focusCell.row + lineIndex;
        while (nextRows.length <= rowIndex) {
          nextRows.push(nextColumns.map(() => ''));
        }
        line.forEach((cell, cellIndex) => {
          nextRows[rowIndex][focusCell.column + cellIndex] = cell;
        });
      });
      change({ columns: nextColumns, rows: nextRows, columnMeta: nextMeta });
    },
    [change, columnMeta, columns, focusCell, rows],
  );

  const startColumnResize = useCallback(
    (event: React.PointerEvent, index: number) => {
      event.preventDefault();
      event.stopPropagation();
      const startX = event.clientX;
      const startWidth = columnWidth(index);
      const move = (moveEvent: PointerEvent) => {
        updateMeta(index, {
          width: Math.max(80, Math.round(startWidth + moveEvent.clientX - startX)),
        });
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    },
    [columnWidth, updateMeta],
  );

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose]);

  const save = useCallback(() => {
    const next = normalizeTable(draft);
    const nextErrors = validateTable(
      next.columns,
      next.rows,
      next.columnMeta ?? [],
    );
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

  const allSelected =
    rows.length > 0 && selectedRows.size === rows.length;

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
        'Tab 换列 · Shift + Tab 返回 · Enter 换行并自动新增 · 可直接粘贴 Excel 数据 · Ctrl/Cmd + Enter 保存',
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
          <label className="data-table-filter">
            <Search size={12} />
            <input
              value={query}
              placeholder={t('筛选行')}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <button
            type="button"
            className={`data-table-tool ${filters.length ? 'is-active' : ''}`}
            onClick={() => setFilterOpen((value) => !value)}
            title={t('多条件筛选')}
          >
            <Filter size={13} />
            {filters.length > 0 && (
              <span className="data-table-tool-badge">{filters.length}</span>
            )}
          </button>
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
            title={t('从 CSV / TSV / JSON 导入，首行作为列名')}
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
          <button
            type="button"
            className="data-table-tool"
            onClick={exportJson}
            title={t('导出 JSON')}
          >
            <Braces size={13} />
          </button>
          <input
            ref={importRef}
            type="file"
            accept=".csv,.tsv,.json,.txt,text/csv,text/tab-separated-values,application/json"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) void importTable(file);
            }}
          />
        </div>
      </div>

      {filterOpen && (
        <div className="data-table-filter-panel">
          <select
            value={filterDraft.column}
            onChange={(event) =>
              setFilterDraft({
                ...filterDraft,
                column: Number(event.target.value),
              })
            }
          >
            {columns.map((column, index) => (
              <option key={index} value={index}>
                {column || t('第 {n} 列', { n: index + 1 })}
              </option>
            ))}
          </select>
          <select
            value={filterDraft.op}
            onChange={(event) =>
              setFilterDraft({
                ...filterDraft,
                op: event.target.value as FilterOp,
              })
            }
          >
            {FILTER_OPS.map((op) => (
              <option key={op.id} value={op.id}>
                {t(op.label)}
              </option>
            ))}
          </select>
          <input
            value={filterDraft.value}
            placeholder={t('筛选值')}
            onChange={(event) =>
              setFilterDraft({ ...filterDraft, value: event.target.value })
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                if (!filterDraft.value.trim()) return;
                setFilters([...filters, filterDraft]);
                setFilterDraft({ ...filterDraft, value: '' });
              }
            }}
          />
          <button
            type="button"
            className="data-table-add"
            onClick={() => {
              if (!filterDraft.value.trim()) return;
              setFilters([...filters, filterDraft]);
              setFilterDraft({ ...filterDraft, value: '' });
            }}
          >
            <Plus size={12} /> {t('添加条件')}
          </button>
          {filters.length > 0 && (
            <button
              type="button"
              className="data-table-add"
              onClick={() => setFilters([])}
            >
              <X size={12} /> {t('清空条件')}
            </button>
          )}
        </div>
      )}

      {filters.length > 0 && (
        <div className="data-table-filter-chips">
          {filters.map((filter, index) => (
            <span className="data-table-chip" key={index}>
              {columns[filter.column] || t('第 {n} 列', { n: filter.column + 1 })}{' '}
              {t(FILTER_OPS.find((op) => op.id === filter.op)?.label ?? '')}{' '}
              <strong>{filter.value}</strong>
              <button
                type="button"
                onClick={() =>
                  setFilters(filters.filter((_item, i) => i !== index))
                }
                title={t('移除条件')}
              >
                <X size={10} />
              </button>
            </span>
          ))}
        </div>
      )}

      {columnMenu !== null && (
        <div className="data-table-column-settings">
          <header>
            <SlidersHorizontal size={13} />
            <strong>
              {columns[columnMenu] || t('第 {n} 列', { n: columnMenu + 1 })}
            </strong>
            <button
              type="button"
              className="data-table-tool"
              onClick={() => setColumnMenu(null)}
              title={t('关闭列设置')}
            >
              <X size={12} />
            </button>
          </header>
          <div className="data-table-settings-grid">
            <label>
              <span>{t('数据类型')}</span>
              <select
                value={metaAt(columnMeta, columnMenu).type ?? 'text'}
                onChange={(event) =>
                  updateMeta(columnMenu, {
                    type: event.target.value as DataColumnType,
                  })
                }
              >
                {COLUMN_TYPES.map((type) => (
                  <option key={type.id} value={type.id}>
                    {t(type.label)}
                  </option>
                ))}
              </select>
            </label>
            {metaAt(columnMeta, columnMenu).type === 'enum' && (
              <label>
                <span>{t('枚举值（逗号分隔）')}</span>
                <input
                  value={(metaAt(columnMeta, columnMenu).enumValues ?? []).join(
                    ',',
                  )}
                  placeholder={t('普通,精良,史诗')}
                  onChange={(event) =>
                    updateMeta(columnMenu, {
                      enumValues: event.target.value
                        .split(/[,，、]/)
                        .map((value) => value.trim())
                        .filter(Boolean),
                    })
                  }
                />
              </label>
            )}
            <label>
              <span>{t('公式（用 [列名] 引用）')}</span>
              <input
                value={metaAt(columnMeta, columnMenu).formula ?? ''}
                placeholder="=[攻击] * [攻速]"
                onChange={(event) =>
                  updateMeta(columnMenu, { formula: event.target.value })
                }
              />
            </label>
            <label>
              <span>{t('列宽')}</span>
              <input
                type="number"
                min={80}
                value={columnWidth(columnMenu)}
                onChange={(event) =>
                  updateMeta(columnMenu, {
                    width: Math.max(80, Number(event.target.value) || 80),
                  })
                }
              />
            </label>
          </div>
          <div className="data-table-settings-flags">
            <label>
              <input
                type="checkbox"
                checked={Boolean(metaAt(columnMeta, columnMenu).frozen)}
                onChange={(event) =>
                  updateMeta(columnMenu, { frozen: event.target.checked })
                }
              />
              {t('冻结该列')}
            </label>
            <label>
              <input
                type="checkbox"
                checked={Boolean(metaAt(columnMeta, columnMenu).hidden)}
                onChange={(event) =>
                  updateMeta(columnMenu, { hidden: event.target.checked })
                }
              />
              {t('导出时隐藏')}
            </label>
            <button
              type="button"
              className="data-table-add danger"
              onClick={() => removeColumn(columnMenu)}
              disabled={columns.length <= 1}
            >
              <Trash2 size={12} /> {t('删除该列')}
            </button>
          </div>
        </div>
      )}

      {selectedRows.size > 0 && (
        <div className="data-table-batch">
          <span>
            {t('已选 {count} 行', { count: selectedRows.size })}
          </span>
          <button
            type="button"
            className="data-table-add"
            onClick={duplicateSelectedRows}
          >
            <Copy size={12} /> {t('复制选中行')}
          </button>
          <button
            type="button"
            className="data-table-add danger"
            onClick={removeSelectedRows}
          >
            <Trash2 size={12} /> {t('删除选中行')}
          </button>
          <button
            type="button"
            className="data-table-add"
            onClick={() => setSelectedRows(new Set())}
          >
            <X size={12} /> {t('取消选择')}
          </button>
        </div>
      )}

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

      <div
        className="data-table-scroll"
        ref={gridRef}
        onPaste={pasteGrid}
      >
        <table className="data-table-grid">
          <thead>
            <tr>
              <th className="data-table-corner">
                <input
                  type="checkbox"
                  checked={allSelected}
                  onChange={(event) => {
                    setSelectedRows(
                      event.target.checked
                        ? new Set(rows.map((_row, index) => index))
                        : new Set(),
                    );
                  }}
                  title={t('全选行')}
                />
              </th>
              {columns.map((column, columnIndex) => {
                const meta = metaAt(columnMeta, columnIndex);
                const width = columnWidth(columnIndex);
                return (
                  <th
                    className={`data-table-column ${
                      meta.frozen ? 'is-frozen' : ''
                    }`}
                    key={columnIndex}
                    style={{
                      width,
                      minWidth: width,
                      ...(meta.frozen
                        ? { left: frozenOffsets[columnIndex], position: 'sticky' }
                        : {}),
                    }}
                  >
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
                            focusCellAt(0, columnIndex);
                          }
                        }}
                      />
                      <small className="data-table-column-type">
                        {t(
                          COLUMN_TYPES.find(
                            (type) => type.id === (meta.type ?? 'text'),
                          )?.label ?? '文本',
                        )}
                        {meta.formula ? ' ƒ' : ''}
                      </small>
                      <button
                        type="button"
                        className={`data-table-sort ${
                          sort?.column === columnIndex ? 'active' : ''
                        }`}
                        onClick={() => sortByColumn(columnIndex)}
                        title={t('按这一列排序')}
                      >
                        <ArrowUpDown size={10} />
                      </button>
                      <button
                        type="button"
                        className="data-table-remove"
                        onClick={() =>
                          setColumnMenu(
                            columnMenu === columnIndex ? null : columnIndex,
                          )
                        }
                        title={t('列设置')}
                      >
                        <ChevronDown size={11} />
                      </button>
                    </div>
                    <span
                      className="data-table-resize"
                      onPointerDown={(event) =>
                        startColumnResize(event, columnIndex)
                      }
                    />
                  </th>
                );
              })}
              <th className="data-table-add-column">
                <button type="button" onClick={addColumn} title={t('添加一列')}>
                  <Plus size={12} />
                </button>
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.map(({ row, index: rowIndex }) => {
              const selected = selectedRows.has(rowIndex);
              return (
                <tr key={rowIndex} className={selected ? 'is-selected' : ''}>
                  <th
                    className="data-table-row-head"
                    onContextMenu={(event) => {
                      event.preventDefault();
                      setRowMenu({
                        row: rowIndex,
                        x: event.clientX,
                        y: event.clientY,
                      });
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleRow(rowIndex)}
                    />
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
                        onClick={() => duplicateRow(rowIndex)}
                        title={t('复制这一行')}
                      >
                        <Copy size={10} />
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
                  {columns.map((_column, columnIndex) => {
                    const meta = metaAt(columnMeta, columnIndex);
                    const width = columnWidth(columnIndex);
                    const resolved = resolvedRows[rowIndex]?.[columnIndex];
                    const frozenStyle = meta.frozen
                      ? {
                          left: frozenOffsets[columnIndex],
                          position: 'sticky' as const,
                        }
                      : {};
                    if (meta.formula) {
                      return (
                        <td
                          key={columnIndex}
                          className={`data-table-formula-cell ${
                            resolved?.error ? 'is-invalid' : ''
                          } ${meta.frozen ? 'is-frozen' : ''}`}
                          style={{ width, minWidth: width, ...frozenStyle }}
                          title={meta.formula}
                        >
                          <span>{resolved?.value ?? ''}</span>
                        </td>
                      );
                    }
                    if (meta.type === 'bool') {
                      return (
                        <td
                          key={columnIndex}
                          className={meta.frozen ? 'is-frozen' : ''}
                          style={{ width, minWidth: width, ...frozenStyle }}
                        >
                          <select
                            data-cell={`${rowIndex}-${columnIndex}`}
                            value={row[columnIndex] ?? ''}
                            onFocus={() =>
                              setFocusCell({
                                row: rowIndex,
                                column: columnIndex,
                              })
                            }
                            onChange={(event) =>
                              setCell(rowIndex, columnIndex, event.target.value)
                            }
                            onKeyDown={(event) =>
                              onCellKeyDown(event, rowIndex, columnIndex)
                            }
                          >
                            <option value="">—</option>
                            {BOOL_VALUES.map((value) => (
                              <option key={value} value={value}>
                                {value}
                              </option>
                            ))}
                          </select>
                        </td>
                      );
                    }
                    if (meta.type === 'enum') {
                      return (
                        <td
                          key={columnIndex}
                          className={meta.frozen ? 'is-frozen' : ''}
                          style={{ width, minWidth: width, ...frozenStyle }}
                        >
                          <select
                            data-cell={`${rowIndex}-${columnIndex}`}
                            value={row[columnIndex] ?? ''}
                            onFocus={() =>
                              setFocusCell({
                                row: rowIndex,
                                column: columnIndex,
                              })
                            }
                            onChange={(event) =>
                              setCell(rowIndex, columnIndex, event.target.value)
                            }
                            onKeyDown={(event) =>
                              onCellKeyDown(event, rowIndex, columnIndex)
                            }
                          >
                            <option value="">—</option>
                            {(meta.enumValues ?? []).map((value) => (
                              <option key={value} value={value}>
                                {value}
                              </option>
                            ))}
                          </select>
                        </td>
                      );
                    }
                    const issue = cellIssue(row[columnIndex] ?? '', meta);
                    return (
                      <td
                        key={columnIndex}
                        className={meta.frozen ? 'is-frozen' : ''}
                        style={{ width, minWidth: width, ...frozenStyle }}
                      >
                        <input
                          data-cell={`${rowIndex}-${columnIndex}`}
                          className={issue ? 'is-invalid' : ''}
                          value={row[columnIndex] ?? ''}
                          title={issue ?? undefined}
                          onFocus={() =>
                            setFocusCell({
                              row: rowIndex,
                              column: columnIndex,
                            })
                          }
                          onChange={(event) =>
                            setCell(rowIndex, columnIndex, event.target.value)
                          }
                          onKeyDown={(event) =>
                            onCellKeyDown(event, rowIndex, columnIndex)
                          }
                        />
                      </td>
                    );
                  })}
                  <td className="data-table-row-tail" />
                </tr>
              );
            })}
          </tbody>
        </table>
        {rows.length === 0 && (
          <p className="structured-empty">{t('还没有数据行')}</p>
        )}
        {rows.length > 0 && visibleRows.length === 0 && (
          <p className="structured-empty">{t('没有匹配的行')}</p>
        )}
      </div>

      {rowMenu && (
        <>
          <div
            className="data-table-menu-backdrop"
            onClick={() => setRowMenu(null)}
          />
          <div
            className="data-table-context"
            style={{ left: rowMenu.x, top: rowMenu.y }}
          >
            <button
              type="button"
              onClick={() => {
                insertRowAt(rowMenu.row);
                setRowMenu(null);
              }}
            >
              <Plus size={12} /> {t('在上方插入行')}
            </button>
            <button
              type="button"
              onClick={() => {
                insertRowAt(rowMenu.row + 1);
                setRowMenu(null);
              }}
            >
              <Plus size={12} /> {t('在下方插入行')}
            </button>
            <button
              type="button"
              onClick={() => {
                duplicateRow(rowMenu.row);
                setRowMenu(null);
              }}
            >
              <Copy size={12} /> {t('复制这一行')}
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                removeRow(rowMenu.row);
                setRowMenu(null);
              }}
            >
              <Trash2 size={12} /> {t('删除这一行')}
            </button>
          </div>
        </>
      )}
    </EditorShell>
  );
}
