import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  Image as ImageIcon,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
} from 'lucide-react';
import Cropper from 'cropperjs';
import 'cropperjs/dist/cropper.css';
import type { AppNode, ImageData } from './types';
import { EditorShell } from './EditorShell';
import { useI18n } from './lib/i18n';
import { useProjectAsset } from './project-assets';
import { readAsDataUrl } from './lib/image';
import { saveBlob } from './lib/export';

export type ImageEditorProps = {
  node: AppNode;
  active?: boolean;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  /** 把编辑结果另存为项目里的新资源；没有接入项目时返回 null。 */
  onSaveAsset?: (
    nodeId: string,
    blob: Blob,
    baseName: string,
  ) => Promise<{ src: string; path: string; projectId?: string } | null>;
};

type AspectKey = 'free' | '1:1' | '4:3' | '16:9' | '9:16';

const ASPECTS: Record<AspectKey, number> = {
  free: Number.NaN,
  '1:1': 1,
  '4:3': 4 / 3,
  '16:9': 16 / 9,
  '9:16': 9 / 16,
};

type Adjust = { brightness: number; contrast: number; saturation: number };

const DEFAULT_ADJUST: Adjust = { brightness: 100, contrast: 100, saturation: 100 };

function stampName(original: string): string {
  const base = original.replace(/\.[^.]+$/, '') || 'image';
  return `${base}-edited`;
}

/** 在离屏画布上应用亮度 / 对比度 / 饱和度。 */
function withAdjustments(
  source: HTMLCanvasElement,
  adjust: Adjust,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext('2d');
  if (!context) return source;
  context.filter = `brightness(${adjust.brightness}%) contrast(${adjust.contrast}%) saturate(${adjust.saturation}%)`;
  context.drawImage(source, 0, 0);
  return canvas;
}

export function ImageEditor({
  node,
  active = true,
  onChange,
  onClose,
  onSaveAsset,
}: ImageEditorProps) {
  const { t } = useI18n();
  const data = node.data as ImageData;
  const projectAsset = useProjectAsset(data.ref);
  const src = projectAsset.src || data.src || '';

  const imageRef = useRef<HTMLImageElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cropperRef = useRef<Cropper | null>(null);
  const [ready, setReady] = useState(false);
  const [aspect, setAspect] = useState<AspectKey>('free');
  const [scaleX, setScaleX] = useState(1);
  const [scaleY, setScaleY] = useState(1);
  const [adjust, setAdjust] = useState<Adjust>(DEFAULT_ADJUST);
  const [scale, setScale] = useState(100);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const originalName = useMemo(
    () => data.ref?.path?.split('/').pop() || data.alt || 'image.png',
    [data.alt, data.ref?.path],
  );

  // 图片换了以后先销毁旧裁剪器，等新图加载完再初始化。
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect
    setReady(false);
    cropperRef.current?.destroy();
    cropperRef.current = null;
  }, [src]);

  useEffect(() => {
    const image = imageRef.current;
    if (!image || !src || !ready) return;
    const cropper = new Cropper(image, {
      viewMode: 1,
      dragMode: 'move',
      autoCropArea: 0.9,
      responsive: true,
      background: false,
      guides: true,
      center: true,
      highlight: false,
      rotatable: false,
      scalable: false,
      zoomable: true,
      movable: true,
      cropBoxMovable: true,
      cropBoxResizable: true,
      toggleDragModeOnDblclick: false,
    });
    cropperRef.current = cropper;
    return () => {
      cropper.destroy();
      cropperRef.current = null;
    };
  }, [ready, src]);

  // 用户拖动裁剪框或滚轮缩放图片时标记为已修改。
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const mark = () => setDirty(true);
    stage.addEventListener('pointerup', mark);
    stage.addEventListener('wheel', mark, { passive: true });
    return () => {
      stage.removeEventListener('pointerup', mark);
      stage.removeEventListener('wheel', mark);
    };
  }, [src, ready]);

  const rotated = useRef(0);

  const rotate = useCallback((delta: number) => {
    cropperRef.current?.rotate(delta);
    rotated.current += delta;
    setDirty(true);
  }, []);

  const flip = useCallback(
    (axis: 'x' | 'y') => {
      const cropper = cropperRef.current;
      if (!cropper) return;
      if (axis === 'x') {
        const next = scaleX * -1;
        cropper.scaleX(next);
        setScaleX(next);
      } else {
        const next = scaleY * -1;
        cropper.scaleY(next);
        setScaleY(next);
      }
      setDirty(true);
    },
    [scaleX, scaleY],
  );

  const reset = useCallback(() => {
    const cropper = cropperRef.current;
    if (!cropper) return;
    cropper.reset();
    cropper.scaleX(1);
    cropper.scaleY(1);
    setScaleX(1);
    setScaleY(1);
    rotated.current = 0;
    setAdjust(DEFAULT_ADJUST);
    setAspect('free');
    setDirty(false);
  }, []);

  const chooseAspect = useCallback((next: AspectKey) => {
    setAspect(next);
    cropperRef.current?.setAspectRatio(ASPECTS[next]);
  }, []);

  const renderCanvas = useCallback((): HTMLCanvasElement | null => {
    const cropper = cropperRef.current;
    if (!cropper) return null;
    const ratio = Math.max(1, Math.min(400, scale)) / 100;
    const cropped = cropper.getCroppedCanvas({
      imageSmoothingEnabled: true,
      imageSmoothingQuality: 'high',
      fillColor: 'transparent',
    });
    if (!cropped) return null;
    const adjusted = withAdjustments(cropped, adjust);
    if (ratio === 1) return adjusted;
    const scaled = document.createElement('canvas');
    scaled.width = Math.max(1, Math.round(adjusted.width * ratio));
    scaled.height = Math.max(1, Math.round(adjusted.height * ratio));
    const context = scaled.getContext('2d');
    if (!context) return adjusted;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(adjusted, 0, 0, scaled.width, scaled.height);
    return scaled;
  }, [adjust, scale]);

  const toBlob = useCallback(async (): Promise<Blob | null> => {
    const canvas = renderCanvas();
    if (!canvas) return null;
    return new Promise((resolve) => {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    });
  }, [renderCanvas]);

  const applyToNode = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const blob = await toBlob();
      if (!blob) throw new Error(t('没有可保存的图片'));
      const nextSrc = await readAsDataUrl(blob);
      onChange(node.id, {
        ...data,
        src: nextSrc,
        alt: `${stampName(originalName)}.png`,
      });
      setDirty(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('图片保存失败'));
    } finally {
      setBusy(false);
    }
  }, [data, node.id, onChange, onClose, originalName, t, toBlob]);

  const saveAsAsset = useCallback(async () => {
    if (!onSaveAsset) return;
    setBusy(true);
    setError('');
    try {
      const blob = await toBlob();
      if (!blob) throw new Error(t('没有可保存的图片'));
      const saved = await onSaveAsset(node.id, blob, stampName(originalName));
      if (!saved) {
        // 没有可写的项目文件夹时退回节点内更新，至少不丢编辑结果。
        await applyToNode();
        return;
      }
      onChange(node.id, {
        ...data,
        src: saved.src,
        alt: saved.path.split('/').pop() ?? originalName,
        ref: saved.projectId
          ? { projectId: saved.projectId, path: saved.path }
          : data.ref,
      });
      setDirty(false);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t('图片保存失败'));
    } finally {
      setBusy(false);
    }
  }, [applyToNode, data, node.id, onChange, onClose, onSaveAsset, originalName, t, toBlob]);

  const exportFile = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      const blob = await toBlob();
      if (!blob) throw new Error(t('没有可保存的图片'));
      void saveBlob(`${stampName(originalName)}.png`, blob);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('图片导出失败'));
    } finally {
      setBusy(false);
    }
  }, [originalName, t, toBlob]);

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose, t]);

  return (
    <EditorShell
      title={t('图片编辑器')}
      icon={<ImageIcon size={15} />}
      typeClass="type-image"
      ariaLabel={t('图片编辑器')}
      source={data.ref?.path ? <>{data.ref.path}</> : t('节点内图片')}
      panelClassName="image-editor"
      bodyClassName="image-editor-body"
      onClose={close}
      onSave={onSaveAsset ? saveAsAsset : applyToNode}
      saveLabel={onSaveAsset ? t('另存到项目') : t('保存图片')}
      showCancel={false}
      active={active}
      dirty={dirty}
      footerHint={
        <>
          {t('裁剪 · 旋转 · 翻转 · 亮度对比度')} · {t('Esc 关闭')}
        </>
      }
    >
      {!src ? (
        <div className="image-editor-empty">
          <ImageIcon size={34} />
          <p>{t('这个节点还没有图片')}</p>
          <small>{t('回到画布双击图片节点，选择本地图片。')}</small>
        </div>
      ) : (
        <div className="image-editor-layout">
          <div className="image-editor-stage" ref={stageRef}>
            <img
              ref={imageRef}
              src={src}
              alt={data.alt}
              onLoad={() => setReady(true)}
            />
          </div>
          <aside className="image-editor-side">
            <div>
              <span className="level-side-title">{t('裁剪比例')}</span>
              <div className="image-aspect-row">
                {(Object.keys(ASPECTS) as AspectKey[]).map((key) => (
                  <button
                    key={key}
                    className={`level-tool ${aspect === key ? 'active' : ''}`}
                    onClick={() => chooseAspect(key)}
                  >
                    <Crop size={12} />
                    {key === 'free' ? t('自由') : key}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="level-side-title">{t('旋转与翻转')}</span>
              <div className="image-tool-row">
                <button className="level-tool" onClick={() => rotate(-90)}>
                  <RotateCcw size={14} />
                  {t('左转 90°')}
                </button>
                <button className="level-tool" onClick={() => rotate(90)}>
                  <RotateCw size={14} />
                  {t('右转 90°')}
                </button>
                <button className="level-tool" onClick={() => flip('x')}>
                  <FlipHorizontal2 size={14} />
                  {t('水平翻转')}
                </button>
                <button className="level-tool" onClick={() => flip('y')}>
                  <FlipVertical2 size={14} />
                  {t('垂直翻转')}
                </button>
              </div>
            </div>

            <div>
              <span className="level-side-title">
                <SlidersHorizontal size={12} /> {t('颜色调整')}
              </span>
              <label className="image-slider">
                {t('亮度')}
                <input
                  type="range"
                  min={40}
                  max={160}
                  value={adjust.brightness}
                  onChange={(event) => {
                    setAdjust({ ...adjust, brightness: Number(event.target.value) });
                    setDirty(true);
                  }}
                />
                <span>{adjust.brightness}%</span>
              </label>
              <label className="image-slider">
                {t('对比度')}
                <input
                  type="range"
                  min={40}
                  max={160}
                  value={adjust.contrast}
                  onChange={(event) => {
                    setAdjust({ ...adjust, contrast: Number(event.target.value) });
                    setDirty(true);
                  }}
                />
                <span>{adjust.contrast}%</span>
              </label>
              <label className="image-slider">
                {t('饱和度')}
                <input
                  type="range"
                  min={0}
                  max={200}
                  value={adjust.saturation}
                  onChange={(event) => {
                    setAdjust({ ...adjust, saturation: Number(event.target.value) });
                    setDirty(true);
                  }}
                />
                <span>{adjust.saturation}%</span>
              </label>
            </div>

            <div>
              <span className="level-side-title">{t('输出尺寸')}</span>
              <label className="image-slider">
                {t('缩放')}
                <input
                  type="range"
                  min={25}
                  max={100}
                  step={5}
                  value={scale}
                  onChange={(event) => {
                    setScale(Number(event.target.value));
                    setDirty(true);
                  }}
                />
                <span>{scale}%</span>
              </label>
            </div>

            <div className="image-editor-actions">
              <button className="level-tool" onClick={reset}>
                {t('重置')}
              </button>
              <button className="level-tool" disabled={busy} onClick={exportFile}>
                {t('导出 PNG')}
              </button>
              {onSaveAsset ? (
                <button
                  className="level-tool"
                  disabled={busy}
                  onClick={applyToNode}
                  title={t('只改当前画布节点，不写项目文件')}
                >
                  {t('只更新节点')}
                </button>
              ) : null}
            </div>
            {error ? <p className="level-error">{error}</p> : null}
            <p className="level-hint">
              {t('拖动裁剪框选择区域；滚轮缩放图片；拖动图片调整位置。')}
            </p>
          </aside>
        </div>
      )}
    </EditorShell>
  );
}
