/* ------------------------------------------------------------------ */
/* 术语表                                                              */
/*                                                                     */
/* 新格式是 terms（一条术语一行）；旧版术语表把内容放在 SheetData 的     */
/* 分区行里，读取时转换成术语，不丢团队已经写下的约定。                  */
/* ------------------------------------------------------------------ */

import type { GlossaryTerm } from '../types';

function isTerm(value: unknown): value is GlossaryTerm {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    typeof (value as GlossaryTerm).id === 'string' &&
    typeof (value as GlossaryTerm).term === 'string'
  );
}

/** 读出术语：优先 terms，旧数据从分区行转换。 */
export function readTerms(data: unknown): GlossaryTerm[] {
  const bag = (data ?? {}) as {
    terms?: unknown;
    sections?: { label?: string; rows?: { id?: string; label?: string; value?: string }[] }[];
  };
  if (Array.isArray(bag.terms)) return bag.terms.filter(isTerm);
  if (Array.isArray(bag.sections)) {
    const terms: GlossaryTerm[] = [];
    for (const section of bag.sections) {
      for (const row of section.rows ?? []) {
        if (!row.label?.trim()) continue;
        terms.push({
          id: row.id ?? `term-${terms.length}`,
          term: row.label,
          definition: row.value ?? '',
        });
      }
    }
    return terms;
  }
  return [];
}

export function createTerm(index: number): GlossaryTerm {
  return {
    id: `term-${crypto.randomUUID()}`,
    term: `新术语 ${index + 1}`,
    abbr: '',
    definition: '',
    banned: '',
  };
}

/** 首字母（拉丁字母大写合并）；中文按第一个字分组。 */
export function termInitial(term: string): string {
  const first = term.trim().charAt(0);
  if (!first) return '#';
  if (/[a-z]/i.test(first)) return first.toUpperCase();
  if (/[0-9]/.test(first)) return '#';
  return first;
}

/** 按首字母排序：拉丁字母在前，其它按本地排序。 */
export function sortTerms(terms: GlossaryTerm[]): GlossaryTerm[] {
  return [...terms].sort((a, b) => {
    const aKey = a.term.trim();
    const bKey = b.term.trim();
    const aLatin = /^[a-z]/i.test(aKey);
    const bLatin = /^[a-z]/i.test(bKey);
    if (aLatin !== bLatin) return aLatin ? -1 : 1;
    return aKey.localeCompare(bKey, 'zh-Hans-CN');
  });
}

function escapeCell(value: string | undefined): string {
  return (value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function escapeCsv(value: string | undefined): string {
  const text = value ?? '';
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Markdown 表格：直接贴到文档 / Notion / 飞书。 */
export function termsToMarkdown(terms: GlossaryTerm[]): string {
  const head = '| 缩写 | 术语 | 定义 | 禁用写法 |';
  const divider = '| --- | --- | --- | --- |';
  const rows = sortTerms(terms).map(
    (term) =>
      `| ${escapeCell(term.abbr)} | ${escapeCell(term.term)} | ${escapeCell(
        term.definition,
      )} | ${escapeCell(term.banned)} |`,
  );
  return [head, divider, ...rows].join('\n');
}

/** CSV：带 BOM，Excel 打开中文不乱码。 */
export function termsToCsv(terms: GlossaryTerm[]): string {
  const head = '缩写,术语,定义,禁用写法';
  const rows = sortTerms(terms).map((term) =>
    [term.abbr, term.term, term.definition, term.banned]
      .map(escapeCsv)
      .join(','),
  );
  return `\uFEFF${[head, ...rows].join('\r\n')}`;
}
