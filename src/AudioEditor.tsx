import { useCallback, useEffect, useRef, useState } from 'react';
import {
  FolderOpen,
  Music4,
  Pause,
  Play,
  Repeat,
  Scissors,
  Volume2,
} from 'lucide-react';
import WaveSurfer from 'wavesurfer.js';
import RegionsPlugin from 'wavesurfer.js/plugins/regions';
import type { AppNode, AudioData } from './types';
import { EditorShell } from './EditorShell';
import { useI18n } from './lib/i18n';
import { formatTime } from './lib/media';

export type AudioEditorProps = {
  node: AppNode;
  active?: boolean;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
};

/**
 * 音频剪辑器。
 *
 * 波形、拖动选区、裁剪点都由 wavesurfer.js 负责；这里只把结果写回节点。
 * 音频文件本身不会被改写，保存的只是「从哪到哪、是否循环、音量、速度」。
 */
export function AudioEditor({
  node,
  active = true,
  onChange,
  onClose,
}: AudioEditorProps) {
  const { t } = useI18n();
  const data = node.data as AudioData;
  const containerRef = useRef<HTMLDivElement>(null);
  const waveRef = useRef<WaveSurfer | null>(null);
  const regionsRef = useRef<ReturnType<typeof RegionsPlugin.create> | null>(
    null,
  );
  const loopRef = useRef(data.loop ?? false);
  const selectionRef = useRef<{ start: number; end: number } | null>(null);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [selection, setSelection] = useState<{ start: number; end: number } | null>(
    null,
  );
  const [loop, setLoop] = useState(data.loop ?? false);
  const [volume, setVolume] = useState(data.volume ?? 0.85);
  const [rate, setRate] = useState(data.rate ?? 1);
  const [error, setError] = useState('');
  const [dirty, setDirty] = useState(false);

  const initialSelectionRef = useRef<{ start: number; end: number } | null>(
    (() => {
      const start = Number(data.trimStart ?? 0);
      const end = Number(data.trimEnd ?? 0);
      return Number.isFinite(start) && Number.isFinite(end) && end > start
        ? { start, end }
        : null;
    })(),
  );

  useEffect(() => {
    loopRef.current = loop;
  }, [loop]);

  useEffect(() => {
    selectionRef.current = selection;
  }, [selection]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || !data.src) return;
    setReady(false);
    setError('');
    setPlaying(false);
    setCurrent(0);
    setSelection(null);
    selectionRef.current = null;

    const wave = WaveSurfer.create({
      container,
      url: data.src,
      height: 132,
      waveColor: '#d8c6a5',
      progressColor: '#b68151',
      cursorColor: '#cf755e',
      cursorWidth: 2,
      barWidth: 2,
      barGap: 1,
      barRadius: 2,
      normalize: true,
    });
    waveRef.current = wave;
    const regions = wave.registerPlugin(RegionsPlugin.create());
    regionsRef.current = regions;
    regions.enableDragSelection({ color: 'rgba(207, 117, 94, 0.2)' });

    const offReady = wave.on('ready', (total) => {
      setReady(true);
      setDuration(total);
      wave.setVolume(volume);
      wave.setPlaybackRate(rate);
      const initial = initialSelectionRef.current;
      if (initial) {
        const start = Math.min(initial.start, total);
        const end = Math.min(initial.end, total);
        if (end > start) {
          regions.addRegion({
            start,
            end,
            color: 'rgba(207, 117, 94, 0.2)',
          });
          setSelection({ start, end });
          selectionRef.current = { start, end };
          wave.setTime(start);
        }
      }
    });
    const offTime = wave.on('timeupdate', (time) => {
      const range = selectionRef.current;
      if (range && range.end > range.start && time >= range.end) {
        if (loopRef.current) {
          wave.setTime(range.start);
          void wave.play(range.start, 0);
        } else {
          wave.pause();
          wave.setTime(range.start);
        }
      }
      setCurrent(time);
    });
    const offPlay = wave.on('play', () => setPlaying(true));
    const offPause = wave.on('pause', () => setPlaying(false));
    const offFinish = wave.on('finish', () => {
      setPlaying(false);
      const range = selectionRef.current;
      if (!loopRef.current) return;
      void (range && range.end > range.start
        ? wave.play(range.start, range.end)
        : wave.play());
    });
    const offError = wave.on('error', () => {
      setError(t('音频格式无法读取'));
    });

    const onCreated = (region: { start: number; end: number }) => {
      regions.getRegions().forEach((entry) => {
        if (entry !== region) entry.remove();
      });
      setSelection({ start: region.start, end: region.end });
      selectionRef.current = { start: region.start, end: region.end };
      setDirty(true);
    };
    const onUpdated = (region: { start: number; end: number }) => {
      setSelection({ start: region.start, end: region.end });
      selectionRef.current = { start: region.start, end: region.end };
      setDirty(true);
    };
    const offCreated = regions.on('region-created', onCreated);
    const offUpdated = regions.on('region-updated', onUpdated);

    return () => {
      offReady();
      offTime();
      offPlay();
      offPause();
      offFinish();
      offError();
      offCreated();
      offUpdated();
      wave.destroy();
      waveRef.current = null;
      regionsRef.current = null;
    };
    // 只在换音频或重新打开节点时重建。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.src, node.id]);

  useEffect(() => {
    waveRef.current?.setVolume(volume);
  }, [volume]);

  useEffect(() => {
    waveRef.current?.setPlaybackRate(rate);
  }, [rate]);

  const toggle = useCallback(() => {
    const wave = waveRef.current;
    if (!wave) return;
    if (playing) {
      wave.pause();
      return;
    }
    const range = selectionRef.current;
    const at = wave.getCurrentTime();
    const start =
      range && range.end > range.start && (at < range.start || at >= range.end)
        ? range.start
        : undefined;
    if (range && range.end > range.start) {
      void wave.play(start ?? at, range.end);
    } else {
      void wave.play();
    }
  }, [playing]);

  const clearSelection = useCallback(() => {
    regionsRef.current?.clearRegions();
    setSelection(null);
    selectionRef.current = null;
    setDirty(true);
  }, []);

  const applySelection = useCallback((start: number, end: number) => {
    const regions = regionsRef.current;
    if (!regions || !(end > start)) return;
    regions.clearRegions();
    regions.addRegion({
      start,
      end,
      color: 'rgba(207, 117, 94, 0.2)',
    });
    setSelection({ start, end });
    selectionRef.current = { start, end };
    setDirty(true);
  }, []);

  const seek = useCallback((time: number) => {
    const wave = waveRef.current;
    if (!wave) return;
    wave.setTime(time);
    setCurrent(time);
  }, []);

  const close = useCallback(() => {
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose, t]);

  const save = useCallback(() => {
    const range = selectionRef.current;
    onChange(node.id, {
      ...data,
      trimStart: range ? Math.max(0, range.start) : undefined,
      trimEnd: range ? Math.max(0, range.end) : undefined,
      loop,
      volume,
      rate,
    });
    onClose();
  }, [data, loop, node.id, onChange, onClose, rate, volume]);

  return (
    <EditorShell
      title={t('音频编辑器')}
      icon={<Music4 size={15} />}
      typeClass="type-audio"
      ariaLabel={t('音频编辑器')}
      source={
        data.ref?.path ? (
          <>
            <FolderOpen size={10} />
            {data.ref.path}
          </>
        ) : (
          data.name || t('节点内音频')
        )
      }
      sourceTitle={data.ref?.path}
      panelClassName="text-editor media-editor"
      className="audio-editor"
      bodyClassName="media-editor-body"
      onClose={close}
      onSave={save}
      saveLabel={t('保存剪辑')}
      showCancel={false}
      active={active}
      dirty={dirty}
      footerHint={t('在波形上拖动选择片段 · 空格播放 · 保存只记录剪辑点')}
    >
      {!data.src ? (
        <div className="audio-editor-empty">
          <Music4 size={34} />
          <p>{t('这个节点还没有音频')}</p>
        </div>
      ) : (
        <div className="audio-editor">
          <div className="audio-editor-wave" ref={containerRef} />
          {error ? <p className="level-error">{error}</p> : null}

          <div className="audio-editor-controls">
            <button
              type="button"
              className="audio-play"
              onClick={toggle}
              disabled={!ready}
              title={playing ? t('暂停') : t('播放')}
            >
              {playing ? <Pause size={18} /> : <Play size={18} />}
            </button>
            <div className="audio-editor-time">
              <strong>{formatTime(current)}</strong>
              <span>/ {formatTime(duration)}</span>
            </div>
            <input
              className="audio-seek"
              type="range"
              min={0}
              max={duration || 0}
              step={0.01}
              value={Math.min(current, duration || 0)}
              onChange={(event) => {
                seek(Number(event.target.value));
              }}
              title={t('播放位置')}
            />
            <button
              type="button"
              className={`level-tool ${loop ? 'active' : ''}`}
              onClick={() => {
                setLoop((value) => !value);
                setDirty(true);
              }}
              title={t('循环播放')}
            >
              <Repeat size={14} />
              {t('循环')}
            </button>
            <button
              type="button"
              className="level-tool"
              onClick={clearSelection}
              disabled={!selection}
              title={t('清除剪辑选区')}
            >
              <Scissors size={14} />
              {t('整段')}
            </button>
            <button
              type="button"
              className="level-tool"
              onClick={() =>
                applySelection(current, selection?.end ?? duration)
              }
              disabled={!ready || duration <= 0}
              title={t('把当前时间设为入点')}
            >
              {t('设入点')}
            </button>
            <button
              type="button"
              className="level-tool"
              onClick={() =>
                applySelection(selection?.start ?? 0, current)
              }
              disabled={!ready || current <= (selection?.start ?? 0)}
              title={t('把当前时间设为出点')}
            >
              {t('设出点')}
            </button>
          </div>

          <div className="audio-editor-ranges">
            <label className="image-slider">
              <span>{t('音量')}</span>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(volume * 100)}
                onChange={(event) => {
                  setVolume(Number(event.target.value) / 100);
                  setDirty(true);
                }}
              />
              <span>{Math.round(volume * 100)}%</span>
            </label>
            <label className="audio-rate">
              <span>
                <Volume2 size={14} /> {t('速度')}
              </span>
              <select
                value={rate}
                onChange={(event) => {
                  setRate(Number(event.target.value));
                  setDirty(true);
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

          <div className="audio-editor-selection">
            {selection ? (
              <>
                <span>
                  {t('剪辑片段')}：{formatTime(selection.start)} –{' '}
                  {formatTime(selection.end)}
                </span>
                <span>
                  {t('长度')}：{formatTime(selection.end - selection.start)}
                </span>
                <button
                  type="button"
                  className="ghost-button"
                  onClick={() => seek(selection.start)}
                >
                  {t('回到入点')}
                </button>
              </>
            ) : (
              <span>{t('在波形上拖动，框出一段要用的音频。')}</span>
            )}
          </div>

          {selection && (
            <div className="video-time-fields audio-time-fields">
              <label>
                <span>{t('入点（秒）')}</span>
                <input
                  type="number"
                  min={0}
                  max={selection.end - 0.01}
                  step={0.01}
                  value={Math.round(selection.start * 100) / 100}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (!Number.isFinite(value)) return;
                    applySelection(
                      Math.max(0, Math.min(value, selection.end - 0.01)),
                      selection.end,
                    );
                  }}
                />
              </label>
              <label>
                <span>{t('出点（秒）')}</span>
                <input
                  type="number"
                  min={selection.start + 0.01}
                  max={duration || 0}
                  step={0.01}
                  value={Math.round(selection.end * 100) / 100}
                  onChange={(event) => {
                    const value = Number(event.target.value);
                    if (!Number.isFinite(value)) return;
                    applySelection(
                      selection.start,
                      Math.max(selection.start + 0.01, value),
                    );
                  }}
                />
              </label>
            </div>
          )}

          <p className="level-hint">
            {t(
              '声音文件不会被改写；保存后节点播放、循环和剪辑点都会按这里生效。',
            )}
          </p>
        </div>
      )}
    </EditorShell>
  );
}
