import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Clock,
  ImagePlus,
  MessageSquare,
  Music4,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { StoryboardData, StoryboardFrame } from './types';
import { translate as t } from './lib/i18n';
import { createFrame, readFrames, totalSeconds } from './lib/storyboard';
import { formatShotSeconds } from './lib/shot';

/* ------------------------------------------------------------------ */
/* 分镜板                                                              */
/*                                                                     */
/* 不是流程图：镜头按顺序铺成一排 16:9 的卡片，每张有画面、时长和声音。 */
/* 不靠连线表达顺序，拖动卡片或左右移动即可调整。                        */
/* ------------------------------------------------------------------ */

type Editing = {
  frameId: string;
  field: 'title' | 'dialogue' | 'sound' | 'note' | 'seconds';
  value: string;
} | null;

export function StoryboardCanvas({
  data,
  onChange,
}: {
  data: StoryboardData;
  onChange: (patch: Partial<StoryboardData>) => void;
}) {
  const frames = readFrames(data);
  const [editing, setEditing] = useState<Editing>(null);
  const [dragging, setDragging] = useState<string | null>(null);

  const write = (next: StoryboardFrame[]) =>
    onChange({ frames: next } as Partial<StoryboardData>);

  const updateFrame = (id: string, patch: Partial<StoryboardFrame>) =>
    write(frames.map((frame) => (frame.id === id ? { ...frame, ...patch } : frame)));

  const moveFrame = (id: string, delta: number) => {
    const index = frames.findIndex((frame) => frame.id === id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= frames.length) return;
    const next = [...frames];
    [next[index], next[target]] = [next[target], next[index]];
    write(next);
  };

  const commit = () => {
    if (!editing) return;
    const patch =
      editing.field === 'seconds'
        ? {
            seconds: Number.parseFloat(editing.value) || 0,
          }
        : { [editing.field]: editing.value };
    updateFrame(editing.frameId, patch);
    setEditing(null);
  };

  const input = () =>
    editing && (
      <input
        className="storyboard-inline-input"
        autoFocus
        value={editing.value}
        onChange={(event) =>
          setEditing((current) =>
            current ? { ...current, value: event.target.value } : current,
          )
        }
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault();
            event.stopPropagation();
            commit();
          } else if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setEditing(null);
          }
        }}
      />
    );

  const editable = (
    frame: StoryboardFrame,
    field: NonNullable<Editing>['field'],
    text: string,
    placeholder: string,
    className = '',
  ) =>
    editing?.frameId === frame.id && editing.field === field ? (
      input()
    ) : (
      <span
        className={`storyboard-editable ${className}`}
        title={t('双击修改')}
        onDoubleClick={() =>
          setEditing({
            frameId: frame.id,
            field,
            value:
              field === 'seconds'
                ? String(frame.seconds ?? 0)
                : String(frame[field] ?? ''),
          })
        }
      >
        {text || placeholder}
      </span>
    );

  const readImage = (frame: StoryboardFrame, file: File) => {
    if (!file.type.startsWith('image/')) return;
    if (file.size > 2 * 1024 * 1024) {
      window.alert(t('参考图请小于 2 MB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateFrame(frame.id, { image: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const dropFrame = (targetId: string) => {
    if (!dragging || dragging === targetId) return;
    const from = frames.findIndex((frame) => frame.id === dragging);
    const to = frames.findIndex((frame) => frame.id === targetId);
    if (from < 0 || to < 0) return;
    const next = [...frames];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    write(next);
    setDragging(null);
  };

  return (
    <div className="storyboard-canvas">
      <header className="storyboard-head">
        <div>
          <strong>{data.title || t('分镜板')}</strong>
          <small>
            {t('{count} 个镜头 · 共 {seconds}', {
              count: frames.length,
              seconds: formatShotSeconds(totalSeconds(frames)),
            })}
          </small>
        </div>
        <button
          type="button"
          className="storyboard-add"
          onClick={() => write([...frames, createFrame(frames.length)])}
        >
          <Plus size={13} />
          {t('添加镜头')}
        </button>
      </header>

      <div className="storyboard-strip">
        {frames.map((frame, index) => (
          <article
            key={frame.id}
            className={`storyboard-frame ${
              dragging === frame.id ? 'is-dragging' : ''
            }`}
            draggable
            onDragStart={() => setDragging(frame.id)}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              dropFrame(frame.id);
            }}
          >
            <div
              className="storyboard-image"
              onClick={() =>
                document
                  .getElementById(`frame-file-${frame.id}`)
                  ?.click()
              }
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                event.stopPropagation();
                const file = [...event.dataTransfer.files].find((item) =>
                  item.type.startsWith('image/'),
                );
                if (file) readImage(frame, file);
              }}
              onPaste={(event) => {
                const file = [...event.clipboardData.files].find((item) =>
                  item.type.startsWith('image/'),
                );
                if (file) readImage(frame, file);
              }}
              tabIndex={0}
              title={t('点击、拖入或粘贴分镜图')}
            >
              {frame.image ? (
                <img src={frame.image} alt="" draggable={false} />
              ) : (
                <span className="storyboard-image-empty">
                  <ImagePlus size={18} />
                  {t('分镜图')}
                </span>
              )}
              <span className="storyboard-number">{index + 1}</span>
              {frame.image && (
                <button
                  type="button"
                  className="storyboard-image-remove"
                  title={t('移除分镜图')}
                  onClick={(event) => {
                    event.stopPropagation();
                    updateFrame(frame.id, { image: undefined });
                  }}
                >
                  <X size={11} />
                </button>
              )}
              <input
                id={`frame-file-${frame.id}`}
                type="file"
                accept="image/*"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0];
                  event.target.value = '';
                  if (file) readImage(frame, file);
                }}
              />
            </div>

            <div className="storyboard-meta">
              {editable(frame, 'title', frame.title, t('镜头标题'), 'is-title')}
              <div className="storyboard-chips">
                <span>
                  <Camera size={9} />
                  {frame.shotSize || t('景别')}
                </span>
                <span>{frame.cameraMove || t('运镜')}</span>
                <span>
                  <Clock size={9} />
                  {editable(
                    frame,
                    'seconds',
                    `${frame.seconds ?? 0}s`,
                    '0s',
                  )}
                </span>
              </div>
            </div>

            <div className="storyboard-sound">
              <div>
                <MessageSquare size={9} />
                {editable(frame, 'dialogue', frame.dialogue ?? '', t('台词 / 画外音'))}
              </div>
              <div>
                <Music4 size={9} />
                {editable(frame, 'sound', frame.sound ?? '', t('音效 / BGM'))}
              </div>
            </div>

            {frame.note !== undefined &&
              (editing?.frameId === frame.id && editing.field === 'note' ? (
                input()
              ) : (
                <p
                  className="storyboard-note"
                  onDoubleClick={() =>
                    setEditing({
                      frameId: frame.id,
                      field: 'note',
                      value: frame.note ?? '',
                    })
                  }
                >
                  {frame.note}
                </p>
              ))}

            <footer className="storyboard-frame-foot">
              <button
                type="button"
                title={t('左移')}
                disabled={index === 0}
                onClick={() => moveFrame(frame.id, -1)}
              >
                <ArrowLeft size={10} />
              </button>
              <button
                type="button"
                title={t('右移')}
                disabled={index === frames.length - 1}
                onClick={() => moveFrame(frame.id, 1)}
              >
                <ArrowRight size={10} />
              </button>
              <button
                type="button"
                className="storyboard-remove"
                title={t('删除这一帧')}
                onClick={() => write(frames.filter((item) => item.id !== frame.id))}
              >
                <Trash2 size={10} />
              </button>
            </footer>
          </article>
        ))}

        <button
          type="button"
          className="storyboard-frame storyboard-new"
          onClick={() => write([...frames, createFrame(frames.length)])}
          title={t('添加镜头')}
        >
          <Plus size={18} />
          {t('添加镜头')}
        </button>
      </div>
    </div>
  );
}
