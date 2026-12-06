import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { Download, Plus, RotateCcw, X } from 'lucide-react';
import { evaluate } from 'mathjs';
import type { FormulaData, FormulaSeries } from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 数值曲线画布：自适应坐标轴、拖拽采样点、悬停读数、多曲线对比           */
/* ------------------------------------------------------------------ */

const SERIES_COLORS = ['#cf755e', '#7d9d62', '#7fa9b8', '#a27f9b', '#e2a94a'];
const MARGIN = { top: 18, right: 18, bottom: 30, left: 48 };

type PlotSeries = {
  id: string;
  name: string;
  color: string;
  values: number[];
  expression?: string;
  mode?: 'formula' | 'manual';
  secondary: boolean;
};

function niceStep(range: number, target = 5): number {
  if (!Number.isFinite(range) || range <= 0) return 1;
  const rough = range / Math.max(1, target);
  const power = Math.pow(10, Math.floor(Math.log10(rough)));
  const fraction = rough / power;
  const nice = fraction >= 5 ? 5 : fraction >= 2 ? 2 : 1;
  return nice * power;
}

function axisTicks(min: number, max: number, target = 5): number[] {
  const step = niceStep(max - min, target);
  const start = Math.ceil(min / step) * step;
  const ticks: number[] = [];
  for (let value = start; value <= max + step * 0.001; value += step) {
    ticks.push(Math.round(value * 1000) / 1000);
  }
  return ticks;
}

function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return '—';
  if (Math.abs(value) >= 1000) return String(Math.round(value));
  return String(Math.round(value * 100) / 100);
}

function interpolate(values: number[], at: number): number {
  if (!values.length) return 0;
  if (at <= 0) return values[0];
  if (at >= values.length - 1) return values[values.length - 1];
  const low = Math.floor(at);
  const high = Math.ceil(at);
  const ratio = at - low;
  return values[low] * (1 - ratio) + values[high] * ratio;
}

function download(content: string, name: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function FormulaCanvas({
  data,
  onChange,
}: {
  data: FormulaData;
  onChange: (patch: Partial<FormulaData>) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 720, height: 420 });
  const [activeId, setActiveId] = useState('');
  const [hover, setHover] = useState<{
    x: number;
    index: number;
    clientX: number;
    clientY: number;
  } | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef<number | null>(null);
  const stopDrag = useRef<(() => void) | null>(null);

  useEffect(() => {
    const element = wrapRef.current;
    if (!element) return;
    const measure = () => {
      const rect = element.getBoundingClientRect();
      if (rect.width && rect.height) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(
    () => () => {
      stopDrag.current?.();
      if (noticeTimer.current !== null) {
        window.clearTimeout(noticeTimer.current);
      }
    },
    [],
  );

  const notify = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 2600);
  }, []);

  const series = useMemo<PlotSeries[]>(() => {
    const primary: PlotSeries = {
      id: '',
      name: t('主曲线'),
      color: SERIES_COLORS[0],
      values: Array.isArray(data.values) ? data.values : [],
      expression: data.expression,
      mode: data.mode ?? (data.expression ? 'formula' : 'manual'),
      secondary: false,
    };
    const extra = (data.series ?? []).map((entry, index) => ({
      id: entry.id,
      name: entry.name || t('曲线 {n}', { n: index + 2 }),
      color: entry.color || SERIES_COLORS[(index + 1) % SERIES_COLORS.length],
      values: Array.isArray(entry.values) ? entry.values : [],
      expression: entry.expression,
      mode: entry.mode ?? 'manual',
      secondary: true,
    }));
    return [primary, ...extra];
  }, [data.expression, data.mode, data.series, data.values]);

  const active = series.find((entry) => entry.id === activeId) ?? series[0];

  const count = Math.max(2, ...series.map((entry) => entry.values.length));
  const xMin = Number.isFinite(data.xMin) ? Number(data.xMin) : 0;
  const xMax =
    Number.isFinite(data.xMax) && Number(data.xMax) > xMin
      ? Number(data.xMax)
      : Math.max(1, count - 1);

  const xForIndex = useCallback(
    (index: number, length = count) =>
      length <= 1 ? xMin : xMin + ((xMax - xMin) * index) / (length - 1),
    [count, xMax, xMin],
  );

  const indexForX = useCallback(
    (x: number) => ((x - xMin) / Math.max(0.0001, xMax - xMin)) * (count - 1),
    [count, xMax, xMin],
  );

  const yDomain = useMemo(() => {
    const all = series.flatMap((entry) => entry.values);
    if (!all.length) return { min: 0, max: 100 };
    let min = Math.min(...all);
    let max = Math.max(...all);
    if (min === max) {
      min -= 1;
      max += 1;
    }
    const padding = (max - min) * 0.08;
    return { min: min - padding, max: max + padding };
  }, [series]);

  const plotWidth = Math.max(40, size.width - MARGIN.left - MARGIN.right);
  const plotHeight = Math.max(40, size.height - MARGIN.top - MARGIN.bottom);
  const xToPx = useCallback(
    (x: number) =>
      MARGIN.left +
      ((x - xMin) / Math.max(0.0001, xMax - xMin)) * plotWidth,
    [plotWidth, xMax, xMin],
  );
  const yToPx = useCallback(
    (y: number) =>
      MARGIN.top +
      ((yDomain.max - y) / Math.max(0.0001, yDomain.max - yDomain.min)) *
        plotHeight,
    [plotHeight, yDomain],
  );
  const pxToY = useCallback(
    (px: number) =>
      yDomain.max -
      ((px - MARGIN.top) / plotHeight) * (yDomain.max - yDomain.min),
    [plotHeight, yDomain],
  );

  const xTicks = useMemo(() => {
    const raw = axisTicks(xMin, xMax, 6);
    return raw.length ? raw : [xMin, xMax];
  }, [xMax, xMin]);
  const yTicks = useMemo(
    () => axisTicks(yDomain.min, yDomain.max, 5),
    [yDomain],
  );

  const setActiveValues = useCallback(
    (values: number[], mode: 'formula' | 'manual' = 'manual') => {
      if (!active.secondary) {
        onChange({ values, mode });
      } else {
        onChange({
          series: (data.series ?? []).map((entry) =>
            entry.id === active.id ? { ...entry, values, mode } : entry,
          ),
        });
      }
    },
    [active, data.series, onChange],
  );

  const setActiveExpression = useCallback(
    (expression: string) => {
      if (!active.secondary) {
        onChange({ expression });
      } else {
        onChange({
          series: (data.series ?? []).map((entry) =>
            entry.id === active.id ? { ...entry, expression } : entry,
          ),
        });
      }
    },
    [active, data.series, onChange],
  );

  const applyExpression = useCallback(() => {
    const expression = (active.expression ?? '').trim();
    if (!expression) {
      notify(t('先写一个包含 x 的表达式'));
      return;
    }
    const length = Math.max(2, active.values.length || count);
    try {
      const values = Array.from({ length }, (_entry, index) => {
        const x = xForIndex(index, length);
        const result = evaluate(expression, { x });
        const value = Number(result);
        if (!Number.isFinite(value)) throw new Error(t('结果不是数字'));
        return Math.round(value * 1000) / 1000;
      });
      setActiveValues(values, 'formula');
    } catch (error) {
      notify(error instanceof Error ? error.message : t('表达式无法求值'));
    }
  }, [active, count, notify, setActiveValues, xForIndex]);

  const startPointDrag = useCallback(
    (
      event: ReactPointerEvent,
      seriesEntry: PlotSeries,
      index: number,
    ) => {
      event.stopPropagation();
      if (seriesEntry.id !== active.id) setActiveId(seriesEntry.id);
      setSelectedPoint(index);
      const startValues = seriesEntry.values;
      const move = (moveEvent: PointerEvent) => {
        const rect = wrapRef.current?.getBoundingClientRect();
        if (!rect) return;
        const value = pxToY(moveEvent.clientY - rect.top);
        const next = [...startValues];
        next[index] = Math.round(value * 100) / 100;
        if (seriesEntry.secondary) {
          onChange({
            series: (data.series ?? []).map((entry) =>
              entry.id === seriesEntry.id
                ? { ...entry, values: next, mode: 'manual' }
                : entry,
            ),
          });
        } else {
          onChange({ values: next, mode: 'manual' });
        }
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        stopDrag.current = null;
      };
      stopDrag.current?.();
      stopDrag.current = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    },
    [active.id, data.series, onChange, pxToY],
  );

  const addPointAt = useCallback(
    (x: number) => {
      const at = indexForX(x);
      const index = Math.max(0, Math.round(at));
      const nextSeries = series.map((entry) => ({
        ...entry,
        values: [
          ...entry.values.slice(0, index),
          Math.round(interpolate(entry.values, at) * 100) / 100,
          ...entry.values.slice(index),
        ],
      }));
      const primary = nextSeries[0];
      onChange({
        values: primary.values,
        mode: 'manual',
        series: (data.series ?? []).map((entry) => {
          const updated = nextSeries.find((item) => item.id === entry.id);
          return updated ? { ...entry, values: updated.values } : entry;
        }),
      });
      setSelectedPoint(index);
    },
    [data.series, indexForX, onChange, series],
  );

  const removePoint = useCallback(() => {
    if (selectedPoint === null || count <= 2) return;
    const nextSeries = series.map((entry) => ({
      ...entry,
      values: entry.values.filter((_value, index) => index !== selectedPoint),
    }));
    const primary = nextSeries[0];
    onChange({
      values: primary.values,
      mode: 'manual',
      series: (data.series ?? []).map((entry) => {
        const updated = nextSeries.find((item) => item.id === entry.id);
        return updated ? { ...entry, values: updated.values } : entry;
      }),
    });
    setSelectedPoint(null);
  }, [count, data.series, onChange, selectedPoint, series]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selectedPoint !== null
      ) {
        event.preventDefault();
        removePoint();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [removePoint, selectedPoint]);

  const addSeries = useCallback(() => {
    const index = (data.series ?? []).length + 1;
    const entry: FormulaSeries = {
      id: `series-${crypto.randomUUID()}`,
      name: t('曲线 {n}', { n: index + 1 }),
      color: SERIES_COLORS[index % SERIES_COLORS.length],
      values: Array.from({ length: count }, () => 0),
      mode: 'manual',
    };
    onChange({ series: [...(data.series ?? []), entry] });
    setActiveId(entry.id);
  }, [count, data.series, onChange]);

  const removeSeries = useCallback(
    (id: string) => {
      onChange({
        series: (data.series ?? []).filter((entry) => entry.id !== id),
      });
      if (activeId === id) setActiveId('');
    },
    [activeId, data.series, onChange],
  );

  const exportCsv = useCallback(() => {
    const header = ['x', ...series.map((entry) => entry.name)];
    const lines = [header.join(',')];
    Array.from({ length: count }, (_entry, index) => {
      const x = xForIndex(index);
      lines.push(
        [
          Math.round(x * 1000) / 1000,
          ...series.map(
            (entry) =>
              Math.round(interpolate(entry.values, index) * 1000) / 1000,
          ),
        ].join(','),
      );
    });
    download(lines.join('\n'), `${data.title || 'curve'}.csv`, 'text/csv');
  }, [count, data.title, series, xForIndex]);

  const exportJson = useCallback(() => {
    const rows = Array.from({ length: count }, (_entry, index) => {
      const row: Record<string, number> = { x: xForIndex(index) };
      for (const entry of series) {
        row[entry.name] = interpolate(entry.values, index);
      }
      return row;
    });
    download(
      JSON.stringify(rows, null, 2),
      `${data.title || 'curve'}.json`,
      'application/json',
    );
  }, [count, data.title, series, xForIndex]);

  const plotPath = (values: number[]) =>
    values
      .map((value, index) => {
        const x = xToPx(xForIndex(index, values.length));
        const y = yToPx(value);
        return `${index === 0 ? 'M' : 'L'} ${x} ${y}`;
      })
      .join(' ');

  return (
    <div className="formula-canvas" ref={wrapRef}>
      <div className="formula-canvas-toolbar">
        <div className="formula-series-list">
          {series.map((entry) => (
            <button
              key={entry.id || 'primary'}
              type="button"
              className={`formula-series-chip ${
                active.id === entry.id ? 'active' : ''
              }`}
              onClick={() => setActiveId(entry.id)}
              title={t('编辑这条曲线')}
            >
              <i style={{ background: entry.color }} />
              {entry.name}
              <em>{entry.mode === 'formula' ? t('公式') : t('手动')}</em>
              {entry.secondary && (
                <span
                  className="formula-series-remove"
                  role="button"
                  tabIndex={0}
                  title={t('删除这条曲线')}
                  onClick={(event) => {
                    event.stopPropagation();
                    removeSeries(entry.id);
                  }}
                >
                  <X size={9} />
                </span>
              )}
            </button>
          ))}
          <button
            type="button"
            className="formula-series-add"
            onClick={addSeries}
            title={t('添加一条对比曲线')}
          >
            <Plus size={11} />
          </button>
        </div>
        <div className="formula-canvas-actions">
          <button type="button" onClick={exportCsv} title={t('导出 CSV')}>
            <Download size={12} /> CSV
          </button>
          <button type="button" onClick={exportJson} title={t('导出 JSON')}>
            <Download size={12} /> JSON
          </button>
        </div>
      </div>

      <div className="formula-expression-row">
        <span
          className={`formula-mode-badge mode-${active.mode ?? 'manual'}`}
        >
          {active.mode === 'formula' ? t('公式模式') : t('手动模式')}
        </span>
        <input
          value={active.expression ?? ''}
          placeholder={t('用 x 写表达式，例如 x^2 / 10')}
          onChange={(event) => setActiveExpression(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              applyExpression();
            }
          }}
        />
        <button type="button" onClick={applyExpression}>
          <RotateCcw size={12} /> {t('求值')}
        </button>
      </div>

      <div className="formula-plot-wrap">
        <svg
          className="formula-plot"
          width={size.width}
          height={size.height}
          onPointerMove={(event) => {
            const rect = wrapRef.current?.getBoundingClientRect();
            if (!rect) return;
            const px = event.clientX - rect.left;
            if (px < MARGIN.left || px > size.width - MARGIN.right) {
              setHover(null);
              return;
            }
            const x =
              xMin +
              ((px - MARGIN.left) / plotWidth) * (xMax - xMin);
            setHover({
              x,
              index: indexForX(x),
              clientX: event.clientX,
              clientY: event.clientY,
            });
          }}
          onPointerLeave={() => setHover(null)}
          onDoubleClick={(event) => {
            const rect = wrapRef.current?.getBoundingClientRect();
            if (!rect) return;
            const x =
              xMin +
              ((event.clientX - rect.left - MARGIN.left) / plotWidth) *
                (xMax - xMin);
            addPointAt(x);
          }}
        >
          {yTicks.map((tick) => (
            <g key={`y-${tick}`}>
              <line
                className="formula-grid-line"
                x1={MARGIN.left}
                x2={size.width - MARGIN.right}
                y1={yToPx(tick)}
                y2={yToPx(tick)}
              />
              <text
                className="formula-axis-label"
                x={MARGIN.left - 7}
                y={yToPx(tick)}
                textAnchor="end"
                dy={3}
              >
                {formatNumber(tick)}
              </text>
            </g>
          ))}
          {xTicks.map((tick) => (
            <g key={`x-${tick}`}>
              <line
                className="formula-grid-line"
                x1={xToPx(tick)}
                x2={xToPx(tick)}
                y1={MARGIN.top}
                y2={size.height - MARGIN.bottom}
              />
              <text
                className="formula-axis-label"
                x={xToPx(tick)}
                y={size.height - MARGIN.bottom + 14}
                textAnchor="middle"
              >
                {formatNumber(tick)}
              </text>
            </g>
          ))}
          <line
            className="formula-axis"
            x1={MARGIN.left}
            x2={size.width - MARGIN.right}
            y1={size.height - MARGIN.bottom}
            y2={size.height - MARGIN.bottom}
          />
          <line
            className="formula-axis"
            x1={MARGIN.left}
            x2={MARGIN.left}
            y1={MARGIN.top}
            y2={size.height - MARGIN.bottom}
          />
          <text
            className="formula-axis-title"
            x={size.width - MARGIN.right}
            y={size.height - 4}
            textAnchor="end"
          >
            {data.xLabel || 'x'}
          </text>
          <text
            className="formula-axis-title"
            x={10}
            y={MARGIN.top + 2}
          >
            {data.yLabel || 'y'}
          </text>

          {series.map((entry) => (
            <path
              key={entry.id || 'primary'}
              d={plotPath(entry.values)}
              className="formula-series-line"
              stroke={entry.color}
            />
          ))}

          {active.values.map((value, index) => (
            <circle
              key={index}
              className={`formula-point ${
                selectedPoint === index ? 'is-selected' : ''
              }`}
              cx={xToPx(xForIndex(index, active.values.length))}
              cy={yToPx(value)}
              r={selectedPoint === index ? 5 : 3.5}
              fill={active.color}
              onPointerDown={(event) =>
                startPointDrag(event, active, index)
              }
            />
          ))}

          {hover && (
            <line
              className="formula-crosshair"
              x1={xToPx(hover.x)}
              x2={xToPx(hover.x)}
              y1={MARGIN.top}
              y2={size.height - MARGIN.bottom}
            />
          )}
        </svg>

        {hover && (
          <div
            className="formula-tooltip"
            style={{
              left: Math.min(hover.clientX + 14, size.width - 150),
              top: Math.max(8, hover.clientY - 10),
            }}
          >
            <strong>
              {data.xLabel || 'x'} {formatNumber(hover.x)}
            </strong>
            {series.map((entry) => (
              <span key={entry.id || 'primary'}>
                <i style={{ background: entry.color }} />
                {entry.name}: {formatNumber(interpolate(entry.values, hover.index))}
              </span>
            ))}
          </div>
        )}
      </div>

      {notice && <div className="formula-canvas-notice">{notice}</div>}
    </div>
  );
}
