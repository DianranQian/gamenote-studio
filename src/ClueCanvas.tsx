import { useRef, useState } from 'react';
import {
  ArrowUpRight,
  Eye,
  ImagePlus,
  MapPin,
  Plus,
  Search,
  UserRound,
  X,
} from 'lucide-react';
import type { SheetData } from './types';
import { translate as t } from './lib/i18n';
import { CLUE_STATUS, type ClueStatus } from './lib/clue';

/* ------------------------------------------------------------------ */
/* 线索卡                                                              */
/*                                                                     */
/* 一条线索回答三件事：怎么拿到、写了什么、指向谁。                      */
/* 状态是点出来的：未发现 → 已发现 → 已分析，颜色跟着变。               */
/* ------------------------------------------------------------------ */

type Related = { id: string; type?: string; label: string };
type Editing = { field: 'title' | 'source' | 'content'; value: string } | null;

/** 编辑字段 → 真正写回的数据键。 */
const DATA_KEY = {
  title: 'title',
  source: 'clueSource',
  content: 'clueContent',
} as const;

export function ClueCanvas({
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
  const [editing, setEditing] = useState<Editing>(null);
  const [picking, setPicking] = useState(false);
  const imageRef = useRef<HTMLInputElement>(null);

  const status: ClueStatus = data.clueStatus ?? 'found';
  const targets = Array.isArray(data.clueTargets) ? data.clueTargets : [];
  const targetNodes = targets
    .map((id) => related.find((entry) => entry.id === id))
    .filter((entry): entry is Related => Boolean(entry));
  const candidates = related.filter(
    (entry) =>
      !targets.includes(entry.id) &&
      ['npc', 'character', 'scene', 'item', 'clue', 'campaign', 'building', 'terrain'].includes(
        entry.type ?? '',
      ),
  );
  const statusMeta = CLUE_STATUS.find((entry) => entry.id === status) ?? CLUE_STATUS[1];

  const commit = () => {
    if (!editing) return;
    onChange({ [DATA_KEY[editing.field]]: editing.value });
    setEditing(null);
  };

  const input = (rows = 1) =>
    editing && (
      <textarea
        className="clue-inline-input"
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

  const editable = (
    field: 'title' | 'source' | 'content',
    text: string,
    placeholder: string,
    rows = 1,
  ) =>
    editing?.field === field ? (
      input(rows)
    ) : (
      <span
        className={`clue-editable is-${field}`}
        title={t('双击修改')}
        onDoubleClick={() => setEditing({ field, value: text })}
      >
        {text || placeholder}
      </span>
    );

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

  return (
    <div className="clue-canvas">
      <article className={`clue-card is-${status}`}>
        <header className="clue-head">
          <div className="clue-title">
            {editable('title', data.title, t('未命名线索'))}
            <small>{t('线索 · 调查')}</small>
          </div>
          <div className="clue-status" role="group" aria-label={t('线索状态')}>
            {CLUE_STATUS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`clue-status-chip is-${entry.id} ${
                  status === entry.id ? 'active' : ''
                }`}
                aria-pressed={status === entry.id}
                onClick={() => onChange({ clueStatus: entry.id })}
              >
                {t(entry.label)}
              </button>
            ))}
          </div>
        </header>

        <div className="clue-body">
          <div
            className="clue-image"
            onClick={() => imageRef.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = [...event.dataTransfer.files].find((item) =>
                item.type.startsWith('image/'),
              );
              if (file) readImage(file);
            }}
            title={t('点击或拖入线索照片 / 手稿')}
          >
            {data.concept ? (
              <img src={data.concept} alt="" draggable={false} />
            ) : (
              <span className="clue-image-empty">
                <ImagePlus size={18} />
                {t('线索照片 / 手稿')}
              </span>
            )}
            {data.concept && (
              <button
                type="button"
                className="clue-image-remove"
                title={t('移除图片')}
                onClick={(event) => {
                  event.stopPropagation();
                  onChange({ concept: undefined });
                }}
              >
                <X size={11} />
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

          <div className="clue-fields">
            <section className="clue-block is-source">
              <header>
                <Search size={11} />
                {t('获取方式')}
              </header>
              {editable('source', data.clueSource ?? '', t('搜刮、对话、解谜……'))}
            </section>
            <section className="clue-block is-content">
              <header>
                <Eye size={11} />
                {t('线索内容')}
              </header>
              {editable(
                'content',
                data.clueContent ?? '',
                t('看到了什么、写了什么'),
                4,
              )}
            </section>
          </div>
        </div>

        <section className="clue-targets">
          <header>
            <ArrowUpRight size={11} />
            <strong>{t('指向')}</strong>
            <button
              type="button"
              className="clue-target-add"
              title={t('关联指向的节点')}
              onClick={() => setPicking((value) => !value)}
            >
              <Plus size={11} />
              {t('关联节点')}
            </button>
          </header>
          {targetNodes.length === 0 && (
            <p className="clue-target-empty">
              {t('这条线索指向谁或哪里？关联一个 NPC、场景或物品。')}
            </p>
          )}
          <div className="clue-target-list">
            {targetNodes.map((entry) => (
              <span className="clue-target-chip" key={entry.id}>
                {entry.type === 'npc' || entry.type === 'character' ? (
                  <UserRound size={10} />
                ) : (
                  <MapPin size={10} />
                )}
                <button type="button" onClick={() => onOpenRelated?.(entry.id)}>
                  {entry.label}
                </button>
                <button
                  type="button"
                  className="clue-target-remove"
                  title={t('取消关联')}
                  onClick={() =>
                    onChange({
                      clueTargets: targets.filter((id) => id !== entry.id),
                    })
                  }
                >
                  <X size={9} />
                </button>
              </span>
            ))}
          </div>
          {picking && (
            <div className="clue-target-picker">
              {candidates.length === 0 ? (
                <p className="clue-target-empty">
                  {t('画布上还没有可指向的节点。')}
                </p>
              ) : (
                candidates.map((entry) => (
                  <button
                    type="button"
                    key={entry.id}
                    onClick={() => {
                      onChange({ clueTargets: [...targets, entry.id] });
                      setPicking(false);
                    }}
                  >
                    {entry.label}
                  </button>
                ))
              )}
            </div>
          )}
        </section>

        <footer className="clue-foot">
          <span className={`clue-status-pill is-${status}`}>
            {t(statusMeta.label)}
          </span>
          <span>{t('双击改字 · 状态一键切换')}</span>
        </footer>
      </article>
    </div>
  );
}
