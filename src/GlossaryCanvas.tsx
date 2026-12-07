import { useMemo, useState } from 'react';
import { Check, Copy, Download, Plus, Search, Trash2 } from 'lucide-react';
import type { GlossaryData, GlossaryTerm } from './types';
import { translate as t } from './lib/i18n';
import {
  createTerm,
  readTerms,
  sortTerms,
  termInitial,
  termsToCsv,
  termsToMarkdown,
} from './lib/glossary';

/* ------------------------------------------------------------------ */
/* 术语字典                                                            */
/*                                                                     */
/* 中间不是单个条目的表单，而是整张可查、可排序、可导出的术语表。        */
/* 每个单元格双击就地修改；右侧表单负责完整编辑。                        */
/* ------------------------------------------------------------------ */

type Editing = {
  id: string;
  field: 'term' | 'abbr' | 'definition' | 'banned';
  value: string;
} | null;

const COLUMNS: { field: NonNullable<Editing>['field']; label: string }[] = [
  { field: 'abbr', label: '缩写' },
  { field: 'term', label: '术语' },
  { field: 'definition', label: '定义' },
  { field: 'banned', label: '禁用写法' },
];

export function GlossaryCanvas({
  data,
  onChange,
}: {
  data: GlossaryData;
  onChange: (patch: Partial<GlossaryData>) => void;
}) {
  const terms = readTerms(data);
  const [query, setQuery] = useState('');
  const [initial, setInitial] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing>(null);
  const [copied, setCopied] = useState(false);

  const initials = useMemo(() => {
    const seen = new Set(terms.map((term) => termInitial(term.term)));
    return [...seen].sort((a, b) => a.localeCompare(b, 'zh-Hans-CN'));
  }, [terms]);

  const filtered = useMemo(() => {
    const keyword = query.trim().toLowerCase();
    return sortTerms(
      terms.filter((term) => {
        if (initial && termInitial(term.term) !== initial) return false;
        if (!keyword) return true;
        return [term.term, term.abbr, term.definition, term.banned]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(keyword);
      }),
    );
  }, [initial, query, terms]);

  const write = (next: GlossaryTerm[]) => onChange({ terms: next });

  const update = (id: string, patch: Partial<GlossaryTerm>) =>
    write(terms.map((term) => (term.id === id ? { ...term, ...patch } : term)));

  const commit = () => {
    if (!editing) return;
    update(editing.id, { [editing.field]: editing.value });
    setEditing(null);
  };

  const copyMarkdown = async () => {
    const text = termsToMarkdown(terms);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // 没有剪贴板权限时退回 execCommand。
      const area = document.createElement('textarea');
      area.value = text;
      document.body.appendChild(area);
      area.select();
      document.execCommand('copy');
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  const exportCsv = () => {
    const blob = new Blob([termsToCsv(terms)], {
      type: 'text/csv;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${data.title || '术语表'}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const input = (multiline: boolean) =>
    editing &&
    (multiline ? (
      <textarea
        className="glossary-inline-input"
        autoFocus
        rows={3}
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
    ) : (
      <input
        className="glossary-inline-input"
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
    ));

  return (
    <div className="glossary-canvas">
      <article className="glossary-card">
        <header className="glossary-head">
          <strong>{data.title || t('术语表')}</strong>
          <span className="glossary-count">
            {t('{count} 条术语', { count: terms.length })}
          </span>
          <div className="glossary-tools">
            <button
              type="button"
              title={t('复制为 Markdown 表格')}
              onClick={() => void copyMarkdown()}
            >
              {copied ? <Check size={12} /> : <Copy size={12} />}
              {copied ? t('已复制') : t('复制表格')}
            </button>
            <button type="button" title={t('导出 CSV')} onClick={exportCsv}>
              <Download size={12} />
              CSV
            </button>
            <button
              type="button"
              className="glossary-add"
              title={t('添加术语')}
              onClick={() => write([...terms, createTerm(terms.length)])}
            >
              <Plus size={12} />
              {t('添加')}
            </button>
          </div>
        </header>

        <div className="glossary-search">
          <Search size={12} />
          <input
            value={query}
            placeholder={t('搜索术语、缩写或定义…')}
            onChange={(event) => setQuery(event.target.value)}
          />
        </div>

        <div className="glossary-index" role="group" aria-label={t('按首字母筛选')}>
          <button
            type="button"
            className={initial === null ? 'active' : ''}
            onClick={() => setInitial(null)}
          >
            {t('全部')}
          </button>
          {initials.map((letter) => (
            <button
              key={letter}
              type="button"
              className={initial === letter ? 'active' : ''}
              onClick={() => setInitial(initial === letter ? null : letter)}
            >
              {letter}
            </button>
          ))}
        </div>

        <div className="glossary-table-wrap">
          <table className="glossary-table">
            <thead>
              <tr>
                {COLUMNS.map((column) => (
                  <th key={column.field}>{t(column.label)}</th>
                ))}
                <th aria-label={t('操作')} />
              </tr>
            </thead>
            <tbody>
              {filtered.map((term) => (
                <tr key={term.id}>
                  {COLUMNS.map((column) => (
                    <td
                      key={column.field}
                      className={`is-${column.field}`}
                    >
                      {editing?.id === term.id &&
                      editing.field === column.field ? (
                        input(column.field === 'definition')
                      ) : (
                        <span
                          className="glossary-cell"
                          title={t('双击修改')}
                          onDoubleClick={() =>
                            setEditing({
                              id: term.id,
                              field: column.field,
                              value: term[column.field] ?? '',
                            })
                          }
                        >
                          {term[column.field] || (
                            <em className="glossary-empty">
                              {t('双击填写')}
                            </em>
                          )}
                        </span>
                      )}
                    </td>
                  ))}
                  <td className="is-actions">
                    <button
                      type="button"
                      className="glossary-remove"
                      title={t('删除这条术语')}
                      onClick={() =>
                        write(terms.filter((entry) => entry.id !== term.id))
                      }
                    >
                      <Trash2 size={11} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {filtered.length === 0 && (
            <p className="glossary-empty-row">
              {terms.length
                ? t('没有匹配的术语')
                : t('还没有术语：点右上角「添加」。')}
            </p>
          )}
        </div>
      </article>
    </div>
  );
}
