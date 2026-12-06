import { useMemo, useState } from 'react';
import {
  Crosshair,
  ExternalLink,
  Heart,
  ImagePlus,
  Plus,
  Shield,
  Sword,
  Trash2,
  Zap,
} from 'lucide-react';
import type { SheetData, SheetRow, SheetSection } from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 物品卡画布：图标、属性高亮、合成长槽、就地编辑                        */
/* ------------------------------------------------------------------ */

type EditTarget = {
  sectionId?: string;
  rowId?: string;
  field: 'title' | 'subtitle' | 'section' | 'label' | 'value';
  value: string;
};

export type RelatedNode = {
  id: string;
  type?: string;
  label: string;
};

function statIcon(label: string) {
  if (/攻击|伤害|attack|damage/i.test(label)) return Sword;
  if (/攻速|速度|speed/i.test(label)) return Zap;
  if (/暴击|命中|crit/i.test(label)) return Crosshair;
  if (/防御|护甲|defen/i.test(label)) return Shield;
  if (/生命|血量|hp|health/i.test(label)) return Heart;
  return null;
}

function isCraftSection(label: string): boolean {
  return /合成|掉落|配方|craft|drop/i.test(label);
}

function isFlavorSection(label: string): boolean {
  return /描述|风味|故事|desc|lore|flavor/i.test(label);
}

export function ItemCanvas({
  data,
  related,
  onOpenRelated,
  onChange,
}: {
  data: SheetData;
  related: RelatedNode[];
  onOpenRelated?: (id: string) => void;
  onChange: (patch: Partial<SheetData>) => void;
}) {
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const items = useMemo(
    () => related.filter((entry) => entry.type === 'item'),
    [related],
  );

  const patchSections = (next: SheetSection[]) => onChange({ sections: next });
  const updateSection = (id: string, patch: Partial<SheetSection>) =>
    patchSections(
      sections.map((section) =>
        section.id === id ? { ...section, ...patch } : section,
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

  const input = () => (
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
    <div className="character-canvas item-canvas">
      <article className="character-card item-card">
        <header className="character-card-head">
          <div
            className="character-avatar item-icon"
            onClick={() => document.getElementById('item-icon-input')?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = event.dataTransfer.files?.[0];
              if (file && file.type.startsWith('image/')) {
                const reader = new FileReader();
                reader.onload = () => {
                  if (typeof reader.result === 'string') {
                    onChange({ avatar: reader.result });
                  }
                };
                reader.readAsDataURL(file);
              }
            }}
            title={t('点击或拖入物品图标')}
          >
            {data.avatar ? (
              <img src={data.avatar} alt="" draggable={false} />
            ) : (
              <ImagePlus size={20} />
            )}
          </div>
          <div className="character-card-title">
            {editing?.field === 'title' ? (
              input()
            ) : (
              <strong
                onDoubleClick={() =>
                  setEditing({ field: 'title', value: data.title })
                }
              >
                {data.title || t('未命名物品')}
              </strong>
            )}
            {editing?.field === 'subtitle' ? (
              input()
            ) : (
              <small
                onDoubleClick={() =>
                  setEditing({ field: 'subtitle', value: data.subtitle })
                }
              >
                {data.subtitle || t('双击改稀有度 / 类型')}
              </small>
            )}
            <div className="character-tags">
              {(data.tags ?? []).map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          </div>
          <input
            id="item-icon-input"
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (!file) return;
              const reader = new FileReader();
              reader.onload = () => {
                if (typeof reader.result === 'string') {
                  onChange({ avatar: reader.result });
                }
              };
              reader.readAsDataURL(file);
            }}
          />
        </header>

        <div className="character-card-body">
          {sections.map((section, sectionIndex) => {
            const craft = isCraftSection(section.label);
            const flavor = isFlavorSection(section.label);
            return (
              <section
                className={`character-section ${craft ? 'is-craft' : ''} ${
                  flavor ? 'is-flavor' : ''
                }`}
                key={section.id}
              >
                <header>
                  {editing?.field === 'section' &&
                  editing.sectionId === section.id ? (
                    input()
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

                {flavor ? (
                  <div className="item-flavor">
                    {section.rows.map((row) => (
                      <p key={row.id}>
                        {editing?.rowId === row.id ? (
                          input()
                        ) : (
                          <span
                            onDoubleClick={() =>
                              setEditing({
                                field: 'value',
                                sectionId: section.id,
                                rowId: row.id,
                                value: row.value,
                              })
                            }
                          >
                            {row.value || t('写一段风味文本…')}
                          </span>
                        )}
                      </p>
                    ))}
                  </div>
                ) : (
                  <div
                    className={`character-rows ${
                      craft ? 'craft-rows' : 'stat-rows'
                    }`}
                  >
                    {section.rows.map((row) => {
                      const Icon = statIcon(row.label);
                      return (
                        <div
                          className={`character-row ${craft ? 'craft-row' : ''}`}
                          key={row.id}
                        >
                          {craft ? (
                            <span className="craft-slot">
                              {editing?.rowId === row.id ? (
                                input()
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setEditing({
                                      field: 'label',
                                      sectionId: section.id,
                                      rowId: row.id,
                                      value: row.label,
                                    })
                                  }
                                >
                                  {row.label || t('材料')}
                                </button>
                              )}
                            </span>
                          ) : (
                            <>
                              {Icon && <Icon size={12} className="stat-icon" />}
                              {editing?.rowId === row.id &&
                              editing.field === 'label' ? (
                                input()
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
                            </>
                          )}
                          {editing?.rowId === row.id &&
                          editing.field === 'value' ? (
                            input()
                          ) : (
                            <span
                              className={`character-row-value ${
                                !craft ? 'is-number' : ''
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
                      );
                    })}
                    {craft && items.length > 0 && (
                      <select
                        className="craft-picker"
                        value=""
                        onChange={(event) => {
                          const entry = items.find(
                            (item) => item.id === event.target.value,
                          );
                          if (!entry) return;
                          updateSection(section.id, {
                            rows: [
                              ...section.rows,
                              {
                                id: `row-${crypto.randomUUID()}`,
                                label: entry.label,
                                value: '1',
                              },
                            ],
                          });
                        }}
                      >
                        <option value="">{t('添加材料…')}</option>
                        {items.map((entry) => (
                          <option key={entry.id} value={entry.id}>
                            {entry.label}
                          </option>
                        ))}
                      </select>
                    )}
                    {craft && items.length === 0 && (
                      <button
                        type="button"
                        className="character-add-row"
                        onClick={() =>
                          updateSection(section.id, {
                            rows: [
                              ...section.rows,
                              {
                                id: `row-${crypto.randomUUID()}`,
                                label: t('材料'),
                                value: '1',
                              },
                            ],
                          })
                        }
                      >
                        <Plus size={10} /> {t('材料')}
                      </button>
                    )}
                    {!craft && (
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
                    )}
                  </div>
                )}
              </section>
            );
          })}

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
      {items.length > 0 && onOpenRelated && (
        <aside className="item-related">
          {items.slice(0, 6).map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => onOpenRelated(entry.id)}
              title={t('打开关联的物品卡')}
            >
              {entry.label}
              <ExternalLink size={9} />
            </button>
          ))}
        </aside>
      )}
    </div>
  );
}
