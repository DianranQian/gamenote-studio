import { useRef, useState } from 'react';
import {
  Camera,
  Clock,
  Film,
  ImagePlus,
  Music4,
  MessageSquare,
  Move,
  Plus,
  X,
} from 'lucide-react';
import type { SheetData, SheetRow } from './types';
import { translate as t } from './lib/i18n';
import { formatShotSeconds } from './lib/shot';

/* ------------------------------------------------------------------ */
/* 镜头 / 分镜卡                                                        */
/*                                                                     */
/* 中间是 16:9 的画幅：草图、景别、机位、时长，下面是这场画面的声音。    */
/* 所有文字双击就地修改；右侧表单负责选专业字段。                        */
/* ------------------------------------------------------------------ */

type Editing =
  | { kind: 'title'; value: string }
  | { kind: 'size' | 'move' | 'seconds'; value: string }
  | { kind: 'sound-label' | 'sound-value'; sectionId: string; rowId: string; value: string }
  | { kind: 'body'; sectionId: string; value: string }
  | null;

/** 一行算不算「声音」：看分区名，也看行名，兼容旧数据。 */
const SOUND_HINT = /声音|台词|音效|音乐|BGM|旁白|对白/i;

export function ShotCanvas({
  data,
  onChange,
}: {
  data: SheetData;
  onChange: (patch: Partial<SheetData>) => void;
}) {
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const [editing, setEditing] = useState<Editing>(null);
  const imageRef = useRef<HTMLInputElement>(null);

  const shotSize =
    data.shotSize ??
    sections.flatMap((s) => s.rows ?? []).find((r) => r.label === '景别')?.value ??
    '';
  const cameraMove =
    data.cameraMove ??
    sections.flatMap((s) => s.rows ?? []).find((r) => r.label === '机位')?.value ??
    '';
  const shotSeconds =
    typeof data.shotSeconds === 'number' ? data.shotSeconds : 0;

  const soundRows = sections.flatMap((section) =>
    (section.rows ?? [])
      .filter((row) => SOUND_HINT.test(section.label) || SOUND_HINT.test(row.label))
      .map((row) => ({ section, row })),
  );

  const updateSection = (
    sectionId: string,
    patch: Partial<(typeof sections)[number]>,
  ) =>
    onChange({
      sections: sections.map((section) =>
        section.id === sectionId ? { ...section, ...patch } : section,
      ),
    });

  const updateRow = (sectionId: string, rowId: string, patch: Partial<SheetRow>) =>
    onChange({
      sections: sections.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              rows: section.rows.map((row) =>
                row.id === rowId ? { ...row, ...patch } : row,
              ),
            }
          : section,
      ),
    });

  const addSound = () => {
    const row: SheetRow = {
      id: `row-${crypto.randomUUID()}`,
      label: '台词',
      value: '',
    };
    const target = sections.find((section) => SOUND_HINT.test(section.label));
    if (target) {
      updateSection(target.id, { rows: [...target.rows, row] });
    } else {
      onChange({
        sections: [
          ...sections,
          {
            id: `section-${crypto.randomUUID()}`,
            label: t('声音'),
            rows: [row],
          },
        ],
      });
    }
  };

  const readImage = (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      window.alert(t('参考图请小于 2 MB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onChange({ concept: reader.result });
    };
    reader.readAsDataURL(file);
  };

  const commit = () => {
    if (!editing) return;
    if (editing.kind === 'title') onChange({ title: editing.value });
    else if (editing.kind === 'size') onChange({ shotSize: editing.value });
    else if (editing.kind === 'move') onChange({ cameraMove: editing.value });
    else if (editing.kind === 'seconds') {
      const parsed = Number.parseFloat(editing.value);
      onChange({ shotSeconds: Number.isFinite(parsed) ? Math.max(0, parsed) : 0 });
    } else if (editing.kind === 'sound-label' || editing.kind === 'sound-value') {
      updateRow(
        editing.sectionId,
        editing.rowId,
        editing.kind === 'sound-label'
          ? { label: editing.value }
          : { value: editing.value },
      );
    } else if (editing.kind === 'body') {
      updateSection(editing.sectionId, { body: editing.value });
    }
    setEditing(null);
  };

  const input = (rows = 1, numeric = false) =>
    editing && (
      <input
        className="shot-inline-input"
        autoFocus
        type={numeric ? 'number' : 'text'}
        min={numeric ? 0 : undefined}
        step={numeric ? 0.5 : undefined}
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
        size={rows}
      />
    );

  const chip = (
    kind: 'size' | 'move' | 'seconds',
    label: string,
    value: string,
    icon: React.ReactNode,
    numeric = false,
  ) => (
    <div className={`shot-key is-${kind}`}>
      {icon}
      <span className="shot-key-label">{t(label)}</span>
      {editing?.kind === kind ? (
        input(6, numeric)
      ) : (
        <span
          className="shot-editable"
          title={t('双击修改')}
          onDoubleClick={() =>
            setEditing({
              kind,
              value:
                kind === 'seconds'
                  ? String(shotSeconds)
                  : value,
            })
          }
        >
          {value || t('未设置')}
        </span>
      )}
    </div>
  );

  return (
    <div className="shot-canvas">
      <article className="shot-card">
        <div
          className="shot-frame"
          onClick={() => imageRef.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const file = [...event.dataTransfer.files].find((item) =>
              item.type.startsWith('image/'),
            );
            if (file) readImage(file);
          }}
          title={t('点击或拖入分镜草图 / 参考图')}
        >
          {data.concept ? (
            <img src={data.concept} alt="" draggable={false} />
          ) : (
            <span className="shot-frame-empty">
              <ImagePlus size={20} />
              {t('上传分镜草图 / 参考图')}
            </span>
          )}
          <span className="shot-frame-ratio">16:9</span>
          <span className="shot-frame-number">
            {editing?.kind === 'title' ? (
              input(8)
            ) : (
              <strong
                onDoubleClick={(event) => {
                  event.stopPropagation();
                  setEditing({ kind: 'title', value: data.title });
                }}
              >
                {data.title || t('未命名镜头')}
              </strong>
            )}
            <em>{data.subtitle}</em>
          </span>
          {data.concept && (
            <button
              type="button"
              className="shot-frame-remove"
              title={t('移除参考图')}
              onClick={(event) => {
                event.stopPropagation();
                onChange({ concept: undefined });
              }}
            >
              <X size={12} />
            </button>
          )}
          <input
            ref={imageRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) readImage(file);
            }}
          />
        </div>

        <div className="shot-keys">
          {chip('size', '景别', shotSize, <Camera size={12} />)}
          {chip('move', '机位 / 运动', cameraMove, <Move size={12} />)}
          {chip(
            'seconds',
            '时长',
            formatShotSeconds(shotSeconds),
            <Clock size={12} />,
            true,
          )}
        </div>

        <section className="shot-sound">
          <header>
            <strong>
              <Music4 size={12} />
              {t('声音')}
            </strong>
            <button type="button" onClick={addSound} title={t('添加一条声音')}>
              <Plus size={11} />
              {t('添加')}
            </button>
          </header>
          {soundRows.length === 0 && (
            <p className="shot-sound-empty">{t('还没有声音：台词、音效或 BGM。')}</p>
          )}
          {soundRows.map(({ section, row }) => (
            <div className="shot-sound-row" key={row.id}>
              <MessageSquare size={10} className="shot-sound-icon" />
              {editing?.kind === 'sound-label' &&
              editing.rowId === row.id ? (
                input(6)
              ) : (
                <span
                  className="shot-sound-label"
                  onDoubleClick={() =>
                    setEditing({
                      kind: 'sound-label',
                      sectionId: section.id,
                      rowId: row.id,
                      value: row.label,
                    })
                  }
                >
                  {row.label}
                </span>
              )}
              {editing?.kind === 'sound-value' &&
              editing.rowId === row.id ? (
                input(24)
              ) : (
                <span
                  className="shot-sound-value"
                  onDoubleClick={() =>
                    setEditing({
                      kind: 'sound-value',
                      sectionId: section.id,
                      rowId: row.id,
                      value: row.value,
                    })
                  }
                >
                  {row.value || t('双击填写')}
                </span>
              )}
            </div>
          ))}
        </section>

        {(data.tags ?? []).length > 0 && (
          <div className="shot-tags">
            {data.tags.map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
        )}

        {sections
          .filter((section) => section.body && !SOUND_HINT.test(section.label))
          .map((section) =>
            editing?.kind === 'body' && editing.sectionId === section.id ? (
              <div className="shot-note-editing" key={section.id}>
                {input(40)}
              </div>
            ) : (
              <p
                className="shot-note"
                key={section.id}
                onDoubleClick={() =>
                  setEditing({
                    kind: 'body',
                    sectionId: section.id,
                    value: section.body ?? '',
                  })
                }
              >
                <Film size={10} />
                {section.body}
              </p>
            ),
          )}
      </article>
    </div>
  );
}
