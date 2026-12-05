import { useEffect, useRef } from 'react';
import { Film, FolderOpen, X } from 'lucide-react';
import { translate as t } from './lib/i18n';

type VideoPlayerProps = {
  name: string;
  src: string;
  source?: string;
  onClose: () => void;
};

export function VideoPlayer({ name, src, source, onClose }: VideoPlayerProps) {
  const closeRef = useRef(onClose);

  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        closeRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      // 有些浏览器会把视频双击解释成“全屏”，关窗口时顺手退出全屏。
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, []);

  return (
    <div
      className="editor-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="text-editor media-viewer"
        role="dialog"
        aria-label={t('{name} 播放器', { name })}
      >
        <header className="editor-head">
          <div className="editor-head-title">
            <span className="editor-type type-video">
              <Film size={15} />
            </span>
            <div>
              <strong>{name || t('视频')}</strong>
              {source && (
                <span className="editor-source" title={source}>
                  <FolderOpen size={10} />
                  {source}
                </span>
              )}
            </div>
          </div>
          <button className="icon-button" onClick={onClose} title={t('关闭播放器')}>
            <X size={16} />
          </button>
        </header>

        <div className="media-viewer-body">
          <video src={src} controls autoPlay playsInline preload="metadata" />
        </div>

        <footer className="editor-foot">
          <span>{t('内置播放器 · 视频文件仍留在项目文件夹里')}</span>
          <span className="editor-foot-hint">{t('Esc 关闭')}</span>
        </footer>
      </section>
    </div>
  );
}
