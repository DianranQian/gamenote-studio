/* ------------------------------------------------------------------ */
/* 剧本格式                                                            */
/*                                                                     */
/* 不锁进富文本：正文仍是纯文本，靠行首特征识别剧本元素，再决定怎么显示 */
/* 和回车后跳到哪。规则尽量贴近中文剧本习惯，也兼容 Fountain 的写法。    */
/* ------------------------------------------------------------------ */

export type ScriptLineKind =
  | 'blank'
  | 'scene'
  | 'action'
  | 'character'
  | 'parenthetical'
  | 'dialogue'
  | 'transition';

/** 场景标题：内景 / 外景 / INT / EXT。 */
const SCENE = /^(内景|外景|内外景|日景|夜景|INT\.?|EXT\.?|INT\/EXT)/i;

/** 转场：切至、淡入淡出、叠化…… */
const TRANSITION =
  /(切至|转场|淡入|淡出|叠化|闪回|FADE (IN|OUT)|CUT TO|DISSOLVE|SMASH CUT)[:：]?$/i;

/** 对白用全角或半角缩进。 */
const INDENT = /^[\u3000\s]{4,}/;

const END_PUNCT = /[。！？.!?，,；;：:]$/;

function nextNonBlank(lines: string[], index: number): string | null {
  for (let i = index + 1; i < lines.length; i += 1) {
    if (lines[i].trim()) return lines[i];
  }
  return null;
}

/**
 * 逐行判断剧本元素。
 *
 * 角色名没有大小写可依赖，用三个条件判断：短、不带句末标点、
 * 上一行是空行或场景标题，且下一行缩进（对白）。
 */
export function classifyScriptLines(lines: string[]): ScriptLineKind[] {
  return lines.map((raw, index) => {
    const line = raw.trim();
    if (!line) return 'blank';
    if (SCENE.test(line)) return 'scene';
    if (TRANSITION.test(line)) return 'transition';
    if (/^（.*）$/.test(line) || /^\(.*\)$/.test(line)) {
      return 'parenthetical';
    }
    if (INDENT.test(raw)) return 'dialogue';

    const short = line.length <= 16 && !END_PUNCT.test(line);
    // 角色名单独成块：上一行是空行或场景标题（不能跳过空行）。
    const prevLine = index > 0 ? lines[index - 1] : '';
    const startsBlock =
      index === 0 || !prevLine.trim() || SCENE.test(prevLine.trim());
    const next = nextNonBlank(lines, index);
    const followedByDialogue = Boolean(next && INDENT.test(next));
    if (short && startsBlock && followedByDialogue) return 'character';
    return 'action';
  });
}

export type ScriptBlock = { kind: ScriptLineKind; text: string };

/** 预览用的分行结果；空行保留为节奏。 */
export function scriptBlocks(source: string): ScriptBlock[] {
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  const kinds = classifyScriptLines(lines);
  return lines.map((text, index) => ({ kind: kinds[index], text }));
}

/**
 * 在剧本里回车时应该插入什么。
 *
 * 角色名后进入对白缩进；对白后回到动作；场景标题后空一行。
 * 其它情况返回单个换行，交给浏览器默认行为也行，这里统一处理。
 */
export function scriptEnterPrefix(lineText: string): string {
  const line = lineText.trim();
  if (!line) return '\n';
  if (SCENE.test(line)) return '\n\n';
  if (/^（.*）$/.test(line) || /^\(.*\)$/.test(line)) {
    return '\n　　　　';
  }
  if (INDENT.test(lineText)) return '\n';
  const short = line.length <= 16 && !END_PUNCT.test(line);
  if (short) return '\n　　　　';
  return '\n';
}
