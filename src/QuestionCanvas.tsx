import { useEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import type { SheetData } from './types';
import { translate as t } from './lib/i18n';
import { MASTERY_LEVELS, type Mastery } from './lib/mastery';

/* ------------------------------------------------------------------ */
/* 问答 / 闪卡预览                                                      */
/*                                                                     */
/* 正面是问题，背面是答案：默认只显示正面，空格或按钮翻转。              */
/* 文字双击就地修改；掌握程度是三个可点的状态标签。                      */
/* ------------------------------------------------------------------ */

type Editing = { field: 'question' | 'answer'; value: string } | null;

export function QuestionCanvas({
  data,
  onChange,
}: {
  data: SheetData;
  onChange: (patch: Partial<SheetData>) => void;
}) {
  const [flipped, setFlipped] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const canvasRef = useRef<HTMLDivElement>(null);

  // 旧版问题卡把问答放在分区行里；没有新字段时先读旧的，避免升级后空白。
  const legacy = (label: string) => {
    for (const section of data.sections ?? []) {
      const row = (section.rows ?? []).find((entry) => entry.label === label);
      if (row?.value) return row.value;
    }
    return '';
  };
  const question = data.question ?? legacy('问题');
  const answer = data.answer ?? legacy('答案');
  const mastery: Mastery = data.mastery ?? 'new';
  const masteryMeta = MASTERY_LEVELS.find((entry) => entry.id === mastery) ?? MASTERY_LEVELS[0];

  // 空格翻转；正在输入文字时不抢按键。
  useEffect(() => {
    const element = canvasRef.current;
    if (!element) return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      const typing =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (typing) return;
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        setFlipped((value) => !value);
      }
    };
    element.addEventListener('keydown', onKey);
    return () => element.removeEventListener('keydown', onKey);
  }, []);

  const commit = () => {
    if (!editing) return;
    onChange({ [editing.field]: editing.value });
    setEditing(null);
  };

  const renderInput = (field: 'question' | 'answer') =>
    editing?.field === field && (
      <textarea
        className="question-inline-input"
        autoFocus
        rows={field === 'question' ? 2 : 4}
        value={editing.value}
        onChange={(event) =>
          setEditing((current) =>
            current ? { ...current, value: event.target.value } : current,
          )
        }
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            // 外壳也监听 Ctrl/Cmd+Enter 保存并关闭；先提交这一格，
            // 不能再让外壳把还没提交的文字一起关掉。
            event.preventDefault();
            event.stopPropagation();
            commit();
          } else if (event.key === 'Escape') {
            // 只取消这一格的编辑，不关闭整个编辑器。
            event.preventDefault();
            event.stopPropagation();
            setEditing(null);
          }
        }}
      />
    );

  return (
    <div
      className={`question-canvas ${flipped ? 'is-flipped' : ''}`}
      ref={canvasRef}
      tabIndex={0}
      aria-label={t('问答卡预览，空格翻转')}
    >
      <article className="question-card">
        <header className="question-head">
          <span className="question-face">{flipped ? t('答案') : t('问题')}</span>
          <div className="question-mastery" role="group" aria-label={t('掌握程度')}>
            {MASTERY_LEVELS.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className={`question-mastery-chip is-${entry.id} ${
                  mastery === entry.id ? 'active' : ''
                }`}
                aria-pressed={mastery === entry.id}
                onClick={() => onChange({ mastery: entry.id })}
              >
                {t(entry.label)}
              </button>
            ))}
          </div>
          <button
            type="button"
            className="question-flip"
            title={t('翻转卡片（空格）')}
            onClick={() => setFlipped((value) => !value)}
          >
            <RotateCw size={13} />
            {t('翻转')}
          </button>
        </header>

        {!flipped ? (
          <div className="question-side question-front">
            {editing?.field === 'question' ? (
              renderInput('question')
            ) : (
              <p
                className="question-text"
                onDoubleClick={() =>
                  setEditing({ field: 'question', value: question })
                }
                title={t('双击修改问题')}
              >
                {question || t('双击写下问题')}
              </p>
            )}
            <button
              type="button"
              className="question-reveal"
              onClick={() => setFlipped(true)}
            >
              {t('点击查看答案')}
            </button>
          </div>
        ) : (
          <div className="question-side question-back">
            {editing?.field === 'answer' ? (
              renderInput('answer')
            ) : (
              <p
                className="question-text"
                onDoubleClick={() =>
                  setEditing({ field: 'answer', value: answer })
                }
                title={t('双击修改答案')}
              >
                {answer || t('双击写下答案或解析')}
              </p>
            )}
            <button
              type="button"
              className="question-reveal"
              onClick={() => setFlipped(false)}
            >
              {t('回到问题')}
            </button>
          </div>
        )}

        <footer className="question-foot">
          <span>
            {t('掌握程度：{value}', { value: t(masteryMeta.label) })}
          </span>
          <span>{t('空格翻转 · 双击改字')}</span>
        </footer>
      </article>

      {(data.sections ?? []).length > 0 && (
        <div className="question-extra">
          {(data.sections ?? []).map((section) => (
            <details key={section.id} className="question-extra-section">
              <summary>{section.label}</summary>
              {(section.rows ?? []).map((row) => (
                <div className="question-extra-row" key={row.id}>
                  <span>{row.label}</span>
                  <em>{row.value}</em>
                </div>
              ))}
              {section.body && <p>{section.body}</p>}
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
