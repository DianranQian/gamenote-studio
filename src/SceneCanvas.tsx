import { useRef, useState } from 'react';
import {
  ArrowRight,
  Clock,
  Eye,
  ImagePlus,
  MapPin,
  Plus,
  UserRound,
  X,
} from 'lucide-react';
import type { SheetData, SheetRow, SheetSection } from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 场景设计板                                                          */
/*                                                                     */
/* 一张卡回答四个问题：这场戏在哪、什么时候、谁在看、发生了什么。        */
/* 氛围图放参考；视角 / 时间 / 地点是高亮标签；目标→冲突→结果是一条轨；  */
/* 登场角色从画布上已有的节点里关联。所有文字双击就地修改。              */
/* ------------------------------------------------------------------ */

type Related = { id: string; type?: string; label: string };

type Editing =
  | { kind: 'title' | 'subtitle'; value: string }
  | { kind: 'chip' | 'drama'; label: string; value: string }
  | { kind: 'row'; sectionId: string; rowId: string; field: 'label' | 'value'; value: string }
  | { kind: 'body'; sectionId: string; value: string }
  | null;

const KEY_FIELDS = [
  { label: '视角', icon: Eye },
  { label: '时间', icon: Clock },
  { label: '地点', icon: MapPin },
] as const;

const DRAMA_FIELDS = ['目标', '冲突', '结果'] as const;

/** 已经在上方区块展示过的行，底部不再重复。 */
const CONSUMED = new Set<string>([
  ...KEY_FIELDS.map((field) => field.label),
  ...DRAMA_FIELDS,
]);

export function SceneCanvas({
  data,
  onChange,
  related = [],
  onOpenRelated,
}: {
  data: SheetData;
  onChange: (patch: Partial<SheetData>) => void;
  related?: Related[];
  onOpenRelated?: (id: string) => void;
}) {
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const [editing, setEditing] = useState<Editing>(null);
  const [casting, setCasting] = useState(false);
  const conceptRef = useRef<HTMLInputElement>(null);

  const findRow = (label: string): { section: SheetSection; row: SheetRow } | null => {
    for (const section of sections) {
      const row = (section.rows ?? []).find((entry) => entry.label === label);
      if (row) return { section, row };
    }
    return null;
  };

  const read = (label: string) => findRow(label)?.row.value ?? '';

  const patchSections = (next: SheetSection[]) => onChange({ sections: next });

  /** 写入某个语义字段；没有就补到第一个分区（没有分区就先建一个）。 */
  const write = (label: string, value: string) => {
    const found = findRow(label);
    if (found) {
      patchSections(
        sections.map((section) =>
          section.id === found.section.id
            ? {
                ...section,
                rows: section.rows.map((row) =>
                  row.id === found.row.id ? { ...row, value } : row,
                ),
              }
            : section,
        ),
      );
      return;
    }
    const row: SheetRow = { id: `row-${crypto.randomUUID()}`, label, value };
    if (sections.length) {
      patchSections(
        sections.map((section, index) =>
          index === 0 ? { ...section, rows: [...section.rows, row] } : section,
        ),
      );
    } else {
      patchSections([{ id: `section-${crypto.randomUUID()}`, label: t('场景信息'), rows: [row] }]);
    }
  };

  const updateSection = (sectionId: string, patch: Partial<SheetSection>) =>
    patchSections(
      sections.map((section) =>
        section.id === sectionId ? { ...section, ...patch } : section,
      ),
    );

  const updateRow = (sectionId: string, rowId: string, patch: Partial<SheetRow>) =>
    patchSections(
      sections.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              rows: section.rows.map((row) =>
                row.id === rowId ? { ...row, ...patch } : row,
              ),
            }
          : section,
      ),
    );

  const commit = () => {
    if (!editing) return;
    if (editing.kind === 'title') onChange({ title: editing.value });
    else if (editing.kind === 'subtitle') onChange({ subtitle: editing.value });
    else if (editing.kind === 'chip' || editing.kind === 'drama') {
      write(editing.label, editing.value);
    } else if (editing.kind === 'row') {
      updateRow(editing.sectionId, editing.rowId, {
        [editing.field]: editing.value,
      });
    } else if (editing.kind === 'body') {
      updateSection(editing.sectionId, { body: editing.value });
    }
    setEditing(null);
  };

  const readImage = (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      window.alert(t('氛围图请小于 2 MB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onChange({ concept: reader.result });
    };
    reader.readAsDataURL(file);
  };

  const cast = Array.isArray(data.cast) ? data.cast : [];
  const castNodes = cast
    .map((id) => related.find((entry) => entry.id === id))
    .filter((entry): entry is Related => Boolean(entry));
  const candidates = related.filter(
    (entry) =>
      !cast.includes(entry.id) &&
      ['character', 'npc', 'quest', 'item'].includes(entry.type ?? ''),
  );

  const input = (rows = 2) =>
    editing && (
      <textarea
        className="scene-inline-input"
        autoFocus
        rows={rows}
        value={editing.value}
        onChange={(event) =>
          setEditing((current) =>
            current ? { ...current, value: event.target.value } : current,
          )
        }
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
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

  /** 可双击编辑的语义字段（视角 / 时间 / 地点 / 目标 / 冲突 / 结果）。 */
  const editable = (
    text: string,
    placeholder: string,
    target: { kind: 'chip' | 'drama'; label: string },
  ) =>
    editing?.kind === target.kind &&
    'label' in editing &&
    editing.label === target.label ? (
      input()
    ) : (
      <span
        className="scene-editable"
        title={t('双击修改')}
        onDoubleClick={() => setEditing({ ...target, value: text })}
      >
        {text || placeholder}
      </span>
    );

  return (
    <div className="scene-canvas">
      <article className="scene-board">
        <div
          className="scene-concept"
          onClick={() => conceptRef.current?.click()}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            const file = [...event.dataTransfer.files].find((item) =>
              item.type.startsWith('image/'),
            );
            if (file) readImage(file);
          }}
          title={t('点击或拖入氛围图 / 概念图')}
        >
          {data.concept ? (
            <img src={data.concept} alt="" draggable={false} />
          ) : (
            <span className="scene-concept-empty">
              <ImagePlus size={18} />
              {t('放一张氛围参考图')}
            </span>
          )}
          {data.concept && (
            <button
              type="button"
              className="scene-concept-remove"
              title={t('移除氛围图')}
              onClick={(event) => {
                event.stopPropagation();
                onChange({ concept: undefined });
              }}
            >
              <X size={12} />
            </button>
          )}
          <input
            ref={conceptRef}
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

        <header className="scene-head">
          <div className="scene-title">
            {editing?.kind === 'title' ? (
              input(1)
            ) : (
              <strong
                onDoubleClick={() =>
                  setEditing({ kind: 'title', value: data.title })
                }
              >
                {data.title || t('未命名场景')}
              </strong>
            )}
            {editing?.kind === 'subtitle' ? (
              input(1)
            ) : (
              <small
                onDoubleClick={() =>
                  setEditing({ kind: 'subtitle', value: data.subtitle })
                }
              >
                {data.subtitle || t('双击改副标题')}
              </small>
            )}
          </div>
          <div className="scene-tags">
            {(data.tags ?? []).map((tag) => (
              <span key={tag}>{tag}</span>
            ))}
          </div>
        </header>

        <div className="scene-key-strip">
          {KEY_FIELDS.map(({ label, icon: Icon }) => (
            <div className={`scene-key is-${label}`} key={label}>
              <Icon size={12} />
              <span className="scene-key-label">{t(label)}</span>
              {editable(read(label), t('双击填写'), { kind: 'chip', label })}
            </div>
          ))}
        </div>

        <section className="scene-drama">
          <header>
            <strong>{t('戏剧结构')}</strong>
            <small>{t('这一场戏发生了什么')}</small>
          </header>
          <div className="scene-drama-track">
            {DRAMA_FIELDS.map((label, index) => (
              <div className="scene-drama-step" key={label}>
                <div className="scene-drama-box">
                  <span className="scene-drama-label">{t(label)}</span>
                  {editable(read(label), t('双击填写'), {
                    kind: 'drama',
                    label,
                  })}
                </div>
                {index < DRAMA_FIELDS.length - 1 && (
                  <ArrowRight size={13} className="scene-drama-arrow" />
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="scene-cast">
          <header>
            <strong>{t('登场与关联')}</strong>
            <button
              type="button"
              className="scene-cast-add"
              title={t('关联画布上的角色 / NPC / 事件')}
              onClick={() => setCasting((value) => !value)}
            >
              <Plus size={12} />
              {t('关联节点')}
            </button>
          </header>
          {castNodes.length === 0 && (
            <p className="scene-cast-empty">
              {t('还没有关联节点：把这一场戏里的角色、NPC 或事件拉进来。')}
            </p>
          )}
          <div className="scene-cast-list">
            {castNodes.map((entry) => (
              <span className="scene-cast-chip" key={entry.id}>
                <UserRound size={11} />
                <button
                  type="button"
                  onClick={() => onOpenRelated?.(entry.id)}
                  title={t('打开「{name}」', { name: entry.label })}
                >
                  {entry.label}
                </button>
                <button
                  type="button"
                  className="scene-cast-remove"
                  title={t('取消关联')}
                  onClick={() =>
                    onChange({ cast: cast.filter((id) => id !== entry.id) })
                  }
                >
                  <X size={10} />
                </button>
              </span>
            ))}
          </div>
          {casting && (
            <div className="scene-cast-picker">
              {candidates.length === 0 ? (
                <p className="scene-cast-empty">
                  {t('画布上还没有可关联的角色、NPC 或事件节点。')}
                </p>
              ) : (
                candidates.map((entry) => (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => {
                      onChange({ cast: [...cast, entry.id] });
                      setCasting(false);
                    }}
                  >
                    {entry.label}
                  </button>
                ))
              )}
            </div>
          )}
        </section>

        <section className="scene-notes">
          {sections.map((section) => {
            const rows = (section.rows ?? []).filter(
              (row) => !CONSUMED.has(row.label),
            );
            if (!rows.length && !section.body) return null;
            return (
              <div className="scene-note-block" key={section.id}>
                <header>{section.label}</header>
                {rows.map((row) => (
                  <div className="scene-note-row" key={row.id}>
                    <span
                      onDoubleClick={() =>
                        setEditing({
                          kind: 'row',
                          sectionId: section.id,
                          rowId: row.id,
                          field: 'label',
                          value: row.label,
                        })
                      }
                    >
                      {row.label}
                    </span>
                    {editing?.kind === 'row' &&
                    editing.sectionId === section.id &&
                    editing.rowId === row.id &&
                    editing.field === 'value' ? (
                      input()
                    ) : (
                      <em
                        onDoubleClick={() =>
                          setEditing({
                            kind: 'row',
                            sectionId: section.id,
                            rowId: row.id,
                            field: 'value',
                            value: row.value,
                          })
                        }
                      >
                        {row.value}
                      </em>
                    )}
                  </div>
                ))}
                {editing?.kind === 'body' && editing.sectionId === section.id ? (
                  input(3)
                ) : (
                  section.body && (
                    <p
                      className="scene-note-body"
                      onDoubleClick={() =>
                        setEditing({
                          kind: 'body',
                          sectionId: section.id,
                          value: section.body ?? '',
                        })
                      }
                    >
                      {section.body}
                    </p>
                  )
                )}
              </div>
            );
          })}
        </section>
      </article>
    </div>
  );
}
