import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Copy,
  Minus,
  Pause,
  PersonStanding,
  Play,
  Plus,
  Redo2,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import type { AppNode, SourceRef, Sprite2DData, SpriteClip } from './types';
import { EditorShell } from './EditorShell';
import { useProjectAsset } from './project-assets';
import { useI18n } from './lib/i18n';
import { useEditorDraft } from './lib/editor-draft';
import { readSpriteFile } from './lib/image';
import {
  clampSpriteClip,
  clampSpriteClips,
  makeSpriteClip,
  normalizeSpriteClips,
  spriteActiveClip,
  spriteFrameRect,
  spriteLegacyPatch,
  spritePreviewScale,
  SPRITE_ZOOM_STEPS,
  spriteSheetRows,
  type SpriteZoom,
} from './lib/sprite';

type SpriteEditorProps = {
  node: AppNode;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  active?: boolean;
};

type SpriteDraft = {
  label: string;
  name: string;
  src: string;
  ref?: SourceRef;
  columns: number;
  frameWidth: number;
  frameHeight: number;
  clips: SpriteClip[];
  activeClipId: string;
};

const TEXT_ENTRY = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function formatScale(value: number): string {
  if (Number.isInteger(value)) return String(value);
  return value.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
}

export function SpriteEditor({
  node,
  onChange,
  onClose,
  active = true,
}: SpriteEditorProps) {
  const { t } = useI18n();
  const data = node.data as Sprite2DData;
  const initial = useMemo<SpriteDraft>(() => {
    const clips = normalizeSpriteClips(data);
    const activeClip = spriteActiveClip(data);
    return {
      label: data.label || t('精灵动画'),
      name: data.name || data.label || t('精灵动画'),
      src: data.src || '',
      ref: data.ref,
      columns: Math.max(1, Math.round(data.columns || 4)),
      frameWidth: Math.max(1, Math.round(data.frameWidth || 32)),
      frameHeight: Math.max(1, Math.round(data.frameHeight || 32)),
      clips,
      activeClipId: activeClip.id,
    };
    // 只在打开某个节点时初始化一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node.id]);

  const {
    draft,
    dirty,
    canUndo,
    canRedo,
    update,
    undo,
    redo,
  } = useEditorDraft(initial);

  const projectAsset = useProjectAsset(draft.ref);
  const spriteSrc = projectAsset.src || draft.src;

  const activeClip =
    draft.clips.find((clip) => clip.id === draft.activeClipId) ??
    draft.clips[0];
  const rowCount = Math.max(
    1,
    spriteSheetRows(draft, draft.columns),
  );

  const [playing, setPlaying] = useState(true);
  const [frameState, setFrameState] = useState(0);
  const [zoom, setZoom] = useState<SpriteZoom>('fit');
  const [previewScale, setPreviewScale] = useState(1);
  const frame = Math.min(frameState, activeClip.count - 1);
  const frameRef = useRef(0);
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const [imageReady, setImageReady] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);

  const setFrameValue = useCallback((next: number) => {
    const value = Math.max(0, Math.min(activeClip.count - 1, next));
    frameRef.current = value;
    setFrameState(value);
  }, [activeClip.count]);

  useEffect(() => {
    if (!spriteSrc) {
      imageRef.current = null;
      return;
    }
    const image = new Image();
    image.decoding = 'async';
    image.onload = () => {
      imageRef.current = image;
      setImageReady((value) => value + 1);
    };
    image.src = spriteSrc;
    return () => {
      image.onload = null;
    };
  }, [spriteSrc]);

  useEffect(() => {
    if (!playing || !spriteSrc) return;
    let animation = 0;
    let last = -1;
    const start =
      performance.now() -
      (frameRef.current / Math.max(1, activeClip.fps)) * 1000;

    const tick = (now: number) => {
      animation = requestAnimationFrame(tick);
      if (!activeClip.loop && frameRef.current >= activeClip.count - 1) {
        setPlaying(false);
        return;
      }
      const elapsed = Math.max(0, now - start) / 1000;
      const index = Math.floor(elapsed * activeClip.fps);
      const next = activeClip.loop
        ? index % activeClip.count
        : Math.min(activeClip.count - 1, index);
      if (next !== last) {
        last = next;
        frameRef.current = next;
        setFrameState(next);
      }
    };
    animation = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animation);
  }, [
    activeClip.count,
    activeClip.fps,
    activeClip.loop,
    spriteSrc,
    playing,
  ]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = stageRef.current;
    if (!canvas || !host) return;

    const draw = () => {
      const width = host.clientWidth;
      const height = host.clientHeight;
      if (!width || !height) return;
      const dpr = Math.min(window.devicePixelRatio, 2);
      const pixelWidth = Math.round(width * dpr);
      const pixelHeight = Math.round(height * dpr);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
        canvas.style.width = `${width}px`;
        canvas.style.height = `${height}px`;
      }

      const context = canvas.getContext('2d');
      if (!context) return;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingEnabled = false;

      const image = imageRef.current;
      if (!image || !image.complete || image.naturalWidth === 0) return;

      const rect = spriteFrameRect(
        activeClip,
        frame,
        draft.columns,
        draft.frameWidth,
        draft.frameHeight,
      );
      const cssScale = spritePreviewScale(
        width,
        height,
        draft.frameWidth,
        draft.frameHeight,
        zoom,
      );
      const scale = cssScale * dpr;
      const drawWidth = draft.frameWidth * scale;
      const drawHeight = draft.frameHeight * scale;
      canvas.dataset.previewScale = String(cssScale);
      setPreviewScale((current) =>
        current === cssScale ? current : cssScale,
      );
      context.drawImage(
        image,
        rect.sx,
        rect.sy,
        rect.sw,
        rect.sh,
        Math.round((canvas.width - drawWidth) / 2),
        Math.round((canvas.height - drawHeight) / 2),
        Math.round(drawWidth),
        Math.round(drawHeight),
      );
    };

    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(host);
    return () => observer.disconnect();
  }, [
    activeClip,
    draft.columns,
    draft.frameHeight,
    draft.frameWidth,
    spriteSrc,
    frame,
    imageReady,
    zoom,
  ]);

  const updateClip = useCallback(
    (id: string, patch: Partial<SpriteClip>) => {
      update((current) => ({
        ...current,
        clips: current.clips.map((clip) =>
          clip.id === id
            ? clampSpriteClip({ ...clip, ...patch }, current.columns)
            : clip,
        ),
      }));
    },
    [update],
  );

  const setColumns = useCallback(
    (value: number) => {
      const columns = clampInt(value, 1, 64);
      update((current) => ({
        ...current,
        columns,
        clips: clampSpriteClips(current.clips, columns),
      }));
    },
    [update],
  );

  const stepZoom = useCallback(
    (direction: -1 | 1) => {
      const candidates = SPRITE_ZOOM_STEPS.filter((step) =>
        direction > 0
          ? step > previewScale + 0.001
          : step < previewScale - 0.001,
      );
      const next =
        direction > 0
          ? candidates[0]
          : candidates[candidates.length - 1];
      if (next !== undefined) setZoom(next);
    },
    [previewScale],
  );

  const zoomAtMin = previewScale <= SPRITE_ZOOM_STEPS[0] + 0.001;
  const zoomAtMax =
    previewScale >= SPRITE_ZOOM_STEPS[SPRITE_ZOOM_STEPS.length - 1] - 0.001;

  const resetPlayhead = useCallback(() => {
    frameRef.current = 0;
    setFrameState(0);
  }, []);

  const selectClip = useCallback(
    (id: string) => {
      resetPlayhead();
      setPlaying(true);
      update({ activeClipId: id });
    },
    [resetPlayhead, update],
  );

  const addClip = useCallback(() => {
    const row = Math.max(...draft.clips.map((clip) => clip.row + 1), 0);
    const clip = makeSpriteClip({
      name: t('动作 {n}', { n: draft.clips.length + 1 }),
      row,
      from: 0,
      count: Math.min(4, draft.columns),
      fps: activeClip.fps,
      loop: activeClip.loop,
    });
    resetPlayhead();
    update({
      clips: [...draft.clips, clip],
      activeClipId: clip.id,
    });
  }, [
    activeClip.fps,
    activeClip.loop,
    draft.clips,
    draft.columns,
    resetPlayhead,
    t,
    update,
  ]);

  const duplicateClip = useCallback(() => {
    const copy = {
      ...activeClip,
      id: `clip-${crypto.randomUUID()}`,
      name: t('{name} 副本', { name: activeClip.name }),
    };
    resetPlayhead();
    update({
      clips: [...draft.clips, copy],
      activeClipId: copy.id,
    });
  }, [activeClip, draft.clips, resetPlayhead, t, update]);

  const deleteClip = useCallback(() => {
    if (draft.clips.length <= 1) return;
    const index = draft.clips.findIndex((clip) => clip.id === activeClip.id);
    const next = draft.clips.filter((clip) => clip.id !== activeClip.id);
    resetPlayhead();
    update({
      clips: next,
      activeClipId:
        next[Math.min(index, next.length - 1)]?.id ?? next[0].id,
    });
  }, [activeClip.id, draft.clips, resetPlayhead, update]);

  const applyImage = useCallback(
    async (file: File) => {
      try {
        const patch = await readSpriteFile(file, {
          columns: draft.columns,
          rows: rowCount,
        });
        update((current) => ({
          ...current,
          src: patch.src,
          ref: undefined,
          name: patch.name,
          label: current.label || patch.name,
          columns: patch.columns,
          frameWidth: patch.frameWidth,
          frameHeight: patch.frameHeight,
        }));
        frameRef.current = 0;
        setFrameState(0);
      } catch (error) {
        window.alert(
          error instanceof Error ? error.message : t('精灵图读取失败'),
        );
      }
    },
    [draft.columns, rowCount, t, update],
  );

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose, t]);

  const save = useCallback(() => {
    const clips = clampSpriteClips(
      draft.clips.length ? draft.clips : normalizeSpriteClips(data),
      draft.columns,
    );
    onChange(node.id, {
      label: draft.label.trim() || t('精灵动画'),
      name: draft.name.trim() || draft.label.trim() || t('精灵动画'),
      src: draft.src,
      ref: draft.ref,
      columns: draft.columns,
      frameWidth: draft.frameWidth,
      frameHeight: draft.frameHeight,
      ...spriteLegacyPatch(clips, draft.activeClipId),
    });
    onClose();
  }, [data, draft, node.id, onChange, onClose, t]);

  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        (target && TEXT_ENTRY.has(target.tagName)) || target?.isContentEditable;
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
        return;
      }
      if (event.code === 'Space') {
        event.preventDefault();
        setPlaying((value) => !value);
        return;
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        setPlaying(false);
        setFrameValue(frameRef.current - 1);
      }
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        setPlaying(false);
        setFrameValue(frameRef.current + 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, redo, setFrameValue, undo]);

  const thumbScale = 58 / Math.max(1, draft.frameHeight);
  const thumbWidth = Math.max(22, Math.round(draft.frameWidth * thumbScale));
  const thumbHeight = Math.max(22, Math.round(draft.frameHeight * thumbScale));
  const sheetWidth = draft.columns * draft.frameWidth * thumbScale;
  const sheetHeight = rowCount * draft.frameHeight * thumbScale;
  const timeline = Array.from({ length: activeClip.count }, (_, index) => index);

  return (
    <EditorShell
      title={t('精灵动画编辑器')}
      icon={<PersonStanding size={15} />}
      typeClass="type-sprite2d"
      ariaLabel={t('精灵动画编辑器')}
      source={
        spriteSrc
          ? `${draft.columns} × ${rowCount} ${t('格')} · ${activeClip.name}`
          : t('先导入一张整帧图')
      }
      panelClassName="text-editor"
      className="sprite-editor"
      bodyClassName="sprite-editor-body"
      onClose={close}
      onSave={save}
      saveLabel={t('保存精灵')}
      footerHint={t(
        '空格播放 / 暂停 · ← → 切帧 · 每个动作取图集同一行的一段连续帧',
      )}
      dirty={dirty}
      active={active}
    >
      <aside className="sprite-side">
        <label className="level-name">
          <span>{t('名称')}</span>
          <input
            value={draft.label}
            onChange={(event) =>
              update({ label: event.target.value, name: event.target.value })
            }
            placeholder={t('精灵动画')}
          />
        </label>

        <div>
          <span className="level-side-title">{t('精灵图')}</span>
          <div className="level-tool-row">
            <button
              className="level-tool"
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={14} />
              {spriteSrc ? t('替换图片') : t('导入图片')}
            </button>
          </div>
          {spriteSrc && (
            <p className="sprite-file-hint" title={draft.name}>
              {draft.name}
            </p>
          )}
          {draft.ref && (
            <p className="sprite-file-hint" title={draft.ref.path}>
              {t('引用：{path}', { path: draft.ref.path })}
            </p>
          )}
          <p className="sprite-file-hint">
            {t('从资源库把 PNG 拖到节点上即可改为引用，不会复制文件。')}
          </p>
        </div>

        <div>
          <span className="level-side-title">{t('图集切分')}</span>
          <div className="sprite-grid-fields">
            <label>
              <span>{t('列数')}</span>
              <input
                type="number"
                min={1}
                max={64}
                value={draft.columns}
                onChange={(event) =>
                  setColumns(Number(event.target.value) || 1)
                }
              />
            </label>
            <label>
              <span>{t('单帧宽')}</span>
              <input
                type="number"
                min={1}
                value={draft.frameWidth}
                onChange={(event) =>
                  update({
                    frameWidth: clampInt(Number(event.target.value), 1, 4096),
                  })
                }
              />
            </label>
            <label>
              <span>{t('单帧高')}</span>
              <input
                type="number"
                min={1}
                value={draft.frameHeight}
                onChange={(event) =>
                  update({
                    frameHeight: clampInt(Number(event.target.value), 1, 4096),
                  })
                }
              />
            </label>
          </div>
          <p className="sprite-file-hint">
            {t('{columns} 列 · {rows} 行', {
              columns: draft.columns,
              rows: rowCount,
            })}
          </p>
        </div>

        <div className="sprite-clips">
          <div className="sprite-clips-head">
            <span className="level-side-title">{t('动作 / 方向')}</span>
            <button
              className="level-tool"
              onClick={addClip}
              title={t('添加动作')}
            >
              <Plus size={13} />
            </button>
          </div>
          <div className="sprite-clip-list">
            {draft.clips.map((clip) => (
              <button
                key={clip.id}
                className={`sprite-clip ${
                  clip.id === activeClip.id ? 'active' : ''
                }`}
                onClick={() => selectClip(clip.id)}
              >
                <span className="sprite-clip-name">{clip.name}</span>
                <code>
                  {t('行 {row} · {count} 帧', {
                    row: clip.row + 1,
                    count: clip.count,
                  })}
                </code>
              </button>
            ))}
          </div>
        </div>
      </aside>

      <main className="sprite-main">
        <div ref={stageRef} className="sprite-stage">
          <canvas ref={canvasRef} className="sprite-stage-canvas" />
          <div className="sprite-stage-zoom">
            <button
              className="level-tool"
              onClick={() => stepZoom(-1)}
              disabled={!spriteSrc || zoomAtMin}
              title={t('缩小预览')}
              aria-label={t('缩小预览')}
            >
              <Minus size={12} />
            </button>
            <button
              className={`level-tool sprite-zoom-fit ${
                zoom === 'fit' ? 'active' : ''
              }`}
              onClick={() => setZoom('fit')}
              disabled={!spriteSrc}
              title={t('适应窗口')}
              aria-label={t('适应窗口')}
            >
              {t('适应')}
            </button>
            <button
              className="level-tool"
              onClick={() => stepZoom(1)}
              disabled={!spriteSrc || zoomAtMax}
              title={t('放大预览')}
              aria-label={t('放大预览')}
            >
              <Plus size={12} />
            </button>
            <span className="sprite-stage-zoom-value">
              {formatScale(previewScale)}×
            </span>
          </div>
          {!spriteSrc && (
            <button
              className="sprite-stage-empty"
              onClick={() => fileRef.current?.click()}
            >
              <PersonStanding size={34} />
              <strong>
                {projectAsset.missing ? t('引用的图片找不到了') : t('导入精灵图')}
              </strong>
              <span>
                {projectAsset.missing && draft.ref
                  ? draft.ref.path
                  : t('把整张帧图拖进来，或点这里选择')}
              </span>
            </button>
          )}
          <div className="sprite-stage-meta">
            <span>{activeClip.name}</span>
            <span>
              {frame + 1} / {activeClip.count}
            </span>
          </div>
        </div>

        <div className="sprite-playback">
          <button
            className="level-tool"
            onClick={() => {
              setPlaying(false);
              setFrameValue(frameRef.current - 1);
            }}
            title={t('上一帧')}
          >
            <ChevronLeft size={14} />
          </button>
          <button
            className="level-tool sprite-play"
            onClick={() => setPlaying((value) => !value)}
            disabled={!spriteSrc}
          >
            {playing ? <Pause size={14} /> : <Play size={14} />}
            {playing ? t('暂停') : t('播放')}
          </button>
          <button
            className="level-tool"
            onClick={() => {
              setPlaying(false);
              setFrameValue(frameRef.current + 1);
            }}
            title={t('下一帧')}
          >
            <ChevronRight size={14} />
          </button>
          <label className="sprite-playback-loop">
            <input
              type="checkbox"
              checked={activeClip.loop}
              onChange={(event) =>
                updateClip(activeClip.id, { loop: event.target.checked })
              }
            />
            <span>{t('循环')}</span>
          </label>
          <span className="sprite-playback-meta">
            {activeClip.fps} FPS · {activeClip.count} {t('帧')}
          </span>
        </div>

        <div className="sprite-timeline" aria-label={t('时间轴')}>
          {timeline.map((index) => {
            const rect = spriteFrameRect(
              activeClip,
              index,
              draft.columns,
              draft.frameWidth,
              draft.frameHeight,
            );
            return (
              <button
                key={index}
                className={`sprite-timeline-frame ${
                  index === frame ? 'active' : ''
                }`}
                onClick={() => {
                  setPlaying(false);
                  setFrameValue(index);
                }}
                title={t('第 {n} 帧', { n: index + 1 })}
                style={
                  spriteSrc
                    ? {
                        width: thumbWidth,
                        height: thumbHeight,
                        backgroundImage: `url(${spriteSrc})`,
                        backgroundSize: `${sheetWidth}px ${sheetHeight}px`,
                        backgroundPosition: `-${
                          rect.col * draft.frameWidth * thumbScale
                        }px -${rect.row * draft.frameHeight * thumbScale}px`,
                      }
                    : { width: thumbWidth, height: thumbHeight }
                }
              >
                {index + 1}
              </button>
            );
          })}
        </div>
      </main>

      <aside className="sprite-side sprite-side-right">
        <div>
          <span className="level-side-title">{t('当前动作')}</span>
          <div className="sprite-selected-actions">
            <button className="level-tool" onClick={duplicateClip}>
              <Copy size={13} />
              {t('复制')}
            </button>
            <button
              className="level-tool"
              onClick={deleteClip}
              disabled={draft.clips.length <= 1}
            >
              <Trash2 size={13} />
              {t('删除')}
            </button>
          </div>
        </div>

        <label className="level-name">
          <span>{t('动作名称')}</span>
          <input
            value={activeClip.name}
            onChange={(event) =>
              updateClip(activeClip.id, { name: event.target.value })
            }
          />
        </label>

        <div className="sprite-grid-fields">
          <label>
            <span>{t('所在行')}</span>
            <input
              type="number"
              min={1}
              value={activeClip.row + 1}
              onChange={(event) =>
                updateClip(activeClip.id, {
                  row: clampInt(Number(event.target.value) - 1, 0, 512),
                })
              }
            />
          </label>
          <label>
            <span>{t('起始帧')}</span>
            <input
              type="number"
              min={1}
              max={draft.columns}
              value={activeClip.from + 1}
              onChange={(event) =>
                updateClip(activeClip.id, {
                  from: clampInt(Number(event.target.value) - 1, 0, draft.columns - 1),
                })
              }
            />
          </label>
          <label>
            <span>{t('帧数')}</span>
            <input
              type="number"
              min={1}
              max={512}
              value={activeClip.count}
              onChange={(event) =>
                updateClip(activeClip.id, {
                  count: clampInt(Number(event.target.value), 1, 512),
                })
              }
            />
          </label>
        </div>

        <label className="field">
          <span>
            {t('播放速度')} · {activeClip.fps} FPS
          </span>
          <input
            type="range"
            min={1}
            max={30}
            step={1}
            value={activeClip.fps}
            onChange={(event) =>
              updateClip(activeClip.id, {
                fps: clampInt(Number(event.target.value), 1, 60),
              })
            }
          />
        </label>

        <p className="sprite-file-hint">
          {t(
            '一个动作通常取同一行的一段连续帧；帧数超过行宽时会继续到下一行，兼容旧版多行动画。多方向可以按行拆成多个动作，例如「行走 · 下 / 左 / 右 / 上」。',
          )}
        </p>

        <div className="sprite-side-history">
          <button
            className="level-tool"
            onClick={undo}
            disabled={!canUndo}
            title={t('撤销')}
          >
            <Undo2 size={14} />
          </button>
          <button
            className="level-tool"
            onClick={redo}
            disabled={!canRedo}
            title={t('重做')}
          >
            <Redo2 size={14} />
          </button>
        </div>
      </aside>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        hidden
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void applyImage(file);
        }}
      />
    </EditorShell>
  );
}
