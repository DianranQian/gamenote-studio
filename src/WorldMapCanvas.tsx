import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import {
  Crosshair,
  ImagePlus,
  MapPin,
  Plus,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MapRegion, MapRegionKind, WorldMapData } from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 世界地图画布：拖动标记、双击新建、底图、平移缩放、列表双向联动         */
/* ------------------------------------------------------------------ */

const WORLD_W = 1000;
const WORLD_H = 600;
const GRID = 20;

const KIND_COLOR: Record<MapRegionKind, string> = {
  city: '#cf755e',
  dungeon: '#a27f9b',
  field: '#7d9d62',
  poi: '#e2a94a',
};

const KIND_LABEL: Record<MapRegionKind, string> = {
  city: '城镇',
  dungeon: '副本',
  field: '区域',
  poi: '地点',
};

type View = { x: number; y: number; scale: number };

function clampPercent(value: number): number {
  return Math.max(0, Math.min(100, value));
}

function clampScale(value: number): number {
  return Math.min(3, Math.max(0.3, value));
}

export function WorldMapCanvas({
  data,
  selectedId,
  onSelect,
  onChange,
}: {
  data: WorldMapData;
  selectedId?: string;
  onSelect?: (id: string) => void;
  onChange: (patch: Partial<WorldMapData>) => void;
}) {
  const regions = useMemo(
    () => (Array.isArray(data.regions) ? data.regions : []),
    [data.regions],
  );
  const viewportRef = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ x: 0, y: 0, scale: 1 });
  const viewRef = useRef(view);
  const [spaceHeld, setSpaceHeld] = useState(false);
  const [notice, setNotice] = useState('');
  const noticeTimer = useRef<number | null>(null);
  const stopInteraction = useRef<(() => void) | null>(null);
  const imageRef = useRef<HTMLInputElement>(null);
  const regionsRef = useRef(regions);

  useEffect(() => {
    viewRef.current = view;
  }, [view]);

  useEffect(() => {
    regionsRef.current = regions;
  }, [regions]);

  useEffect(
    () => () => {
      stopInteraction.current?.();
      if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    },
    [],
  );

  const notify = useCallback((message: string) => {
    setNotice(message);
    if (noticeTimer.current !== null) window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(''), 2600);
  }, []);

  const toWorld = useCallback((clientX: number, clientY: number) => {
    const rect = viewportRef.current?.getBoundingClientRect();
    const current = viewRef.current;
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - current.x) / current.scale,
      y: (clientY - rect.top - current.y) / current.scale,
    };
  }, []);

  const zoomAt = useCallback((factor: number, sx: number, sy: number) => {
    setView((current) => {
      const scale = clampScale(current.scale * factor);
      if (scale === current.scale) return current;
      const worldX = (sx - current.x) / current.scale;
      const worldY = (sy - current.y) / current.scale;
      return { scale, x: sx - worldX * scale, y: sy - worldY * scale };
    });
  }, []);

  const fitView = useCallback(() => {
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!rect?.width || !rect?.height) return;
    const scale = clampScale(
      Math.min((rect.width - 16) / WORLD_W, (rect.height - 16) / WORLD_H, 1.4),
    );
    setView({
      scale,
      x: (rect.width - WORLD_W * scale) / 2,
      y: (rect.height - WORLD_H * scale) / 2,
    });
  }, []);

  useEffect(() => {
    fitView();
    // 打开时适配一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // 列表选中某个地点时，高亮并把它带进视口。
  useEffect(() => {
    if (!selectedId) return;
    const region = regionsRef.current.find((entry) => entry.id === selectedId);
    const rect = viewportRef.current?.getBoundingClientRect();
    if (!region || !rect) return;
    const current = viewRef.current;
    const px = (region.x / 100) * WORLD_W * current.scale + current.x;
    const py = (region.y / 100) * WORLD_H * current.scale + current.y;
    if (px < 40 || px > rect.width - 40 || py < 40 || py > rect.height - 40) {
      setView({
        ...current,
        x: rect.width / 2 - (region.x / 100) * WORLD_W * current.scale,
        y: rect.height / 2 - (region.y / 100) * WORLD_H * current.scale,
      });
    }
  }, [selectedId]);

  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = viewport.getBoundingClientRect();
      if (event.ctrlKey || event.metaKey) {
        zoomAt(
          Math.exp(-event.deltaY * 0.0015),
          event.clientX - rect.left,
          event.clientY - rect.top,
        );
      } else {
        setView((current) => ({
          ...current,
          x: current.x - event.deltaX,
          y: current.y - event.deltaY,
        }));
      }
    };
    viewport.addEventListener('wheel', onWheel, { passive: false });
    return () => viewport.removeEventListener('wheel', onWheel);
  }, [zoomAt]);

  useEffect(() => {
    const down = (event: KeyboardEvent) => {
      if (event.code === 'Space') setSpaceHeld(true);
    };
    const up = (event: KeyboardEvent) => {
      if (event.code === 'Space') setSpaceHeld(false);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, []);

  const startPan = useCallback((event: ReactPointerEvent) => {
    event.preventDefault();
    const start = { x: event.clientX, y: event.clientY };
    const origin = { ...viewRef.current };
    const move = (moveEvent: PointerEvent) => {
      setView({
        ...origin,
        x: origin.x + moveEvent.clientX - start.x,
        y: origin.y + moveEvent.clientY - start.y,
      });
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      stopInteraction.current = null;
    };
    stopInteraction.current?.();
    stopInteraction.current = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  }, []);

  const moveRegion = useCallback(
    (region: MapRegion, x: number, y: number) => {
      onChange({
        regions: regionsRef.current.map((entry) =>
          entry.id === region.id
            ? {
                ...entry,
                x: Math.round(clampPercent(x) * 10) / 10,
                y: Math.round(clampPercent(y) * 10) / 10,
              }
            : entry,
        ),
      });
    },
    [onChange],
  );

  const onMarkerPointerDown = useCallback(
    (event: ReactPointerEvent, region: MapRegion) => {
      if (event.button !== 0 || spaceHeld) {
        if (event.button === 1 || spaceHeld) startPan(event);
        return;
      }
      event.stopPropagation();
      onSelect?.(region.id);
      const start = toWorld(event.clientX, event.clientY);
      const origin = { x: region.x, y: region.y };
      const move = (moveEvent: PointerEvent) => {
        const point = toWorld(moveEvent.clientX, moveEvent.clientY);
        moveRegion(
          region,
          origin.x + ((point.x - start.x) / WORLD_W) * 100,
          origin.y + ((point.y - start.y) / WORLD_H) * 100,
        );
      };
      const up = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        stopInteraction.current = null;
      };
      stopInteraction.current?.();
      stopInteraction.current = () => {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
    },
    [moveRegion, onSelect, spaceHeld, startPan, toWorld],
  );

  const addRegionAt = useCallback(
    (x: number, y: number) => {
      const region: MapRegion = {
        id: `region-${crypto.randomUUID()}`,
        name: t('新地点'),
        kind: 'poi',
        x: Math.round(clampPercent(x) * 10) / 10,
        y: Math.round(clampPercent(y) * 10) / 10,
      };
      onChange({ regions: [...regionsRef.current, region] });
      onSelect?.(region.id);
    },
    [onChange, onSelect],
  );

  const removeSelected = useCallback(() => {
    if (!selectedId) return;
    onChange({
      regions: regionsRef.current.filter((entry) => entry.id !== selectedId),
    });
    onSelect?.('');
  }, [onChange, onSelect, selectedId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest('input, textarea, select, [contenteditable="true"]')) {
        return;
      }
      if (
        (event.key === 'Delete' || event.key === 'Backspace') &&
        selectedId
      ) {
        event.preventDefault();
        removeSelected();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [removeSelected, selectedId]);

  const importImage = useCallback(
    async (file: File) => {
      if (file.size > 2 * 1024 * 1024) {
        notify(t('底图请小于 2 MB，或改用外部图片链接'));
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onChange({ mapImage: reader.result });
        }
      };
      reader.readAsDataURL(file);
    },
    [notify, onChange],
  );

  return (
    <div className="world-map-canvas">
      <div className="design-canvas-toolbar">
        <button
          type="button"
          onClick={() => addRegionAt(50, 50)}
          title={t('添加地点')}
        >
          <Plus size={13} />
          {t('地点')}
        </button>
        <button
          type="button"
          onClick={() => imageRef.current?.click()}
          title={t('导入地图底图')}
        >
          <ImagePlus size={13} />
          {t('底图')}
        </button>
        {data.mapImage && (
          <button
            type="button"
            onClick={() => onChange({ mapImage: undefined })}
            title={t('移除底图')}
          >
            <X size={13} />
          </button>
        )}
        {selectedId && (
          <button type="button" onClick={removeSelected} title={t('删除地点')}>
            <Trash2 size={13} />
          </button>
        )}
        <span className="design-canvas-divider" />
        <button
          type="button"
          onClick={() =>
            zoomAt(
              1 / 1.2,
              (viewportRef.current?.clientWidth ?? 0) / 2,
              (viewportRef.current?.clientHeight ?? 0) / 2,
            )
          }
          title={t('缩小')}
        >
          <ZoomOut size={13} />
        </button>
        <span className="design-zoom-value">{Math.round(view.scale * 100)}%</span>
        <button
          type="button"
          onClick={() =>
            zoomAt(
              1.2,
              (viewportRef.current?.clientWidth ?? 0) / 2,
              (viewportRef.current?.clientHeight ?? 0) / 2,
            )
          }
          title={t('放大')}
        >
          <ZoomIn size={13} />
        </button>
        <button type="button" onClick={fitView} title={t('适配视图')}>
          <Crosshair size={13} />
        </button>
        <span className="design-canvas-hint">
          {t('拖动标记改位置 · 双击空白新建地点 · 空格 / 中键平移 · Ctrl+滚轮缩放')}
        </span>
        <input
          ref={imageRef}
          type="file"
          accept="image/*"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = '';
            if (file) void importImage(file);
          }}
        />
      </div>

      <div
        ref={viewportRef}
        className={`design-canvas-viewport world-map-viewport ${
          spaceHeld ? 'is-panning' : ''
        }`}
        onPointerDown={(event) => {
          if (event.button === 1 || spaceHeld) {
            startPan(event);
            return;
          }
          onSelect?.('');
        }}
        onDoubleClick={(event) => {
          if ((event.target as HTMLElement).closest('[data-map-region]')) {
            return;
          }
          const rect = viewportRef.current?.getBoundingClientRect();
          if (!rect) return;
          const point = toWorld(event.clientX, event.clientY);
          addRegionAt((point.x / WORLD_W) * 100, (point.y / WORLD_H) * 100);
        }}
        style={{
          backgroundSize: `${GRID * view.scale}px ${GRID * view.scale}px`,
          backgroundPosition: `${view.x}px ${view.y}px`,
        }}
      >
        <div
          className="design-canvas-world world-map-world"
          style={{
            width: WORLD_W,
            height: WORLD_H,
            transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})`,
          }}
        >
          {data.mapImage ? (
            <img
              className="world-map-base"
              src={data.mapImage}
              alt=""
              draggable={false}
            />
          ) : (
            <div className="world-map-terrain">
              <span className="terrain-water" />
              <span className="terrain-forest" />
              <span className="terrain-hills" />
              <span className="terrain-sand" />
            </div>
          )}

          {regions.map((region) => {
            const selected = region.id === selectedId;
            return (
              <div
                key={region.id}
                data-map-region={region.id}
                className={`world-map-marker kind-${region.kind} ${
                  selected ? 'is-selected' : ''
                }`}
                style={{
                  left: `${region.x}%`,
                  top: `${region.y}%`,
                  ['--marker-color' as string]: KIND_COLOR[region.kind],
                }}
                onPointerDown={(event) => onMarkerPointerDown(event, region)}
                title={`${region.name} · ${t(KIND_LABEL[region.kind])} (${region.x}%, ${region.y}%)`}
              >
                <span className="world-map-pin">
                  <MapPin size={13} />
                </span>
                <span className="world-map-name">{region.name}</span>
              </div>
            );
          })}
        </div>

        {notice && <div className="design-canvas-notice">{notice}</div>}
      </div>
    </div>
  );
}
