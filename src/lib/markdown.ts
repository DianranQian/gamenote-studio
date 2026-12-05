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


/**
 * 极简 Markdown 渲染：只覆盖画布节点展示需要的子集。
 * 先整体转义，再做结构化替换，最后把代码块占位符换回来。
 */
export function renderMarkdown(source: string): string {
  const codeBlocks: string[] = [];

  let text = source.replace(
    /```[^\n]*\n?([\s\S]*?)```/g,
    (_match, code: string) => {
      const index = codeBlocks.length;
      codeBlocks.push(`<pre><code>${escapeHtml(code.trim())}</code></pre>`);
      return `\u0000CODE${index}\u0000`;
    },
  );

  text = escapeHtml(text);

  text = text.replace(/^### (.*)$/gm, '<h3>$1</h3>');
  text = text.replace(/^## (.*)$/gm, '<h2>$1</h2>');
  text = text.replace(/^# (.*)$/gm, '<h1>$1</h1>');
  text = text.replace(/^&gt; (.*)$/gm, '<blockquote>$1</blockquote>');

  text = text.replace(/`([^`]+)`/g, '<code>$1</code>');
  text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  text = text.replace(/\*([^*]+)\*/g, '<em>$1</em>');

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
      if (/^<(h[1-6]|ul|pre|blockquote|table)/.test(trimmed)) return trimmed;
      return `<p>${trimmed.replace(/\n/g, '<br/>')}</p>`;
    })
    .join('');

  return text.replace(/\u0000CODE(\d+)\u0000/g, (_match, index: string) => {
    return codeBlocks[Number(index)] ?? '';
  });
}
