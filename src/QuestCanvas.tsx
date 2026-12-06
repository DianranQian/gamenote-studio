import { useMemo, useState } from 'react';
import {
  Coins,
  ExternalLink,
  Gift,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  QuestStatus,
  SheetData,
  SheetRow,
  SheetSection,
} from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 任务卡画布：卡片内就地编辑、目标清单、奖励槽、前置与 NPC 关联          */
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

const STATUS: { id: QuestStatus; label: string; tone: string }[] = [
  { id: 'unaccepted', label: '未接取', tone: 'idle' },
  { id: 'active', label: '进行中', tone: 'active' },
  { id: 'ready', label: '可交付', tone: 'ready' },
  { id: 'done', label: '已完成', tone: 'done' },
];

function parseProgress(value: string): { current: number; total: number } | null {
  const match = value.match(/^\s*(\d+)\s*[/／]\s*(\d+)\s*$/);
  if (!match) return null;
  return { current: Number(match[1]), total: Number(match[2]) };
}

function rewardIcon(label: string) {
  if (/金币|金|coin|gold/i.test(label)) return Coins;
  if (/经验|exp|xp/i.test(label)) return Sparkles;
  return Gift;
}

export function QuestCanvas({
  data,
  nodeId,
  related,
  onOpenRelated,
  onChange,
}: {
  data: SheetData;
  nodeId: string;
  related: RelatedNode[];
  onOpenRelated?: (id: string) => void;
  onChange: (patch: Partial<SheetData>) => void;
}) {
  const sections = Array.isArray(data.sections) ? data.sections : [];
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const status = data.questStatus ?? 'active';
  const statusMeta = STATUS.find((entry) => entry.id === status) ?? STATUS[1];
  const quests = useMemo(
    () => related.filter((entry) => entry.type === 'quest' && entry.id !== nodeId),
    [nodeId, related],
  );
  const characters = useMemo(
    () => related.filter((entry) => entry.type === 'character'),
    [related],
  );
  const giver = characters.find((entry) => entry.id === data.questGiver);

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
    <div className="character-canvas quest-canvas">
      <article className="character-card quest-card">
        <header className="character-card-head">
          <div className="character-card-title">
            {editing?.field === 'title' ? (
              input()
            ) : (
              <strong
                onDoubleClick={() =>
                  setEditing({ field: 'title', value: data.title })
                }
              >
                {data.title || t('未命名任务')}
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
                {data.subtitle || t('双击改任务类型')}
              </small>
            )}
            <div className="character-tags">
              {(data.tags ?? []).map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          </div>
          <label className={`quest-status tone-${statusMeta.tone}`}>
            <select
              value={status}
              onChange={(event) =>
                onChange({ questStatus: event.target.value as QuestStatus })
              }
            >
              {STATUS.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {t(entry.label)}
                </option>
              ))}
            </select>
          </label>
        </header>

        <div className="quest-relations">
          <label>
            <span>{t('接取 NPC')}</span>
            <select
              value={data.questGiver ?? ''}
              onChange={(event) =>
                onChange({ questGiver: event.target.value || undefined })
              }
            >
              <option value="">{t('未指定')}</option>
              {characters.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
            {giver && onOpenRelated && (
              <button
                type="button"
                className="quest-open-related"
                onClick={() => onOpenRelated(giver.id)}
                title={t('打开关联的角色卡')}
              >
                <ExternalLink size={10} />
              </button>
            )}
          </label>
          <label className="quest-prereq">
            <span>{t('前置任务')}</span>
            <div className="quest-prereq-list">
              {(data.questPrereqs ?? []).map((id) => {
                const entry = quests.find((quest) => quest.id === id);
                return (
                  <span className="quest-prereq-chip" key={id}>
                    <button
                      type="button"
                      onClick={() => entry && onOpenRelated?.(id)}
                      title={entry ? t('打开关联的任务卡') : t('引用已失效')}
                    >
                      {entry?.label ?? t('已删除的任务')}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({
                          questPrereqs: (data.questPrereqs ?? []).filter(
                            (item) => item !== id,
                          ),
                        })
                      }
                      title={t('移除前置')}
                    >
                      ×
                    </button>
                  </span>
                );
              })}
              <select
                value=""
                onChange={(event) => {
                  const id = event.target.value;
                  if (!id) return;
                  onChange({
                    questPrereqs: [
                      ...new Set([...(data.questPrereqs ?? []), id]),
                    ],
                  });
                }}
              >
                <option value="">{t('添加前置…')}</option>
                {quests
                  .filter(
                    (entry) => !(data.questPrereqs ?? []).includes(entry.id),
                  )
                  .map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.label}
                    </option>
                  ))}
              </select>
            </div>
          </label>
        </div>

        <div className="character-card-body">
          {sections.map((section, sectionIndex) => {
            const isObjective = /目标|objective/i.test(section.label);
            const isReward = /奖励|reward/i.test(section.label);
            return (
              <section
                className={`character-section ${
                  isObjective
                    ? 'is-objective'
                    : isReward
                      ? 'is-reward'
                      : ''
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

                <div
                  className={`character-rows ${
                    isObjective
                      ? 'objective-rows'
                      : isReward
                        ? 'reward-rows'
                        : ''
                  }`}
                >
                  {section.rows.map((row) => {
                    const progress = isObjective
                      ? parseProgress(row.value)
                      : null;
                    const Icon = isReward ? rewardIcon(row.label) : null;
                    return (
                      <div
                        className={`character-row ${
                          isObjective ? 'objective-row' : ''
                        } ${isReward ? 'reward-row' : ''}`}
                        key={row.id}
                      >
                        {isObjective && (
                          <input
                            type="checkbox"
                            checked={
                              progress ? progress.current >= progress.total : false
                            }
                            onChange={() => {
                              if (!progress) return;
                              updateRow(section.id, row.id, {
                                value:
                                  progress.current >= progress.total
                                    ? `0 / ${progress.total}`
                                    : `${progress.total} / ${progress.total}`,
                              });
                            }}
                            title={t('勾选完成目标')}
                          />
                        )}
                        {Icon && <Icon size={12} className="reward-icon" />}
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
                        {isObjective && progress && (
                          <span className="objective-progress">
                            <span
                              style={{
                                width: `${
                                  progress.total
                                    ? Math.min(
                                        100,
                                        (progress.current / progress.total) * 100,
                                      )
                                    : 0
                                }%`,
                              }}
                            />
                          </span>
                        )}
                        {editing?.rowId === row.id &&
                        editing.field === 'value' ? (
                          input()
                        ) : (
                          <span
                            className={`character-row-value ${
                              !isObjective && !isReward && row.value
                                ? 'is-number'
                                : ''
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
                  <button
                    type="button"
                    className="character-add-row"
                    onClick={() =>
                      updateSection(section.id, {
                        rows: [
                          ...section.rows,
                          {
                            id: `row-${crypto.randomUUID()}`,
                            label: isObjective
                              ? t('新目标')
                              : isReward
                                ? t('新奖励')
                                : t('新字段'),
                            value: isObjective ? '0 / 1' : '',
                          },
                        ],
                      })
                    }
                  >
                    <Plus size={10} />
                    {isObjective ? t('目标') : isReward ? t('奖励') : t('字段')}
                  </button>
                </div>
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
    </div>
  );
}
