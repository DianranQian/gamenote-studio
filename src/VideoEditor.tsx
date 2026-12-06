import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Film,
  FolderOpen,
  Pause,
  Play,
  Repeat,
  Scissors,
} from 'lucide-react';
import type { AppNode, VideoData } from './types';
import { EditorShell } from './EditorShell';
import { useI18n } from './lib/i18n';
import { formatTime } from './lib/media';

export type VideoEditorProps = {
  node: AppNode;
  active?: boolean;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
};

/**
 * 视频剪辑器。
 *
 * 视频文件保持原样，只记录入点 / 出点、循环和播放速度。
 * 画布里的节点和内置播放器都用同一组字段，所以剪辑后到处一致。
 */
export function VideoEditor({
  node,
  active = true,
  onChange,
  onClose,
}: VideoEditorProps) {
  const { t } = useI18n();
  const data = node.data as VideoData;
  const videoRef = useRef<HTMLVideoElement>(null);
  const [duration, setDuration] = useState(0);
  const [current, setCurrent] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [start, setStart] = useState(Math.max(0, data.trimStart ?? 0));
  const [end, setEnd] = useState(Math.max(0, data.trimEnd ?? 0));
  const [loop, setLoop] = useState(data.loop ?? false);
  const [rate, setRate] = useState(data.rate ?? 1);
  const [dirty, setDirty] = useState(false);
  const [error, setError] = useState('');

  const effectiveEnd = end > start ? end : duration;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = rate;
    video.loop = false;
  }, [rate]);

  const mark = useCallback(() => setDirty(true), []);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      if (current < start || current >= effectiveEnd) {
        video.currentTime = start;
      }
      void video.play();
    } else {
      video.pause();
    }
  };

  const seek = (time: number) => {
    const video = videoRef.current;
    if (!video) return;
    const next = Math.max(0, Math.min(time, duration || 0));
    video.currentTime = next;
    setCurrent(next);
  };

  const stepFrame = (delta: number) => {
    seek(current + delta / 30);
  };

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose, t]);

  const save = useCallback(() => {
    onChange(node.id, {
      ...data,
      trimStart: start > 0 ? start : undefined,
      trimEnd: end > start ? end : undefined,
      loop,
      rate,
    });
    onClose();
  }, [data, end, loop, node.id, onChange, onClose, rate, start]);

  return (
    <EditorShell
      title={t('视频编辑器')}
      icon={<Film size={15} />}
      typeClass="type-video"
      ariaLabel={t('视频编辑器')}
      source={
        data.ref?.path ? (
          <>
            <FolderOpen size={10} />
            {data.ref.path}
          </>
        ) : (
          data.name || t('节点内视频')
        )
      }
      sourceTitle={data.ref?.path}
      panelClassName="text-editor media-editor"
      className="video-editor"
      bodyClassName="media-editor-body"
      onClose={close}
      onSave={save}
      saveLabel={t('保存剪辑')}
      showCancel={false}
      active={active}
      dirty={dirty}
      footerHint={t(
        '拖动滑块或点“设入点 / 设出点”框出片段 · 保存只记录剪辑范围',
      )}
    >
      {!data.src ? (
        <div className="audio-editor-empty">
          <Film size={34} />
          <p>{t('这个节点还没有视频')}</p>
        </div>
      ) : (
        <div className="video-editor-stage">
          <div className="video-editor-preview">
            <video
              ref={videoRef}
              src={data.src}
              controls={false}
              playsInline
              preload="metadata"
              onClick={toggle}
              onPlay={() => setPlaying(true)}
              onPause={() => setPlaying(false)}
              onTimeUpdate={(event) => {
                const video = event.currentTarget;
                const time = video.currentTime;
                if (end > start && time >= end) {
                  if (loop) {
                    video.currentTime = start;
                  } else {
                    video.pause();
                    video.currentTime = start;
                    setCurrent(start);
                    return;
                  }
                }
                setCurrent(time);
              }}
              onLoadedMetadata={(event) => {
                const total = event.currentTarget.duration;
                setDuration(total);
                if (end > total) {
                  setEnd(total);
                  setDirty(true);
                }
                if (start >= total) {
                  setStart(0);
                  setDirty(true);
                }
              }}
              onError={() => setError(t('视频格式无法读取'))}
            />
            {!playing && (
              <button
                type="button"
                className="video-center"
                onClick={toggle}
                title={t('播放')}
              >
                <Play size={22} />
              </button>
            )}
          </div>

          <div className="video-editor-controls">
            <button
              type="button"
              className="audio-play"
              onClick={toggle}
              title={playing ? t('暂停') : t('播放')}
            >
              {playing ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <div className="audio-editor-time">
              <strong>{formatTime(current)}</strong>
              <span>/ {formatTime(duration)}</span>
              <small>
                {t('第 {frame} 帧', {
                  frame: Math.max(1, Math.round(current * 30)),
                })}
              </small>
            </div>
            <button
              type="button"
              className="level-tool"
              onClick={() => stepFrame(-1)}
              disabled={!duration}
              title={t('上一帧（1/30 秒）')}
            >
              <ChevronLeft size={14} />
            </button>
            <button
              type="button"
              className="level-tool"
              onClick={() => stepFrame(1)}
              disabled={!duration}
              title={t('下一帧（1/30 秒）')}
            >
              <ChevronRight size={14} />
            </button>
            <button
              type="button"
              className={`level-tool ${loop ? 'active' : ''}`}
              onClick={() => {
                setLoop((value) => !value);
                mark();
              }}
              title={t('循环播放')}
            >
              <Repeat size={14} />
              {t('循环')}
            </button>
            <button
              type="button"
              className="level-tool"
              onClick={() => {
                setStart(Math.max(0, Math.min(current, effectiveEnd - 0.1)));
                if (current >= end) setEnd(duration);
                mark();
              }}
              title={t('把当前时间设为入点')}
            >
              <Scissors size={14} />
              {t('设入点')}
            </button>
            <button
              type="button"
              className="level-tool"
              onClick={() => {
                setEnd(Math.max(start + 0.1, current));
                mark();
              }}
              disabled={current <= start}
              title={t('把当前时间设为出点')}
            >
              {t('设出点')}
            </button>
            <label className="audio-rate">
              <span>{t('速度')}</span>
              <select
                value={rate}
                onChange={(event) => {
                  setRate(Number(event.target.value));
                  mark();
                }}
              >
                {[0.5, 0.75, 1, 1.25, 1.5, 2].map((value) => (
                  <option key={value} value={value}>
                    {value}×
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="video-trim">
            <div className="video-trim-track">
              <div
                className="video-trim-range"
                style={{
                  left: duration ? `${(start / duration) * 100}%` : '0%',
                  right: duration
                    ? `${100 - (effectiveEnd / duration) * 100}%`
                    : '0%',
                }}
              />
            </div>
            <label className="image-slider">
              <span>{t('入点')}</span>
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={0.01}
                value={Math.min(start, duration || 0)}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setStart(Math.min(value, effectiveEnd - 0.1));
                  seek(value);
                  mark();
                }}
              />
              <span>{formatTime(start)}</span>
            </label>
            <label className="image-slider">
              <span>{t('出点')}</span>
              <input
                type="range"
                min={0}
                max={duration || 0}
                step={0.01}
                value={Math.min(effectiveEnd, duration || 0)}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setEnd(Math.max(value, start + 0.1));
                  seek(value);
                  mark();
                }}
              />
              <span>{formatTime(effectiveEnd)}</span>
            </label>
            <div className="video-time-fields">
              <label>
                <span>{t('入点（秒）')}</span>
                <input
                  type="number"
                  min={0}
                  max={Math.max(0, effectiveEnd - 0.1)}
                  step={0.01}
                  value={Math.round(start * 100) / 100}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (!Number.isFinite(value)) return;
                    setStart(Math.max(0, Math.min(value, effectiveEnd - 0.1)));
                    seek(value);
                    mark();
                  }}
                />
              </label>
              <label>
                <span>{t('出点（秒）')}</span>
                <input
                  type="number"
                  min={start + 0.1}
                  max={duration || 0}
                  step={0.01}
                  value={Math.round(effectiveEnd * 100) / 100}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (!Number.isFinite(value)) return;
                    setEnd(Math.max(start + 0.1, value));
                    seek(value);
                    mark();
                  }}
                />
              </label>
            </div>
          </div>

          <div className="audio-editor-selection">
            <span>
              {t('使用片段')}：{formatTime(start)} – {formatTime(effectiveEnd)}
            </span>
            <span>
              {t('长度')}：{formatTime(Math.max(0, effectiveEnd - start))}
            </span>
          </div>

          {error ? <p className="level-error">{error}</p> : null}
          <p className="level-hint">
            {t('视频文件不会被改写；剪辑只影响节点播放范围。')}
          </p>
        </div>
      )}
    </EditorShell>
  );
}
