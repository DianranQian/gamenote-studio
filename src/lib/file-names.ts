/* ------------------------------------------------------------------ */
/* 文件名规则                                                           */
/*                                                                     */
/* 画布文件、节点内容文件和 MCP 写入共用同一套：                        */
/* - 去掉各系统不接受的字符和结尾的点 / 空格；                          */
/* - 合并连续空白，限制长度；                                            */
/* - 避开 Windows 保留名（CON、NUL、COM1…）。                           */
/* ------------------------------------------------------------------ */

const RESERVED_FILE_NAMES = new Set([
  'con',
  'prn',
  'aux',
  'nul',
  'com1',
  'com2',
  'com3',
  'com4',
  'com5',
  'com6',
  'com7',
  'com8',
  'com9',
  'lpt1',
  'lpt2',
  'lpt3',
  'lpt4',
  'lpt5',
  'lpt6',
  'lpt7',
  'lpt8',
  'lpt9',
]);

/** 把任意标题变成安全的文件名基名（不含扩展名）。 */
export function safeFileBase(raw: string, fallback = 'file'): string {
  let title = Array.from(raw, (char) => {
    const code = char.codePointAt(0) ?? 0;
    return code < 32 || code === 127 ? ' ' : char;
  })
    .join('')
    .replace(/[<>:"/\\|?*]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    // Windows 不允许文件名以点或空格结尾。
    .replace(/[. ]+$/g, '');
  if (!title) return fallback;
  if (title.length > 60) title = title.slice(0, 60).trim();
  if (RESERVED_FILE_NAMES.has(title.toLowerCase())) title = `_${title}`;
  return title;
}
