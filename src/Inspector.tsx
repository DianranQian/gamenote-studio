import { useRef, useState } from 'react';
import type { Edge } from '@xyflow/react';
import { ArrowLeftRight, Bot, Boxes, Copy, Grid3x3, Image as ImageIcon, PersonStanding, RefreshCw, Trash2, X } from 'lucide-react';
import type { EdgeArrow, EdgeShape, EdgeVisual } from './edge-style';
import { isFileCapableNode } from './lib/node-files';
import {
  fileExtension,
  formatBytes,
  readLocalFile,
} from './lib/file-meta';
import {
  NOTE_COLORS,
  NODE_LABELS,
  type AppNode,
  type AudioData,
  type CommentData,
  type GroupData,
  type HeadingData,
  type HeadingSize,
  type HeadingTone,
  type HeadingAlign,
  type ImageData,
  type MarkdownData,
  type Level3DData,
  type Model3DData,
  type FileData,
  type ChecklistData,
  type NoteData,
  type Sprite2DData,
  type TextData,
  type VideoData,
} from './types';
import { readImageFile, readSpriteFile } from './lib/image';
import {
  normalizeSpriteClips,
  spriteActiveClip,
  spriteSheetRows,
} from './lib/sprite';
import { useI18n, translate } from './lib/i18n';

type InspectorProps = {
  node: AppNode | null;
  layoutLocked: boolean;
  onClose: () => void;
  onData: (id: string, patch: Record<string, unknown>) => void;
  onPosition: (id: string, position: { x: number; y: number }) => void;
  onSize: (id: string, size: { width: number; height: number }) => void;
  onDuplicate: () => void;
  onDelete: () => void;
  selectedEdges?: Edge[];
  edgeVisual?: EdgeVisual;
  edgeSource?: string;
  edgeTarget?: string;
  edgeHasReverse?: boolean;
  edgePairLabel?: string;
  onEdgeVisual?: (patch: Partial<EdgeVisual>) => void;
  onEdgeLabel?: (label: string) => void;
  onEdgePairLabel?: (label: string) => void;
  onToggleEdgePair?: () => void;
  onDeleteEdges?: () => void;
  contentFilesEnabled?: boolean;
  onFileBacked?: (id: string, fileBacked: boolean | undefined) => void;
  sourcePath?: string;
  onReloadSource?: (id: string) => void;
  /** 当前节点的引用（指向谁）与反向引用（谁指向它）。 */
  outgoing?: { label: string; nodeId: string | null; alias?: string }[];
  incoming?: { nodeId: string; label: string }[];
  onOpenLinked?: (id: string) => void;
  onAi?: () => void;
  onOpenLevelEditor?: () => void;
  onOpenSceneEditor?: () => void;
  onOpenSpriteEditor?: () => void;
};

const EDGE_SHAPES: { id: EdgeShape; label: string; path: string }[] = [
  { id: 'curve', label: '曲线', path: 'M2 14 C 10 2, 22 2, 30 14' },
  { id: 'step', label: '折线', path: 'M2 14 L12 14 L12 4 L30 4' },
  { id: 'straight', label: '直线', path: 'M2 14 L30 4' },
];

const EDGE_ARROWS: { id: EdgeArrow; label: string }[] = [
  { id: 'none', label: '无' },
  { id: 'end', label: '单向' },
  { id: 'both', label: '两端' },
];

const HEADING_SIZES: { value: HeadingSize; label: string }[] = [
  { value: 's', label: '小' },
  { value: 'm', label: '中' },
  { value: 'l', label: '大' },
  { value: 'xl', label: '特大' },
];

const HEADING_TONES: { value: HeadingTone; label: string }[] = [
  { value: 'dark', label: '深色底' },
  { value: 'light', label: '浅色底' },
];

const HEADING_ALIGNS: { value: HeadingAlign; label: string }[] = [
  { value: 'left', label: '左对齐' },
  { value: 'center', label: '居中' },
];

type EdgeInspectorProps = {
  edges: Edge[];
  visual: EdgeVisual;
  source?: string;
  target?: string;
  hasReverse: boolean;
  pairLabel: string;
  layoutLocked: boolean;
  onVisual: (patch: Partial<EdgeVisual>) => void;
  onLabel: (label: string) => void;
  onPairLabel: (label: string) => void;
  onTogglePair: () => void;
  onDelete: () => void;
};

function EdgeInspector({
  edges,
  visual,
  source,
  target,
  hasReverse,
  pairLabel,
  layoutLocked,
  onVisual,
  onLabel,
  onPairLabel,
  onTogglePair,
  onDelete,
}: EdgeInspectorProps) {
  const { t } = useI18n();
  const single = edges.length === 1;
  const label = single && typeof edges[0].label === 'string' ? edges[0].label : '';

  return (
    <>
      <div className="inspector-section">
        <div className="inspector-type">
          <span className="type-dot" />
          <strong>{t('连线')}</strong>
          <code>
            {edges.length > 1
              ? t('{count} 条', { count: edges.length })
              : (edges[0]?.id ?? '').slice(0, 14)}
          </code>
        </div>
        {single && source && target && (
          <p className="inspector-hint edge-endpoints">
            {source} → {target}
          </p>
        )}
      </div>

      <div className="inspector-section">
        <div className="inspector-label">{t('线型')}</div>
        <div className="edge-shape-row">
          {EDGE_SHAPES.map((shape) => (
            <button
              key={shape.id}
              className={`edge-shape ${visual.shape === shape.id ? 'active' : ''}`}
              onClick={() => onVisual({ shape: shape.id })}
              title={t(shape.label)}
            >
              <svg viewBox="0 0 32 18" aria-hidden>
                <path d={shape.path} />
              </svg>
            </button>
          ))}
        </div>
      </div>

      <div className="inspector-section">
        <div className="inspector-label">{t('箭头')}</div>
        <div className="edge-shape-row">
          {EDGE_ARROWS.map((arrow) => (
            <button
              key={arrow.id}
              className={`edge-shape wide ${visual.arrow === arrow.id ? 'active' : ''}`}
              onClick={() => onVisual({ arrow: arrow.id })}
              title={t(arrow.label)}
            >
              {t(arrow.label)}
            </button>
          ))}
        </div>
        <label className="field edge-check">
          <input
            type="checkbox"
            checked={visual.dashed}
            onChange={(event) => onVisual({ dashed: event.target.checked })}
          />
          <span>{t('虚线')}</span>
        </label>
        <label className="field">
          <span>{t('粗细')} · {visual.width}px</span>
          <input
            type="range"
            min={1}
            max={6}
            step={0.5}
            value={visual.width}
            onChange={(event) => onVisual({ width: Number(event.target.value) })}
          />
        </label>
      </div>

      {single && (
        <div className="inspector-section">
          <div className="inspector-label">{t('文字')}</div>
          <TextField label={t('连线文字')} value={label} onChange={onLabel} />
          <div className="edge-pair-block">
            <div className="edge-pair-head">
              <span>{t('双向成对')}</span>
              <button
                className={hasReverse ? 'active' : ''}
                disabled={layoutLocked}
                onClick={onTogglePair}
              >
                <ArrowLeftRight size={13} />
                {hasReverse ? t('已双向') : t('生成反线')}
              </button>
            </div>
            {hasReverse ? (
              <TextField
                label={t('中间关系名')}
                value={pairLabel}
                onChange={onPairLabel}
              />
            ) : (
              <p className="edge-pair-hint">
                {t(
                  '生成后两条线分开弯曲；中间写关系名，两条线上仍可各自写方向文字。',
                )}
              </p>
            )}
          </div>
        </div>
      )}

      <div className="inspector-actions">
        <button
          className="danger-button"
          onClick={onDelete}
          disabled={layoutLocked}
          title={layoutLocked ? t('布局已锁定，先解锁再删除') : undefined}
        >
          <Trash2 size={14} />
          {t('删除连线')}
        </button>
      </div>
    </>
  );
}

function TextField({
  label,
  value,
  onChange,
  multiline = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      {multiline ? (
        <textarea
          className="field-area"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <input
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </label>
  );
}

/**
 * 待办清单的批量编辑：一行一条，粘贴后一次性应用。
 * 已存在的条目按文字匹配，保留完成状态、优先级和日期。
 */
function ChecklistBulkEditor({
  node,
  onData,
}: {
  node: AppNode;
  onData: (id: string, patch: Record<string, unknown>) => void;
}) {
  const { t } = useI18n();
  const items = (node.data as ChecklistData).items ?? [];
  const [text, setText] = useState(() =>
    items.map((item) => `${item.done ? '[x]' : '[ ]'} ${item.text}`).join('\n'),
  );

  const apply = () => {
    const byText = new Map(items.map((item) => [item.text.trim(), item]));
    const next = text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => {
        // 先去掉列表符号，再判断 [x] 和正文。
        const stripped = line.replace(/^[-*]\s+/, '').trim();
        const done =
          /^\[(x|X|✓)\]\s*/.test(stripped) || /^(x|✓)\s+/i.test(stripped);
        const clean = stripped.replace(/^\[( |x|X|✓)\]\s*/, '').trim();
        const old = byText.get(clean);
        return {
          id: old?.id ?? `todo-${crypto.randomUUID()}`,
          text: clean,
          done: done || old?.done || false,
          ...(old?.priority ? { priority: old.priority } : {}),
          ...(old?.due ? { due: old.due } : {}),
          ...(old?.depth ? { depth: old.depth } : {}),
        };
      });
    onData(node.id, { items: next });
  };

  /** 把「；」「；」「1.」之类的分隔拆成多行。 */
  const split = () => {
    const parts = text
      .split(/\n|[；;]|(?:\d+[.、])/)
      .map((part) => part.trim())
      .filter(Boolean);
    setText(parts.join('\n'));
  };

  return (
    <>
      <textarea
        className="inspector-bulk"
        rows={6}
        value={text}
        placeholder={t('每行一条待办，可用 [x] 标记完成')}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="inspector-bulk-actions">
        <button className="ghost-button" onClick={split}>
          {t('一键拆成多条')}
        </button>
        <button className="primary-button" onClick={apply}>
          {t('应用到清单')}
        </button>
      </div>
      <p className="inspector-hint">
        {t('已存在的条目会保留完成状态、优先级和日期。')}
      </p>
    </>
  );
}

export function Inspector({
  node,
  layoutLocked,
  onClose,
  onData,
  onPosition,
  onSize,
  onDuplicate,
  onDelete,
  selectedEdges = [],
  edgeVisual,
  edgeSource,
  edgeTarget,
  edgeHasReverse = false,
  edgePairLabel = '',
  onEdgeVisual,
  onEdgeLabel,
  onEdgePairLabel,
  onToggleEdgePair,
  onDeleteEdges,
  contentFilesEnabled = true,
  onFileBacked,
  sourcePath,
  onReloadSource,
  outgoing = [],
  incoming = [],
  onOpenLinked,
  onAi,
  onOpenLevelEditor,
  onOpenSceneEditor,
  onOpenSpriteEditor,
}: InspectorProps) {
  const { t } = useI18n();
  const imageInputRef = useRef<HTMLInputElement>(null);
  const spriteInputRef = useRef<HTMLInputElement>(null);
  const width = Math.round(
    node?.measured?.width ?? Number(node?.style?.width ?? 0),
  );
  const height = Math.round(
    node?.measured?.height ?? Number(node?.style?.height ?? 0),
  );

  const spriteClips =
    node?.type === 'sprite2d'
      ? normalizeSpriteClips(node.data as Sprite2DData)
      : [];
  const activeSpriteClip =
    node?.type === 'sprite2d'
      ? spriteActiveClip(node.data as Sprite2DData)
      : null;
  const spriteRows =
    node?.type === 'sprite2d'
      ? spriteSheetRows(
          node.data as Sprite2DData,
          Math.max(1, Number((node.data as Sprite2DData).columns) || 4),
        )
      : 1;
  const spriteHasImage =
    node?.type === 'sprite2d'
      ? Boolean(
          (node.data as Sprite2DData).src || (node.data as Sprite2DData).ref,
        )
      : false;

  return (
    <aside className="inspector">
      <div className="inspector-head">
        <strong>{t('检查器')}</strong>
        <button className="icon-button" onClick={onClose} title={t('收起检查器')}>
          <X size={16} />
        </button>
      </div>

      {node ? (
        <>
          <div className="inspector-section">
            <div className="inspector-type">
              <span className="type-dot" />
              <strong>{t(NODE_LABELS[node.type ?? 'text'])}</strong>
              <code>{node.id.slice(0, 14)}</code>
            </div>
          </div>

          <div className="inspector-section">
            <div className="inspector-label">{t('位置与尺寸')}</div>
            <div className="field-row">
              <label className="field">
                <span>X</span>
                <input
                  type="number"
                  value={Math.round(node.position.x)}
                  disabled={layoutLocked}
                  onChange={(event) =>
                    onPosition(node.id, {
                      x: Number(event.target.value),
                      y: node.position.y,
                    })
                  }
                />
              </label>
              <label className="field">
                <span>Y</span>
                <input
                  type="number"
                  value={Math.round(node.position.y)}
                  disabled={layoutLocked}
                  onChange={(event) =>
                    onPosition(node.id, {
                      x: node.position.x,
                      y: Number(event.target.value),
                    })
                  }
                />
              </label>
            </div>
            <div className="field-row">
              <label className="field">
                <span>{t('宽')}</span>
                <input
                  type="number"
                  value={width}
                  disabled={layoutLocked}
                  onChange={(event) =>
                    onSize(node.id, {
                      width: Number(event.target.value),
                      height,
                    })
                  }
                />
              </label>
              <label className="field">
                <span>{t('高')}</span>
                <input
                  type="number"
                  value={height}
                  disabled={layoutLocked}
                  onChange={(event) =>
                    onSize(node.id, {
                      width,
                      height: Number(event.target.value),
                    })
                  }
                />
              </label>
            </div>
          </div>

          <div className="inspector-section">
            <div className="inspector-label">{t('内容')}</div>
            {node.type === 'checklist' && (
              <ChecklistBulkEditor node={node} onData={onData} />
            )}
            {node.type === 'group' && (
              <TextField
                label={t('分组名称')}
                value={(node.data as GroupData).label}
                onChange={(value) => onData(node.id, { label: value })}
              />
            )}
            {node.type === 'text' && (
              <>
                <TextField
                  label={t('标题')}
                  value={(node.data as TextData).title}
                  onChange={(value) => onData(node.id, { title: value })}
                />
                <TextField
                  label={t('正文')}
                  value={(node.data as TextData).body}
                  onChange={(value) => onData(node.id, { body: value })}
                  multiline
                />
              </>
            )}
            {node.type === 'heading' && (
              <>
                <TextField
                  label={t('标题内容')}
                  value={(node.data as HeadingData).text ?? ''}
                  onChange={(value) => onData(node.id, { text: value })}
                  multiline
                />
                <div className="field">
                  <span>{t('字号')}</span>
                  <div className="segmented">
                    {HEADING_SIZES.map((option) => (
                      <button
                        key={option.value}
                        className={`segmented-item ${
                          ((node.data as HeadingData).size ?? 'l') ===
                          option.value
                            ? 'active'
                            : ''
                        }`}
                        onClick={() =>
                          onData(node.id, { size: option.value })
                        }
                      >
                        {t(option.label)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <span>{t('底色')}</span>
                  <div className="segmented">
                    {HEADING_TONES.map((option) => (
                      <button
                        key={option.value}
                        className={`segmented-item ${
                          ((node.data as HeadingData).tone ?? 'dark') ===
                          option.value
                            ? 'active'
                            : ''
                        }`}
                        onClick={() =>
                          onData(node.id, { tone: option.value })
                        }
                      >
                        {t(option.label)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="field">
                  <span>{t('对齐')}</span>
                  <div className="segmented">
                    {HEADING_ALIGNS.map((option) => (
                      <button
                        key={option.value}
                        className={`segmented-item ${
                          ((node.data as HeadingData).align ?? 'left') ===
                          option.value
                            ? 'active'
                            : ''
                        }`}
                        onClick={() =>
                          onData(node.id, { align: option.value })
                        }
                      >
                        {t(option.label)}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="inspector-hint">
                  {t(
                    '标题文字不占卡片边框，适合压在图片或一组节点上方做分区说明；画布上双击即可直接改字。',
                  )}
                </p>
              </>
            )}
            {node.type === 'comment' && (
              <>
                <TextField
                  label={t('评论')}
                  value={(node.data as CommentData).text ?? ''}
                  onChange={(value) => onData(node.id, { text: value })}
                  multiline
                />
                <TextField
                  label={t('作者')}
                  value={(node.data as CommentData).author ?? ''}
                  onChange={(value) => onData(node.id, { author: value })}
                />
                <div className="field">
                  <span>{t('评论状态')}</span>
                  <div className="segmented">
                    <button
                      className={`segmented-item ${
                        !(node.data as CommentData).resolved ? 'active' : ''
                      }`}
                      onClick={() => onData(node.id, { resolved: false })}
                    >
                      {t('未解决')}
                    </button>
                    <button
                      className={`segmented-item ${
                        (node.data as CommentData).resolved ? 'active' : ''
                      }`}
                      onClick={() => onData(node.id, { resolved: true })}
                    >
                      {t('已解决')}
                    </button>
                  </div>
                </div>
                <p className="inspector-hint">
                  {t('评论以对话气泡显示在画布上，双击气泡正文即可直接编辑。')}
                </p>
              </>
            )}
            {node.type === 'note' && (
              <>
                <TextField
                  label={t('便签内容')}
                  value={(node.data as NoteData).text}
                  onChange={(value) => onData(node.id, { text: value })}
                  multiline
                />
                <div className="field">
                  <span>{t('颜色')}</span>
                  <div className="swatches">
                    {NOTE_COLORS.map((color) => (
                      <button
                        key={color}
                        className={`swatch ${
                          (node.data as NoteData).color === color ? 'active' : ''
                        }`}
                        style={{ background: color }}
                        onClick={() => onData(node.id, { color })}
                        title={color}
                      />
                    ))}
                  </div>
                </div>
              </>
            )}
            {node.type === 'image' && (
              <>
                {(node.data as ImageData).src && (
                  <div className="inspector-thumb">
                    <img
                      src={(node.data as ImageData).src}
                      alt={(node.data as ImageData).alt}
                    />
                  </div>
                )}
                <div className="field">
                  <span>{t('图片文件')}</span>
                  <div className="field-actions">
                    <button
                      className="ghost-button"
                      onClick={() => imageInputRef.current?.click()}
                    >
                      <ImageIcon size={14} />
                      {(node.data as ImageData).src ? t('替换图片') : t('选择图片')}
                    </button>
                    {(node.data as ImageData).src && (
                      <button
                        className="ghost-button"
                        onClick={() =>
                          onData(node.id, { src: '', alt: translate('图片') })
                        }
                      >
                        {t('移除')}
                      </button>
                    )}
                  </div>
                </div>
                <TextField
                  label={t('说明')}
                  value={(node.data as ImageData).alt}
                  onChange={(value) => onData(node.id, { alt: value })}
                />
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file) return;
                    const { src, alt } = await readImageFile(file);
                    onData(node.id, { src, alt });
                  }}
                />
                <p className="inspector-hint">
                  {t(
                    '也可以把资源面板里的图片，直接拖到画布上的图片节点里替换。',
                  )}
                </p>
              </>
            )}
            {node.type === 'markdown' && (
              <TextField
                label={t('Markdown 源文')}
                value={(node.data as MarkdownData).source}
                onChange={(value) => onData(node.id, { source: value })}
                multiline
              />
            )}
            {node.type === 'model3d' && (
              <>
                <TextField
                  label={t('标题')}
                  value={(node.data as Model3DData).label}
                  onChange={(value) => onData(node.id, { label: value })}
                />
                {(node.data as Model3DData).src && (
                  <div className="field">
                    <span>{t('模型文件')}</span>
                    <div className="field-actions">
                      <button
                        className="ghost-button"
                        onClick={() =>
                          onData(node.id, { src: '', name: '' })
                        }
                      >
                        {t('移除')}模型
                      </button>
                    </div>
                  </div>
                )}
                <p className="inspector-hint">
                  {t(
                    '把 .glb / .gltf 拖进节点即可替换；也可以从项目资源面板拖入。',
                  )}
                </p>
              </>
            )}
            {node.type === 'audio' && (
              <>
                <TextField
                  label={t('名称')}
                  value={(node.data as AudioData).name}
                  onChange={(value) => onData(node.id, { name: value })}
                />
                {(node.data as AudioData).src && (
                  <div className="field">
                    <span>{t('音频文件')}</span>
                    <div className="field-actions">
                      <button
                        className="ghost-button"
                        onClick={() =>
                          onData(node.id, { src: '', name: translate('音频') })
                        }
                      >
                        {t('移除')}音频
                      </button>
                    </div>
                  </div>
                )}
                <p className="inspector-hint">
                  {t('支持拖入本地音频或项目音频文件，播放控件在节点上。')}
                </p>
              </>
            )}
            {node.type === 'video' && (
              <>
                <TextField
                  label={t('名称')}
                  value={(node.data as VideoData).name}
                  onChange={(value) => onData(node.id, { name: value })}
                />
                {(node.data as VideoData).src && (
                  <div className="field">
                    <span>{t('视频文件')}</span>
                    <div className="field-actions">
                      <button
                        className="ghost-button"
                        onClick={() =>
                          onData(node.id, { src: '', name: translate('视频') })
                        }
                      >
                        {t('移除')}视频
                      </button>
                    </div>
                  </div>
                )}
                <p className="inspector-hint">
                  {t('支持拖入本地视频或项目视频文件，节点上直接播放。')}
                </p>
              </>
            )}
            {node.type === 'level2d' && (
              <TextField
                label={t('标题')}
                value={node.data.label}
                onChange={(value) => onData(node.id, { label: value })}
              />
            )}
            {node.type === 'level3d' && (
              <TextField
                label={t('标题')}
                value={(node.data as Level3DData).label}
                onChange={(value) => onData(node.id, { label: value })}
              />
            )}
            {node.type === 'sprite2d' && (
              <>
                <TextField
                  label={t('标题')}
                  value={(node.data as Sprite2DData).label}
                  onChange={(value) =>
                    onData(node.id, {
                      label: value,
                      name: value,
                    })
                  }
                />
                <div className="field">
                  <span>{t('精灵图')}</span>
                  <div className="field-actions">
                    <button
                      className="ghost-button"
                      onClick={() => spriteInputRef.current?.click()}
                    >
                      <PersonStanding size={14} />
                      {spriteHasImage
                        ? t('替换精灵图')
                        : t('选择精灵图')}
                    </button>
                    {spriteHasImage && (
                      <button
                        className="ghost-button"
                        onClick={() =>
                          onData(node.id, {
                            src: '',
                            ref: undefined,
                            name: translate('精灵动画'),
                            label: translate('精灵动画'),
                          })
                        }
                      >
                        {t('移除')}
                      </button>
                    )}
                  </div>
                  {(node.data as Sprite2DData).ref && (
                    <p className="inspector-hint">
                      {t('引用：{path}', {
                        path: (node.data as Sprite2DData).ref?.path ?? '',
                      })}
                    </p>
                  )}
                </div>
                <div className="field-row">
                  <label className="field">
                    <span>{t('列数')}</span>
                    <input
                      type="number"
                      min={1}
                      max={64}
                      value={(node.data as Sprite2DData).columns ?? 4}
                      onChange={(event) =>
                        onData(node.id, {
                          columns: Math.max(1, Number(event.target.value) || 1),
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    <span>{t('动作数')}</span>
                    <input type="number" value={spriteClips.length} disabled />
                  </label>
                </div>
                <div className="field-row">
                  <label className="field">
                    <span>{t('单帧宽')}</span>
                    <input
                      type="number"
                      min={1}
                      value={(node.data as Sprite2DData).frameWidth ?? 32}
                      onChange={(event) =>
                        onData(node.id, {
                          frameWidth: Math.max(1, Number(event.target.value) || 1),
                        })
                      }
                    />
                  </label>
                  <label className="field">
                    <span>{t('单帧高')}</span>
                    <input
                      type="number"
                      min={1}
                      value={(node.data as Sprite2DData).frameHeight ?? 32}
                      onChange={(event) =>
                        onData(node.id, {
                          frameHeight: Math.max(1, Number(event.target.value) || 1),
                        })
                      }
                    />
                  </label>
                </div>
                <label className="field">
                  <span>{t('当前动作')}</span>
                  <select
                    value={activeSpriteClip?.id ?? ''}
                    onChange={(event) => {
                      const clip = spriteClips.find(
                        (item) => item.id === event.target.value,
                      );
                      if (!clip) return;
                      onData(node.id, {
                        activeClipId: clip.id,
                        frames: clip.count,
                        fps: clip.fps,
                        loop: clip.loop,
                      });
                    }}
                  >
                    {spriteClips.map((clip) => (
                      <option key={clip.id} value={clip.id}>
                        {clip.name} · {t('行 {row}', { row: clip.row + 1 })}
                      </option>
                    ))}
                  </select>
                </label>
                <input
                  ref={spriteInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={async (event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (!file) return;
                    const patch = await readSpriteFile(file, {
                      ...(node.data as Sprite2DData),
                      rows: spriteRows,
                    });
                    onData(node.id, { ...patch, ref: undefined });
                  }}
                />
                <p className="inspector-hint">
                  {t(
                    '一个动作取图集同一行的一段连续帧。详细切帧、时间轴和多方向动作在精灵动画编辑器里。',
                  )}
                </p>
              </>
            )}
          </div>

          {sourcePath && onReloadSource && (
            <div className="inspector-section">
              <div className="inspector-label">{t('来源文件')}</div>
              <code className="inspector-source-path" title={sourcePath}>
                {sourcePath}
              </code>
              <button
                className="ghost-button"
                onClick={() => onReloadSource(node.id)}
                title={t('重新读取源文件，覆盖当前节点内容')}
              >
                <RefreshCw size={13} />
                {t('重新读取源文件')}
              </button>
            </div>
          )}

          {onOpenLinked && (outgoing.length > 0 || incoming.length > 0) && (
            <div className="inspector-section">
              <div className="inspector-label">
                {t('关联引用')}
                <span className="inspector-count">
                  {outgoing.length + incoming.length}
                </span>
              </div>
              {outgoing.length > 0 && (
                <>
                  <div className="inspector-sublabel">{t('引用了')}</div>
                  <div className="link-chips">
                    {outgoing.map((entry, index) => (
                      <button
                        key={`out-${entry.nodeId ?? entry.label}-${index}`}
                        type="button"
                        className={`link-chip ${
                          entry.nodeId ? '' : 'is-missing'
                        }`}
                        disabled={!entry.nodeId}
                        title={
                          entry.nodeId
                            ? t('打开「{name}」', { name: entry.label })
                            : t('找不到这个节点，可能已改名或删除')
                        }
                        onClick={() =>
                          entry.nodeId && onOpenLinked(entry.nodeId)
                        }
                      >
                        {entry.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
              {incoming.length > 0 && (
                <>
                  <div className="inspector-sublabel">{t('被引用')}</div>
                  <div className="link-chips">
                    {incoming.map((entry) => (
                      <button
                        key={`in-${entry.nodeId}`}
                        type="button"
                        className="link-chip is-incoming"
                        title={t('打开「{name}」', { name: entry.label })}
                        onClick={() => onOpenLinked(entry.nodeId)}
                      >
                        {entry.label}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <p className="inspector-hint">
                {t('正文里写 [[节点标题]] 就能建立引用，改标题后引用会跟着更新。')}
              </p>
            </div>
          )}

          {node.type === 'file' && (
            <div className="inspector-section">
              <div className="inspector-label">{t('文件')}</div>
              <div className="inspector-file-name">
                {(node.data as FileData).name || t('未选择文件')}
              </div>
              <code
                className="inspector-source-path"
                title={(node.data as FileData).ref?.path}
              >
                {(node.data as FileData).ref?.path ??
                  t('本地文件 · 未关联项目路径')}
              </code>
              <div className="inspector-file-meta">
                {[
                  fileExtension((node.data as FileData).name),
                  formatBytes((node.data as FileData).size),
                  (node.data as FileData).mime,
                ]
                  .filter(Boolean)
                  .join(' · ') || '—'}
              </div>
              <div className="inspector-file-actions">
                <label className="ghost-button">
                  <input
                    type="file"
                    hidden
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      event.target.value = '';
                      if (!file) return;
                      void readLocalFile(file).then((meta) =>
                        onData(node.id, {
                          ...meta,
                          preview: meta.preview,
                          ref: undefined,
                        }),
                      );
                    }}
                  />
                  <RefreshCw size={13} />
                  {t('替换文件')}
                </label>
                <button
                  className="ghost-button"
                  onClick={() =>
                    onData(node.id, {
                      name: '',
                      ref: undefined,
                      mime: undefined,
                      size: undefined,
                      preview: undefined,
                    })
                  }
                >
                  <Trash2 size={13} />
                  {t('清除文件')}
                </button>
              </div>
            </div>
          )}

          {isFileCapableNode(node) && onFileBacked && (
            <div className="inspector-section">
              <div className="inspector-label">{t('存储')}</div>
              <div className="inspector-storage-mode">
                {(node.fileBacked ?? contentFilesEnabled)
                  ? t('独立内容文件')
                  : t('内联在画布 JSON')}
                <em>
                  {node.fileBacked === undefined
                    ? t('跟随全局设置')
                    : t('此节点单独设置')}
                </em>
              </div>
              {sourcePath && (node.fileBacked ?? contentFilesEnabled) && (
                <code className="inspector-source-path" title={sourcePath}>
                  {sourcePath}
                </code>
              )}
              <label className="field edge-check">
                <input
                  type="checkbox"
                  checked={node.fileBacked ?? contentFilesEnabled}
                  onChange={(event) =>
                    onFileBacked(node.id, event.target.checked)
                  }
                />
                <span>{t('存为独立文件')}</span>
              </label>
              <p className="inspector-hint">
                {t(
                  '两种方式都不会丢数据：独立文件会出现在资源库的 nodes/ 下，可以单独备份和版本管理；内联则随画布一起保存。',
                )}
              </p>
              {node.fileBacked !== undefined && (
                <button
                  className="ghost-button"
                  onClick={() => onFileBacked(node.id, undefined)}
                >
                  {t('改回跟随全局')}
                </button>
              )}
            </div>
          )}

          <div className="inspector-actions">
            {onOpenSpriteEditor && node.type === 'sprite2d' && (
              <button
                className="ghost-button sprite-entry"
                onClick={onOpenSpriteEditor}
                title={t('打开精灵动画编辑器')}
              >
                <PersonStanding size={14} />
                {t('编辑精灵')}
              </button>
            )}
            {onOpenSceneEditor && node.type === 'level3d' && (
              <button
                className="ghost-button scene-entry"
                onClick={onOpenSceneEditor}
                title={t('打开 3D 关卡编辑器')}
              >
                <Boxes size={14} />
                {t('编辑 3D 关卡')}
              </button>
            )}
            {onOpenLevelEditor && node.type === 'level2d' && (
              <button
                className="ghost-button level-entry"
                onClick={onOpenLevelEditor}
                title={t('打开 2D 关卡编辑器')}
              >
                <Grid3x3 size={14} />
                {t('编辑关卡')}
              </button>
            )}
            {onAi && isFileCapableNode(node) && (
              <button
                className="ghost-button ai-entry"
                onClick={onAi}
                title={t('用 AI 修改这个节点')}
              >
                <Bot size={14} />
                {t('AI 修改')}
              </button>
            )}
            <button
              className="ghost-button"
              onClick={onDuplicate}
              disabled={layoutLocked}
              title={layoutLocked ? t('布局已锁定，先解锁再复制') : undefined}
            >
              <Copy size={14} />
              {t('复制')}
            </button>
            <button
              className="danger-button"
              onClick={onDelete}
              disabled={layoutLocked}
              title={layoutLocked ? t('布局已锁定，先解锁再删除') : undefined}
            >
              <Trash2 size={14} />
              {t('删除')}
            </button>
          </div>
        </>
      ) : selectedEdges.length > 0 &&
        edgeVisual &&
        onEdgeVisual &&
        onEdgeLabel &&
        onEdgePairLabel &&
        onToggleEdgePair &&
        onDeleteEdges ? (
        <EdgeInspector
          edges={selectedEdges}
          visual={edgeVisual}
          source={edgeSource}
          target={edgeTarget}
          hasReverse={edgeHasReverse}
          pairLabel={edgePairLabel}
          layoutLocked={layoutLocked}
          onVisual={onEdgeVisual}
          onLabel={onEdgeLabel}
          onPairLabel={onEdgePairLabel}
          onTogglePair={onToggleEdgePair}
          onDelete={onDeleteEdges}
        />
      ) : (
        <div className="inspector-empty">
          <p>{t('没有选中元素。')}</p>
          <small>{t('点选节点、连线或分组查看属性；画布上的元素都可以编辑。')}</small>
        </div>
      )}
    </aside>
  );
}
