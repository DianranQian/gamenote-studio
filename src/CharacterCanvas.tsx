import {
  useRef,
  useState,
  type DragEvent,
} from 'react';
import {
  ImagePlus,
  Plus,
  Trash2,
} from 'lucide-react';
import type { SheetData, SheetRow, SheetSection } from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 角色卡画布：卡片本身就是编辑区，双击就地改字                          */
/* ------------------------------------------------------------------ */

type EditTarget = {
  sectionId?: string;
  rowId?: string;
  field: 'title' | 'subtitle' | 'section' | 'label' | 'value';
  value: string;
};

function numeric(value: string): boolean {
  return value.trim() !== '' && Number.isFinite(Number(value));
}

export function CharacterCanvas({
  data,
  onChange,
}: {
  data: SheetData;
  onChange: (patch: Partial<SheetData>) => void;
}) {
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const avatarRef = useRef<HTMLInputElement>(null);

  const patchSections = (next: SheetSection[]) => onChange({ sections: next });

  const updateSection = (
    sectionId: string,
    patch: Partial<SheetSection>,
  ) =>
    patchSections(
      sections.map((section) =>
        section.id === sectionId ? { ...section, ...patch } : section,
      ),
    );

  const updateRow = (
    sectionId: string,
    rowId: string,
    patch: Partial<SheetRow>,
  ) =>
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
    const value = editing.value;
    if (editing.field === 'title') onChange({ title: value });
    else if (editing.field === 'subtitle') onChange({ subtitle: value });
    else if (editing.field === 'section' && editing.sectionId) {
      updateSection(editing.sectionId, { label: value });
    } else if (editing.sectionId && editing.rowId) {
      updateRow(
        editing.sectionId,
        editing.rowId,
        editing.field === 'label' ? { label: value } : { value },
      );
    }
    setEditing(null);
  };

  const readImage = (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      window.alert(t('头像请小于 2 MB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onChange({ avatar: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const onDropAvatar = (event: DragEvent) => {
    event.preventDefault();
    const file = event.dataTransfer.files?.[0];
    if (file && file.type.startsWith('image/')) readImage(file);
  };

  const renderInput = () => (
    <input
      className="character-inline-input"
      autoFocus
      value={editing?.value ?? ''}
      onChange={(event) =>
        setEditing((current) =>
          current ? { ...current, value: event.target.value } : current,
        )
      }
      onBlur={commit}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Enter') {
          event.preventDefault();
          commit();
        } else if (event.key === 'Escape') {
          event.preventDefault();
          setEditing(null);
        }
      }}
    />
  );

  return (
    <div className="character-canvas">
      <article className="character-card">
        <header className="character-card-head">
          <div
            className="character-avatar"
            onClick={() => avatarRef.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={onDropAvatar}
            title={t('点击或拖入头像图片')}
          >
            {data.avatar ? (
              <img src={data.avatar} alt="" draggable={false} />
            ) : (
              <ImagePlus size={20} />
            )}
          </div>
          <div className="character-card-title">
            {editing?.field === 'title' ? (
              renderInput()
            ) : (
              <strong
                onDoubleClick={() =>
                  setEditing({
                    field: 'title',
                    value: data.title,
                  })
                }
              >
                {data.title || t('未命名角色')}
              </strong>
            )}
            {editing?.field === 'subtitle' ? (
              renderInput()
            ) : (
              <small
                onDoubleClick={() =>
                  setEditing({
                    field: 'subtitle',
                    value: data.subtitle,
                  })
                }
              >
                {data.subtitle || t('双击改副标题')}
              </small>
            )}
            <div className="character-tags">
              {(data.tags ?? []).map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          </div>
          <input
            ref={avatarRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) readImage(file);
            }}
          />
        </header>

        <div className="character-card-body">
          {sections.map((section, sectionIndex) => (
            <section className="character-section" key={section.id}>
              <header>
                {editing?.field === 'section' &&
                editing.sectionId === section.id ? (
                  renderInput()
                ) : (
                  <strong
                    onDoubleClick={() =>
                      setEditing({
                        field: 'section',
                        sectionId: section.id,
                        value: section.label,
                      })
                    }
                  >
                    {section.label}
                  </strong>
                )}
                <span className="character-section-tools">
                  <button
                    type="button"
                    disabled={sectionIndex === 0}
                    onClick={() => {
                      const next = [...sections];
                      [next[sectionIndex - 1], next[sectionIndex]] = [
                        next[sectionIndex],
                        next[sectionIndex - 1],
                      ];
                      patchSections(next);
                    }}
                    title={t('上移分区')}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    disabled={sectionIndex === sections.length - 1}
                    onClick={() => {
                      const next = [...sections];
                      [next[sectionIndex + 1], next[sectionIndex]] = [
                        next[sectionIndex],
                        next[sectionIndex + 1],
                      ];
                      patchSections(next);
                    }}
                    title={t('下移分区')}
                  >
                    ↓
                  </button>
                  <button
                    type="button"
                    className="danger"
                    onClick={() =>
                      patchSections(
                        sections.filter((entry) => entry.id !== section.id),
                      )
                    }
                    title={t('删除分区')}
                  >
                    <Trash2 size={10} />
                  </button>
                </span>
              </header>

              <div className="character-rows">
                {section.rows.map((row) => (
                  <div className="character-row" key={row.id}>
                    {editing?.rowId === row.id && editing.field === 'label' ? (
                      renderInput()
                    ) : (
                      <span
                        className="character-row-label"
                        onDoubleClick={() =>
                          setEditing({
                            field: 'label',
                            sectionId: section.id,
                            rowId: row.id,
                            value: row.label,
                          })
                        }
                      >
                        {row.label}
                      </span>
                    )}
                    {editing?.rowId === row.id && editing.field === 'value' ? (
                      renderInput()
                    ) : (
                      <span
                        className={`character-row-value ${
                          numeric(row.value) ? 'is-number' : ''
                        }`}
                        onDoubleClick={() =>
                          setEditing({
                            field: 'value',
                            sectionId: section.id,
                            rowId: row.id,
                            value: row.value,
                          })
                        }
                      >
                        {row.value || '—'}
                      </span>
                    )}
                    <button
                      type="button"
                      className="character-row-remove"
                      onClick={() =>
                        updateSection(section.id, {
                          rows: section.rows.filter(
                            (entry) => entry.id !== row.id,
                          ),
                        })
                      }
                      title={t('删除字段')}
                    >
                      <Trash2 size={9} />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  className="character-add-row"
                  onClick={() =>
                    updateSection(section.id, {
                      rows: [
                        ...section.rows,
                        {
                          id: `row-${crypto.randomUUID()}`,
                          label: t('新字段'),
                          value: '',
                        },
                      ],
                    })
                  }
                >
                  <Plus size={10} /> {t('字段')}
                </button>
              </div>
            </section>
          ))}

          <button
            type="button"
            className="character-add-section"
            onClick={() =>
              patchSections([
                ...sections,
                {
                  id: `section-${crypto.randomUUID()}`,
                  label: t('新分区'),
                  rows: [],
                },
              ])
            }
          >
            <Plus size={11} /> {t('分区')}
          </button>
        </div>
      </article>
    </div>
  );
}
