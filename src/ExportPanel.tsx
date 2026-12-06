import { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Download,
  Braces,
  FileArchive,
  FileCode2,
  FileText,
  FileType2,
  Image as ImageIcon,
  Layers,
  Loader2,
  X,
} from 'lucide-react';
import type { Edge } from '@xyflow/react';
import type { AppNode, SourceRef } from './types';
import { nodeSourcePath } from './lib/node-text';
import {
  ProjectAssetContext,
  cachedProjectAsset,
} from './project-assets';
import { useI18n } from './lib/i18n';
import { packNodeKey } from './lib/node-packs';
import { useNodePacks } from './node-pack-store';
import {
  loadExportPrefs,
  saveExportPrefs,
  type ExportFormatId,
  type ExportPaletteId,
} from './lib/export-prefs';
import {
  EXPORT_PALETTES,
  buildCanvasMarkdown,
  buildCanvasSvg,
  buildManifest,
  buildNodeExport,
  buildNodeMarkdown,
  buildZip,
  saveBlob,
  saveText,
  layoutNodes,
  nodeFileBase,
  sanitizeFileName,
  svgToDataUrl,
  svgToPdfBlob,
  svgToPngBlob,
  type ExportPalette,
} from './lib/export';

export type ExportScope = 'canvas' | 'selection';

export type ExportPanelProps = {
  title: string;
  projectName?: string;
  canvasPath?: string;
  nodes: AppNode[];
  edges: Edge[];
  selectedIds: string[];
  defaultScope?: ExportScope;
  onClose: () => void;
  onDone: (message: string) => void;
  onError: (message: string) => void;
};

type Format = ExportFormatId;

type PaletteId = ExportPaletteId;

const FORMATS: {
  id: Format;
  label: string;
  hint: string;
  icon: typeof ImageIcon;
  ext: string;
}[] = [
  {
    id: 'png',
    label: 'PNG 图片',
    hint: '带连线的高清整图，适合贴到文档或聊天里。',
    icon: ImageIcon,
    ext: 'png',
  },
  {
    id: 'pdf',
    label: 'PDF 文档',
    hint: '单页 A4 比例长图，适合打印或发给别人评审。',
    icon: FileType2,
    ext: 'pdf',
  },
  {
    id: 'svg',
    label: 'SVG 矢量图',
    hint: '文字仍是文字，可以继续在矢量工具里改。',
    icon: FileCode2,
    ext: 'svg',
  },
  {
    id: 'md',
    label: 'Markdown 文档',
    hint: '按节点整理成标题 + 正文 + 连线关系。',
    icon: FileText,
    ext: 'md',
  },
  {
    id: 'json',
    label: '画布 JSON',
    hint: '完整数据，换台机器也能原样打开。',
    icon: Layers,
    ext: 'gnote.json',
  },
  {
    id: 'native',
    label: '节点原生格式',
    hint: '文本出 .md，关卡出 .glevel.json / .g3d.json，其余出 .json。',
    icon: Braces,
    ext: 'zip',
  },
  {
    id: 'zip',
    label: '打包 ZIP',
    hint: '画布 JSON + 每个节点一份 Markdown，一次带走。',
    icon: FileArchive,
    ext: 'zip',
  },
];

const PALETTES: { id: PaletteId; label: string; swatch: string[] }[] = [
  { id: 'paper', label: '纸墨', swatch: ['#f7efdf', '#fffaf0', '#cf755e'] },
  { id: 'dark', label: '深色', swatch: ['#17181c', '#262830', '#e08a72'] },
  { id: 'light', label: '素白', swatch: ['#f3f4f7', '#ffffff', '#c96a55'] },
];

const SCALES: { id: number; label: string }[] = [
  { id: 1, label: '1×' },
  { id: 2, label: '2×' },
  { id: 3, label: '3×' },
];

export function ExportPanel({
  title,
  projectName,
  canvasPath,
  nodes,
  edges,
  selectedIds,
  defaultScope = 'canvas',
  onClose,
  onDone,
  onError,
}: ExportPanelProps) {
  const { t, lang } = useI18n();
  const { byKey: packIndex } = useNodePacks();
  const packLookup = useCallback(
    (packId: string, kind: string) =>
      packIndex.get(packNodeKey(packId, kind))?.definition ?? null,
    [packIndex],
  );
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const hasSelection = selectedIds.length > 0;

  const [scope, setScope] = useState<ExportScope>(
    hasSelection ? defaultScope : 'canvas',
  );
  const [initialPrefs] = useState(loadExportPrefs);
  const [format, setFormat] = useState<Format>(initialPrefs.format);
  const [palette, setPalette] = useState<PaletteId>(initialPrefs.palette);
  const [scale, setScale] = useState<number>(initialPrefs.scale);
  const [busy, setBusy] = useState(false);
  const resolveAsset = useContext(ProjectAssetContext);
  const [loadedMedia, setLoadedMedia] = useState<Record<string, string>>({});

  // 图片 / 精灵节点在运行时只存引用，导出前要把真实图像取出来嵌进 SVG。
  // 已经加载过的直接从缓存拿，同步就能用；缺的才异步补。
  const cachedMedia = useMemo(() => {
    const found: Record<string, string> = {};
    for (const node of nodes) {
      if (node.type !== 'image' && node.type !== 'sprite2d') continue;
      const ref = (node.data as { ref?: SourceRef }).ref;
      if (!ref) continue;
      const src = cachedProjectAsset(ref);
      if (src) found[node.id] = src;
    }
    return found;
  }, [nodes]);

  const media = useMemo(
    () => ({ ...cachedMedia, ...loadedMedia }),
    [cachedMedia, loadedMedia],
  );

  useEffect(() => {
    if (!resolveAsset) return;
    const missing = nodes.filter((node) => {
      if (node.type !== 'image' && node.type !== 'sprite2d') return false;
      if (media[node.id]) return false;
      return Boolean((node.data as { ref?: SourceRef }).ref);
    });
    if (!missing.length) return;
    let cancelled = false;
    void Promise.all(
      missing.map(async (node) => {
        const ref = (node.data as { ref?: SourceRef }).ref;
        if (!ref) return null;
        const src = await resolveAsset(ref);
        return src ? ([node.id, src] as const) : null;
      }),
    ).then((pairs) => {
      if (cancelled) return;
      const found: Record<string, string> = {};
      for (const pair of pairs) if (pair) found[pair[0]] = pair[1];
      if (Object.keys(found).length) {
        setLoadedMedia((previous) => ({ ...previous, ...found }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [media, nodes, resolveAsset]);

  useEffect(() => {
    saveExportPrefs({
      format,
      palette,
      scale: scale === 3 ? 3 : scale === 1 ? 1 : 2,
    });
  }, [format, palette, scale]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const scopedNodes = useMemo(
    () =>
      scope === 'selection' && hasSelection
        ? nodes.filter((node) => selectedSet.has(node.id))
        : nodes,
    [hasSelection, nodes, scope, selectedSet],
  );

  const scopedEdges = useMemo(() => {
    if (scope !== 'selection' || !hasSelection) return edges;
    return edges.filter(
      (edge) => selectedSet.has(edge.source) && selectedSet.has(edge.target),
    );
  }, [edges, hasSelection, scope, selectedSet]);

  const paletteDef: ExportPalette = EXPORT_PALETTES[palette];
  const isVisual = format === 'png' || format === 'pdf' || format === 'svg';

  const svg = useMemo(
    () =>
      buildCanvasSvg({
        title,
        subtitle: projectName,
        nodes: scopedNodes,
        edges: scopedEdges,
        palette: paletteDef,
        media,
      }),
    [media, paletteDef, projectName, scopedEdges, scopedNodes, title],
  );

  // 预览只对图形格式有意义；文档格式不需要栅格化。
  const preview = useMemo(
    () => (isVisual ? svgToDataUrl(svg) : ''),
    [isVisual, svg],
  );

  const baseName = useMemo(() => {
    const suffix =
      scope === 'selection' && hasSelection
        ? t('选中部分')
        : '';
    return sanitizeFileName([title, suffix].filter(Boolean).join('-'), 'canvas');
  }, [hasSelection, scope, t, title]);

  /** 画布 JSON 在「画布 JSON」和「打包 ZIP」里都用，抽出来保证两份一致。 */
  const canvasPayload = useCallback(
    () => ({
      format: 'gamenote/canvas',
      version: 1,
      title,
      updatedAt: new Date().toISOString(),
      nodes: scopedNodes,
      edges: scopedEdges,
    }),
    [scopedEdges, scopedNodes, title],
  );

  const run = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    try {
      const count = scopedNodes.length;
      switch (format) {
        case 'svg': {
          if (
            !(await saveText(
              `${baseName}.svg`,
              svg,
              'image/svg+xml;charset=utf-8',
            ))
          ) {
            return;
          }
          onDone(t('已导出 SVG · {count} 个节点', { count }));
          break;
        }
        case 'png': {
          const blob = await svgToPngBlob(svg, scale);
          if (!(await saveBlob(`${baseName}.png`, blob))) return;
          onDone(t('已导出 PNG · {count} 个节点', { count }));
          break;
        }
        case 'pdf': {
          const blob = await svgToPdfBlob(svg);
          if (!(await saveBlob(`${baseName}.pdf`, blob))) return;
          onDone(t('已导出 PDF · {count} 个节点', { count }));
          break;
        }
        case 'md': {
          if (
            !(await saveText(
              `${baseName}.md`,
              buildCanvasMarkdown(title, scopedNodes, scopedEdges, {
                project: projectName,
                canvasPath,
              }),
              'text/markdown;charset=utf-8',
            ))
          ) {
            return;
          }
          onDone(t('已导出 Markdown · {count} 个节点', { count }));
          break;
        }
        case 'json': {
          if (
            !(await saveText(
              `${baseName}.gnote.json`,
              `${JSON.stringify(canvasPayload(), null, 2)}\n`,
              'application/json',
            ))
          ) {
            return;
          }
          onDone(t('已导出画布 JSON · {count} 个节点', { count }));
          break;
        }
        case 'native': {
          // 每个节点一个文件，文件名带序号避免同名；全部塞进一个 ZIP。
          const built = scopedNodes.map((node, index) => {
            const item = buildNodeExport(node, packLookup, lang);
            return {
              node,
              base: item.base,
              ext: item.ext,
              path: `nodes/${String(index + 1).padStart(2, '0')}-${item.base}.${item.ext}`,
              text: item.text,
            };
          });
          const manifest = buildManifest(
            title,
            built.map((item) => ({
              file: item.path,
              id: item.node.id,
              type: item.node.type ?? 'text',
              name: item.base,
              source: nodeSourcePath(item.node) || undefined,
            })),
            { project: projectName, canvasPath },
          );
          const entries = [
            { path: 'manifest.json', text: manifest },
            ...built.map((item) => ({ path: item.path, text: item.text })),
          ];
          // 只有一个节点时直接给单个文件，不用让人解压。
          if (built.length === 1) {
            if (
              !(await saveText(
                `${built[0].base}.${built[0].ext}`,
                built[0].text,
                built[0].path.endsWith('.json')
                  ? 'application/json'
                  : 'text/markdown;charset=utf-8',
              ))
            ) {
              return;
            }
            onDone(t('已导出 1 个节点（{ext}）', { ext: built[0].path.split('.').slice(1).join('.') }));
            break;
          }
          if (!(await saveBlob(`${baseName}.zip`, buildZip(entries)))) return;
          onDone(
            t('已导出 {count} 个节点，按原生格式各一份', {
              count: built.length,
            }),
          );
          break;
        }
        case 'zip': {
          const entries = [
            {
              path: `${baseName}.gnote.json`,
              text: `${JSON.stringify(canvasPayload(), null, 2)}\n`,
            },
            {
              path: 'nodes.md',
              text: buildCanvasMarkdown(title, scopedNodes, scopedEdges, {
                project: projectName,
                canvasPath,
              }),
            },
            ...scopedNodes.map((node, index) => ({
              path: `nodes/${nodeFileBase(node, index)}.md`,
              text: buildNodeMarkdown(node),
            })),
          ];
          if (!(await saveBlob(`${baseName}.zip`, buildZip(entries)))) return;
          onDone(
            t('已打包 ZIP · {count} 个节点各一份 Markdown', { count }),
          );
          break;
        }
        default:
          break;
      }
      onClose();
    } catch (error) {
      onError(
        error instanceof Error ? error.message : t('导出失败，请重试'),
      );
    } finally {
      setBusy(false);
    }
  }, [
    baseName,
    busy,
    canvasPath,
    canvasPayload,
    format,
    lang,
    onClose,
    onDone,
    onError,
    packLookup,
    projectName,
    scale,
    scopedEdges,
    scopedNodes,
    svg,
    t,
    title,
  ]);

  const layout = useMemo(() => layoutNodes(scopedNodes), [scopedNodes]);
  const activeFormat = FORMATS.find((entry) => entry.id === format);
  const footerExt = useMemo(() => {
    if (format !== 'native') return activeFormat?.ext ?? 'txt';
    if (scopedNodes.length === 1) {
      return buildNodeExport(scopedNodes[0], packLookup, lang).ext;
    }
    return 'zip';
  }, [activeFormat, format, lang, packLookup, scopedNodes]);

  return (
    <div
      className="export-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section className="export-panel" role="dialog" aria-label={t('导出与分享')}>
        <header className="export-head">
          <div>
            <strong>
              <Download size={16} />
              {t('导出与分享')}
            </strong>
            <span>
              {t('导出只在本机生成文件，不会上传，也不改动项目。')}
            </span>
          </div>
          <button className="icon-button" onClick={onClose} title={t('关闭')}>
            <X size={16} />
          </button>
        </header>

        <div className="export-body">
          <div className="export-preview">
            {isVisual && preview ? (
              <img src={preview} alt={t('导出预览')} />
            ) : (
              <div className="export-preview-text">
                <FileText size={22} />
                <strong>{t(activeFormat?.label ?? '导出')}</strong>
                <p>{t(activeFormat?.hint ?? '')}</p>
                <small>
                  {t('{count} 个节点 · {edges} 条连线', {
                    count: scopedNodes.length,
                    edges: scopedEdges.length,
                  })}
                </small>
              </div>
            )}
          </div>

          <div className="export-options">
            <section className="export-field">
              <span className="export-label">{t('导出范围')}</span>
              <div className="export-segment">
                <button
                  className={scope === 'canvas' ? 'active' : ''}
                  onClick={() => setScope('canvas')}
                >
                  {t('整张画布')}
                  <small>{t('{count} 个节点', { count: nodes.length })}</small>
                </button>
                <button
                  className={scope === 'selection' ? 'active' : ''}
                  onClick={() => setScope('selection')}
                  disabled={!hasSelection}
                  title={
                    hasSelection ? undefined : t('先在画布上选中节点')
                  }
                >
                  {t('选中部分')}
                  <small>
                    {hasSelection
                      ? t('{count} 个节点', { count: selectedIds.length })
                      : t('未选中')}
                  </small>
                </button>
              </div>
            </section>

            <section className="export-field">
              <span className="export-label">{t('格式')}</span>
              <div className="export-formats">
                {FORMATS.map((entry) => {
                  const Icon = entry.icon;
                  return (
                    <button
                      key={entry.id}
                      className={`export-format ${
                        format === entry.id ? 'active' : ''
                      }`}
                      onClick={() => setFormat(entry.id)}
                      title={t(entry.hint)}
                    >
                      <Icon size={15} />
                      <span>{t(entry.label)}</span>
                    </button>
                  );
                })}
              </div>
              <p className="export-hint">{t(activeFormat?.hint ?? '')}</p>
            </section>

            {isVisual && (
              <section className="export-field">
                <span className="export-label">{t('配色')}</span>
                <div className="export-segment">
                  {PALETTES.map((entry) => (
                    <button
                      key={entry.id}
                      className={palette === entry.id ? 'active' : ''}
                      onClick={() => setPalette(entry.id)}
                    >
                      <span className="export-swatch" aria-hidden>
                        {entry.swatch.map((color) => (
                          <i key={color} style={{ background: color }} />
                        ))}
                      </span>
                      {t(entry.label)}
                    </button>
                  ))}
                </div>
                <small className="export-note">
                  {t('导出的配色跟随选择，不受界面当前主题影响。')}
                </small>
              </section>
            )}

            {format === 'png' && (
              <section className="export-field">
                <span className="export-label">{t('清晰度')}</span>
                <div className="export-segment">
                  {SCALES.map((entry) => (
                    <button
                      key={entry.id}
                      className={scale === entry.id ? 'active' : ''}
                      onClick={() => setScale(entry.id)}
                    >
                      {entry.label}
                    </button>
                  ))}
                </div>
              </section>
            )}

            <section className="export-field">
              <span className="export-label">{t('导出内容')}</span>
              <ul className="export-facts">
                <li>{t('保留连线、标题和来源路径')}</li>
                <li>{t('媒体节点只写引用路径，不重复拷贝大文件')}</li>
                <li>
                  {t('{nodes} 个节点 / {edges} 条连线', {
                    nodes: layout.length,
                    edges: scopedEdges.length,
                  })}
                </li>
              </ul>
            </section>
          </div>
        </div>

        <footer className="export-foot">
          <span className="export-name">
            {t('文件名')}：<code>{baseName}.{footerExt}</code>
          </span>
          <div className="export-actions">
            <button className="ghost-button" onClick={onClose} disabled={busy}>
              {t('取消')}
            </button>
            <button className="primary-button" onClick={() => void run()} disabled={busy}>
              {busy ? <Loader2 size={14} className="spin" /> : <Check size={14} />}
              {busy ? t('正在生成…') : t('导出')}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
