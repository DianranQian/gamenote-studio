import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  FolderOpen,
  StickyNote,
  Type,
} from 'lucide-react';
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

type TextEditorProps = {
  node: AppNode;
  aiConfig: AiConfig;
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
};

export function TextEditor({
  node,
  aiConfig,
  onChange,
  onClose,
  active = true,
}: TextEditorProps) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const [aiOpen, setAiOpen] = useState(false);
  const isText = node.type === 'text';
  const isNote = node.type === 'note';
  const isMarkdown = node.type === 'markdown';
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
    };
    // 只在这个节点打开时初始化一次。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [node.id]);

  const { draft, dirty, update } = useEditorDraft(initial);

  useEffect(() => {
    if (!active) return;
    areaRef.current?.focus();
  }, [active, node.id]);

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
    if (dirty && !window.confirm(t('有未保存的修改，确定关闭吗？'))) return;
    onClose();
  }, [dirty, onClose]);

  const save = useCallback(() => {
    if (isText) {
      onChange(node.id, { title: draft.title, body: draft.body });
    } else if (isNote) {
      onChange(node.id, { text: draft.text, color: draft.color });
    } else if (isMarkdown) {
      onChange(node.id, { source: draft.source });
    }
    onClose();
  }, [draft, isMarkdown, isNote, isText, node.id, onChange, onClose]);

  if (!isText && !isNote && !isMarkdown) return null;

  const label = isText ? t('文本') : isNote ? t('便签') : 'Markdown';
  const Icon = isText ? Type : isNote ? StickyNote : FileText;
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
              if (proposal.format !== 'md') return;
              if (isText) update({ body: proposal.text });
              else if (isNote) update({ text: proposal.text });
              else update({ source: proposal.text });
            }}
          />
        ) : undefined
      }
      footerHint={
        <>
          {t('{count} 个字符', { count })} ·{' '}
          {t('Esc 关闭 · Ctrl/Cmd + Enter 完成')}
        </>
      }
    >
      {isText && (
        <>
          <input
            className="editor-title"
            value={draft.title}
            placeholder={t('标题')}
            onChange={(event) => update({ title: event.target.value })}
          />
          <textarea
            ref={areaRef}
            className="editor-area"
            value={draft.body}
            placeholder={t('写下正文……')}
            onChange={(event) => update({ body: event.target.value })}
          />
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
        <div className="editor-split">
          <textarea
            ref={areaRef}
            className="editor-area editor-mono"
            value={draft.source}
            placeholder={t('# 标题……')}
            onChange={(event) => update({ source: event.target.value })}
          />
          <div
            className="editor-preview md-preview"
            dangerouslySetInnerHTML={{
              __html: renderMarkdown(draft.source),
            }}
          />
        </div>
      )}
    </EditorShell>
  );
}
