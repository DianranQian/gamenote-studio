import { useEffect, useRef } from 'react';
import {
  Check,
  FileText,
  FolderOpen,
  StickyNote,
  Type,
  X,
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

type TextEditorProps = {
  node: AppNode;
  onChange: (id: string, patch: Record<string, unknown>) => void;
  onClose: () => void;
};

export function TextEditor({ node, onChange, onClose }: TextEditorProps) {
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const isText = node.type === 'text';
  const isNote = node.type === 'note';
  const isMarkdown = node.type === 'markdown';
  const ref = (node.data as { ref?: { path: string } }).ref;

  useEffect(() => {
    areaRef.current?.focus();
  }, [node.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  if (!isText && !isNote && !isMarkdown) return null;

  const label = isText ? t('文本') : isNote ? t('便签') : 'Markdown';
  const Icon = isText ? Type : isNote ? StickyNote : FileText;
  const count = isText
    ? (node.data as TextData).body.length
    : isNote
      ? (node.data as NoteData).text.length
      : (node.data as MarkdownData).source.length;

  return (
    <div
      className="editor-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="text-editor" role="dialog" aria-label={t('{label}编辑器', { label })}>
        <header className="editor-head">
          <div className="editor-head-title">
            <span className={`editor-type type-${node.type}`}>
              <Icon size={15} />
            </span>
            <div>
              <strong>{t('{label}编辑器', { label })}</strong>
              {ref?.path && (
                <span className="editor-source" title={ref.path}>
                  <FolderOpen size={10} />
                  {ref.path}
                </span>
              )}
            </div>
          </div>
          <button className="icon-button" onClick={onClose} title={t('关闭编辑器')}>
            <X size={16} />
          </button>
        </header>

        <div className="editor-body">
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
        </div>

        <footer className="editor-foot">
          <span>{t('{count} 个字符', { count })}</span>
          <span className="editor-foot-hint">{t('Esc 关闭 · Ctrl/Cmd + Enter 完成')}</span>
          <button className="primary-button" onClick={onClose}>
            <Check size={14} />
            {t('完成')}
          </button>
        </footer>
      </section>
    </div>
  );
}
