import { useState } from 'react';
import { BookOpen, Link2, Package, Plus, UserRound, X } from 'lucide-react';
import type { SheetData } from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 伏笔编辑器                                                          */
/*                                                                     */
/* 伏笔的灵魂是「埋」和「收」：一条线上挂着线索，两端分别指向埋设点     */
/* 和回收点。状态是点出来的，不是让人手动改一段文字。                    */
/*                                                                     */
/* 数据：data.plantRef / payoffRef / carrierRef 存节点 id，              */
/* data.foreshadowStatus 存生命周期；标题就是这条线索的名字。            */
/* ------------------------------------------------------------------ */

type Related = { id: string; type?: string; label: string };
type Status = NonNullable<SheetData['foreshadowStatus']>;
type Picker = 'plant' | 'payoff' | 'carrier' | null;

const STATUSES: { id: Status; label: string }[] = [
  { id: 'unplanted', label: '未埋设' },
  { id: 'planted', label: '待回收' },
  { id: 'resolved', label: '已回收' },
  { id: 'dropped', label: '废弃' },
];

/** 旧数据只有分区行里的「状态」文字，这里做一次只读映射。 */
function legacyStatus(data: SheetData): Status | null {
  for (const section of data.sections ?? []) {
    const row = (section.rows ?? []).find((entry) => entry.label === '状态');
    const value = row?.value ?? '';
    if (/已回收|回收完成|resolved/.test(value)) return 'resolved';
    if (/已埋设|已放|planted/.test(value)) return 'planted';
    if (/废弃|dropped/.test(value)) return 'dropped';
    if (/未埋设|未放|unplanted/.test(value)) return 'unplanted';
  }
  return null;
}

/** 埋设/回收点优先故事节点，载体优先角色与物品。 */
const STORY_TYPES = new Set(['chapter', 'outline', 'scene', 'script', 'session', 'storyboard', 'branch']);
const CARRIER_TYPES = new Set(['character', 'npc', 'item', 'clue']);

export function ForeshadowCanvas({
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
  const [picker, setPicker] = useState<Picker>(null);
  const [editingTitle, setEditingTitle] = useState<string | null>(null);
  const [editingKnot, setEditingKnot] = useState<string | null>(null);

  const status: Status = data.foreshadowStatus ?? legacyStatus(data) ?? 'planted';
  const plant = related.find((entry) => entry.id === data.plantRef);
  const payoff = related.find((entry) => entry.id === data.payoffRef);
  const carrier = related.find((entry) => entry.id === data.carrierRef);

  const statusMeta = STATUSES.find((entry) => entry.id === status) ?? STATUSES[1];

  const candidates = (target: Picker) =>
    [...related].sort((a, b) => {
      const rank = (entry: Related) => {
        const types = target === 'carrier' ? CARRIER_TYPES : STORY_TYPES;
        return entry.type && types.has(entry.type) ? 0 : 1;
      };
      return rank(a) - rank(b);
    });

  const pick = (target: Exclude<Picker, null>, id: string) => {
    if (target === 'plant') onChange({ plantRef: id });
    if (target === 'payoff') onChange({ payoffRef: id });
    if (target === 'carrier') onChange({ carrierRef: id });
    setPicker(null);
  };

  const anchor = (
    target: Exclude<Picker, null>,
    entry: Related | undefined,
    label: string,
    placeholder: string,
    icon: React.ReactNode,
  ) => (
    <div className={`foreshadow-anchor is-${target}`}>
      <span className="foreshadow-anchor-label">{label}</span>
      {entry ? (
        <span className="foreshadow-anchor-chip">
          {icon}
          <button type="button" onClick={() => onOpenRelated?.(entry.id)}>
            {entry.label}
          </button>
          <button
            type="button"
            className="foreshadow-anchor-remove"
            title={t('取消关联')}
            onClick={() =>
              onChange(
                target === 'plant'
                  ? { plantRef: undefined }
                  : target === 'payoff'
                    ? { payoffRef: undefined }
                    : { carrierRef: undefined },
              )
            }
          >
            <X size={10} />
          </button>
        </span>
      ) : (
        <button
          type="button"
          className="foreshadow-anchor-add"
          onClick={() => setPicker(picker === target ? null : target)}
        >
          <Plus size={11} />
          {placeholder}
        </button>
      )}
      {picker === target && (
        <div className="foreshadow-picker">
          {candidates(target).length === 0 && (
            <small>{t('画布上没有可关联的节点')}</small>
          )}
          {candidates(target).map((entry) => (
            <button
              type="button"
              key={entry.id}
              onClick={() => pick(target, entry.id)}
            >
              {entry.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );


  return (
    <div className="foreshadow-canvas">
      <article className={`foreshadow-card is-${status}`}>
        <header className="foreshadow-head">
          <span className="foreshadow-badge">{t('伏笔')}</span>
          {editingTitle !== null ? (
            <input
              className="foreshadow-inline-input"
              autoFocus
              value={editingTitle}
              onChange={(event) => setEditingTitle(event.target.value)}
              onBlur={() => {
                if (editingTitle.trim()) onChange({ title: editingTitle.trim() });
                setEditingTitle(null);
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  event.stopPropagation();
                  if (editingTitle.trim()) {
                    onChange({ title: editingTitle.trim() });
                  }
                  setEditingTitle(null);
                } else if (event.key === 'Escape') {
                  event.preventDefault();
                  event.stopPropagation();
                  setEditingTitle(null);
                }
              }}
            />
          ) : (
            <strong
              title={t('双击修改线索名称')}
              onDoubleClick={() => setEditingTitle(data.title ?? '')}
            >
              {data.title || t('未命名伏笔')}
            </strong>
          )}
          <span className={`foreshadow-status-pill is-${status}`}>
            {t(statusMeta.label)}
          </span>
        </header>

        <div className="foreshadow-status-row" role="group" aria-label={t('伏笔状态')}>
          {STATUSES.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={`foreshadow-status is-${entry.id} ${
                status === entry.id ? 'active' : ''
              }`}
              aria-pressed={status === entry.id}
              onClick={() => onChange({ foreshadowStatus: entry.id })}
            >
              {t(entry.label)}
            </button>
          ))}
        </div>

        <div className="foreshadow-track">
          {anchor('plant', plant, t('埋设点'), t('关联埋设点'), <BookOpen size={10} />)}

          <div className="foreshadow-thread" aria-hidden>
            <span className="foreshadow-thread-line" />
            {editingKnot !== null ? (
              <input
                className="foreshadow-knot-input"
                autoFocus
                value={editingKnot}
                onChange={(event) => setEditingKnot(event.target.value)}
                onBlur={() => {
                  if (editingKnot.trim()) {
                    onChange({ subtitle: editingKnot.trim() });
                  }
                  setEditingKnot(null);
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    event.stopPropagation();
                    if (editingKnot.trim()) {
                      onChange({ subtitle: editingKnot.trim() });
                    }
                    setEditingKnot(null);
                  } else if (event.key === 'Escape') {
                    event.preventDefault();
                    event.stopPropagation();
                    setEditingKnot(null);
                  }
                }}
              />
            ) : (
              <span
                className="foreshadow-knot"
                title={t('双击写这条线的说明')}
                onDoubleClick={() => setEditingKnot(data.subtitle ?? '')}
              >
                {data.subtitle || t('线索')}
              </span>
            )}
            <span className="foreshadow-thread-line" />
          </div>

          {anchor('payoff', payoff, t('回收点'), t('关联回收点'), <BookOpen size={10} />)}
        </div>

        <div className="foreshadow-carrier">
          {anchor('carrier', carrier, t('载体'), t('关联角色 / 物品'), <Package size={10} />)}
          {carrier?.type === 'character' || carrier?.type === 'npc' ? (
            <UserRound size={11} className="foreshadow-carrier-icon" />
          ) : (
            <Link2 size={11} className="foreshadow-carrier-icon" />
          )}
          <span className="foreshadow-carrier-hint">
            {t('这条线索挂在谁或什么上？')}
          </span>
        </div>

        {(data.sections ?? []).some(
          (section) => section.body || (section.rows ?? []).length,
        ) && (
          <div className="foreshadow-notes">
            {(data.sections ?? []).map((section) => (
              <div className="foreshadow-note" key={section.id}>
                <strong>{section.label}</strong>
                {(section.rows ?? [])
                  .filter((row) => row.label !== '状态')
                  .map((row) => (
                    <span key={row.id}>
                      <em>{row.label}</em>
                      {row.value}
                    </span>
                  ))}
                {section.body && <p>{section.body}</p>}
              </div>
            ))}
          </div>
        )}
      </article>
    </div>
  );
}
