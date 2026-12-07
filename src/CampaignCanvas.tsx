import { useRef, useState } from 'react';
import {
  Clock,
  Flag,
  ImagePlus,
  Plus,
  Skull,
  Sparkles,
  UserRound,
  Users,
  X,
} from 'lucide-react';
import type { CampaignAct, SheetData } from './types';
import { translate as t } from './lib/i18n';

/* ------------------------------------------------------------------ */
/* 战役总览                                                            */
/*                                                                     */
/* 中间一张战役封面卡：备战信息、核心目标、反派、进度轴、出场阵容。      */
/* 进度轴的圆点可以直接点着推进；所有文字双击就地修改。                  */
/* ------------------------------------------------------------------ */

type Related = { id: string; type?: string; label: string };

type Field =
  | 'title'
  | 'subtitle'
  | 'playerCount'
  | 'levelRange'
  | 'campaignDuration'
  | 'goal'
  | 'villain'
  | 'houseRules'
  | 'act-title'
  | 'act-note';

type Editing = { field: Field; id?: string; value: string } | null;

const ACT_ORDER: CampaignAct['status'][] = ['todo', 'active', 'done'];

const ACT_LABEL: Record<CampaignAct['status'], string> = {
  todo: '未开始',
  active: '进行中',
  done: '已完成',
};

const FACTS = [
  { field: 'playerCount' as const, label: '玩家人数', icon: Users },
  { field: 'levelRange' as const, label: '推荐等级', icon: Sparkles },
  { field: 'campaignDuration' as const, label: '预计时长', icon: Clock },
];

export function CampaignCanvas({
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
  const acts = Array.isArray(data.acts) ? data.acts : [];
  const cast = Array.isArray(data.cast) ? data.cast : [];
  const [editing, setEditing] = useState<Editing>(null);
  const [casting, setCasting] = useState(false);
  const emblemRef = useRef<HTMLInputElement>(null);

  const commit = () => {
    if (!editing) return;
    const { field, id, value } = editing;
    if (field === 'act-title' || field === 'act-note') {
      onChange({
        acts: acts.map((act) =>
          act.id === id
            ? { ...act, [field === 'act-title' ? 'title' : 'note']: value }
            : act,
        ),
      });
    } else {
      onChange({ [field]: value });
    }
    setEditing(null);
  };

  const input = (rows = 1) =>
    editing && (
      <textarea
        className="campaign-inline-input"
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
    field: Field,
    id: string | undefined,
    text: string,
    placeholder: string,
    rows = 1,
  ) =>
    editing?.field === field && editing.id === id ? (
      input(rows)
    ) : (
      <span
        className="campaign-editable"
        title={t('双击修改')}
        onDoubleClick={() =>
          setEditing({
            field,
            id,
            value: text,
          })
        }
      >
        {text || placeholder}
      </span>
    );

  const cycleAct = (act: CampaignAct) => {
    const index = ACT_ORDER.indexOf(act.status);
    onChange({
      acts: acts.map((entry) =>
        entry.id === act.id
          ? { ...entry, status: ACT_ORDER[(index + 1) % ACT_ORDER.length] }
          : entry,
      ),
    });
  };

  const addAct = () => {
    onChange({
      acts: [
        ...acts,
        {
          id: `act-${crypto.randomUUID()}`,
          title: t('新章节'),
          status: 'todo',
        },
      ],
    });
  };

  const readEmblem = (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      window.alert(t('参考图请小于 2 MB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') onChange({ avatar: reader.result });
    };
    reader.readAsDataURL(file);
  };

  const castNodes = cast
    .map((id) => related.find((entry) => entry.id === id))
    .filter((entry): entry is Related => Boolean(entry));
  const candidates = related.filter(
    (entry) =>
      !cast.includes(entry.id) &&
      ['character', 'npc', 'scene', 'clue', 'item', 'quest'].includes(
        entry.type ?? '',
      ),
  );

  const done = acts.filter((act) => act.status === 'done').length;

  return (
    <div className="campaign-canvas">
      <article className="campaign-board">
        <header className="campaign-cover">
          <div
            className="campaign-emblem"
            onClick={() => emblemRef.current?.click()}
            onDragOver={(event) => event.preventDefault()}
            onDrop={(event) => {
              event.preventDefault();
              const file = [...event.dataTransfer.files].find((item) =>
                item.type.startsWith('image/'),
              );
              if (file) readEmblem(file);
            }}
            title={t('点击或拖入战役徽记 / 封面图')}
          >
            {data.avatar ? (
              <img src={data.avatar} alt="" draggable={false} />
            ) : (
              <ImagePlus size={20} />
            )}
          </div>
          <div className="campaign-title">
            {editable('title', undefined, data.title, t('未命名战役'))}
            {editable('subtitle', undefined, data.subtitle, t('双击写副标题'))}
            <div className="campaign-tags">
              {(data.tags ?? []).map((tag) => (
                <span key={tag}>{tag}</span>
              ))}
            </div>
          </div>
          <input
            ref={emblemRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              if (file) readEmblem(file);
            }}
          />
        </header>

        <div className="campaign-facts">
          {FACTS.map(({ field, label, icon: Icon }) => (
            <div className="campaign-fact" key={field}>
              <Icon size={11} />
              <span className="campaign-fact-label">{t(label)}</span>
              {editable(field, undefined, data[field] ?? '', t('双击填写'))}
            </div>
          ))}
        </div>

        <div className="campaign-brief">
          <div className="campaign-brief-row is-goal">
            <Flag size={11} />
            <span className="campaign-brief-label">{t('核心目标')}</span>
            {editable('goal', undefined, data.goal ?? '', t('队伍要完成什么'), 2)}
          </div>
          <div className="campaign-brief-row is-villain">
            <Skull size={11} />
            <span className="campaign-brief-label">{t('主要反派')}</span>
            {editable('villain', undefined, data.villain ?? '', t('谁在阻止他们'))}
          </div>
          <div className="campaign-brief-row is-rules">
            <Sparkles size={11} />
            <span className="campaign-brief-label">{t('特殊规则 / 房规')}</span>
            {editable('houseRules', undefined, data.houseRules ?? '', t('自定义规则'), 2)}
          </div>
        </div>

        <section className="campaign-acts">
          <header>
            <strong>{t('进度轴')}</strong>
            <small>
              {t('{done} / {count} 已完成', { done, count: acts.length })}
            </small>
            <button type="button" onClick={addAct} title={t('添加一章')}>
              <Plus size={11} />
              {t('添加')}
            </button>
          </header>
          <ol>
            {acts.map((act, index) => (
              <li className={`campaign-act is-${act.status}`} key={act.id}>
                <button
                  type="button"
                  className="campaign-act-dot"
                  title={t('点击切换：{status}', { status: t(ACT_LABEL[act.status]) })}
                  onClick={() => cycleAct(act)}
                >
                  {act.status === 'done' ? '✓' : index + 1}
                </button>
                <div className="campaign-act-body">
                  {editable('act-title', act.id, act.title, t('章节名'))}
                  {editable('act-note', act.id, act.note ?? '', t('这一章的关键事件'), 1)}
                </div>
                <button
                  type="button"
                  className="campaign-act-remove"
                  title={t('删除这一步')}
                  onClick={() =>
                    onChange({ acts: acts.filter((entry) => entry.id !== act.id) })
                  }
                >
                  <X size={10} />
                </button>
              </li>
            ))}
          </ol>
        </section>

        <section className="campaign-cast">
          <header>
            <strong>{t('出场阵容')}</strong>
            <button
              type="button"
              className="campaign-cast-add"
              title={t('关联角色 / 场景 / 线索')}
              onClick={() => setCasting((value) => !value)}
            >
              <Plus size={11} />
              {t('关联节点')}
            </button>
          </header>
          {castNodes.length === 0 && (
            <p className="campaign-cast-empty">
              {t('把这场战役里的角色、场景和线索拉进来。')}
            </p>
          )}
          <div className="campaign-cast-list">
            {castNodes.map((entry) => (
              <span className="campaign-cast-chip" key={entry.id}>
                <UserRound size={10} />
                <button type="button" onClick={() => onOpenRelated?.(entry.id)}>
                  {entry.label}
                </button>
                <button
                  type="button"
                  className="campaign-cast-remove"
                  title={t('取消关联')}
                  onClick={() =>
                    onChange({ cast: cast.filter((id) => id !== entry.id) })
                  }
                >
                  <X size={9} />
                </button>
              </span>
            ))}
          </div>
          {casting && (
            <div className="campaign-cast-picker">
              {candidates.length === 0 ? (
                <p className="campaign-cast-empty">
                  {t('画布上还没有可关联的角色、场景或线索。')}
                </p>
              ) : (
                candidates.map((entry) => (
                  <button
                    type="button"
                    key={entry.id}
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
      </article>
    </div>
  );
}
