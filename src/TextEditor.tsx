import { useEffect, useRef } from 'react';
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

type TextEditorProps = {
  node: AppNode;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
  active?: boolean;
};

export function TextEditor({
  node,
  onChange,
  onClose,
  active = true,
}: TextEditorProps) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const isText = node.type === 'text';
  const isNote = node.type === 'note';
  const isMarkdown = node.type === 'markdown';
  const ref = (node.data as { ref?: { path: string } }).ref;

  useEffect(() => {
    if (!active) return;
    areaRef.current?.focus();
  }, [active, node.id]);

  if (!isText && !isNote && !isMarkdown) return null;

  const label = isText ? t('文本') : isNote ? t('便签') : 'Markdown';
  const Icon = isText ? Type : isNote ? StickyNote : FileText;
  const count = isText
    ? (node.data as TextData).body.length
    : isNote
      ? (node.data as NoteData).text.length
      : (node.data as MarkdownData).source.length;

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
      onClose={onClose}
      onSave={onClose}
      showCancel={false}
      saveLabel={t('完成')}
      active={active}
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
                value={(node.data as TextData).title}
                placeholder={t('标题')}
                onChange={(event) =>
                  onChange(node.id, { title: event.target.value })
                }
              />
              <textarea
                ref={areaRef}
                className="editor-area"
                value={(node.data as TextData).body}
                placeholder={t('写下正文……')}
                onChange={(event) =>
                  onChange(node.id, { body: event.target.value })
                }
              />
            </>
          )}

          {isNote && (
            <>
              <textarea
                ref={areaRef}
                className="editor-area note-area"
                value={(node.data as NoteData).text}
                placeholder={t('写下一个想法、待办或设计决定……')}
                onChange={(event) =>
                  onChange(node.id, { text: event.target.value })
                }
              />
              <div className="editor-note-colors">
                <span>{t('便签颜色')}</span>
                <div className="swatches">
                  {NOTE_COLORS.map((color) => (
                    <button
                      key={color}
                      className={`swatch ${
                        (node.data as NoteData).color === color ? 'active' : ''
                      }`}
                      style={{ background: color }}
                      onClick={() => onChange(node.id, { color })}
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
                value={(node.data as MarkdownData).source}
                placeholder={t('# 标题……')}
                onChange={(event) =>
                  onChange(node.id, { source: event.target.value })
                }
              />
              <div
                className="editor-preview md-preview"
                dangerouslySetInnerHTML={{
                  __html: renderMarkdown((node.data as MarkdownData).source),
                }}
              />
            </div>
          )}
    </EditorShell>
  );
}
