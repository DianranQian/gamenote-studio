import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bold,
  Code2,
  Columns2,
  Eye,
  FileText,
  FolderOpen,
  Italic,
  Link2,
  Minus,
  Clock,
  List,
  Pencil,
  Quote,
  StickyNote,
  Table2,
  Type,
  Wand2,
} from 'lucide-react';
import CodeMirror, { type ReactCodeMirrorRef } from '@uiw/react-codemirror';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { languages } from '@codemirror/language-data';
import { NODE_LABELS } from './lib/node-defaults';
import {
  NOTE_COLORS,
  type AppNode,
  type MarkdownData,
  type NoteData,
  type TextData,
} from './types';
import { renderMarkdown } from './lib/markdown';
import { translate as t } from './lib/i18n';
import { EditorShell } from './EditorShell';
import { AiDraftPanel } from './AiDraftPanel';
import { useEditorDraft } from './lib/editor-draft';
import type { AiConfig } from './lib/ai';
import { addTodayWords, loadTodayWords } from './lib/writing-stats';
import { scriptBlocks, scriptEnterPrefix } from './lib/screenplay';

type TextEditorProps = {
  node: AppNode;
  aiConfig: AiConfig;
  /** 画布上的其它节点，用来在正文里 [[引用]]。 */
  related?: { id: string; type?: string; label: string }[];
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  active?: boolean;
};

type TextDraft = {
  title: string;
  body: string;
  text: string;
  source: string;
  color: string;
  /** 目标字数；0 表示不设目标。 */
  target: number;
};

const TEXT_LIKE_TYPES = new Set<string>([
  'text',
  'chapter',
  'script',
  'knowledge',
  'session',
]);

export function TextEditor({
  node,
  aiConfig,
  related = [],
  onChange,
  onClose,
  active = true,
}: TextEditorProps) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const cmRef = useRef<ReactCodeMirrorRef>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const [mdMode, setMdMode] = useState<'edit' | 'split' | 'preview'>('split');
  // 章节、剧本、知识卡、团务记录复用文本编辑器的 title + body 结构。
  const isText = TEXT_LIKE_TYPES.has(node.type ?? '');
  const isNote = node.type === 'note';
  const isMarkdown = node.type === 'markdown';
  const isKnowledge = node.type === 'knowledge';
  const isSession = node.type === 'session';
  const isScript = node.type === 'script';
  const [sideMode, setSideMode] = useState<'edit' | 'split'>('split');
  const ref = (node.data as { ref?: { path: string } }).ref;

  const initial = useMemo<TextDraft>(() => {
    const data = node.data as Partial<TextData & NoteData & MarkdownData>;
    return {
      title: typeof data.title === 'string' ? data.title : '',
      body: typeof data.body === 'string' ? data.body : '',
      text: typeof data.text === 'string' ? data.text : '',
      source: typeof data.source === 'string' ? data.source : '',
      color:
        typeof data.color === 'string' ? data.color : NOTE_COLORS[0] ?? '',
      target: typeof data.wordTarget === 'number' ? data.wordTarget : 0,
    };
    // 只在这个节点打开时初始化一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node.id]);

  const { draft, dirty, update } = useEditorDraft(initial);

  useEffect(() => {
    if (!active) return;
    if (isMarkdown) cmRef.current?.view?.focus();
    else areaRef.current?.focus();
  }, [active, isMarkdown, node.id]);

  const bodyKey = isText ? 'body' : isNote ? 'text' : 'source';
  const bodyValue = isText
    ? draft.body
    : isNote
      ? draft.text
      : draft.source;

  const draftNode = useMemo(
    () =>
      ({
        ...node,
        data: {
          ...node.data,
          ...(isText ? { title: draft.title } : {}),
          [bodyKey]: bodyValue,
          ...(isNote ? { color: draft.color } : {}),
        },
      }) as AppNode,
    [bodyKey, bodyValue, draft.color, draft.title, isNote, isText, node],
  );

  const close = useCallback(() => {
    const pending = JSON.stringify(draftRef.current) !== lastSavedRef.current;
    if (pending && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [onClose]);

  // 自动保存的定时器拿不到最新的草稿，只能通过 ref 读。
  const draftRef = useRef(draft);
  useEffect(() => {
    // eslint-disable-next-line react/immutability
    draftRef.current = draft;
  }, [draft]);
  const lastSavedRef = useRef(JSON.stringify(initial));
  const [autosaveAt, setAutosaveAt] = useState<number | null>(null);
  // 自动保存那一刻的草稿快照，用来区分「已保存」和「又改了」。
  const [savedSnapshot, setSavedSnapshot] = useState(JSON.stringify(initial));

  /** 把草稿写回节点，但不关闭编辑器。 */
  const commit = useCallback(() => {
    const current = draftRef.current;
    if (isText) {
      onChange(node.id, {
        title: current.title,
        body: current.body,
        wordTarget: current.target,
      });
    } else if (isNote) {
      onChange(node.id, { text: current.text, color: current.color });
    } else if (isMarkdown) {
      onChange(node.id, { source: current.source });
    }
    // eslint-disable-next-line react/immutability
    lastSavedRef.current = JSON.stringify(current);
  }, [isMarkdown, isNote, isText, node.id, onChange]);

  const save = useCallback(() => {
    commit();
    onClose();
  }, [commit, onClose]);

  // 长文每 5 秒自动落一次草稿；没有变化时不写，避免无意义的整树重渲染。
  useEffect(() => {
    if (!active) return;
    const timer = window.setInterval(() => {
      if (JSON.stringify(draftRef.current) === lastSavedRef.current) return;
      commit();
      setAutosaveAt(Date.now());
      setSavedSnapshot(JSON.stringify(draftRef.current));
    }, 5000);
    return () => window.clearInterval(timer);
  }, [active, commit]);

  const insertMarkdown = useCallback(
    (before: string, after = '', placeholder = '') => {
      const view = cmRef.current?.view;
      if (!view) return;
      const { from, to } = view.state.selection.main;
      const selected = view.state.sliceDoc(from, to) || placeholder;
      const text = `${before}${selected}${after}`;
      view.dispatch({
        changes: { from, to, insert: text },
        selection: {
          anchor: from + before.length,
          head: from + before.length + selected.length,
        },
      });
      view.focus();
    },
    [],
  );

  const insertBlock = useCallback((text: string) => {
    const view = cmRef.current?.view;
    if (!view) return;
    const { from } = view.state.selection.main;
    const insert = view.state.doc.lineAt(from).number === 1 && from === 0
      ? text
      : `\n${text}`;
    view.dispatch({
      changes: { from, insert },
      selection: { anchor: from + insert.length },
    });
    view.focus();
  }, []);

  /* ---------------------- 长文写作辅助 ---------------------- */

  const [refMenu, setRefMenu] = useState<{
    start: number;
    query: string;
  } | null>(null);
  const [refIndex, setRefIndex] = useState(0);
  const [todayWords, setTodayWords] = useState(() => loadTodayWords());
  const lastLengthRef = useRef<number | null>(null);

  // 今日码字：只累计新增的字符，删除不扣。
  useEffect(() => {
    if (!isText) return;
    const length = draft.body.length;
    if (lastLengthRef.current !== null && length > lastLengthRef.current) {
      setTodayWords(addTodayWords(length - lastLengthRef.current));
    }
    lastLengthRef.current = length;
  }, [draft.body, isText]);

  const refCandidates = useMemo(() => {
    if (!refMenu) return [];
    const query = refMenu.query.trim().toLowerCase();
    // 编剧时最常引用角色、场景、伏笔这些内容节点，工具节点排在后面。
    const priority = new Set([
      'character',
      'npc',
      'scene',
      'chapter',
      'outline',
      'foreshadow',
      'clue',
      'quest',
      'item',
      'campaign',
      'shot',
      'storyboard',
      'branch',
      'session',
      'script',
      'knowledge',
    ]);
    const rank = (type: string | undefined) =>
      type && priority.has(type) ? 0 : 1;
    return [...related]
      .filter((entry) => !query || entry.label.toLowerCase().includes(query))
      .sort((a, b) => rank(a.type) - rank(b.type))
      .slice(0, 8);
  }, [refMenu, related]);

  /** 光标前是否正在输入 [[ 或 @，是则打开引用建议。 */
  const detectRef = (value: string, caret: number) => {
    const before = value.slice(0, caret);
    const wiki = /\[\[([^[\]\n]{0,40})$/.exec(before);
    const at = /(?:^|\s)@([^[\]\n@]{0,40})$/.exec(before);
    if (wiki) {
      setRefMenu({ start: caret - wiki[1].length - 2, query: wiki[1] });
      setRefIndex(0);
    } else if (at) {
      setRefMenu({ start: caret - at[1].length - 1, query: at[1] });
      setRefIndex(0);
    } else {
      setRefMenu(null);
    }
  };

  /** 把 [[标题]] 写进正文，替换掉触发用的半截 [[查询。 */
  const applyRef = (entry: { id: string; label: string }) => {
    const area = areaRef.current;
    if (!area || !refMenu) return;
    const caret = area.selectionStart;
    const text = `[[${entry.label}]]`;
    const next =
      draft.body.slice(0, refMenu.start) + text + draft.body.slice(caret);
    update({ body: next });
    setRefMenu(null);
    requestAnimationFrame(() => {
      area.focus();
      const pos = refMenu.start + text.length;
      area.setSelectionRange(pos, pos);
    });
  };

  const insertAtCaret = (text: string) => {
    const area = areaRef.current;
    if (!area) return;
    const start = area.selectionStart;
    const end = area.selectionEnd;
    const next = draft.body.slice(0, start) + text + draft.body.slice(end);
    update({ body: next });
    const caret = start + text.length;
    detectRef(next, caret);
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(caret, caret);
    });
  };

  /** 把粘贴 / 拖入的图片写成 Markdown 内嵌图，离线也能显示。 */
  const insertImage = (file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      window.alert(t('图片请小于 2 MB'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const name = file.name?.replace(/\.[^.]+$/, '') || t('图片');
      insertAtCaret(`\n![${name}](${reader.result})\n`);
    };
    reader.readAsDataURL(file);
  };

  /** 给选区加 Markdown 包裹（粗体、斜体）。 */
  const wrapSelection = (before: string, after = '', placeholder = '') => {
    const area = areaRef.current;
    if (!area) return;
    const start = area.selectionStart;
    const end = area.selectionEnd;
    const selected = draft.body.slice(start, end) || placeholder;
    const text = `${before}${selected}${after}`;
    const next = draft.body.slice(0, start) + text + draft.body.slice(end);
    update({ body: next });
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(
        start + before.length,
        start + before.length + selected.length,
      );
    });
  };

  /** 在光标所在行前加前缀（标题、引用、列表）。 */
  const prefixLine = (prefix: string) => {
    const area = areaRef.current;
    if (!area) return;
    const caret = area.selectionStart;
    const lineStart = draft.body.lastIndexOf('\n', caret - 1) + 1;
    const next =
      draft.body.slice(0, lineStart) + prefix + draft.body.slice(lineStart);
    update({ body: next });
    requestAnimationFrame(() => {
      area.focus();
      area.setSelectionRange(caret + prefix.length, caret + prefix.length);
    });
  };

  /** 一键排版：去行尾空格、合并空行、给正文段落加首行缩进。 */
  const tidy = () => {
    const area = areaRef.current;
    if (!area) return;
    const out: string[] = [];
    for (const raw of draft.body.replace(/\r\n/g, '\n').split('\n')) {
      const line = raw.replace(/[ \t]+$/, '');
      const trimmed = line.trim();
      if (!trimmed) {
        if (out.length && out[out.length - 1] !== '') out.push('');
        continue;
      }
      // 已有缩进、标题、引用、列表、表格、代码块保持原样。
      out.push(
        /^(#{1,6}\s|>|[-*+]\s|\d+[.、]\s|\||```|　　)/.test(trimmed)
          ? trimmed
          : `　　${trimmed}`,
      );
    }
    const tidied = out.join('\n').trim();
    if (!tidied || tidied === draft.body) return;
    // execCommand 走原生输入：既有 React 的 onChange，也保留浏览器撤销。
    area.focus();
    area.select();
    if (!document.execCommand('insertText', false, tidied)) {
      update({ body: tidied });
    }
  };

  if (!isText && !isNote && !isMarkdown) return null;

  const label = isNote
    ? t('便签')
    : isMarkdown
      ? 'Markdown'
      : t(NODE_LABELS[node.type as keyof typeof NODE_LABELS] ?? '文本');
  const Icon = isNote ? StickyNote : isMarkdown ? FileText : Type;
  const count = draft.body
    ? draft.body.length
    : isNote
      ? draft.text.length
      : draft.source.length;

  return (
    <EditorShell
      title={t('{label}编辑器', { label })}
      icon={<Icon size={15} />}
      typeClass={`type-${node.type}`}
      ariaLabel={t('{label}编辑器', { label })}
      source={
        ref?.path ? (
          <>
            <FolderOpen size={10} />
            {ref.path}
          </>
        ) : undefined
      }
      sourceTitle={ref?.path}
      panelClassName="text-editor"
      bodyClassName="editor-body"
      onClose={close}
      onSave={save}
      showCancel={false}
      saveLabel={t('完成')}
      active={active}
      dirty={dirty}
      onOpenAi={() => setAiOpen((value) => !value)}
      ai={
        aiOpen ? (
          <AiDraftPanel
            node={draftNode}
            config={aiConfig}
            onClose={() => setAiOpen(false)}
            onApply={(proposal) => {
              if (proposal.format === 'json') return;
              if (isNote) update({ text: proposal.text });
              else if (isMarkdown) update({ source: proposal.text });
              else update({ body: proposal.text });
            }}
          />
        ) : undefined
      }
      footerHint={
        isText ? (
          <>
            {t('{count} 个字符', { count })} ·{' '}
            {t('{count} 段', {
              count: draft.body.split('\n').filter((line) => line.trim()).length,
            })}{' '}
            ·{' '}
            <label className="writing-target">
              {t('目标字数')}
              <input
                type="number"
                min={0}
                step={100}
                value={draft.target || ''}
                placeholder="0"
                onChange={(event) =>
                  update({ target: Number(event.target.value) || 0 })
                }
              />
              {t('字')}
              {draft.target > 0 &&
                ` · ${Math.min(100, Math.round((count / draft.target) * 100))}%`}
            </label>{' '}
            · {t('今日 {count} 字', { count: todayWords })} ·{' '}
            {JSON.stringify(draft) === savedSnapshot
              ? autosaveAt
                ? t('已自动保存')
                : t('已保存')
              : t('未保存')}{' '}
            ·{' '}
            {t('Esc 关闭 · Ctrl/Cmd + Enter 完成')}
          </>
        ) : (
          <>
            {t('{count} 个字符', { count })} ·{' '}
            {t('Esc 关闭 · Ctrl/Cmd + Enter 完成')}
          </>
        )
      }
    >
      {isText && (
        <>
          <input
            className="editor-title writing-title"
            value={draft.title}
            placeholder={t('标题')}
            onChange={(event) => update({ title: event.target.value })}
          />
          <div className="writing-toolbar" role="toolbar" aria-label={t('排版工具')}>
            <button type="button" title={t('标题')} onClick={() => prefixLine('## ')}>
              H
            </button>
            <button
              type="button"
              title={t('粗体')}
              onClick={() => wrapSelection('**', '**', t('粗体'))}
            >
              <Bold size={14} />
            </button>
            <button
              type="button"
              title={t('斜体')}
              onClick={() => wrapSelection('*', '*', t('斜体'))}
            >
              <Italic size={14} />
            </button>
            <button type="button" title={t('引用')} onClick={() => prefixLine('> ')}>
              <Quote size={14} />
            </button>
            <button type="button" title={t('列表')} onClick={() => prefixLine('- ')}>
              <List size={14} />
            </button>
            <button
              type="button"
              title={t('引用节点：[[ 或 @')}
              onClick={() => insertAtCaret('[[')}
            >
              <Link2 size={14} />
            </button>
            <button
              type="button"
              title={t('一键排版：首行缩进、去行尾空格、合并空行')}
              onClick={tidy}
            >
              <Wand2 size={14} />
            </button>
            {isSession && (
              <>
                <button
                  type="button"
                  title={t('插入时间戳')}
                  onClick={() =>
                    insertAtCaret(
                      `\n- **${new Date().toLocaleTimeString('zh-CN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}** `,
                    )
                  }
                >
                  <Clock size={14} />
                </button>
                <button
                  type="button"
                  title={t('插入分割线')}
                  onClick={() => insertAtCaret('\n\n---\n\n')}
                >
                  <Minus size={14} />
                </button>
              </>
            )}
            <span className="writing-toolbar-hint">
              {t('Markdown 语法 · 纯文本保存')}
            </span>
          </div>

          {isScript && (
            <div className="writing-toolbar script-toolbar" role="toolbar" aria-label={t('剧本格式')}>
              <button
                type="button"
                title={t('场景标题')}
                onClick={() => insertAtCaret('内景 · 地点 · 日\n\n')}
              >
                {t('场景')}
              </button>
              <button
                type="button"
                title={t('动作描述')}
                onClick={() => insertAtCaret('\n')}
              >
                {t('动作')}
              </button>
              <button
                type="button"
                title={t('角色名（居中）')}
                onClick={() => insertAtCaret('\n\n角色名\n')}
              >
                {t('角色')}
              </button>
              <button
                type="button"
                title={t('对白（缩进）')}
                onClick={() => insertAtCaret('\n　　　　')}
              >
                {t('对白')}
              </button>
              <button
                type="button"
                title={t('转场（右对齐）')}
                onClick={() => insertAtCaret('\n\n切至：')}
              >
                {t('转场')}
              </button>
              <div className="script-modes">
                <button
                  type="button"
                  className={sideMode === 'edit' ? 'active' : ''}
                  title={t('仅编辑')}
                  onClick={() => setSideMode('edit')}
                >
                  {t('编辑')}
                </button>
                <button
                  type="button"
                  className={sideMode === 'split' ? 'active' : ''}
                  title={t('编辑与格式预览')}
                  onClick={() => setSideMode('split')}
                >
                  {t('预览')}
                </button>
              </div>
            </div>
          )}

          {(isKnowledge || isSession) && (
            <div className="writing-toolbar knowledge-toolbar">
              <span className="writing-toolbar-hint">
                {t('Markdown 预览 · 支持代码块与 $公式$')}
              </span>
              <div className="script-modes">
                <button
                  type="button"
                  className={sideMode === 'edit' ? 'active' : ''}
                  title={t('仅编辑')}
                  onClick={() => setSideMode('edit')}
                >
                  {t('编辑')}
                </button>
                <button
                  type="button"
                  className={sideMode === 'split' ? 'active' : ''}
                  title={t('编辑与格式预览')}
                  onClick={() => setSideMode('split')}
                >
                  {t('预览')}
                </button>
              </div>
            </div>
          )}

          {refMenu && (
            <div className="ref-suggest" role="listbox" aria-label={t('引用节点')}>
              <span className="ref-suggest-label">{t('引用节点')}</span>
              {refCandidates.length === 0 && (
                <small>{t('没有匹配的节点')}</small>
              )}
              {refCandidates.map((entry, index) => (
                <button
                  key={entry.id}
                  type="button"
                  role="option"
                  aria-selected={index === refIndex}
                  className={index === refIndex ? 'active' : ''}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    applyRef(entry);
                  }}
                >
                  {entry.label}
                </button>
              ))}
            </div>
          )}

          <div
            className={`writing-work ${
              (isScript || isKnowledge || isSession) && sideMode === 'split'
                ? 'is-split'
                : ''
            }`}
          >
          <textarea
            ref={areaRef}
            className="editor-area writing-area"
            value={draft.body}
            placeholder={t('写下正文……')}
            onChange={(event) => {
              update({ body: event.target.value });
              detectRef(event.target.value, event.target.selectionStart);
            }}
            onClick={(event) =>
              detectRef(draft.body, event.currentTarget.selectionStart)
            }
            onPaste={(event) => {
              const file = [...event.clipboardData.files].find((item) =>
                item.type.startsWith('image/'),
              );
              if (file) {
                event.preventDefault();
                insertImage(file);
              }
            }}
            onDrop={(event) => {
              const file = [...event.dataTransfer.files].find((item) =>
                item.type.startsWith('image/'),
              );
              if (file) {
                event.preventDefault();
                insertImage(file);
              }
            }}
            onDragOver={(event) => {
              if ([...event.dataTransfer.items].some((item) => item.kind === 'file')) {
                event.preventDefault();
              }
            }}
            onKeyDown={(event) => {
              // 剧本模式：回车按当前行的元素类型跳到下一行。
              if (
                isScript &&
                !refMenu &&
                event.key === 'Enter' &&
                !event.shiftKey &&
                !event.metaKey &&
                !event.ctrlKey
              ) {
                const area = event.currentTarget;
                const caret = area.selectionStart;
                const lineStart = draft.body.lastIndexOf('\n', caret - 1) + 1;
                const lineText = draft.body.slice(lineStart, caret);
                const prefix = scriptEnterPrefix(lineText);
                if (prefix !== '\n') {
                  event.preventDefault();
                  const next =
                    draft.body.slice(0, caret) +
                    prefix +
                    draft.body.slice(area.selectionEnd);
                  update({ body: next });
                  const pos = caret + prefix.length;
                  requestAnimationFrame(() => {
                    area.focus();
                    area.setSelectionRange(pos, pos);
                  });
                  return;
                }
              }
              if (!refMenu) return;
              if (event.key === 'ArrowDown') {
                event.preventDefault();
                setRefIndex((index) =>
                  Math.min(index + 1, Math.max(0, refCandidates.length - 1)),
                );
              } else if (event.key === 'ArrowUp') {
                event.preventDefault();
                setRefIndex((index) => Math.max(index - 1, 0));
              } else if (
                (event.key === 'Enter' || event.key === 'Tab') &&
                refCandidates[refIndex]
              ) {
                event.preventDefault();
                applyRef(refCandidates[refIndex]);
              } else if (event.key === 'Escape') {
                event.preventDefault();
                event.stopPropagation();
                setRefMenu(null);
              }
            }}
          />
          {(isKnowledge || isSession) && sideMode === 'split' && (
            <div
              className="editor-preview md-preview knowledge-preview"
              aria-label={t('Markdown 预览')}
              dangerouslySetInnerHTML={{ __html: renderMarkdown(draft.body) }}
            />
          )}
          {isScript && sideMode === 'split' && (
            <div className="script-preview" aria-label={t('剧本预览')}>
              {scriptBlocks(draft.body).map((block, index) =>
                block.kind === 'blank' ? (
                  <div className="script-blank" key={index} />
                ) : (
                  <p className={`script-line is-${block.kind}`} key={index}>
                    {block.text}
                  </p>
                ),
              )}
            </div>
          )}
          </div>
        </>
      )}

      {isNote && (
        <>
          <textarea
            ref={areaRef}
            className="editor-area note-area"
            value={draft.text}
            placeholder={t('写下一个想法、待办或设计决定……')}
            onChange={(event) => update({ text: event.target.value })}
          />
          <div className="editor-note-colors">
            <span>{t('便签颜色')}</span>
            <div className="swatches">
              {NOTE_COLORS.map((color) => (
                <button
                  key={color}
                  className={`swatch ${
                    draft.color === color ? 'active' : ''
                  }`}
                  style={{ background: color }}
                  onClick={() => update({ color })}
                  title={color}
                />
              ))}
            </div>
          </div>
        </>
      )}

      {isMarkdown && (
        <div className={`markdown-editor is-${mdMode}`}>
          <div className="markdown-toolbar">
            <div className="markdown-tools">
              <button
                type="button"
                title={t('标题')}
                onClick={() => insertBlock('## ')}
              >
                H
              </button>
              <button
                type="button"
                title={t('粗体')}
                onClick={() => insertMarkdown('**', '**', t('粗体'))}
              >
                <Bold size={14} />
              </button>
              <button
                type="button"
                title={t('斜体')}
                onClick={() => insertMarkdown('*', '*', t('斜体'))}
              >
                <Italic size={14} />
              </button>
              <button
                type="button"
                title={t('列表')}
                onClick={() => insertBlock('- ')}
              >
                <List size={14} />
              </button>
              <button
                type="button"
                title={t('引用')}
                onClick={() => insertBlock('> ')}
              >
                <Quote size={14} />
              </button>
              <button
                type="button"
                title={t('代码块')}
                onClick={() => insertBlock('```\n\n```')}
              >
                <Code2 size={14} />
              </button>
              <button
                type="button"
                title={t('链接')}
                onClick={() => insertMarkdown('[', '](url)', t('链接文字'))}
              >
                <Link2 size={14} />
              </button>
              <button
                type="button"
                title={t('表格')}
                onClick={() =>
                  insertBlock('| 列 1 | 列 2 |\n| --- | --- |\n|  |  |')
                }
              >
                <Table2 size={14} />
              </button>
            </div>
            <div className="markdown-modes">
              <button
                type="button"
                className={mdMode === 'edit' ? 'active' : ''}
                title={t('仅编辑')}
                onClick={() => setMdMode('edit')}
              >
                <Pencil size={13} />
              </button>
              <button
                type="button"
                className={mdMode === 'split' ? 'active' : ''}
                title={t('编辑与预览')}
                onClick={() => setMdMode('split')}
              >
                <Columns2 size={13} />
              </button>
              <button
                type="button"
                className={mdMode === 'preview' ? 'active' : ''}
                title={t('仅预览')}
                onClick={() => setMdMode('preview')}
              >
                <Eye size={13} />
              </button>
            </div>
          </div>
          <div className="markdown-work">
            {mdMode !== 'preview' && (
              <CodeMirror
                ref={cmRef}
                className="markdown-codemirror"
                value={draft.source}
                placeholder={t('# 标题……')}
                extensions={[
                  markdown({ base: markdownLanguage, codeLanguages: languages }),
                ]}
                basicSetup={{
                  lineNumbers: false,
                  foldGutter: false,
                  highlightActiveLine: false,
                  highlightActiveLineGutter: false,
                  bracketMatching: true,
                  closeBrackets: true,
                  autocompletion: false,
                }}
                onChange={(value) => update({ source: value })}
              />
            )}
            {mdMode !== 'edit' && (
              <div
                className="editor-preview md-preview"
                dangerouslySetInnerHTML={{
                  __html: renderMarkdown(draft.source),
                }}
              />
            )}
          </div>
        </div>
      )}
    </EditorShell>
  );
}
