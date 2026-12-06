import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  ChevronDown,
  Download,
  Eraser,
  Eye,
  EyeOff,
  FolderOpen,
  Grid3x3,
  Hand,
  Layers,
  Lock,
  PaintBucket,
  PanelLeft,
  PanelRight,
  Pipette,
  Plus,
  Redo2,
  Square,
  Trash2,
  Undo2,
  Unlock,
  Upload,
} from 'lucide-react';
import type { AppNode, Level2DData, LevelLayer } from './types';
import { AiDraftPanel } from './AiDraftPanel';
import { EditorShell } from './EditorShell';
import type { AiConfig } from './lib/ai';
import { useI18n } from './lib/i18n';
import { saveBlob } from './lib/export';
import {
  cellKey,
  charForRole,
  createLayer,
  flattenLayers,
  floodFillLayer,
  LEVEL_ROLE_META,
  lineCells,
  layersBounds,
  migrateLevelLayers,
  normalizeLevel,
  parseCellKey,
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

type Tool = 'brush' | 'eraser' | 'fill' | 'rect' | 'picker' | 'pan';

type Snapshot = {
  layers: LevelLayer[];
};

type Cell = { x: number; y: number };

const MAX_HISTORY = 60;
const MIN_SCALE = 5;
const MAX_SCALE = 56;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function cloneLayers(layers: LevelLayer[]): LevelLayer[] {
  return layers.map((layer) => ({
    ...layer,
    legend: { ...layer.legend },
    tiles: { ...layer.tiles },
  }));
}

function normalizeLayer(raw: unknown, index: number): LevelLayer | null {
  if (!raw || typeof raw !== 'object') return null;
  const value = raw as Record<string, unknown>;
  const legend: Record<string, string> = {};
  if (value.legend && typeof value.legend === 'object') {
    for (const [key, role] of Object.entries(value.legend)) {
      if (typeof role === 'string') legend[key] = role;
    }
  }
  const tiles: Record<string, string> = {};
  if (value.tiles && typeof value.tiles === 'object') {
    for (const [key, char] of Object.entries(value.tiles)) {
      if (typeof char === 'string' && char && parseCellKey(key)) {
        tiles[key] = char[0];
      }
    }
  }
  return {
    id: typeof value.id === 'string' && value.id ? value.id : `layer-${index}-${Date.now().toString(36)}`,
    name: typeof value.name === 'string' && value.name ? value.name : `图层 ${index + 1}`,
    visible: value.visible !== false,
    locked: value.locked === true,
    opacity:
      typeof value.opacity === 'number' ? clamp(value.opacity, 0, 1) : 1,
    legend,
    tiles,
  };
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

  const initial = useMemo(() => {
    if (Array.isArray(data.layers) && data.layers.length > 0) {
      const migrated = data.layers
        .map((layer, index) => normalizeLayer(layer, index))
        .filter((layer): layer is LevelLayer => Boolean(layer));
      if (migrated.length > 0) return migrated;
    }
    return (
      migrateLevelLayers(data.rows, data.legend) ??
      migrateLevelLayers(normalizeLevel(data.rows, data.legend).rows, data.legend) ??
      [createLayer('地面')]
    );
    // 只在打开某个节点时初始化一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node.id]);

  const initialKey = useMemo(
    () => JSON.stringify({ label: data.label, layers: initial }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [node.id],
  );

  const [layers, setLayers] = useState<LevelLayer[]>(initial);
  const [activeLayerId, setActiveLayerId] = useState(initial[0]?.id ?? '');
  const [label, setLabel] = useState(data.label || t('2D 关卡'));
  const [tool, setTool] = useState<Tool>('brush');
  const [role, setRole] = useState('canvas');
  const [paintChar, setPaintChar] = useState('.');
  const [hover, setHover] = useState<Cell | null>(null);
  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [zoom, setZoom] = useState(18);
  const [camera, setCamera] = useState({ x: 0, y: 0 });
  const [rectDraft, setRectDraft] = useState<{
    from: Cell;
    to: Cell;
  } | null>(null);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [paletteOpen, setPaletteOpen] = useState(true);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const paintingRef = useRef(false);
  const panRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const lastCellRef = useRef<Cell | null>(null);
  const cameraRef = useRef(camera);
  const zoomRef = useRef(zoom);

  useEffect(() => {
    cameraRef.current = camera;
  }, [camera]);
  useEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);

  const activeLayer = useMemo(
    () => layers.find((layer) => layer.id === activeLayerId) ?? layers[0],
    [activeLayerId, layers],
  );

  const legend = useMemo(() => activeLayer?.legend ?? {}, [activeLayer]);

  const dirty = useMemo(
    () => JSON.stringify({ label, layers }) !== initialKey,
    [label, layers, initialKey],
  );

  const draftNode = useMemo(() => {
    const flat = flattenLayers(layers);
    return {
      ...node,
      data: {
        ...node.data,
        label,
        layers,
        rows: flat.rows,
        legend: flat.legend,
      },
    } as AppNode;
  }, [label, layers, node]);

  const pushHistory = useCallback(() => {
    setPast((current) => [
      ...current.slice(-(MAX_HISTORY - 1)),
      { layers: cloneLayers(layers) },
    ]);
    setFuture([]);
  }, [layers]);

  const undo = useCallback(() => {
    if (past.length === 0) return;
    const previous = past[past.length - 1];
    setPast(past.slice(0, -1));
    setFuture([...future, { layers: cloneLayers(layers) }]);
    setLayers(previous.layers);
    if (!previous.layers.some((layer) => layer.id === activeLayerId)) {
      setActiveLayerId(previous.layers[0]?.id ?? '');
    }
  }, [activeLayerId, future, layers, past]);

  const redo = useCallback(() => {
    if (future.length === 0) return;
    const next = future[future.length - 1];
    setFuture(future.slice(0, -1));
    setPast([...past, { layers: cloneLayers(layers) }]);
    setLayers(next.layers);
    if (!next.layers.some((layer) => layer.id === activeLayerId)) {
      setActiveLayerId(next.layers[0]?.id ?? '');
    }
  }, [activeLayerId, future, layers, past]);

  const updateActiveLayer = useCallback(
    (patch: Partial<LevelLayer>) => {
      setLayers((current) =>
        current.map((layer) =>
          layer.id === activeLayerId ? { ...layer, ...patch } : layer,
        ),
      );
    },
    [activeLayerId],
  );

  const updateLayer = useCallback(
    (id: string, patch: Partial<LevelLayer>) => {
      setLayers((current) =>
        current.map((layer) =>
          layer.id === id ? { ...layer, ...patch } : layer,
        ),
      );
    },
    [],
  );

  const chooseRole = useCallback(
    (nextRole: string) => {
      const char = charForRole(nextRole, legend);
      setRole(nextRole);
      setPaintChar(char);
      updateActiveLayer({ legend: { ...legend, [char]: nextRole } });
      setTool('brush');
    },
    [legend, updateActiveLayer],
  );

  const addLayer = useCallback(() => {
    const next = createLayer(t('图层 {n}', { n: layers.length + 1 }));
    setLayers((current) => [...current, next]);
    setActiveLayerId(next.id);
    setPast((current) => [
      ...current.slice(-(MAX_HISTORY - 1)),
      { layers: cloneLayers(layers) },
    ]);
    setFuture([]);
  }, [layers, t]);

  const removeLayer = useCallback(
    (id: string) => {
      if (layers.length <= 1) return;
      pushHistory();
      const next = layers.filter((layer) => layer.id !== id);
      setLayers(next);
      if (activeLayerId === id) setActiveLayerId(next[0]?.id ?? '');
    },
    [activeLayerId, layers, pushHistory],
  );

  const clearLayer = useCallback(() => {
    if (!window.confirm(t('清空当前图层？'))) return;
    pushHistory();
    updateActiveLayer({ tiles: {} });
  }, [pushHistory, t, updateActiveLayer]);

  const moveLayer = useCallback(
    (id: string, direction: -1 | 1) => {
      const index = layers.findIndex((layer) => layer.id === id);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= layers.length) return;
      pushHistory();
      const next = [...layers];
      const [layer] = next.splice(index, 1);
      next.splice(target, 0, layer);
      setLayers(next);
    },
    [layers, pushHistory],
  );

  // 打开编辑器时把地图适配到视口。
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const bounds = layersBounds(layers);
    const width = viewport.clientWidth || 640;
    const height = viewport.clientHeight || 420;
    if (!bounds) {
      // oxlint-disable-next-line react/set-state-in-effect
      setZoom(18);
      setCamera({ x: width / 2, y: height / 2 });
      return;
    }
    const worldWidth = bounds.maxX - bounds.minX + 1;
    const worldHeight = bounds.maxY - bounds.minY + 1;
    const nextZoom = clamp(
      Math.min((width - 48) / worldWidth, (height - 48) / worldHeight),
      MIN_SCALE,
      34,
    );
    // oxlint-disable-next-line react/set-state-in-effect
    setZoom(nextZoom);
    setCamera({
      x: width / 2 - ((bounds.minX + bounds.maxX + 1) / 2) * nextZoom,
      y: height / 2 - ((bounds.minY + bounds.maxY + 1) / 2) * nextZoom,
    });
    // 只在节点切换时做一次自动适配。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node.id]);

  const fitView = useCallback(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const bounds = layersBounds(layers);
    const width = viewport.clientWidth || 640;
    const height = viewport.clientHeight || 420;
    if (!bounds) {
      setZoom(18);
      setCamera({ x: width / 2, y: height / 2 });
      return;
    }
    const worldWidth = bounds.maxX - bounds.minX + 1;
    const worldHeight = bounds.maxY - bounds.minY + 1;
    const nextZoom = clamp(
      Math.min((width - 48) / worldWidth, (height - 48) / worldHeight),
      MIN_SCALE,
      MAX_SCALE,
    );
    setZoom(nextZoom);
    setCamera({
      x: width / 2 - ((bounds.minX + bounds.maxX + 1) / 2) * nextZoom,
      y: height / 2 - ((bounds.minY + bounds.maxY + 1) / 2) * nextZoom,
    });
  }, [layers]);

  const zoomAt = useCallback((factor: number, screenX?: number, screenY?: number) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const rect = viewport.getBoundingClientRect();
    const sx = screenX ?? rect.width / 2;
    const sy = screenY ?? rect.height / 2;
    const current = zoomRef.current;
    const next = clamp(current * factor, MIN_SCALE, MAX_SCALE);
    if (next === current) return;
    const cam = cameraRef.current;
    const worldX = (sx - cam.x) / current;
    const worldY = (sy - cam.y) / current;
    setZoom(next);
    setCamera({ x: sx - worldX * next, y: sy - worldY * next });
  }, []);

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose, t]);

  const save = useCallback(() => {
    const flat = flattenLayers(layers);
    onChange(node.id, {
      label: label.trim() || t('2D 关卡'),
      layers,
      rows: flat.rows,
      legend: flat.legend,
    });
    onClose();
  }, [label, layers, node.id, onChange, onClose, t]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (typing) return;
      if (event.code === 'Space') {
        event.preventDefault();
        setSpaceHeld(true);
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        if (event.shiftKey) redo();
        else undo();
      }
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
      }
      const key = event.key.toLowerCase();
      if (key === 'b') setTool('brush');
      if (key === 'e') setTool('eraser');
      if (key === 'g') setTool('fill');
      if (key === 'r') setTool('rect');
      if (key === 'i') setTool('picker');
      if (key === 'h') setTool('pan');
      if (event.key === '0') fitView();
      if (event.key === '+' || event.key === '=') zoomAt(1.15);
      if (event.key === '-') zoomAt(0.87);
      if (event.key === 'Escape') {
        setRectDraft(null);
        setSpaceHeld(false);
      }
    };
    const onKeyUp = (event: KeyboardEvent) => {
      if (event.code === 'Space') setSpaceHeld(false);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [active, fitView, leftOpen, redo, rightOpen, undo, zoomAt]);

  const cellFromPointer = useCallback((event: React.PointerEvent): Cell | null => {
    const viewport = viewportRef.current;
    if (!viewport) return null;
    const rect = viewport.getBoundingClientRect();
    const cam = cameraRef.current;
    const scale = zoomRef.current;
    const x = Math.floor((event.clientX - rect.left - cam.x) / scale);
    const y = Math.floor((event.clientY - rect.top - cam.y) / scale);
    return { x, y };
  }, []);

  const pickAt = useCallback(
    (cell: Cell) => {
      // 从上往下找第一个命中的可见图层。
      for (let index = layers.length - 1; index >= 0; index -= 1) {
        const layer = layers[index];
        if (!layer.visible) continue;
        const char = layer.tiles[cellKey(cell.x, cell.y)];
        if (!char) continue;
        const picked = roleForChar(char, layer.legend);
        if (!picked) continue;
        setRole(picked);
        setPaintChar(char);
        setActiveLayerId(layer.id);
        setTool('brush');
        return;
      }
      setTool('brush');
    },
    [layers],
  );

  const paintCells = useCallback(
    (cells: Cell[], char: string) => {
      const layer = activeLayer;
      if (!layer || layer.locked) return;
      setLayers((current) =>
        current.map((entry) => {
          if (entry.id !== layer.id) return entry;
          const tiles = { ...entry.tiles };
          for (const cell of cells) {
            const key = cellKey(cell.x, cell.y);
            if (char === ' ') delete tiles[key];
            else tiles[key] = char;
          }
          return { ...entry, tiles };
        }),
      );
    },
    [activeLayer],
  );

  const onPointerDown = (event: React.PointerEvent) => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    if (event.button === 1 || spaceHeld || tool === 'pan') {
      event.preventDefault();
      viewport.setPointerCapture(event.pointerId);
      panRef.current = {
        x: camera.x,
        y: camera.y,
        startX: event.clientX,
        startY: event.clientY,
      };
      return;
    }
    if (event.button !== 0) return;
    const cell = cellFromPointer(event);
    if (!cell) return;
    event.preventDefault();
    if (event.altKey || tool === 'picker') {
      pickAt(cell);
      return;
    }
    if (!activeLayer || activeLayer.locked) return;
    viewport.setPointerCapture(event.pointerId);
    pushHistory();
    if (tool === 'fill') {
      setLayers((current) =>
        current.map((layer) =>
          layer.id === activeLayer.id
            ? {
                ...layer,
                legend: { ...layer.legend, [paintChar]: role },
                tiles: floodFillLayer(layer, cell.x, cell.y, paintChar),
              }
            : layer,
        ),
      );
      return;
    }
    if (tool === 'rect') {
      setRectDraft({ from: cell, to: cell });
      return;
    }
    paintingRef.current = true;
    lastCellRef.current = cell;
    const char = tool === 'eraser' ? ' ' : paintChar;
    paintCells([cell], char);
  };

  const onPointerMove = (event: React.PointerEvent) => {
    const viewport = viewportRef.current;
    if (panRef.current) {
      const pan = panRef.current;
      setCamera({
        x: pan.x + (event.clientX - pan.startX),
        y: pan.y + (event.clientY - pan.startY),
      });
      return;
    }
    const cell = cellFromPointer(event);
    setHover(cell);
    if (rectDraft && cell) {
      setRectDraft({ ...rectDraft, to: cell });
      return;
    }
    if (!paintingRef.current || !cell || !viewport) return;
    const last = lastCellRef.current ?? cell;
    const cells = lineCells(last, cell);
    const char = tool === 'eraser' ? ' ' : paintChar;
    paintCells(cells, char);
    lastCellRef.current = cell;
  };

  const endStroke = (event: React.PointerEvent) => {
    const viewport = viewportRef.current;
    if (panRef.current) {
      panRef.current = null;
      viewport?.releasePointerCapture?.(event.pointerId);
      return;
    }
    if (rectDraft) {
      const { from, to } = rectDraft;
      const cells: Cell[] = [];
      const minX = Math.min(from.x, to.x);
      const maxX = Math.max(from.x, to.x);
      const minY = Math.min(from.y, to.y);
      const maxY = Math.max(from.y, to.y);
      for (let y = minY; y <= maxY; y += 1) {
        for (let x = minX; x <= maxX; x += 1) cells.push({ x, y });
      }
      paintCells(cells, tool === 'eraser' ? ' ' : paintChar);
      setRectDraft(null);
    }
    paintingRef.current = false;
    lastCellRef.current = null;
    viewport?.releasePointerCapture?.(event.pointerId);
  };

  // 画布渲染：背景、网格、所有可见图层、悬停格与矩形预览。
  useEffect(() => {
    const canvas = canvasRef.current;
    const viewport = viewportRef.current;
    if (!canvas || !viewport) return;

    const draw = () => {
      const width = viewport.clientWidth;
      const height = viewport.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio, 2);
      if (
        canvas.width !== Math.round(width * dpr) ||
        canvas.height !== Math.round(height * dpr)
      ) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const palette =
        getComputedStyle(document.documentElement).getPropertyValue('--surface-2').trim();
      ctx.fillStyle = palette || '#f6ecd8';
      ctx.fillRect(0, 0, width, height);

      const scale = zoom;
      const cam = camera;
      const edgeX = (cellX: number) => Math.round(cam.x + cellX * scale);
      const edgeY = (cellY: number) => Math.round(cam.y + cellY * scale);
      const startX = Math.floor(-cam.x / scale) - 1;
      const endX = Math.ceil((width - cam.x) / scale) + 1;
      const startY = Math.floor(-cam.y / scale) - 1;
      const endY = Math.ceil((height - cam.y) / scale) + 1;

      for (const layer of layers) {
        if (!layer.visible) continue;
        ctx.globalAlpha = layer.opacity;
        for (const [key, char] of Object.entries(layer.tiles)) {
          const cell = parseCellKey(key);
          if (!cell) continue;
          if (
            cell.x < startX ||
            cell.x > endX ||
            cell.y < startY ||
            cell.y > endY
          ) {
            continue;
          }
          const roleName = roleForChar(char, layer.legend);
          if (!roleName) continue;
          ctx.fillStyle = roleColor(roleName);
          // 用相邻边的差值画块，缩放后相邻块共享同一条边，不会出现缝隙。
          const x0 = edgeX(cell.x);
          const x1 = edgeX(cell.x + 1);
          const y0 = edgeY(cell.y);
          const y1 = edgeY(cell.y + 1);
          ctx.fillRect(
            x0,
            y0,
            Math.max(1, x1 - x0),
            Math.max(1, y1 - y0),
          );
        }
      }
      ctx.globalAlpha = 1;

      /*
       * 网格按缩放分级：
       * - 每 5 格一条主线，始终保留，负责对齐；
       * - 非整数缩放下隐藏细线，避免摩尔纹；
       * - 细线只在高缩放或接近 100% 时出现。
       */
      const majorStep = 5;
      const fractional = Math.abs(scale - Math.round(scale));
      const showMinor = scale >= 11 && fractional < 0.32;
      const majorStartX = Math.ceil(startX / majorStep) * majorStep;
      const majorStartY = Math.ceil(startY / majorStep) * majorStep;

      if (showMinor) {
        ctx.strokeStyle =
          scale >= 24 ? 'rgba(120, 96, 68, 0.14)' : 'rgba(120, 96, 68, 0.09)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let x = startX; x <= endX; x += 1) {
          if (x % majorStep === 0) continue;
          const px = edgeX(x) + 0.5;
          ctx.moveTo(px, 0);
          ctx.lineTo(px, height);
        }
        for (let y = startY; y <= endY; y += 1) {
          if (y % majorStep === 0) continue;
          const py = edgeY(y) + 0.5;
          ctx.moveTo(0, py);
          ctx.lineTo(width, py);
        }
        ctx.stroke();
      }

      ctx.strokeStyle =
        scale >= 24 ? 'rgba(120, 96, 68, 0.30)' : 'rgba(120, 96, 68, 0.22)';
      ctx.lineWidth = scale >= 24 ? 1.4 : 1.15;
      ctx.beginPath();
      for (let x = majorStartX; x <= endX; x += majorStep) {
        const px = edgeX(x) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, height);
      }
      for (let y = majorStartY; y <= endY; y += majorStep) {
        const py = edgeY(y) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(width, py);
      }
      ctx.stroke();

      // 原点坐标轴，方便判断负坐标区域。
      ctx.strokeStyle = 'rgba(120, 96, 68, 0.42)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.round(cam.x) + 0.5, 0);
      ctx.lineTo(Math.round(cam.x) + 0.5, height);
      ctx.moveTo(0, Math.round(cam.y) + 0.5);
      ctx.lineTo(width, Math.round(cam.y) + 0.5);
      ctx.stroke();

      if (rectDraft) {
        const minX = Math.min(rectDraft.from.x, rectDraft.to.x);
        const maxX = Math.max(rectDraft.from.x, rectDraft.to.x);
        const minY = Math.min(rectDraft.from.y, rectDraft.to.y);
        const maxY = Math.max(rectDraft.from.y, rectDraft.to.y);
        const x0 = edgeX(minX);
        const x1 = edgeX(maxX + 1);
        const y0 = edgeY(minY);
        const y1 = edgeY(maxY + 1);
        ctx.fillStyle = 'rgba(232, 181, 106, 0.28)';
        ctx.strokeStyle = 'rgba(160, 110, 50, 0.8)';
        ctx.lineWidth = 1.5;
        ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
        ctx.strokeRect(x0 + 0.5, y0 + 0.5, x1 - x0 - 1, y1 - y0 - 1);
      }

      if (hover) {
        const x0 = edgeX(hover.x);
        const x1 = edgeX(hover.x + 1);
        const y0 = edgeY(hover.y);
        const y1 = edgeY(hover.y + 1);
        // 整行 / 整列淡淡铺一层，远看也能追踪鼠标落在哪一格。
        ctx.fillStyle = 'rgba(201, 122, 62, 0.055)';
        ctx.fillRect(0, y0, width, Math.max(1, y1 - y0));
        ctx.fillRect(x0, 0, Math.max(1, x1 - x0), height);
        ctx.fillStyle = 'rgba(201, 122, 62, 0.12)';
        ctx.fillRect(x0, y0, Math.max(1, x1 - x0), Math.max(1, y1 - y0));
        ctx.strokeStyle = 'rgba(201, 122, 62, 0.92)';
        ctx.lineWidth = 2;
        ctx.strokeRect(
          x0 + 1,
          y0 + 1,
          Math.max(1, x1 - x0 - 2),
          Math.max(1, y1 - y0 - 2),
        );
      }
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(viewport);
    return () => observer.disconnect();
  }, [camera, hover, layers, rectDraft, zoom]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      const factor = event.deltaY < 0 ? 1.12 : 0.89;
      zoomAt(factor, event.clientX - rect.left, event.clientY - rect.top);
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  const importLevel = async (file: File) => {
    try {
      const parsed = JSON.parse(await file.text()) as {
        name?: unknown;
        rows?: unknown;
        legend?: unknown;
        layers?: unknown;
      };
      if (dirty && !window.confirm(t('导入会替换当前关卡，继续吗？'))) return;
      pushHistory();
      let nextLayers: LevelLayer[] = [];
      if (Array.isArray(parsed.layers) && parsed.layers.length > 0) {
        nextLayers = parsed.layers
          .map((layer, index) => normalizeLayer(layer, index))
          .filter((layer): layer is LevelLayer => Boolean(layer));
      }
      if (nextLayers.length === 0) {
        const rawRows = Array.isArray(parsed.rows)
          ? parsed.rows.filter((row): row is string => typeof row === 'string')
          : [];
        if (!rawRows.length) throw new Error(t('关卡文件里没有 rows 或 layers'));
        const rawLegend: Record<string, string> = {};
        if (parsed.legend && typeof parsed.legend === 'object') {
          for (const [key, value] of Object.entries(parsed.legend)) {
            if (typeof value === 'string') rawLegend[key] = value;
          }
        }
        nextLayers = migrateLevelLayers(rawRows, rawLegend) ?? [];
      }
      if (nextLayers.length === 0) throw new Error(t('关卡文件没有可用图层'));
      setLayers(nextLayers);
      setActiveLayerId(nextLayers[0].id);
      if (typeof parsed.name === 'string' && parsed.name.trim()) {
        setLabel(parsed.name.trim());
      }
      requestAnimationFrame(fitView);
    } catch (error) {
      window.alert(
        error instanceof Error ? error.message : t('关卡文件读取失败'),
      );
    }
  };

  const exportLevel = () => {
    const flat = flattenLayers(layers);
    const payload = {
      format: 'gamenote/level2d',
      version: 2,
      name: label.trim() || t('2D 关卡'),
      bounds: flat.bounds,
      legend: flat.legend,
      rows: flat.rows,
      layers,
    };
    const blob = new Blob([`${JSON.stringify(payload, null, 2)}\n`], {
      type: 'application/json',
    });
    void saveBlob(
      `${(label || 'level').replace(/[\\/:*?"<>|]+/g, '-')}.glevel.json`,
      blob,
    );
  };

  const tools: {
    id: Tool;
    label: string;
    icon: typeof Brush;
    key: string;
  }[] = [
    { id: 'brush', label: t('画笔'), icon: Brush, key: 'B' },
    { id: 'eraser', label: t('橡皮'), icon: Eraser, key: 'E' },
    { id: 'fill', label: t('填充'), icon: PaintBucket, key: 'G' },
    { id: 'rect', label: t('矩形'), icon: Square, key: 'R' },
    { id: 'picker', label: t('吸管'), icon: Pipette, key: 'I' },
    { id: 'pan', label: t('平移'), icon: Hand, key: 'H' },
  ];

  const bounds = layersBounds(layers);
  const totalTiles = layers.reduce(
    (count, layer) => count + Object.keys(layer.tiles).length,
    0,
  );
  const activeRole =
    LEVEL_ROLE_META.find((item) => item.role === role) ?? LEVEL_ROLE_META[0];
  const activeChar = charForRole(role, legend);
  const activeTileCount = activeLayer
    ? Object.values(activeLayer.tiles).filter((char) => char === activeChar)
        .length
    : 0;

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
      footerHint={t('无限地图 · 多图层 · 滚轮缩放 · 中键或空格拖动')}
      dirty={dirty}
      active={active}
      bodyClassName="level-editor-body level-2d-body"
      onOpenAi={() => setAiOpen((value) => !value)}
      ai={
        aiOpen ? (
          <AiDraftPanel
            node={draftNode}
            config={aiConfig}
            onClose={() => setAiOpen(false)}
            onApply={(proposal) => {
              if (proposal.format !== 'json' || !proposal.data) return;
              const proposed = proposal.data as {
                layers?: unknown;
                rows?: unknown;
                legend?: unknown;
                label?: unknown;
              };
              pushHistory();
              let nextLayers: LevelLayer[] = [];
              if (Array.isArray(proposed.layers) && proposed.layers.length) {
                nextLayers = proposed.layers
                  .map((layer, index) => normalizeLayer(layer, index))
                  .filter((layer): layer is LevelLayer => Boolean(layer));
              } else {
                const proposedRows = Array.isArray(proposed.rows)
                  ? proposed.rows.filter(
                      (row): row is string => typeof row === 'string',
                    )
                  : [];
                if (!proposedRows.length) return;
                const proposedLegend =
                  proposed.legend &&
                  typeof proposed.legend === 'object' &&
                  !Array.isArray(proposed.legend)
                    ? (proposed.legend as Record<string, string>)
                    : legend;
                nextLayers = migrateLevelLayers(proposedRows, proposedLegend) ?? [];
              }
              if (!nextLayers.length) return;
              setLayers(nextLayers);
              setActiveLayerId(nextLayers[0].id);
              if (typeof proposed.label === 'string' && proposed.label.trim()) {
                setLabel(proposed.label.trim());
              }
              requestAnimationFrame(fitView);
            }}
          />
        ) : undefined
      }
    >
      <div className="level-topbar">
        <label className="level-name">
          <span>{t('关卡名称')}</span>
          <input
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            placeholder={t('2D 关卡')}
          />
        </label>
        <div className="level-top-actions">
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
          <button
            className="level-tool"
            onClick={clearLayer}
            title={t('清空当前图层')}
          >
            <Trash2 size={14} />
            {t('清空')}
          </button>
          <span className="level-top-divider" />
          <button
            className={`level-tool ${leftOpen ? 'active' : ''}`}
            onClick={() => setLeftOpen((value) => !value)}
            title={t('显示 / 隐藏左侧工具（Tab）')}
          >
            <PanelLeft size={14} />
          </button>
          <button
            className={`level-tool ${rightOpen ? 'active' : ''}`}
            onClick={() => setRightOpen((value) => !value)}
            title={t('显示 / 隐藏右侧图层（Tab）')}
          >
            <PanelRight size={14} />
          </button>
        </div>
      </div>

      <div className="level-editor-columns">
        {leftOpen && (
          <aside className="level-editor-side level-side-left">
            <div className="level-tool-row level-tool-grid">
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
            </div>

            <div className="level-palette">
              <button
                type="button"
                className="level-palette-head"
                onClick={() => setPaletteOpen((value) => !value)}
              >
                <span className="level-side-title">{t('调色板')}</span>
                <ChevronDown
                  size={13}
                  className={paletteOpen ? '' : 'is-closed'}
                />
              </button>
              {paletteOpen &&
                LEVEL_ROLE_META.map((item) => {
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
                      <span className="level-palette-label">
                        {t(item.label)}
                      </span>
                      <code>{charForRole(item.role, legend)}</code>
                    </button>
                  );
                })}
            </div>

            <p className="level-hint">
              {t('滚轮缩放 · 空格 / 中键平移 · Alt 点击吸取角色')}
            </p>
          </aside>
        )}

        <main className="level-editor-main">
          <div className="level-grid-meta">
            <span>
              {hover
                ? t('坐标 {x}, {y}', { x: hover.x, y: hover.y })
                : t('把鼠标移到地图上查看坐标')}
            </span>
            <span>
              {t('缩放 {zoom}%', { zoom: Math.round((zoom / 18) * 100) })} ·{' '}
              {activeLayer?.name ?? t('没有图层')}
            </span>
          </div>
          <div
            className={`level-viewport tool-${tool} ${
              spaceHeld || tool === 'pan' ? 'is-panning' : ''
            } ${activeLayer?.locked ? 'is-locked' : ''}`}
            ref={viewportRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endStroke}
            onPointerCancel={endStroke}
            onPointerLeave={() => {
              paintingRef.current = false;
              setHover(null);
            }}
            onContextMenu={(event) => event.preventDefault()}
          >
            <canvas ref={canvasRef} className="level-canvas" />
            {hover && (
              <div
                className="level-cursor-tip"
                style={{
                  left: camera.x + (hover.x + 1) * zoom + 6,
                  top: camera.y + hover.y * zoom,
                }}
              >
                {hover.x}, {hover.y}
              </div>
            )}
            <div className="level-viewport-tip">
              {activeLayer?.locked
                ? t('当前图层已锁定')
                : rectDraft
                  ? t('松开完成矩形')
                  : t('拖动绘制 · Alt 吸取')}
            </div>
          </div>
        </main>

        {rightOpen && (
          <aside className="level-editor-side level-side-right">
            <div className="level-layers">
              <div className="level-layers-head">
                <span className="level-side-title">
                  <Layers size={12} /> {t('图层')}
                </span>
                <button
                  className="level-mini"
                  onClick={addLayer}
                  title={t('新建图层')}
                >
                  <Plus size={13} />
                </button>
              </div>
              <div className="level-layer-list">
                {[...layers].reverse().map((layer) => {
                  const isActive = layer.id === activeLayerId;
                  return (
                    <div
                      key={layer.id}
                      className={`level-layer ${isActive ? 'active' : ''}`}
                      onClick={() => setActiveLayerId(layer.id)}
                    >
                      <button
                        className="level-mini"
                        onClick={(event) => {
                          event.stopPropagation();
                          updateLayer(layer.id, {
                            visible: !layer.visible,
                          });
                        }}
                        title={
                          layer.visible ? t('隐藏图层') : t('显示图层')
                        }
                      >
                        {layer.visible ? (
                          <Eye size={13} />
                        ) : (
                          <EyeOff size={13} />
                        )}
                      </button>
                      <button
                        className="level-mini"
                        onClick={(event) => {
                          event.stopPropagation();
                          updateLayer(layer.id, { locked: !layer.locked });
                        }}
                        title={
                          layer.locked ? t('解锁图层') : t('锁定图层')
                        }
                      >
                        {layer.locked ? (
                          <Lock size={13} />
                        ) : (
                          <Unlock size={13} />
                        )}
                      </button>
                      <input
                        className="level-layer-name"
                        value={layer.name}
                        onChange={(event) =>
                          updateLayer(layer.id, {
                            name: event.target.value,
                          })
                        }
                        onClick={(event) => event.stopPropagation()}
                      />
                      <div className="level-layer-actions">
                        <button
                          className="level-mini"
                          onClick={(event) => {
                            event.stopPropagation();
                            moveLayer(layer.id, 1);
                          }}
                          title={t('上移图层')}
                        >
                          ↑
                        </button>
                        <button
                          className="level-mini"
                          onClick={(event) => {
                            event.stopPropagation();
                            moveLayer(layer.id, -1);
                          }}
                          title={t('下移图层')}
                        >
                          ↓
                        </button>
                        <button
                          className="level-mini danger"
                          onClick={(event) => {
                            event.stopPropagation();
                            removeLayer(layer.id);
                          }}
                          title={t('删除图层')}
                          disabled={layers.length <= 1}
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              {activeLayer ? (
                <label className="level-opacity">
                  <span>{t('不透明度')}</span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    value={Math.round(activeLayer.opacity * 100)}
                    onChange={(event) =>
                      updateLayer(activeLayer.id, {
                        opacity: Number(event.target.value) / 100,
                      })
                    }
                  />
                  <span>{Math.round(activeLayer.opacity * 100)}%</span>
                </label>
              ) : null}
            </div>

            <div className="level-inspector">
              <span className="level-side-title">{t('当前图块')}</span>
              <div className="level-inspector-row">
                <span
                  className="level-swatch"
                  style={{ background: activeRole?.color }}
                />
                <strong>{t(activeRole?.label ?? '')}</strong>
                <code>{activeChar}</code>
              </div>
              <small>
                {t('当前图层已用 {count} 个', { count: activeTileCount })}
              </small>
            </div>

            <div className="level-size">
              <span className="level-side-title">{t('地图范围')}</span>
              <small>
                {bounds
                  ? t('x {minX}…{maxX} · y {minY}…{maxY}', {
                      minX: bounds.minX,
                      maxX: bounds.maxX,
                      minY: bounds.minY,
                      maxY: bounds.maxY,
                    })
                  : t('还没有图块')}
              </small>
              <small>
                {t('{count} 个图块 · {layers} 个图层', {
                  count: totalTiles,
                  layers: layers.length,
                })}
              </small>
              <button className="level-tool" onClick={fitView}>
                {t('适配视图 (0)')}
              </button>
            </div>
          </aside>
        )}
      </div>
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
