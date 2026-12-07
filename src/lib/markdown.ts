import katex from 'katex';

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? char);
}

function splitTableRow(line: string): string[] {
  let row = line.trim();
  if (row.startsWith('|')) row = row.slice(1);
  if (row.endsWith('|')) row = row.slice(0, -1);
  return row.split('|').map((cell) => cell.trim());
}

/**
 * 渲染 GFM 表格。输入已经过 HTML 转义和行内格式替换，
 * 所以单元格里可以直接支持 `代码`、**粗体** 和链接。
 */
function renderTable(block: string): string {
  const lines = block
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  if (lines.length < 2) return block;

  const divider = splitTableRow(lines[1]);
  const valid = divider.every((cell) => /^:?-{3,}:?$/.test(cell));
  if (!valid) return block;

  const alignments = divider.map((cell) => {
    if (cell.startsWith(':') && cell.endsWith(':')) return 'center';
    if (cell.endsWith(':')) return 'right';
    if (cell.startsWith(':')) return 'left';
    return '';
  });

  const header = splitTableRow(lines[0]);
  const rows = lines.slice(2).map(splitTableRow);
  const cell = (tag: 'th' | 'td', content: string, index: number) => {
    const align = alignments[index];
    const style = align ? ` style="text-align:${align}"` : '';
    return `<${tag}${style}>${content || ''}</${tag}>`;
  };

  const head = `<thead><tr>${header
    .map((content, index) => cell('th', content, index))
    .join('')}</tr></thead>`;
  const body = rows.length
    ? `<tbody>${rows
        .map(
          (row) =>
            `<tr>${header
              .map((_unused, index) => cell('td', row[index] ?? '', index))
              .join('')}</tr>`,
        )
        .join('')}</tbody>`
    : '';

  return `<table>${head}${body}</table>`;
}


/** 渲染一条 TeX；出错时返回 null，让原文原样保留。 */
function renderMath(tex: string, display: boolean): string | null {
  try {
    return katex.renderToString(tex, {
      displayMode: display,
      throwOnError: false,
      strict: false,
      trust: false,
    });
  } catch {
    return null;
  }
}

/** 行内 $...$ 的保守判断：带数学符号或字母，且两端不留空格。 */
function looksLikeMath(tex: string): boolean {
  if (!tex.trim() || /^\s|\s$/.test(tex)) return false;
  return /[\\^_=+{}[\]]|[a-zA-Z]/.test(tex);
}

/**
 * 极简 Markdown 渲染：只覆盖画布节点展示需要的子集。
 * 先整体转义，再做结构化替换，最后把代码块和公式占位符换回来。
 */
export function renderMarkdown(source: string): string {
  const codeBlocks: string[] = [];
  const mathBlocks: string[] = [];
  const keepMath = (html: string, display = false) => {
    const index = mathBlocks.length;
    mathBlocks.push(html);
    return `\uE000MATH${display ? 'D' : ''}${index}\uE000`;
  };

  let text = source.replace(
    /```[^\n]*\n?([\s\S]*?)```/g,
    (_match, code: string) => {
      const index = codeBlocks.length;
      codeBlocks.push(`<pre><code>${escapeHtml(code.trim())}</code></pre>`);
      return `\u0000CODE${index}\u0000`;
    },
  );

  // 块级公式 $$...$$ 先抽出来，避免被行内规则拆坏。
  text = text.replace(/\$\$([\s\S]+?)\$\$/g, (match, tex: string) => {
    const html = renderMath(tex.trim(), true);
    return html ? keepMath(html, true) : match;
  });

  // 行内公式 $...$；货币等普通文本保持原样。
  text = text.replace(/(?<!\\)\$([^$\n]+?)\$/g, (match, tex: string) => {
    if (!looksLikeMath(tex)) return match;
    const html = renderMath(tex, false);
    return html ? keepMath(html) : match;
  });

  text = escapeHtml(text);

  text = text.replace(/^### (.*)$/gm, '<h3>$1</h3>');
  text = text.replace(/^## (.*)$/gm, '<h2>$1</h2>');
  text = text.replace(/^# (.*)$/gm, '<h1>$1</h1>');
  text = text.replace(/^&gt; (.*)$/gm, '<blockquote>$1</blockquote>');
  text = text.replace(/^\s*---\s*$/gm, '<hr/>');

  text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');

  // 图片必须在链接之前处理，否则 ![]() 会被拆成 ! 加一个链接。
  text = text.replace(
    /!\[([^\]]*)\]\(([^)\s]+)\)/g,
    (match, alt: string, src: string) => {
      const safe = /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(src)
        ? src
        : '';
      if (!safe) return match;
      return `<img src="${safe}" alt="${alt}" loading="lazy" />`;
    },
  );

  text = text.replace(
    /\[([^\]]+)\]\(([^)]+)\)/g,
    (_match, label: string, href: string) => {
      const safeHref = /^(https?:|#|\/)/i.test(href) ? href : '#';
      return `<a href="${safeHref}" target="_blank" rel="noreferrer">${label}</a>`;
    },
  );

  text = text.replace(/(?:^\s*\|.*\|\s*$\n?)+/gm, (block) =>
    renderTable(block),
  );

  text = text.replace(/^(?:- |\* )(.*)$/gm, '<li>$1</li>');
  text = text.replace(/(?:^<li>.*<\/li>\n?)+/gm, (block) => `<ul>${block}</ul>`);

  text = text
    .split(/\n{2,}/)
    .map((block) => {
      const trimmed = block.trim();
      if (!trimmed) return '';
      // 单独成段的块级公式不要再包一层段落。
      if (/^\uE000MATHD/.test(trimmed)) return trimmed;
      if (/^<(h[1-6]|ul|pre|blockquote|table|hr)/.test(trimmed)) return trimmed;
      return `<p>${trimmed.replace(/\n/g, '<br/>')}</p>`;
    })
    .join('');

  text = text.replace(
    /\uE000MATH(D?)(\d+)\uE000/g,
    (_match, _display: string, index: string) => mathBlocks[Number(index)] ?? '',
  );

  return text.replace(/\u0000CODE(\d+)\u0000/g, (_match, index: string) => {
    return codeBlocks[Number(index)] ?? '';
  });
}
